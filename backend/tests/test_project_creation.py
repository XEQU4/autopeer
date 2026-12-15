from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import event, func, inspect, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, register
from test_accounts import application as application
from test_accounts import client as client
from test_extractions import setup_project, start
from test_skill_reviews import decide

from alembic import command
from app.catalog import seed_catalog
from app.core.config import Settings
from app.main import create_app
from app.models import Project, ProjectCreationRequest
from app.schemas import ProjectValues

ENDPOINT = "/api/me/projects"


def create(client, key, **values):
    return client.post(
        ENDPOINT, json={"title": "Creation recovery", "request_id": key, **values}
    )


def counts(application):
    with Session(application.state.engine) as db:
        return tuple(
            db.scalar(select(func.count()).select_from(model))
            for model in (Project, ProjectCreationRequest)
        )


def test_key_replay_validated_defaults_uuid_and_restart(client, application):
    register(client)
    key = str(uuid4())
    first = create(client, key.upper())
    assert first.status_code == 201
    original = first.json()
    assert "request_id" not in original
    # Explicit defaults, JSON key order and UUID case are equivalent after validation.
    defaults = ProjectValues(title="Creation recovery").model_dump()
    replay = client.post(ENDPOINT, json={**defaults, "request_id": key})
    assert replay.status_code == 200 and replay.json() == original
    assert counts(application) == (1, 1)
    restarted = create_app(application.state.settings)
    headers = {**ORIGIN, "X-Expected-User-ID": client.headers["X-Expected-User-ID"]}
    with TestClient(restarted, headers=headers, cookies=client.cookies) as other:
        repeated = create(other, key)
        assert repeated.status_code == 200 and repeated.json() == original
    assert counts(application) == (1, 1)


def test_changed_payload_conflicts_without_overwrite_and_separate_keys_allowed(client, application):
    register(client)
    key = str(uuid4())
    original = create(client, key, summary="Original text").json()
    for values in [
        {"title": "Different title", "summary": "Original text"},
        {"summary": "Original text "},
        {"summary": "Original text", "personal_contribution": "New personal work"},
    ]:
        response = create(client, key, **values)
        assert response.status_code == 409
        assert response.json() == {"code": "project_creation_conflict"}
        assert client.get(f"{ENDPOINT}/{original['id']}").json() == original
    second = create(client, str(uuid4()), summary="Original text")
    assert second.status_code == 201 and second.json()["id"] != original["id"]
    assert counts(application) == (2, 2)


def test_ac03_same_key_is_scoped_to_owner(client, application):
    register(client)
    key = str(uuid4())
    alice = create(client, key, summary="Alice's private text").json()
    with TestClient(application, headers=ORIGIN) as other:
        register(other, "bob@example.com")
        bob = create(other, key, summary="Bob's private text")
        assert bob.status_code == 201 and bob.json()["id"] != alice["id"]
        assert create(other, key, summary="Bob's private text").json() == bob.json()
        assert other.get(f"{ENDPOINT}/{alice['id']}").status_code == 404
        assert other.get(ENDPOINT).json()["items"] == [bob.json()]
        assert client.delete(f"{ENDPOINT}/{alice['id']}").status_code == 204
        assert create(client, key, summary="Alice's private text").status_code == 410
        assert create(other, key, summary="Bob's private text").json() == bob.json()
    assert counts(application) == (1, 2)


@pytest.mark.parametrize("different_payload", [False, True])
def test_concurrent_keyed_requests_are_serialized(client, application, different_payload):
    register(client)
    key = str(uuid4())
    ready = Barrier(2)

    def submit(index):
        headers = {**ORIGIN, "X-Expected-User-ID": client.headers["X-Expected-User-ID"]}
        with TestClient(application, headers=headers, cookies=client.cookies) as parallel:
            ready.wait(timeout=10)
            return create(parallel, key, summary=str(index) if different_payload else "Same")

    with ThreadPoolExecutor(max_workers=2) as executor:
        responses = list(executor.map(submit, range(2)))
    assert sorted(result.status_code for result in responses) == (
        [201, 409] if different_payload else [200, 201]
    )
    saved = next(result.json() for result in responses if result.status_code == 201)
    if not different_payload:
        assert responses[0].json() == responses[1].json()
    else:
        assert next(result.json() for result in responses if result.status_code == 409) == {
            "code": "project_creation_conflict"
        }
    assert client.get(ENDPOINT).json()["items"] == [saved]
    assert counts(application) == (1, 1)


def test_replay_preserves_current_values_version_and_dates(client, application):
    register(client)
    key = str(uuid4())
    original = create(client, key, summary="Original summary").json()
    path = f"{ENDPOINT}/{original['id']}"
    saved = client.patch(
        path, json={"version": 1, "summary": "Later authored summary", "title": "Later title"}
    )
    assert saved.status_code == 200 and saved.json()["version"] == 2
    # Distinct fixed dates ensure replay cannot silently rewrite same-second timestamps.
    with Session(application.state.engine) as db:
        db.execute(
            update(Project)
            .where(Project.id == original["id"])
            .values(created_at=100, updated_at=200)
        )
        db.commit()
    current = client.get(path).json()
    replay = create(client, key, summary="Original summary")
    assert replay.status_code == 200 and replay.json() == current
    assert client.get(path).json() == current
    assert counts(application) == (1, 1)


