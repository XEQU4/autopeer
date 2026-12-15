import asyncio
import subprocess
import sys
import textwrap
from threading import Event
from uuid import uuid4

import httpx2
import pytest
from sqlalchemy import event
from sqlalchemy.orm import Session
from test_accounts import application as application
from test_accounts import client as client
from test_extractions import setup_project

from app.models import ExtractionRun, SkillSuggestion
from app.routes import extractions
from app.services import llm


def test_extraction_waits_for_reader_without_blocking_event_loop(client, application):
    """A reader released by another async task must not deadlock the writer."""
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)
    engine = application.state.engine
    reader = engine.connect()
    reader.exec_driver_sql("SELECT id FROM projects").all()

    # Shorten SQLite's busy timeout only for connections in this isolated test.
    def short_timeout(connection, _record, _proxy):
        connection.execute("PRAGMA busy_timeout = 1000")

    async def exercise():
        loop = asyncio.get_running_loop()
        commit_started = asyncio.Event()

        def signal_commit(_connection):
            loop.call_soon_threadsafe(commit_started.set)

        event.listen(engine, "checkout", short_timeout)
        event.listen(engine, "commit", signal_commit)
        try:
            async def release_reader():
                await asyncio.wait_for(commit_started.wait(), timeout=5)
                await asyncio.sleep(0.05)
                reader.rollback()

            async with httpx2.AsyncClient(
                transport=httpx2.ASGITransport(app=application),
                base_url="http://testserver",
                headers={
                    "Origin": "http://localhost:5173",
                    "X-Expected-User-ID": client.headers["X-Expected-User-ID"],
                },
                cookies=client.cookies,
            ) as peer:
                response, _ = await asyncio.gather(
                    peer.post(
                        f"/api/me/projects/{project['id']}/extractions",
                        json={
                            "request_id": str(uuid4()),
                            "project_version": project["version"],
                            "output_language": "en",
                        },
                    ),
                    release_reader(),
                )
            assert response.status_code == 200, response.text
            assert response.json()["status"] == "succeeded"
            assert response.json()["provider"] == "fixture"
        finally:
            event.remove(engine, "commit", signal_commit)
            event.remove(engine, "checkout", short_timeout)
            reader.close()

    asyncio.run(exercise())
    history = client.get(f"/api/me/projects/{project['id']}/extractions").json()
    assert len(history["items"]) == 1
    assert history["items"][0]["status"] == "succeeded"


@pytest.mark.parametrize("same_key", [False, True])
def test_concurrent_posts_on_one_event_loop(client, application, monkeypatch, same_key):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)
    keys = [str(uuid4()), str(uuid4())]
    if same_key:
        keys[1] = keys[0]
    original_extract = llm.extract
    calls = []

    async def count_extract(*args):
        calls.append(1)
        return await original_extract(*args)

    monkeypatch.setattr(llm, "extract", count_extract)

    async def exercise():
        async with (
            httpx2.AsyncClient(
                transport=httpx2.ASGITransport(app=application), base_url="http://testserver",
                headers={
                    "Origin": "http://localhost:5173",
                    "X-Expected-User-ID": client.headers["X-Expected-User-ID"],
                }, cookies=client.cookies,
            ) as first,
            httpx2.AsyncClient(
                transport=httpx2.ASGITransport(app=application), base_url="http://testserver",
                headers={
                    "Origin": "http://localhost:5173",
                    "X-Expected-User-ID": client.headers["X-Expected-User-ID"],
                }, cookies=client.cookies,
            ) as second,
        ):
            async def submit(peer, key):
                return await peer.post(
                    f"/api/me/projects/{project['id']}/extractions",
                    json={"request_id": key, "project_version": project["version"],
                          "output_language": "en"},
                )

            return await asyncio.gather(submit(first, keys[0]), submit(second, keys[1]))

    responses = asyncio.run(exercise())
    assert all(response.status_code in (200, 202) for response in responses), [
        (response.status_code, response.text) for response in responses
    ]
    expected = 1 if same_key else 2
    assert len({response.json()["id"] for response in responses}) == expected
    assert len(calls) == expected
    history = client.get(f"/api/me/projects/{project['id']}/extractions").json()["items"]
    assert len(history) == expected
    assert all(run["status"] == "succeeded" for run in history)
    assert len({run["creation_order"] for run in history}) == expected
    assert {run["request_id"] for run in history} == set(keys)


