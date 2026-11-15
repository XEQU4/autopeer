from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client
from test_extractions import start
from test_skill_reviews import manual

from app.models import (
    ExtractionRun,
    Project,
    ProjectCreationRequest,
    SkillIdentity,
    SkillReview,
    SkillReviewRequest,
)
from app.services.extraction_fixture import SAMPLE

EXPECTED_USER = "X-Expected-User-ID"
PROJECTS = "/api/me/projects"


def write(client, method, path, headers=None):
    if method == "patch":
        return client.patch(path, headers=headers, json={"version": 1, "title": "Changed"})
    return client.delete(path, headers=headers)


def counts(application):
    models = (
        Project,
        ProjectCreationRequest,
        ExtractionRun,
        SkillReview,
        SkillIdentity,
        SkillReviewRequest,
    )
    with Session(application.state.engine) as db:
        return tuple(db.scalar(select(func.count()).select_from(model)) for model in models)


@pytest.mark.parametrize("method", ["patch", "delete"])
def test_project_write_requires_matching_expected_user(client, application, method):
    response = write(client, method, f"{PROJECTS}/missing", {EXPECTED_USER: "claimed"})
    assert response.status_code == 401
    account = register(client).json()
    project = client.post(PROJECTS, json={"title": "Private original"}).json()
    path = f"{PROJECTS}/{project['id']}"
    client.headers.pop(EXPECTED_USER)
    before = counts(application)
    for headers, status, code in [
        ({}, 400, "expected_user_required"),
        ({EXPECTED_USER: ""}, 400, "expected_user_required"),
        ({EXPECTED_USER: "someone-else"}, 409, "account_changed"),
    ]:
        response = write(client, method, path, headers)
        assert response.status_code == status
        assert response.json() == {"code": code}
        assert client.get(path, headers={EXPECTED_USER: account["id"]}).json() == project
        assert counts(application) == before
    response = write(client, method, path, {EXPECTED_USER: account["id"]})
    assert response.status_code == (200 if method == "patch" else 204)
    if method == "patch":
        assert response.json()["version"] == 2
        assert response.json()["title"] == "Changed"
    else:
        assert client.get(path, headers={EXPECTED_USER: account["id"]}).status_code == 404


@pytest.mark.parametrize("method", ["patch", "delete"])
def test_stale_tab_cannot_change_new_accounts_project(client, application, method):
    application.state.settings.llm_provider = "fixture"
    alice = register(client).json()
    alice_project = client.post(PROJECTS, json={"title": "Alice original"}).json()
    with TestClient(application, headers=ORIGIN) as alice_other:
        assert alice_other.post(
            "/api/auth/login", json={"email": alice["email"], "password": PASSWORD}
        ).status_code == 200
        assert client.get("/api/auth/me").json()["id"] == alice["id"]
        bob = register(client, "bob@example.com").json()
        bob_project = client.post(PROJECTS, json={**SAMPLE, "request_id": str(uuid4())}).json()
        run = start(client, bob_project)
        assert run.status_code == 200
        assert manual(client, bob_project, "SQL").status_code == 200
        before = counts(application)
        path = f"{PROJECTS}/{bob_project['id']}"
        response = write(client, method, path, {EXPECTED_USER: alice["id"]})
        assert response.status_code == 409
        assert response.json() == {"code": "account_changed"}
        assert client.get(path, headers={EXPECTED_USER: bob["id"]}).json() == bob_project
        assert alice_other.get(
            f"{PROJECTS}/{alice_project['id']}", headers={EXPECTED_USER: alice["id"]}
        ).json() == alice_project
        assert counts(application) == before
        # The verified session, never the supplied ID, selects ownership.
        assert write(alice_other, method, path, {EXPECTED_USER: alice["id"]}).status_code == 404
        assert write(
            client, method, f"{PROJECTS}/{alice_project['id']}", {EXPECTED_USER: bob["id"]}
        ).status_code == 404
        assert counts(application) == before
