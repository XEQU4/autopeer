import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from alembic import command
from app.core.config import Settings
from app.main import create_app
from app.models import LoginSession, User, timestamp
from app.services.auth import password_hash
from app.services.rate_limit import SlidingWindowLimiter

ORIGIN = {"Origin": "http://localhost:5173"}
PASSWORD = "a-strong-password"


def make_app(tmp_path, **overrides):
    url = f"sqlite:///{(tmp_path / 'security.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    command.upgrade(config, "head")
    return create_app(Settings(_env_file=None, database_url=url, **overrides))


@pytest.fixture
def application(tmp_path):
    app = make_app(tmp_path)
    yield app
    app.state.engine.dispose()


def login(client, email="alice@example.com", password=PASSWORD):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_limiter_window_and_reset():
    now = [100.0]
    limiter = SlidingWindowLimiter(2, 60, clock=lambda: now[0])
    assert limiter.retry_after("k") == 0
    limiter.hit("k")
    limiter.hit("k")
    assert limiter.retry_after("k") == 60
    now[0] += 30
    assert limiter.retry_after("k") == 30
    now[0] += 31
    assert limiter.retry_after("k") == 0
    limiter.hit("k")
    limiter.hit("k")
    limiter.reset("k")
    assert limiter.retry_after("k") == 0


def test_login_lockout_per_email_survives_correct_password(application):
    with TestClient(application, headers=ORIGIN) as client:
        assert client.post(
            "/api/auth/register", json={"email": "alice@example.com", "password": PASSWORD}
        ).status_code == 201
        for _ in range(5):
            assert login(client, password="wrong-password").status_code == 401
        locked = login(client)
        assert locked.status_code == 429
        assert locked.json() == {"code": "too_many_attempts"}
        assert int(locked.headers["Retry-After"]) > 0
        # Another account is unaffected by Alice's lockout.
        assert login(client, email="bob@example.com").status_code == 401


def test_successful_login_resets_failure_count(application):
    with TestClient(application, headers=ORIGIN) as client:
        client.post("/api/auth/register", json={"email": "alice@example.com", "password": PASSWORD})
        for _ in range(4):
            login(client, password="wrong-password")
        assert login(client).status_code == 200
        for _ in range(4):
            assert login(client, password="wrong-password").status_code == 401
        assert login(client).status_code == 200


def test_auth_attempts_are_limited_per_client(tmp_path):
    app = make_app(tmp_path, auth_attempts_per_client=3)
    try:
        with TestClient(app, headers=ORIGIN) as client:
            for index in range(3):
                assert login(client, email=f"user{index}@example.com").status_code == 401
            response = client.post(
                "/api/auth/register", json={"email": "new@example.com", "password": PASSWORD}
            )
            assert response.status_code == 429
            with Session(app.state.engine) as db:
                assert db.scalar(select(func.count()).select_from(User)) == 0
    finally:
        app.state.engine.dispose()


def test_security_headers_on_api_and_early_rejections(application):
    with TestClient(application) as client:
        for response in (
            client.get("/api/health"),
            client.post("/api/auth/login", json={}),  # rejected by origin check
        ):
            assert response.headers["X-Content-Type-Options"] == "nosniff"
            assert response.headers["X-Frame-Options"] == "DENY"
            assert "frame-ancestors 'none'" in response.headers["Content-Security-Policy"]
            assert "Strict-Transport-Security" not in response.headers
        assert "Content-Security-Policy" not in client.get("/docs").headers


def test_hsts_only_when_cookies_are_secure(tmp_path):
    app = make_app(tmp_path, session_cookie_secure=True)
    try:
        with TestClient(app) as client:
            assert "max-age" in client.get("/api/health").headers["Strict-Transport-Security"]
    finally:
        app.state.engine.dispose()


def test_login_purges_expired_sessions(application):
    with TestClient(application, headers=ORIGIN) as client:
        user_id = client.post(
            "/api/auth/register", json={"email": "alice@example.com", "password": PASSWORD}
        ).json()["id"]
        with Session(application.state.engine) as db:
            db.add(LoginSession(token_digest="0" * 64, user_id=user_id, expires_at=timestamp() - 1))
            db.commit()
        assert login(client).status_code == 200
        with Session(application.state.engine) as db:
            assert db.get(LoginSession, "0" * 64) is None
            assert db.scalar(select(func.count()).select_from(LoginSession)) == 1


def test_database_uses_wal(application):
    with application.state.engine.connect() as connection:
        assert connection.execute(text("PRAGMA journal_mode")).scalar() == "wal"


def test_dummy_hash_path_still_used_for_unknown_accounts(application, monkeypatch):
    calls = []
    original = password_hash.verify
    monkeypatch.setattr(
        password_hash, "verify", lambda *args: calls.append(args) or original(*args)
    )
    with TestClient(application, headers=ORIGIN) as client:
        assert login(client, email="nobody@example.com").status_code == 401
    assert len(calls) == 1
