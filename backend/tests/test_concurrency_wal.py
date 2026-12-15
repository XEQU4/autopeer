"""Regression for the Phase 11D observation: simultaneous requests through one client.

In rollback-journal mode, reads after commit raced writers and failed with
"database is locked" (surfacing as 500/503). WAL lets readers proceed during writes.
"""

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

from alembic.config import Config
from fastapi.testclient import TestClient

from alembic import command
from app.core.config import Settings
from app.main import create_app


def test_simultaneous_reads_and_writes_succeed(tmp_path):
    url = f"sqlite:///{(tmp_path / 'concurrency.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    command.upgrade(config, "head")
    app = create_app(Settings(_env_file=None, database_url=url, llm_provider="fixture"))
    try:
        with TestClient(app, headers={"Origin": "http://localhost:5173"}) as client:
            user = client.post(
                "/api/auth/register",
                json={"email": "a@example.com", "password": "a-strong-password"},
            ).json()
            client.headers["X-Expected-User-ID"] = user["id"]

            def operation(index):
                if index % 2:
                    return client.get("/api/me/projects").status_code
                return client.post(
                    "/api/me/projects", json={"title": f"p{index}", "request_id": str(uuid4())}
                ).status_code

            with ThreadPoolExecutor(16) as pool:
                codes = Counter(pool.map(operation, range(120)))
            assert codes == {201: 60, 200: 60}
    finally:
        app.state.engine.dispose()
