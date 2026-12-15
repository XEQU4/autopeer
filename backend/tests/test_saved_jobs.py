from datetime import date

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client
from test_extractions import setup_project, start
from test_jobs import PYTHON
from test_jobs import seeded as seeded
from test_skill_reviews import decide, manual

from alembic import command
from app.catalog import seed_catalog, set_status
from app.core.config import Settings
from app.main import create_app
from app.models import Job, SavedJob
from app.routes import saved_jobs
from app.services import llm, matching

SAVED = "/api/me/saved-jobs"
JOB_ID = "demo-python-backend"
BOOKMARK = f"{SAVED}/{JOB_ID}"
EXPECTED_USER = "X-Expected-User-ID"


@pytest.mark.parametrize("method", ["put", "delete"])
def test_saved_job_write_requires_matching_expected_user(client, seeded, method):
    account = register(client).json()
    client.headers.pop(EXPECTED_USER)
    for headers, status, code in [
        ({}, 400, "expected_user_required"),
        ({EXPECTED_USER: ""}, 400, "expected_user_required"),
        ({EXPECTED_USER: "someone-else"}, 409, "account_changed"),
    ]:
        response = getattr(client, method)(BOOKMARK, headers=headers)
        assert response.status_code == status
        assert response.json() == {"code": code}
        assert client.get(SAVED, headers={EXPECTED_USER: account["id"]}).json()["items"] == []
    expected_status = 200 if method == "put" else 204
    assert getattr(client, method)(
        BOOKMARK, headers={EXPECTED_USER: account["id"]}
    ).status_code == expected_status


@pytest.mark.parametrize("method", ["put", "delete"])
def test_saved_job_expected_user_does_not_authenticate(client, seeded, method):
    response = getattr(client, method)(BOOKMARK, headers={EXPECTED_USER: "someone-else"})
    assert response.status_code == 401
    assert response.json() == {"code": "unauthenticated"}


def test_saved_job_write_after_account_switch_cannot_change_new_account(
    client, application, seeded
):
    alice = register(client).json()
    assert client.put(BOOKMARK).status_code == 200
    with TestClient(application, headers=ORIGIN) as alice_other:
        assert alice_other.post(
            "/api/auth/login", json={"email": alice["email"], "password": PASSWORD}
        ).status_code == 200
        alice_other.headers[EXPECTED_USER] = alice["id"]
        assert client.get("/api/auth/me").json()["id"] == alice["id"]
        bob = register(client, "bob@example.com").json()
        bob_job = SAVED + "/demo-frontend"
        assert client.put(bob_job).status_code == 200
        bob_before = client.get(SAVED).json()["items"]
        alice_before = alice_other.get(SAVED).json()["items"]
        for method, path in [("put", BOOKMARK), ("delete", bob_job)]:
            response = getattr(client, method)(path, headers={EXPECTED_USER: alice["id"]})
            assert response.status_code == 409
            assert response.json() == {"code": "account_changed"}
        assert client.get(SAVED).json()["items"] == bob_before
        assert alice_other.get(SAVED).json()["items"] == alice_before
        assert client.put(BOOKMARK, headers={EXPECTED_USER: bob["id"]}).status_code == 200
        assert client.delete(bob_job, headers={EXPECTED_USER: bob["id"]}).status_code == 204
        assert [item["job_id"] for item in client.get(SAVED).json()["items"]] == [JOB_ID]


def test_idempotent_save_original_date_and_consistent_catalog_state(
    client, application, seeded, monkeypatch
):
    register(client)
    assert client.get(PYTHON).json()["saved"] is False
    monkeypatch.setattr(saved_jobs, "timestamp", lambda: 100)
    first = client.put(BOOKMARK)
    assert first.status_code == 200
    monkeypatch.setattr(saved_jobs, "timestamp", lambda: 200)
    assert client.put(BOOKMARK).json() == first.json()
    assert first.json() == {"job_id": JOB_ID, "saved_at": 100, "saved": True}
    assert client.get(PYTHON).json()["saved"] is True
    card = next(
        item for item in client.get("/api/me/jobs").json()["items"] if item["job"]["id"] == JOB_ID
    )
    assert card["saved"] is True
    item = client.get(SAVED).json()["items"][0]
    assert item["saved_at"] == 100 and item["vacancy"]["saved"]
    with Session(application.state.engine) as db:
        assert db.scalar(select(func.count()).select_from(SavedJob)) == 1
        bookmark = db.scalar(select(SavedJob))
        db.expunge(bookmark)
        db.add(SavedJob(owner_user_id=bookmark.owner_user_id, job_id=JOB_ID, saved_at=999))
        with pytest.raises(IntegrityError):
            db.commit()


