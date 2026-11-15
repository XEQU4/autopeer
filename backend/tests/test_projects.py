from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, local

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import inspect, update
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client

from alembic import command
from app.core.config import Settings
from app.main import create_app
from app.models import Project
from app.services.auth import COOKIE


def create(client, **values):
    return client.post("/api/me/projects", json={"title": "A private draft", **values})


def test_title_only_and_separate_authored_fields(client, application):
    register(client)
    response = create(client)
    assert response.status_code == 201
    project = response.json()
    assert project["version"] == 1 and project["state"] == "draft"
    assert project["summary"] == project["personal_contribution"] == ""
    assert project["kind"] is project["start_month"] is project["end_month"] is None
    assert project["ongoing"] is False and "owner_user_id" not in project
    values = {
        "title": "  My original title  ",
        "summary": "Our team built a tool.\n\nFor logs.",
        "personal_contribution": "I wrote Python.\nMy teammate configured Docker.",
        "personal_role": "Python developer",
        "kind": "team",
    }
    saved = create(client, **values).json()
    read = client.get(f"/api/me/projects/{saved['id']}").json()
    for key, value in values.items():
        assert read[key] == value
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
        "alembic_version",
        "projects",
        "project_creation_requests",
    }


@pytest.mark.parametrize(
    "values,field",
    [
        ({"title": " \n "}, "title"),
        ({"title": "x" * 161}, "title"),
        ({"summary": "x" * 10001}, "summary"),
        ({"personal_role": "x" * 201}, "personal_role"),
        ({"personal_contribution": "x" * 10001}, "personal_contribution"),
        ({"kind": "invented"}, "kind"),
        ({"start_month": "2026-13"}, "start_month"),
        ({"end_month": "0000-01"}, "end_month"),
        ({"start_month": "2026-1"}, "start_month"),
        ({"start_month": "2026-01\n"}, "start_month"),
        ({"start_month": "2026-10", "end_month": "2026-09"}, "end_month"),
        ({"ongoing": True, "end_month": "2026-10"}, "end_month"),
        ({"owner_user_id": "another-user"}, "owner_user_id"),
        ({"state": "published"}, "state"),
        ({"version": 9}, "version"),
        ({"created_at": 0}, "created_at"),
        ({"id": "chosen"}, "id"),
    ],
)
def test_validation_and_server_managed_fields(client, values, field):
    register(client)
    result = create(client, **values)
    assert result.status_code == 422
    assert field in result.json()["fields"]
    assert client.get("/api/me/projects").json()["items"] == []


def test_ac03_owner_scope_read_update_delete_and_list(client, application):
    register(client)
    project = create(client, summary="Alice's private content").json()
    with TestClient(application, headers=ORIGIN) as bob:
        register(bob, "bob@example.com")
        assert bob.get("/api/me/projects").json()["items"] == []
        for project_id in [project["id"], "unknown-id"]:
            path = f"/api/me/projects/{project_id}"
            for response in [
                bob.get(path),
                bob.patch(path, json={"version": 1, "title": "Stolen"}),
                bob.delete(path),
            ]:
                assert response.status_code == 404
                assert response.json() == {"code": "project_not_found"}
        assert (
            client.get(f"/api/me/projects/{project['id']}").json()["summary"]
            == "Alice's private content"
        )
    assert client.delete(f"/api/me/projects/{project['id']}").status_code == 204
    assert client.get(f"/api/me/projects/{project['id']}").status_code == 404
    assert client.get("/api/me/projects").json()["items"] == []


def test_patch_version_required_preserves_fields_and_rejects_stale(client):
    register(client)
    project = create(client, summary="Original summary", end_month="2026-10").json()
    path = f"/api/me/projects/{project['id']}"
    assert client.patch(path, json={"title": "No version"}).status_code == 422
    for invalid in [0, True, "1"]:
        assert client.patch(path, json={"version": invalid}).status_code == 422
    assert client.patch(path, json={"version": 1, "owner_user_id": "other"}).status_code == 422
    assert client.patch(path, json={"version": 1, "summary": None}).status_code == 422
    assert client.patch(path, json={"version": 1, "ongoing": True}).status_code == 422
    result = client.patch(
        path, json={"version": 1, "title": "Updated", "ongoing": True, "end_month": None}
    )
    assert result.status_code == 200
    saved = result.json()
    assert saved["version"] == 2 and saved["summary"] == "Original summary"
    assert saved["ongoing"] and saved["end_month"] is None
    assert saved["created_at"] == project["created_at"]
    stale = client.patch(path, json={"version": 1, "summary": "Stale replacement"})
    assert stale.status_code == 409 and stale.json()["code"] == "project_conflict"
    assert client.get(path).json() == saved


