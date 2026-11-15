from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_accounts import application as application
from test_accounts import client as client
from test_accounts import register

from app.models import ExtractionRun, ExtractionRunOrder, SkillSuggestion
from app.services import llm
from app.services.extraction_fixture import SAMPLE, fixture_output

EXPECTED_USER = "X-Expected-User-ID"


def extraction_counts(application):
    with Session(application.state.engine) as db:
        return tuple(
            db.scalar(select(func.count()).select_from(model))
            for model in (ExtractionRun, ExtractionRunOrder, SkillSuggestion)
        )


def test_extraction_start_requires_matching_expected_user(client, application, monkeypatch):
    calls = []

    async def fixture_extract(*_args):
        calls.append(1)
        return fixture_output("en"), "test-fixture"

    monkeypatch.setattr(llm, "extract", fixture_extract)
    application.state.settings.llm_provider = "fixture"
    payload = {"request_id": str(uuid4()), "project_version": 1, "output_language": "en"}
    assert client.post(
        "/api/me/projects/missing/extractions", json=payload, headers={EXPECTED_USER: "claimed"}
    ).status_code == 401
    account = register(client).json()
    project = client.post("/api/me/projects", json=SAMPLE).json()
    path = f"/api/me/projects/{project['id']}/extractions"
    client.headers.pop(EXPECTED_USER)
    for headers, status, code in [
        ({}, 400, "expected_user_required"),
        ({EXPECTED_USER: ""}, 400, "expected_user_required"),
        ({EXPECTED_USER: "other"}, 409, "account_changed"),
    ]:
        response = client.post(path, json=payload, headers=headers)
        assert response.status_code == status
        assert response.json() == {"code": code}
        assert extraction_counts(application) == (0, 0, 0)
        assert calls == []
    assert client.post(
        "/api/me/projects/missing/extractions", json=payload,
        headers={EXPECTED_USER: account["id"]},
    ).status_code == 404
    assert extraction_counts(application) == (0, 0, 0)
    assert calls == []
    first = client.post(path, json=payload, headers={EXPECTED_USER: account["id"]})
    assert first.status_code == 200
    assert first.json()["status"] == "succeeded"
    repeat = client.post(path, json=payload, headers={EXPECTED_USER: account["id"]})
    assert repeat.status_code == 200
    assert repeat.json()["id"] == first.json()["id"]
    assert len(calls) == 1
    assert extraction_counts(application) == (1, 1, 1)


def test_stale_tab_cannot_start_extraction_for_new_account(client, application, monkeypatch):
    calls = []

    async def fixture_extract(*_args):
        calls.append(1)
        return fixture_output("en"), "test-fixture"

    monkeypatch.setattr(llm, "extract", fixture_extract)
    application.state.settings.llm_provider = "fixture"
    alice = register(client).json()
    alice_project = client.post("/api/me/projects", json=SAMPLE).json()
    assert client.get("/api/auth/me").json()["id"] == alice["id"]
    bob = register(client, "bob@example.com").json()
    bob_project = client.post("/api/me/projects", json=SAMPLE).json()
    payload = {"request_id": str(uuid4()), "project_version": 1, "output_language": "en"}
    path = f"/api/me/projects/{bob_project['id']}/extractions"
    response = client.post(path, json=payload, headers={EXPECTED_USER: alice["id"]})
    assert response.status_code == 409
    assert response.json() == {"code": "account_changed"}
    assert extraction_counts(application) == (0, 0, 0)
    assert calls == []
    assert client.post(
        f"/api/me/projects/{alice_project['id']}/extractions", json=payload,
        headers={EXPECTED_USER: bob["id"]},
    ).status_code == 404
    assert extraction_counts(application) == (0, 0, 0)
    assert calls == []
    assert client.post(path, json=payload, headers={EXPECTED_USER: bob["id"]}).status_code == 200
    assert len(calls) == 1
