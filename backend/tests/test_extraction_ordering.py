import asyncio
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from threading import Barrier, Event
from uuid import UUID, uuid4

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import event, func, inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, register
from test_accounts import application as application
from test_accounts import client as client
from test_extractions import setup_project, start
from test_skill_reviews import decide

from alembic import command
from app.core.config import Settings
from app.main import create_app
from app.models import ExtractionRun, ExtractionRunOrder
from app.routes import extractions
from app.services import llm
from app.services.extraction_fixture import SAMPLE, fixture_output

FIXED_SECOND = 2_000_000_000


@pytest.fixture
def fixed_runs(monkeypatch):
    # UUIDs deliberately decrease as creation progresses, reproducing P10-03.
    ids = iter(str(UUID(int=(2**128 - 1) - index, version=4)) for index in range(100))

    def fixed(_mapper, _connection, run):
        run.id = next(ids)
        run.created_at = FIXED_SECOND

    event.listen(ExtractionRun, "before_insert", fixed)
    monkeypatch.setattr(extractions, "timestamp", lambda: FIXED_SECOND)
    yield
    event.remove(ExtractionRun, "before_insert", fixed)


def history(client, project, **params):
    return client.get(f"/api/me/projects/{project['id']}/extractions", params=params)


def counts(application):
    with Session(application.state.engine) as db:
        return tuple(
            db.scalar(select(func.count()).select_from(model))
            for model in (ExtractionRun, ExtractionRunOrder)
        )


def test_same_second_reverse_uuid_latest_success_replay_and_review_preservation(
    client, application, fixed_runs
):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)
    first_key, second_key = str(uuid4()), str(uuid4())
    first = start(client, project, request_id=first_key).json()
    confirmed = decide(client, project, "confirm", suggestion=first["suggestions"][0]).json()
    second = start(client, project, request_id=second_key, output_language="ru").json()
    assert first["created_at"] == second["created_at"] == FIXED_SECOND
    assert first["id"] > second["id"]
    assert first["creation_order"] < second["creation_order"]
    assert history(client, project).json()["items"] == [second, first]
    assert history(client, project, status="succeeded", limit=1).json()["items"] == [second]
    assert start(client, project, request_id=first_key).json() == first
    assert start(client, project, request_id=second_key, output_language="ru").json() == second
    assert counts(application) == (2, 2)
    assert all(s["requires_confirmation"] for r in [first, second] for s in r["suggestions"])
    review_path = f"/api/me/projects/{project['id']}/skill-reviews/{confirmed['id']}"
    assert client.get(review_path).json() == confirmed


def test_processing_and_failed_latest_do_not_hide_latest_success(
    client, application, monkeypatch, fixed_runs
):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)
    successful = start(client, project).json()

    async def failure(*_args):
        raise llm.ExtractionFailure("provider_unavailable")

    monkeypatch.setattr(llm, "extract", failure)
    failed = start(client, project).json()
    assert failed["status"] == "failed"
    entered, release = Event(), Event()

    async def held(*_args):
        entered.set()
        await asyncio.to_thread(release.wait, 5)
        raise llm.ExtractionFailure("provider_unavailable")

    monkeypatch.setattr(llm, "extract", held)
    key = str(uuid4())
    with ThreadPoolExecutor(max_workers=1) as pool:
        pending = pool.submit(start, client, project, request_id=key)
        try:
            assert entered.wait(3)
            replay = start(client, project, request_id=key)
            assert replay.status_code == 202
            processing = replay.json()
            assert processing["status"] == "processing"
            assert history(client, project).json()["items"] == [processing, failed, successful]
            assert history(client, project, limit=1).json()["items"] == [processing]
            assert history(client, project, status="succeeded", limit=1).json()["items"] == [
                successful
            ]
        finally:
            release.set()
        final = pending.result(timeout=5).json()
    assert final["creation_order"] == processing["creation_order"]
    assert final["id"] == processing["id"] and final["status"] == "failed"
    assert history(client, project, status="succeeded", limit=1).json()["items"] == [successful]
    assert counts(application) == (3, 3)