def test_ac03_ownership_and_idempotent_delete_leave_job_and_other_bookmarks(
    client, application, seeded
):
    alice = register(client).json()
    before = client.get(PYTHON).json()["job"]
    alice_save = client.put(BOOKMARK).json()
    with TestClient(application, headers=ORIGIN) as bob:
        register(bob, "bob@example.com")
        assert bob.get(SAVED + f"?owner_user_id={alice['id']}").json()["items"] == []
        assert bob.get(PYTHON).json()["saved"] is False
        assert bob.delete(BOOKMARK + f"?owner_user_id={alice['id']}").status_code == 204
        assert client.get(SAVED).json()["items"][0]["saved_at"] == alice_save["saved_at"]
        assert bob.put(BOOKMARK, json={"owner_user_id": alice["id"]}).status_code == 200
        assert client.delete(BOOKMARK).status_code == 204
        assert client.delete(BOOKMARK).status_code == 204
        assert client.get(SAVED).json()["items"] == []
        assert bob.get(SAVED).json()["items"][0]["job_id"] == JOB_ID
        assert client.get(PYTHON).json()["job"] == before
        assert bob.get(PYTHON).json()["saved"] is True


@pytest.mark.parametrize("method,path", [("get", SAVED), ("put", BOOKMARK), ("delete", BOOKMARK)])
def test_auth_required(client, seeded, method, path):
    assert getattr(client, method)(path).status_code == 401


@pytest.mark.parametrize("method", ["put", "delete"])
def test_origin_protection(client, seeded, method):
    register(client)
    response = getattr(client, method)(
        BOOKMARK, headers={"Origin": "https://untrusted.example.test"}
    )
    assert response.status_code == 403
    assert client.get(SAVED).json()["items"] == []


@pytest.mark.parametrize(
    "status,code", [("active", 200), ("stale", 200), ("expired", 409), ("removed", 404)]
)
def test_new_save_status_rules(client, application, seeded, status, code):
    register(client)
    with Session(application.state.engine) as db:
        set_status(db, JOB_ID, status)
    assert client.put(BOOKMARK).status_code == code
    assert len(client.get(SAVED).json()["items"]) == (1 if code == 200 else 0)
    assert client.put(SAVED + "/missing").status_code == 404


def test_effective_expiry_prevents_save_even_when_stored_active(
    client, application, seeded, monkeypatch
):
    register(client)
    monkeypatch.setattr(matching, "today", lambda: date(2026, 10, 22))
    with Session(application.state.engine) as db:
        db.get(Job, JOB_ID).expires_at = "2026-10-22"
        db.commit()
    assert client.put(BOOKMARK).json()["code"] == "job_expired"


def test_saved_status_transitions_preserve_interest_and_hide_removed_content(
    client, application, seeded
):
    register(client)
    saved = client.put(BOOKMARK).json()
    for status in ("stale", "expired", "removed"):
        with Session(application.state.engine) as db:
            set_status(db, JOB_ID, status)
        item = client.get(SAVED).json()["items"][0]
        assert item["saved_at"] == saved["saved_at"]
        if status == "removed":
            assert item == {
                "job_id": JOB_ID,
                "saved_at": saved["saved_at"],
                "is_demo": True,
                "vacancy": None,
            }
            assert client.put(BOOKMARK).status_code == 404
        else:
            assert item["vacancy"]["job"]["effective_status"] == status
            assert client.put(BOOKMARK).json() == saved
    assert client.delete(BOOKMARK).status_code == 204
    assert client.get(SAVED).json()["items"] == []
    with Session(application.state.engine) as db:
        assert db.get(Job, JOB_ID).status == "removed"