def test_deleted_project_receipt_is_retained_and_cannot_resurrect(client, application):
    register(client)
    key = str(uuid4())
    original = create(client, key).json()
    assert client.delete(f"{ENDPOINT}/{original['id']}").status_code == 204
    for _ in range(2):
        response = create(client, key)
        assert response.status_code == 410
        assert response.json() == {"code": "project_creation_deleted"}
    assert create(client, key, title="A changed retry").status_code == 409
    assert client.get(ENDPOINT).json()["items"] == []
    with Session(application.state.engine) as db:
        receipt = db.scalar(select(ProjectCreationRequest))
        assert receipt.request_id == key and receipt.project_id is None
    assert counts(application) == (0, 1)
    assert create(client, str(uuid4())).status_code == 201
    assert counts(application) == (1, 2)


@pytest.mark.parametrize("fail_after", [Project, ProjectCreationRequest])
def test_failed_transaction_leaves_neither_project_nor_receipt(client, application, fail_after):
    register(client)
    key = str(uuid4())

    def fail(*_args):
        raise IntegrityError("Simulated transaction failure", None, Exception())

    event.listen(fail_after, "after_insert", fail)
    try:
        response = create(client, key)
        assert response.status_code == 503
        assert response.json() == {"code": "service_unavailable"}
    finally:
        event.remove(fail_after, "after_insert", fail)
    assert counts(application) == (0, 0)
    assert create(client, key).status_code == 201
    assert counts(application) == (1, 1)


def test_database_uniqueness_and_legacy_compatibility(client, application):
    register(client)
    for body in [{"title": "Legacy"}, {"title": "Legacy", "request_id": None}]:
        assert client.post(ENDPOINT, json=body).status_code == 201
    assert counts(application) == (2, 0)
    key = str(uuid4())
    create(client, key)
    with Session(application.state.engine) as db:
        receipt = db.scalar(select(ProjectCreationRequest))
        db.add(
            ProjectCreationRequest(
                owner_user_id=receipt.owner_user_id,
                request_id=key,
                payload_digest=receipt.payload_digest,
                project_id=receipt.project_id,
            )
        )
        with pytest.raises(IntegrityError):
            db.commit()
    assert counts(application) == (3, 1)


@pytest.mark.parametrize("key", ["not-a-uuid", "", 123, True, [], {}])
def test_invalid_key_is_rejected_without_creating_records(client, application, key):
    register(client)
    response = create(client, key)
    assert response.status_code == 422
    assert response.json()["fields"] == {"request_id": "invalid_value"}
    assert counts(application) == (0, 0)


def test_upgrade_preserves_existing_accounts_projects_extractions_reviews_bookmarks(tmp_path):
    url = f"sqlite:///{(tmp_path / 'upgrade.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    # Seed valid legacy evidence with the current writer, then remove only later
    # additive schema. The current extraction writer requires the 0008 order table.
    command.upgrade(config, "head")
    settings = Settings(_env_file=None, database_url=url, llm_provider="fixture")
    old_app = create_app(settings)
    with TestClient(old_app, headers=ORIGIN) as old:
        project = setup_project(old)
        account = old.get("/api/auth/me").json()
        run = start(old, project).json()
        review = decide(old, project, "confirm", suggestion=run["suggestions"][0]).json()
        with Session(old_app.state.engine) as db:
            seed_catalog(db)
        bookmark = old.put("/api/me/saved-jobs/demo-python-backend").json()
        cookies = old.cookies
        command.downgrade(config, "0006_saved_jobs")
        tables = set(inspect(old_app.state.engine).get_table_names()) - {"alembic_version"}
        with old_app.state.engine.connect() as connection:
            before = {
                table: connection.exec_driver_sql(f'SELECT * FROM "{table}" ORDER BY rowid').all()
                for table in tables
            }

    command.upgrade(config, "head")
    new_app = create_app(settings)
    headers = {**ORIGIN, "X-Expected-User-ID": account["id"]}
    with TestClient(new_app, headers=headers, cookies=cookies) as upgraded:
        with new_app.state.engine.connect() as connection:
            for table in tables:
                assert connection.exec_driver_sql(
                    f'SELECT * FROM "{table}" ORDER BY rowid'
                ).all() == before[table]
            assert connection.exec_driver_sql(
                "SELECT version_num FROM alembic_version"
            ).scalar_one() == "0008_extraction_run_order"
        assert upgraded.get("/api/auth/me").json() == account
        assert upgraded.get(f"{ENDPOINT}/{project['id']}").json() == project
        assert upgraded.get(f"/api/me/extractions/{run['id']}").json() == run
        assert upgraded.get(
            f"{ENDPOINT}/{project['id']}/skill-reviews/{review['id']}"
        ).json() == review
        assert upgraded.get("/api/me/saved-jobs").json()["items"][0]["saved_at"] == (
            bookmark["saved_at"]
        )
        key = str(uuid4())
        created = create(upgraded, key)
        assert created.status_code == 201
        assert create(upgraded, key).json() == created.json()