def test_simultaneous_updates_have_one_winner(client, application, monkeypatch):
    from app.routes import projects

    register(client)
    project = create(client).json()
    token = client.cookies.get(COOKIE)
    barrier, seen = Barrier(2), local()
    original = projects.owned_project

    def synchronize(*args):
        found = original(*args)
        if not getattr(seen, "passed", False):
            seen.passed = True
            barrier.wait(timeout=10)
        return found

    monkeypatch.setattr(projects, "owned_project", synchronize)

    def save(title):
        with TestClient(
            application, headers={**client.headers, "Cookie": f"{COOKIE}={token}"}
        ) as editor:
            return editor.patch(
                f"/api/me/projects/{project['id']}", json={"version": 1, "title": title}
            )

    with ThreadPoolExecutor(max_workers=2) as executor:
        responses = list(executor.map(save, ["First editor", "Second editor"]))
    assert sorted(response.status_code for response in responses) == [200, 409]
    with Session(application.state.engine) as db:
        saved = db.get(Project, project["id"])
        assert saved.version == 2
        assert saved.title == next(r.json()["title"] for r in responses if r.status_code == 200)


def test_bounded_pagination_and_stable_order(client, application):
    register(client)
    projects = [create(client, title=str(index)).json() for index in range(3)]
    with Session(application.state.engine) as db:
        db.execute(update(Project).values(updated_at=100))
        db.commit()
    first = client.get("/api/me/projects?limit=2").json()
    second = client.get(f"/api/me/projects?limit=2&offset={first['next_offset']}").json()
    assert [p["id"] for p in first["items"] + second["items"]] == sorted(
        [p["id"] for p in projects], reverse=True
    )
    assert second["next_offset"] is None
    for query in ["limit=0", "limit=51", "offset=-1", "offset=1000001"]:
        assert client.get(f"/api/me/projects?{query}").status_code == 422


def test_unauthenticated_and_origin_json_protection(client):
    for method, path, body in [
        ("get", "", None),
        ("post", "", {"title": "Draft"}),
        ("get", "/unknown", None),
        ("patch", "/unknown", {"version": 1}),
        ("delete", "/unknown", None),
    ]:
        kwargs = {"json": body} if body else {}
        assert getattr(client, method)(f"/api/me/projects{path}", **kwargs).status_code == 401
    register(client)
    assert client.post("/api/me/projects", content="title=No JSON").status_code == 415
    assert (
        client.post(
            "/api/me/projects", headers={"Origin": "https://evil.example"}, json={"title": "No"}
        ).status_code
        == 403
    )


def test_upgrade_existing_accounts_and_restart_persistence(tmp_path):
    url = f"sqlite:///{(tmp_path / 'upgrade.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    command.upgrade(config, "0001_accounts")
    settings = Settings(_env_file=None, database_url=url)
    old_app = create_app(settings)
    with TestClient(old_app, headers=ORIGIN) as client:
        account = register(client).json()
        token = client.cookies.get(COOKIE)
        command.upgrade(config, "head")
        assert client.get("/api/auth/me").json() == account
        project = create(client, personal_contribution="Authored\n\nparagraphs").json()
    with TestClient(
        create_app(settings), headers={**ORIGIN, "Cookie": f"{COOKIE}={token}"}
    ) as restarted:
        assert restarted.get("/api/auth/me").json() == account
        assert restarted.get(
            f"/api/me/projects/{project['id']}", headers={"X-Expected-User-ID": account["id"]}
        ).json() == project
        assert restarted.post(
            "/api/auth/logout", headers={"X-Expected-User-ID": account["id"]}
        ).status_code == 204
        restarted.cookies.clear()
        restarted.headers.pop("Cookie", None)
        assert (
            restarted.post(
                "/api/auth/login", json={"email": "alice@example.com", "password": PASSWORD}
            ).status_code
            == 200
        )
        assert restarted.get(
            "/api/me/projects", headers={"X-Expected-User-ID": account["id"]}
        ).json()["items"] == [project]