@pytest.mark.parametrize("phase", ["prepare", "finish"])
def test_cancellation_waits_for_database_worker(client, application, monkeypatch, phase):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)
    entered, release, worker_done, closed_early = Event(), Event(), Event(), Event()
    captured = {}
    worker_name = f"{phase}_extraction"
    original_worker = getattr(extractions, worker_name)
    original_close = Session.close

    def held_worker(*args):
        captured["session"] = args[3] if phase == "prepare" else args[0]
        entered.set()
        if not release.wait(5):
            raise TimeoutError("test did not release the worker")
        try:
            return original_worker(*args)
        finally:
            worker_done.set()

    def tracked_close(session):
        if session is captured.get("session") and not worker_done.is_set():
            closed_early.set()
        return original_close(session)

    monkeypatch.setattr(extractions, worker_name, held_worker)
    monkeypatch.setattr(Session, "close", tracked_close)

    async def exercise():
        async with httpx2.AsyncClient(
            transport=httpx2.ASGITransport(app=application),
            base_url="http://testserver",
            headers={
                "Origin": "http://localhost:5173",
                "X-Expected-User-ID": client.headers["X-Expected-User-ID"],
            },
            cookies=client.cookies,
        ) as peer:
            task = asyncio.create_task(peer.post(
                f"/api/me/projects/{project['id']}/extractions",
                json={"request_id": str(uuid4()), "project_version": project["version"],
                      "output_language": "en"},
            ))
            try:
                assert await asyncio.to_thread(entered.wait, 5), "worker never started"
                task.cancel()
                await asyncio.sleep(0.05)
                completed_early = task.done()
                task.cancel()
                await asyncio.sleep(0.05)
                completed_early = completed_early or task.done()
            finally:
                release.set()
            with pytest.raises(asyncio.CancelledError):
                await task
            assert not completed_early, "request ended while its database worker was still running"
            assert worker_done.is_set()
            assert not closed_early.is_set(), "session was closed while the worker was using it"

    asyncio.run(exercise())
    with Session(application.state.engine) as db:
        runs = db.query(ExtractionRun).filter_by(project_id=project["id"]).all()
        assert len(runs) == 1
        assert runs[0].status == ("failed" if phase == "prepare" else "succeeded")
        assert runs[0].error_code == ("extraction_interrupted" if phase == "prepare" else None)
        suggestions = db.query(SkillSuggestion).filter_by(run_id=runs[0].id).all()
        assert len(suggestions) == (0 if phase == "prepare" else 1)


def test_cancel_during_inference_records_interruption(client, application, monkeypatch):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)

    async def exercise():
        started = asyncio.Event()

        async def held_inference(*_args):
            started.set()
            await asyncio.Event().wait()

        monkeypatch.setattr(llm, "extract", held_inference)
        async with httpx2.AsyncClient(
            transport=httpx2.ASGITransport(app=application), base_url="http://testserver",
            headers={
                "Origin": "http://localhost:5173",
                "X-Expected-User-ID": client.headers["X-Expected-User-ID"],
            }, cookies=client.cookies,
        ) as peer:
            task = asyncio.create_task(peer.post(
                f"/api/me/projects/{project['id']}/extractions",
                json={"request_id": str(uuid4()), "project_version": project["version"],
                      "output_language": "en"},
            ))
            await asyncio.wait_for(started.wait(), timeout=5)
            task.cancel()
            with pytest.raises(asyncio.CancelledError):
                await task

    asyncio.run(exercise())
    with Session(application.state.engine) as db:
        runs = db.query(ExtractionRun).filter_by(project_id=project["id"]).all()
        assert len(runs) == 1
        assert (runs[0].status, runs[0].error_code) == ("failed", "extraction_interrupted")
        assert db.query(SkillSuggestion).filter_by(run_id=runs[0].id).count() == 0


def test_database_phase_cancel_scope_does_not_starve_event_loop():
    # Run this cancellation test in a subprocess so a busy cancellation loop
    # cannot hang the entire test suite. No application database is involved.
    program = textwrap.dedent("""
        import asyncio
        from threading import Event, Timer
        import anyio
        from app.routes.extractions import database_phase

        started, release, finished, cleaned = Event(), Event(), Event(), Event()
        shield_calls = []
        original_shield = asyncio.shield
        def counted_shield(*args, **kwargs):
            shield_calls.append(1)
            return original_shield(*args, **kwargs)
        asyncio.shield = counted_shield
        def worker():
            started.set()
            if not release.wait(3):
                raise TimeoutError('worker was not released')
            finished.set()
            return 'prepared'
        def cleanup(value):
            assert value == 'prepared'
            cleaned.set()

        async def main():
            ticks = []
            async def heartbeat():
                while True:
                    ticks.append(1)
                    await asyncio.sleep(.01)
            beat = asyncio.create_task(heartbeat())
            try:
                async def request():
                    await database_phase(worker, on_cancel=cleanup)
                async with anyio.create_task_group() as group:
                    group.start_soon(request)
                    assert await asyncio.to_thread(started.wait, 3)
                    Timer(.2, release.set).start()
                    group.cancel_scope.cancel()
                assert finished.is_set() and cleaned.is_set()
                assert len(ticks) >= 3, 'event loop did not make progress'
                assert len(shield_calls) < 100, f'cancellation spin: {len(shield_calls)} awaits'
            finally:
                release.set()
                beat.cancel()
                try:
                    await beat
                except asyncio.CancelledError:
                    pass
        asyncio.run(main())
    """)
    completed = subprocess.run(
        [sys.executable, "-c", program], capture_output=True, text=True, timeout=8, check=False
    )
    assert completed.returncode == 0, completed.stdout + completed.stderr
