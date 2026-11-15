import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import func, inspect, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.core.config import Settings
from app.main import create_app
from app.models import LoginSession, Profile, User, timestamp
from app.services.auth import COOKIE, digest, password_hash

ORIGIN = {"Origin": "http://localhost:5173"}
PASSWORD = "a-strong-password"


@pytest.fixture
def application(tmp_path):
    url = f"sqlite:///{(tmp_path / 'accounts.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    command.upgrade(config, "head")
    app = create_app(Settings(_env_file=None, database_url=url))
    yield app
    app.state.engine.dispose()


@pytest.fixture
def client(application):
    with TestClient(application, headers=ORIGIN) as client:
        yield client


def register(client, email="alice@example.com"):
    response = client.post("/api/auth/register", json={"email": email, "password": PASSWORD})
    if response.status_code == 201:
        client.headers["X-Expected-User-ID"] = response.json()["id"]
    return response


def save_profile(client, name="Alice"):
    return client.patch(
        "/api/me/profile",
        json={
            "display_name": name,
            "target_roles": ["backend_intern"],
            "city": "astana",
            "work_preference": "hybrid",
        },
    )


def test_clean_migration_and_registration_transaction(client, application):
    assert set(inspect(application.state.engine).get_table_names()) == {
        "extraction_runs",
        "extraction_run_orders",
        "skill_suggestions",
        "skill_reviews",
        "skill_identities",
        "skill_review_requests",
        "jobs",
        "saved_jobs",
        "users",
        "profiles",
        "sessions",
        "projects",
        "project_creation_requests",
        "alembic_version",
    }
    response = register(client, " Alice@EXAMPLE.com ")
    assert response.status_code == 201
    assert response.json()["email"] == "alice@example.com"
    assert response.json()["profile"]["onboarding_completed"] is False
    assert "password" not in response.text
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie and "Max-Age=604800" in cookie
    assert "Path=/api" in cookie
    token = client.cookies.get(COOKIE)
    assert register(client).status_code == 409
    with Session(application.state.engine) as db:
        for model in (User, Profile, LoginSession):
            assert db.scalar(select(func.count()).select_from(model)) == 1
        user = db.scalar(select(User))
        assert user.password_hash.startswith("$argon2id$") and PASSWORD not in user.password_hash
        session = db.scalar(select(LoginSession))
        assert session.token_digest == digest(token) and session.token_digest != token
        assert db.scalar(text("PRAGMA foreign_keys")) == 1
        db.add(Profile(user_id="missing-user"))
        with pytest.raises(IntegrityError):
            db.commit()


def test_registration_rolls_back_if_session_creation_fails(client, application, monkeypatch):
    def fail(*_args):
        raise IntegrityError("session failure", None, Exception())

    monkeypatch.setattr("app.routes.accounts.create_session", fail)
    assert register(client).status_code == 503
    with Session(application.state.engine) as db:
        assert db.scalar(select(func.count()).select_from(User)) == 0
        assert db.scalar(select(func.count()).select_from(Profile)) == 0


@pytest.mark.parametrize(
    "password",
    [
        " " * 8,
        " leadingpass",
        "trailingpass ",
        "middle pass",
        "pass\tword",
        "pass\u00a0word",
        "pass\u2003word",
        "pass\u0085word",
        "pass\ufeffword",
        "pass\u200bword",
    ],
)
def test_registration_rejects_password_with_whitespace_without_creating_account(
    client, application, password
):
    response = client.post(
        "/api/auth/register", json={"email": "blank@example.com", "password": password}
    )
    assert response.status_code == 422
    assert response.json() == {
        "code": "validation_error", "fields": {"password": "password_whitespace"}
    }
    assert client.cookies.get(COOKIE) is None
    with Session(application.state.engine) as db:
        assert db.scalar(select(func.count()).select_from(User)) == 0
        assert db.scalar(select(func.count()).select_from(LoginSession)) == 0


