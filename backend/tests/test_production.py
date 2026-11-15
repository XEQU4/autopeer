from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_accounts import application as application

from alembic import command
from app.catalog import seed_catalog
from app.db import make_engine
from app.main import app as development_app
from app.models import Job
from app.production import app as production_app
from app.production import mount_frontend


def test_importing_production_does_not_mount_spa_on_development_app():
    assert production_app is not development_app
    assert any(getattr(route, "name", None) == "spa" for route in production_app.routes)
    assert all(getattr(route, "name", None) != "spa" for route in development_app.routes)


def test_production_same_origin_api_spa_and_missing_assets(application, tmp_path):
    static = tmp_path / "frontend"
    static.mkdir()
    (static / "index.html").write_text("<!doctype html><title>AutoPeer</title>", encoding="utf-8")
    assets = static / "assets"
    assets.mkdir()
    (assets / "app.js").write_text("export const ready = true;", encoding="utf-8")
    mount_frontend(application, static)

    with TestClient(application) as client:
        health = client.get("/api/health")
        assert health.status_code == 200 and health.json() == {"status": "ok"}
        for path in ("/", "/app", "/app/projects/synthetic-id", "/register"):
            response = client.get(path, headers={"Accept": "text/html"})
            assert response.status_code == 200
            assert "<title>AutoPeer</title>" in response.text
        head = client.head("/app/projects/synthetic-id")
        assert head.status_code == 200 and head.content == b""
        assert client.get("/api/me/jobs").status_code == 401
        assert client.get("/assets/app.js").text == "export const ready = true;"
        for path in ("/api", "/api/no-such-route", "/assets/missing.js", "/assets/missing"):
            response = client.get(path)
            assert response.status_code == 404, path
            assert "<title>AutoPeer</title>" not in response.text


def test_migrate_then_seed_twice_keeps_existing_catalog_state(tmp_path):
    database_url = f"sqlite:///{(tmp_path / 'northflank.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = database_url
    command.upgrade(config, "head")
    engine = make_engine(database_url)
    try:
        with Session(engine) as db:
            assert seed_catalog(db) == 50
            existing = db.get(Job, "demo-python-backend")
            existing.status = "stale"
            db.commit()
        command.upgrade(config, "head")
        with Session(engine) as db:
            assert seed_catalog(db) == 0
            assert db.scalar(select(func.count()).select_from(Job)) == 50
            assert db.get(Job, "demo-python-backend").status == "stale"
    finally:
        engine.dispose()