def test_completion_order_does_not_redefine_creation_order(
    client, application, monkeypatch, fixed_runs
):
    project = setup_project(client)
    entered, release = Event(), Event()
    clock = [FIXED_SECOND]
    monkeypatch.setattr(extractions, "timestamp", lambda: clock[0])

    async def inference(_settings, _snapshot, language):
        if language == "en":
            entered.set()
            await asyncio.to_thread(release.wait, 5)
        return fixture_output(language), "controlled-model"

    monkeypatch.setattr(llm, "extract", inference)
    with ThreadPoolExecutor(max_workers=1) as pool:
        older_request = pool.submit(start, client, project)
        try:
            assert entered.wait(3)
            newer = start(client, project, output_language="ru").json()
            assert newer["status"] == "succeeded"
            clock[0] += 1
        finally:
            release.set()
        older = older_request.result(timeout=5).json()
    assert older["finished_at"] > newer["finished_at"]
    assert older["creation_order"] < newer["creation_order"]
    assert history(client, project).json()["items"] == [newer, older]
    assert history(client, project, status="succeeded", limit=1).json()["items"] == [newer]


@pytest.mark.parametrize("same_key", [False, True])
def test_concurrent_creation_has_one_unambiguous_order_per_run(
    client, application, fixed_runs, same_key
):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)
    barrier = Barrier(2)
    keys = [str(uuid4()), str(uuid4())]
    if same_key:
        keys[1] = keys[0]

    # Independent clients follow the existing concurrent-write test convention.
    # Enter both lifespans before any run, so startup recovery cannot interrupt it.
    with ExitStack() as stack:
        peers = [
            stack.enter_context(
                TestClient(application, headers=client.headers, cookies=client.cookies)
            )
            for _ in keys
        ]

        def submit(index):
            barrier.wait(timeout=5)
            return start(peers[index], project, request_id=keys[index])

        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(submit, range(2)))
    assert all(response.status_code in {200, 202} for response in responses), [
        (response.status_code, response.json()) for response in responses
    ]
    results = [start(client, project, request_id=key).json() for key in keys]
    expected = 1 if same_key else 2
    assert len({result["id"] for result in results}) == expected
    assert len({result["creation_order"] for result in results}) == expected
    assert all(result["status"] == "succeeded" for result in results)
    assert counts(application) == (expected, expected)
    ordered = history(client, project).json()["items"]
    assert [run["creation_order"] for run in ordered] == list(range(expected, 0, -1))


def test_stable_pagination_and_owner_project_filtering(client, application, fixed_runs):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)
    runs = [start(client, project).json() for _ in range(5)]
    other_project = client.post("/api/me/projects", json=SAMPLE).json()
    other_run = start(client, other_project).json()
    for status in [None, "succeeded"]:
        offset, actual = 0, []
        while offset is not None:
            params = {"limit": 2, "offset": offset, **({"status": status} if status else {})}
            page = history(client, project, **params).json()
            actual.extend(page["items"])
            offset = page["next_offset"]
        assert actual == list(reversed(runs))
    assert history(client, other_project).json()["items"] == [other_run]
    with TestClient(application, headers=ORIGIN) as bob:
        register(bob, "bob-ordering@example.com")
        assert history(bob, project).status_code == 404
        assert bob.get(f"/api/me/extractions/{runs[0]['id']}").status_code == 404
        bob_project = bob.post("/api/me/projects", json=SAMPLE).json()
        bob_run = start(bob, bob_project, request_id=runs[0]["request_id"]).json()
        assert bob_run["id"] != runs[0]["id"]
        assert history(bob, bob_project).json()["items"] == [bob_run]
        assert history(client, bob_project).status_code == 404