@pytest.mark.parametrize(
    "password",
    [
        " " * 8,
        " leadingpass",
        "trailingpass ",
        "middle pass",
        "pass\tword",
        "pass\u00a0word",
        "pass\u2003word",
        "pass\u0085word",
        "pass\ufeffword",
        "pass\u200bword",
    ],
)
def test_existing_password_with_whitespace_cannot_log_in(client, application, password):
    with Session(application.state.engine) as db:
        db.add(
            User(
                email="legacy@example.com",
                password_hash=password_hash.hash(password),
                profile=Profile(),
            )
        )
        db.commit()

    response = client.post(
        "/api/auth/login", json={"email": "legacy@example.com", "password": password}
    )
    assert response.status_code == 422
    assert response.json() == {
        "code": "validation_error", "fields": {"password": "password_whitespace"}
    }
    assert password not in response.text
    assert client.cookies.get(COOKIE) is None
    assert client.get("/api/auth/me").status_code == 401
    with Session(application.state.engine) as db:
        assert db.scalar(select(func.count()).select_from(LoginSession)) == 0


def test_registration_replaces_only_presented_session(client, application):
    assert register(client, "alice@example.com").status_code == 201
    old_cookie = client.cookies.get(COOKIE)

    with TestClient(application, headers=ORIGIN) as other_session:
        login = other_session.post(
            "/api/auth/login", json={"email": "alice@example.com", "password": PASSWORD}
        )
        assert login.status_code == 200
        assert register(client, "bob@example.com").status_code == 201
        assert client.get("/api/auth/me").json()["email"] == "bob@example.com"
        with TestClient(application, headers=ORIGIN, cookies={COOKIE: old_cookie}) as old_session:
            old_status = old_session.get("/api/auth/me").status_code
        assert old_status == 401
        assert other_session.get("/api/auth/me").json()["email"] == "alice@example.com"


def test_registration_failure_keeps_existing_session(client, application, monkeypatch):
    assert register(client, "alice@example.com").status_code == 201
    old_cookie = client.cookies.get(COOKIE)
    assert register(client, "alice@example.com").status_code == 409
    assert client.get("/api/auth/me").status_code == 200

    def fail(*_args):
        raise IntegrityError("synthetic failure", None, Exception())

    monkeypatch.setattr("app.routes.accounts.create_session", fail)
    assert register(client, "bob@example.com").status_code == 503
    assert client.get("/api/auth/me").json()["email"] == "alice@example.com"
    with TestClient(application, headers=ORIGIN, cookies={COOKIE: old_cookie}) as old_session:
        old_status = old_session.get("/api/auth/me").status_code
    assert old_status == 200
    with Session(application.state.engine) as db:
        assert db.scalar(select(func.count()).select_from(User)) == 1
        assert db.scalar(select(func.count()).select_from(LoginSession)) == 1


def test_login_logout_expiry_and_password_not_trimmed(client, application):
    password = "ValidP\u00e4ssword123"
    with Session(application.state.engine) as db:
        db.add(
            User(
                email="alice@example.com",
                password_hash=password_hash.hash(password),
                profile=Profile(),
            )
        )
        db.commit()
    login = client.post(
        "/api/auth/login", json={"email": "alice@example.com", "password": password}
    )
    assert login.status_code == 200
    client.headers["X-Expected-User-ID"] = login.json()["id"]
    old_token = client.cookies.get(COOKIE)
    assert client.post("/api/auth/logout").status_code == 204
    assert client.cookies.get(COOKIE) == old_token  # Revoked server-side, not cleared by response.
    assert client.get("/api/auth/me").status_code == 401
    assert (
        client.get("/api/auth/me", headers={"Cookie": f"{COOKIE}={old_token}"}).status_code == 401
    )
    padded = client.post(
        "/api/auth/login", json={"email": "alice@example.com", "password": f" {password} "}
    )
    assert padded.status_code == 422
    assert padded.json()["fields"]["password"] == "password_whitespace"
    for email, wrong_password in [
        ("alice@example.com", password.lower()),
        ("nobody@example.com", password),
    ]:
        error = client.post("/api/auth/login", json={"email": email, "password": wrong_password})
        assert error.status_code == 401 and error.json()["code"] == "invalid_credentials"
    assert (
        client.post(
            "/api/auth/login", json={"email": "ALICE@example.com", "password": password}
        ).status_code
        == 200
    )
    with Session(application.state.engine) as db:
        session = db.get(LoginSession, digest(client.cookies.get(COOKIE)))
        session.expires_at = timestamp() - 1
        db.commit()
    assert client.get("/api/auth/me").status_code == 401
    assert save_profile(client).status_code == 401