def test_saved_order_newest_then_stable_job_id(client, seeded, monkeypatch):
    register(client)
    monkeypatch.setattr(saved_jobs, "timestamp", lambda: 100)
    client.put(BOOKMARK)
    monkeypatch.setattr(saved_jobs, "timestamp", lambda: 200)
    client.put(SAVED + "/demo-qa")
    client.put(SAVED + "/demo-frontend")
    assert [item["job_id"] for item in client.get(SAVED).json()["items"]] == [
        "demo-frontend",
        "demo-qa",
        JOB_ID,
    ]


def test_current_comparison_and_no_skills_save_without_llm(client, seeded, monkeypatch):
    def forbidden(*_args, **_kwargs):
        raise AssertionError("Bookmarks must not call a model")

    monkeypatch.setattr(llm, "extract", forbidden)
    project = setup_project(client)
    client.put(BOOKMARK)

    def matched():
        return client.get(SAVED).json()["items"][0]["vacancy"]["required_coverage"]["matched"]

    assert matched() == 0
    claim = manual(client, project, "Python").json()
    assert matched() == 1
    decide(client, project, "remove", review=claim)
    assert matched() == 0
    manual(client, project, "FastAPI")
    assert matched() == 1
    client.patch(
        f"/api/me/projects/{project['id']}", json={"version": 1, "title": "Updated source"}
    )
    assert matched() == 0


def test_refresh_login_and_new_app_preserve_bookmark(client, application, seeded):
    register(client)
    original = client.put(BOOKMARK).json()
    assert client.get(SAVED).headers["cache-control"] == "no-store"
    client.post("/api/auth/logout")
    assert client.get(SAVED).status_code == 401
    client.post("/api/auth/login", json={"email": "alice@example.com", "password": PASSWORD})
    restarted = create_app(application.state.settings)
    with TestClient(restarted, headers=client.headers, cookies=client.cookies) as second:
        assert second.get(SAVED).json()["items"][0]["saved_at"] == original["saved_at"]
        assert second.get(PYTHON).json()["saved"] is True


def test_upgrade_preserves_existing_records_and_all_jobs(tmp_path):
    url = f"sqlite:///{(tmp_path / 'upgrade.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    # Seed through the current writer, then remove only later additive schema.
    command.upgrade(config, "head")
    settings = Settings(_env_file=None, database_url=url, llm_provider="fixture")
    old_app = create_app(settings)
    with TestClient(old_app, headers=ORIGIN) as old:
        project = setup_project(old)
        account = old.get("/api/auth/me").json()
        run = start(old, project).json()
        claim = decide(old, project, "confirm", suggestion=run["suggestions"][0]).json()
        cookies = old.cookies
        with Session(old_app.state.engine) as db:
            assert seed_catalog(db) == 50
            original_jobs = [
                (job.id, job.title, job.status) for job in db.scalars(select(Job).order_by(Job.id))
            ]
        command.downgrade(config, "0005_jobs")
    command.upgrade(config, "head")
    new_app = create_app(settings)
    with TestClient(new_app, headers=ORIGIN, cookies=cookies) as upgraded:
        upgraded.headers[EXPECTED_USER] = account["id"]
        assert upgraded.get("/api/auth/me").json() == account
        assert upgraded.get(f"/api/me/projects/{project['id']}").json() == project
        assert upgraded.get(f"/api/me/extractions/{run['id']}").json() == run
        assert (
            upgraded.get(f"/api/me/projects/{project['id']}/skill-reviews/{claim['id']}").json()
            == claim
        )
        assert upgraded.get(SAVED).json()["items"] == []
        assert upgraded.put(BOOKMARK, headers={EXPECTED_USER: account["id"]}).status_code == 200
        with Session(new_app.state.engine) as db:
            assert original_jobs == [
                (job.id, job.title, job.status) for job in db.scalars(select(Job).order_by(Job.id))
            ]