def test_order_and_run_roll_back_together(client, application, fixed_runs):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)

    def fail(_connection, _cursor, statement, _parameters, _context, _many):
        if statement.startswith("INSERT INTO extraction_run_orders"):
            raise IntegrityError("Controlled ordering insert failure", None, Exception())

    event.listen(application.state.engine, "before_cursor_execute", fail)
    key = str(uuid4())
    try:
        result = start(client, project, request_id=key)
        assert result.status_code == 503 and result.json() == {"code": "service_unavailable"}
    finally:
        event.remove(application.state.engine, "before_cursor_execute", fail)
    assert counts(application) == (0, 0)
    result = start(client, project, request_id=key).json()
    assert result["creation_order"] == 1 and result["status"] == "succeeded"
    assert counts(application) == (1, 1)


def test_database_uniqueness_and_deleted_highest_order_is_not_reused(
    client, application, fixed_runs
):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)
    original = start(client, project).json()
    with Session(application.state.engine) as db:
        db.add(ExtractionRunOrder(run_id=original["id"]))
        with pytest.raises(IntegrityError):
            db.commit()
    assert client.delete(f"/api/me/projects/{project['id']}").status_code == 204
    assert counts(application) == (0, 0)
    next_project = client.post("/api/me/projects", json=SAMPLE).json()
    newer = start(client, next_project).json()
    assert newer["creation_order"] > original["creation_order"]


def test_fresh_migration_and_upgrade_preserve_all_evidence_and_review_rows(tmp_path, fixed_runs):
    url = f"sqlite:///{(tmp_path / 'ordering-upgrade.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    command.upgrade(config, "head")
    settings = Settings(_env_file=None, database_url=url, llm_provider="fixture")
    old_app = create_app(settings)
    with TestClient(old_app, headers=ORIGIN) as old:
        project = setup_project(old)
        account = old.get("/api/auth/me").json()
        first = start(old, project).json()
        review = decide(old, project, "confirm", suggestion=first["suggestions"][0]).json()
        second = start(old, project, output_language="ru").json()
        cookies = old.cookies
        with old_app.state.engine.connect() as connection:
            assert "AUTOINCREMENT" in connection.exec_driver_sql(
                "SELECT sql FROM sqlite_master WHERE name = 'extraction_run_orders'"
            ).scalar_one()
        # Return only the additive chronology schema to the actual previous head.
        # No evidence row is rewritten to manufacture its historical order.
        command.downgrade(config, "0007_project_creation_requests")
        tables = set(inspect(old_app.state.engine).get_table_names()) - {"alembic_version"}
        with old_app.state.engine.connect() as connection:
            before = {
                table: connection.exec_driver_sql(f'SELECT * FROM "{table}" ORDER BY rowid').all()
                for table in tables
            }
    command.upgrade(config, "head")
    upgraded_app = create_app(settings)
    headers = {**ORIGIN, "X-Expected-User-ID": account["id"]}
    with TestClient(upgraded_app, headers=headers, cookies=cookies) as upgraded:
        with upgraded_app.state.engine.connect() as connection:
            for table in tables:
                assert connection.exec_driver_sql(
                    f'SELECT * FROM "{table}" ORDER BY rowid'
                ).all() == before[table]
            assert connection.exec_driver_sql("PRAGMA foreign_key_check").all() == []
            assert connection.exec_driver_sql(
                "SELECT version_num FROM alembic_version"
            ).scalar_one() == "0008_extraction_run_order"
        # Old same-second history retains its old UUID tie order, not an invented
        # claim that the migration recovered the true historical sequence.
        rows = history(upgraded, project).json()["items"]
        assert [row["id"] for row in rows] == [first["id"], second["id"]]
        assert [row["creation_order"] for row in rows] == [2, 1]
        for original, migrated in zip([first, second], rows, strict=True):
            assert {k: v for k, v in original.items() if k != "creation_order"} == {
                k: v for k, v in migrated.items() if k != "creation_order"
            }
        migrated_review = upgraded.get(
            f"/api/me/projects/{project['id']}/skill-reviews/{review['id']}"
        ).json()
        assert migrated_review == {**review, "original_run": rows[0]}
        newer = start(upgraded, project).json()
        assert newer["creation_order"] == 3
        assert history(upgraded, project).json()["items"] == [newer, *rows]
