from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client

from app.models import Project, ProjectCreationRequest

EXPECTED_USER = "X-Expected-User-ID"
PROFILE_PATH = "/api/me/profile"
PROJECT_PATH = "/api/me/projects"
PROFILE = {"display_name": "A profile", "target_roles": ["backend_intern"]}


def project_count(application):
    with Session(application.state.engine) as db:
        return tuple(
            db.scalar(select(func.count()).select_from(model))
            for model in (Project, ProjectCreationRequest)
        )


@pytest.mark.parametrize("method,path,body", [
    ("patch", PROFILE_PATH, PROFILE),
    ("post", PROJECT_PATH, {"title": "Draft", "request_id": str(uuid4())}),
])
def test_expected_user_is_required_and_matches_session(client, application, method, path, body):
    account = register(client).json()
    # The shared registration helper sets a default for older tests; exercise
    # the actual missing-header case explicitly here.
    client.headers.pop(EXPECTED_USER, None)
    profile_before = client.get(PROFILE_PATH, headers={EXPECTED_USER: account["id"]}).json()
    write = getattr(client, method)

    for headers, code, status in [
        ({}, "expected_user_required", 400),
        ({EXPECTED_USER: ""}, "expected_user_required", 400),
        ({EXPECTED_USER: "someone-else"}, "account_changed", 409),
    ]:
        response = write(path, json=body, headers=headers)
        assert response.status_code == status
        assert response.json() == {"code": code}
        assert client.get(PROFILE_PATH, headers={EXPECTED_USER: account["id"]}).json() == (
            profile_before
        )
        assert project_count(application) == (0, 0)

    response = write(path, json=body, headers={EXPECTED_USER: account["id"]})
    assert response.status_code == (200 if method == "patch" else 201)
    if method == "patch":
        assert client.get(PROFILE_PATH, headers={EXPECTED_USER: account["id"]}).json()[
            "display_name"
        ] == PROFILE["display_name"]
    else:
        assert project_count(application) == (1, 1)


@pytest.mark.parametrize("method,path,body", [
    ("patch", PROFILE_PATH, PROFILE),
    ("post", PROJECT_PATH, {"title": "Draft", "request_id": str(uuid4())}),
])
def test_expected_user_header_does_not_authenticate_anonymous_request(client, method, path, body):
    for headers in ({}, {EXPECTED_USER: "someone-else"}):
        response = getattr(client, method)(path, json=body, headers=headers)
        assert response.status_code == 401
        assert response.json() == {"code": "unauthenticated"}


def test_account_switch_after_preflight_never_saves_draft_to_new_account(client, application):
    alice = register(client).json()
    alice_id = alice["id"]
    assert client.patch(
        PROFILE_PATH, json={**PROFILE, "display_name": "Alice"},
        headers={EXPECTED_USER: alice_id},
    ).status_code == 200

    with TestClient(application, headers=ORIGIN) as alice_other_session:
        assert alice_other_session.post(
            "/api/auth/login", json={"email": alice["email"], "password": PASSWORD}
        ).status_code == 200
        alice_before = alice_other_session.get(
            PROFILE_PATH, headers={EXPECTED_USER: alice_id}
        ).json()
        # The old tab completes its preflight while Alice is still current.
        assert client.get("/api/auth/me").json()["id"] == alice_id
        # Another tab replaces the browser cookie with Bob's session.
        bob = register(client, "bob@example.com").json()
        bob_id = bob["id"]
        assert client.patch(
            PROFILE_PATH, json={**PROFILE, "display_name": "Bob"},
            headers={EXPECTED_USER: bob_id},
        ).status_code == 200
        bob_before = client.get(PROFILE_PATH).json()
        key = str(uuid4())

        for method, path, body in [
            ("patch", PROFILE_PATH, {**PROFILE, "display_name": "Alice's private draft"}),
            ("post", PROJECT_PATH, {
                "title": "Alice's private project", "request_id": key,
                "personal_contribution": "Alice's private contribution",
            }),
        ]:
            response = getattr(client, method)(path, json=body, headers={EXPECTED_USER: alice_id})
            assert response.status_code == 409
            assert response.json() == {"code": "account_changed"}
        assert alice_other_session.get(PROFILE_PATH, headers={EXPECTED_USER: alice_id}).json() == (
            alice_before
        )
        assert client.get(PROFILE_PATH).json() == bob_before
        assert alice_other_session.get(
            PROJECT_PATH, headers={EXPECTED_USER: alice_id}
        ).json()["items"] == []
        assert client.get(PROJECT_PATH).json()["items"] == []
        assert project_count(application) == (0, 0)

        # A legitimate write under Bob remains possible with Bob's own expected ID.
        created = client.post(
            PROJECT_PATH, json={"title": "Bob's project", "request_id": key},
            headers={EXPECTED_USER: bob_id},
        )
        assert created.status_code == 201
        assert client.get(PROJECT_PATH).json()["items"] == [created.json()]
        assert alice_other_session.get(
            PROJECT_PATH, headers={EXPECTED_USER: alice_id}
        ).json()["items"] == []
        assert project_count(application) == (1, 1)
