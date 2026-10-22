"""Isolated Phase 11D browser server; never connects to the normal demo database.

Run from the repository root after building frontend/dist:
  backend/.venv/Scripts/python.exe scripts/check_extraction_ordering_server.py

Each process creates a fresh ignored tmp database, uses the explicitly disclosed
named fixture, and serves the actual frontend build on loopback port 5184. The
first four extraction creations receive reverse-lexical UUIDs and one timestamp.
Provider responses are success, success, controlled failure, then held success.
The browser regression releases the fourth response through a test-only route.
No historical evidence, application code, .env, or normal service is modified.
"""

import argparse
import asyncio
import os
import sys
import threading
import time
import uuid
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

import uvicorn  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi import HTTPException, Request  # noqa: E402
from sqlalchemy import event  # noqa: E402
from starlette.exceptions import HTTPException as StarletteHTTPException  # noqa: E402
from starlette.staticfiles import StaticFiles  # noqa: E402

from alembic import command  # noqa: E402
from app.core.config import Settings  # noqa: E402
from app.models import ExtractionRun  # noqa: E402
from app.services import llm  # noqa: E402


class FrontendFiles(StaticFiles):
    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as error:
            if error.status_code != 404 or path.startswith("api/"):
                raise
            return await super().get_response("index.html", scope)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=5184)
    args = parser.parse_args()
    if not (ROOT / "frontend/dist/index.html").is_file():
        raise SystemExit("Build frontend/dist before starting this isolated server.")

    scratch = ROOT / "tmp"
    scratch.mkdir(exist_ok=True)
    database = scratch / f"phase11d-browser-{uuid.uuid4()}.db"
    database_url = "sqlite:///" + database.as_posix()
    migration = Config(str(ROOT / "backend/alembic.ini"))
    migration.set_main_option("script_location", str(ROOT / "backend/alembic"))
    migration.attributes["database_url"] = database_url
    command.upgrade(migration, "head")

    origin = f"http://127.0.0.1:{args.port}"
    settings = Settings(
        _env_file=None,
        database_url=database_url,
        llm_provider="fixture",
        allow_remote_llm=False,
        trusted_origins=[origin],
        llm_timeout_seconds=300,
        session_cookie_secure=False,
    )
    # main.py constructs an unused module-level app during import. Keep even its
    # database-parent setup inside this isolated directory; restore the process
    # environment immediately afterwards. The served app uses explicit settings.
    with patch.dict(os.environ, {"DATABASE_URL": database_url, "LLM_PROVIDER": "fixture"}):
        from app.main import create_app

    application = create_app(settings)
    fixed_second = int(time.time())
    controlled_ids = [
        "ffffffff-ffff-4fff-8fff-fffffffffff1",
        "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2",
        "dddddddd-dddd-4ddd-8ddd-ddddddddddd3",
        "cccccccc-cccc-4ccc-8ccc-ccccccccccc4",
    ]
    creation_count = 0
    provider_count = 0
    allocation_lock = threading.Lock()
    release = asyncio.Event()
    original_extract = llm.extract

    @event.listens_for(ExtractionRun, "before_insert")
    def control_creation(_mapper, _connection, target):
        nonlocal creation_count
        with allocation_lock:
            if creation_count >= len(controlled_ids):
                raise RuntimeError("Restart the isolated server for a new verification run.")
            target.id = controlled_ids[creation_count]
            target.created_at = fixed_second
            creation_count += 1

    async def controlled_extract(provider_settings, snapshot, language):
        nonlocal provider_count
        provider_count += 1
        current = provider_count
        # The real fixture adapter still checks the named sample input. This
        # wrapper changes only timing and the deliberate third-call failure.
        output = await original_extract(provider_settings, snapshot, language)
        if current == 3:
            raise llm.ExtractionFailure("invalid_output")
        if current == 4:
            await release.wait()
        return output

    llm.extract = controlled_extract

    @application.get("/__phase11d/state")
    async def state():
        return {
            "isolated_phase11d_fixture": True,
            "database": database.name,
            "timestamp": fixed_second,
            "controlled_ids": controlled_ids,
            "creation_count": creation_count,
            "provider_count": provider_count,
            "live_model_calls": 0,
        }

    @application.post("/__phase11d/release")
    async def release_provider(request: Request):
        if request.headers.get("origin") != origin:
            raise HTTPException(403)
        release.set()
        return {"released": True}

    application.mount("/", FrontendFiles(directory=ROOT / "frontend/dist", html=True))
    print(f"Isolated fixture verification: {origin}; database: {database.name}", flush=True)
    uvicorn.run(application, host="127.0.0.1", port=args.port, access_log=False)


if __name__ == "__main__":
    main()