def test_isolation_ownership_and_persistence(client, application):
    alice = register(client).json()
    assert save_profile(client, "  Alice authored text  ").status_code == 200
    with TestClient(application, headers=ORIGIN) as bob:
        register(bob, "bob@example.com")
        assert bob.get("/api/me/profile").json()["display_name"] == ""
        assert save_profile(bob, "Bob").status_code == 200
        for field, value in [
            ("user_id", alice["id"]),
            ("owner_id", alice["id"]),
            ("onboarding_completed", True),
            ("bio", "unexpected"),
        ]:
            assert bob.patch("/api/me/profile", json={field: value}).status_code == 422
        assert client.get("/api/me/profile").json()["display_name"] == "Alice authored text"
        assert bob.get("/api/me/profile").json()["display_name"] == "Bob"
    assert client.patch("/api/me/profile", json={"city": None}).status_code == 200
    assert client.patch("/api/me/profile", json={"display_name": None}).status_code == 422
    token = client.cookies.get(COOKIE)
    restarted = create_app(application.state.settings)
    with TestClient(restarted) as other:
        response = other.get("/api/auth/me", headers={"Cookie": f"{COOKIE}={token}"})
        assert response.json()["profile"]["onboarding_completed"] is True
        assert response.json()["profile"]["display_name"] == "Alice authored text"
        assert response.json()["profile"]["city"] is None


@pytest.mark.parametrize(
    "origin", [None, "null", "https://evil.example", "http://localhost:5173.evil"]
)
def test_mutations_require_trusted_origin(application, origin):
    with TestClient(application) as client:
        headers = {"Origin": origin} if origin else {}
        for method, path in [
            ("post", "/api/auth/register"),
            ("post", "/api/auth/login"),
            ("post", "/api/auth/logout"),
            ("patch", "/api/me/profile"),
        ]:
            response = getattr(client, method)(path, headers=headers, json={})
            assert response.status_code == 403


def test_validation_json_and_completion_are_server_controlled(client):
    assert client.post("/api/auth/register", content="email=x").status_code == 415
    for data in [
        {"email": "bad", "password": PASSWORD},
        {"email": "alice@example.com", "password": "short"},
        {"email": "alice@example.com", "password": "a" * 129},
    ]:
        response = client.post("/api/auth/register", json=data)
        assert response.status_code == 422 and data["password"] not in response.text
    register(client)
    for data in [
        {"display_name": " "},
        {"target_roles": []},
        {"target_roles": ["admin"]},
        {"target_roles": ["backend_intern"] * 2},
        {"display_name": "x" * 81},
    ]:
        assert client.patch("/api/me/profile", json=data).status_code == 422
        assert client.get("/api/me/profile").json()["onboarding_completed"] is False
    assert save_profile(client).json()["onboarding_completed"] is True
    assert client.get("/api/auth/me").headers["cache-control"] == "no-store"


def test_secure_cookie_configuration(application):
    application.state.settings.session_cookie_secure = True
    with TestClient(application, headers=ORIGIN, base_url="https://testserver") as client:
        assert "Secure" in register(client).headers["set-cookie"]
