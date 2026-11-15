from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client
from test_extractions import start

from app.models import ExtractionRun, timestamp
from app.services.extraction_fixture import SAMPLE

EXPECTED_USER = "X-Expected-User-ID"


def test_extraction_reads_require_expected_user_and_authentication(client, application):
    paths = ["/api/me/projects/missing/extractions", "/api/me/extractions/missing"]
    for path in paths:
        response = client.get(path, headers={EXPECTED_USER: "claimed"})
        assert response.status_code == 401
        assert response.json() == {"code": "unauthenticated"}
    application.state.settings.llm_provider = "fixture"
    account = register(client).json()
    project = client.post("/api/me/projects", json=SAMPLE).json()
    run = start(client, project).json()
    assert run["status"] == "succeeded"
    paths = [f"/api/me/projects/{project['id']}/extractions", f"/api/me/extractions/{run['id']}"]
    client.headers.pop(EXPECTED_USER)
    for path in paths:
        for headers, status, code in [
            ({}, 400, "expected_user_required"),
            ({EXPECTED_USER: ""}, 400, "expected_user_required"),
            ({EXPECTED_USER: "other"}, 409, "account_changed"),
        ]:
            response = client.get(path, headers=headers)
            assert response.status_code == status
            assert response.json() == {"code": code}
        assert client.get(path, headers={EXPECTED_USER: account["id"]}).status_code == 200


def test_stale_tab_cannot_read_new_accounts_extraction(client, application):
    application.state.settings.llm_provider = "fixture"
    alice = register(client).json()
    with TestClient(application, headers=ORIGIN) as alice_other:
        assert alice_other.post(
            "/api/auth/login", json={"email": alice["email"], "password": PASSWORD}
        ).status_code == 200
        assert client.get("/api/auth/me").json()["id"] == alice["id"]
        bob = register(client, "bob@example.com").json()
        project = client.post("/api/me/projects", json=SAMPLE).json()
        run = start(client, project).json()
        assert run["status"] == "succeeded"
        assert run["input_snapshot"]["personal_contribution"] == SAMPLE["personal_contribution"]
        paths = [
            f"/api/me/projects/{project['id']}/extractions",
            f"/api/me/extractions/{run['id']}",
        ]
        alice_headers = {EXPECTED_USER: alice["id"]}
        for path in paths:
            assert client.get(path, headers={EXPECTED_USER: bob["id"]}).status_code == 200
            response = client.get(path, headers=alice_headers)
            assert response.status_code == 409
            assert response.json() == {"code": "account_changed"}
            assert run["input_snapshot"]["personal_contribution"] not in response.text
            assert alice_other.get(path, headers=alice_headers).status_code == 404
        # A mismatched read must not even expire Bob's stale processing run.
        with Session(application.state.engine) as db:
            processing = db.get(ExtractionRun, run["id"])
            processing.status = "processing"
            processing.deadline_at = timestamp() - 1
            db.commit()
        for path in paths:
            assert client.get(path, headers=alice_headers).status_code == 409
            with Session(application.state.engine) as db:
                assert db.get(ExtractionRun, run["id"]).status == "processing"
