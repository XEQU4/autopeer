from fastapi.testclient import TestClient
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client

PROJECTS = "/api/me/projects"
EXPECTED_USER = "X-Expected-User-ID"


def test_project_list_requires_expected_user_and_authenticated_session(client):
    assert client.get(PROJECTS, headers={EXPECTED_USER: "claimed"}).status_code == 401
    account = register(client).json()
    client.headers.pop(EXPECTED_USER)
    for headers, status, code in [
        ({}, 400, "expected_user_required"),
        ({EXPECTED_USER: ""}, 400, "expected_user_required"),
        ({EXPECTED_USER: "other"}, 409, "account_changed"),
    ]:
        response = client.get(PROJECTS, headers=headers)
        assert response.status_code == status
        assert response.json() == {"code": code}
    assert client.get(PROJECTS, headers={EXPECTED_USER: account["id"]}).json()["items"] == []


def test_stale_tab_cannot_read_other_accounts_project_list(client, application):
    alice = register(client).json()
    with TestClient(application, headers=ORIGIN) as alice_other:
        assert alice_other.post(
            "/api/auth/login", json={"email": alice["email"], "password": PASSWORD}
        ).status_code == 200
        assert client.get("/api/auth/me").json()["id"] == alice["id"]
        bob = register(client, "bob@example.com").json()
        project = client.post(PROJECTS, json={
            "title": "Bob's private project", "personal_contribution": "Bob's private work"
        }).json()
        assert client.get(PROJECTS).json()["items"] == [project]
        response = client.get(PROJECTS, headers={EXPECTED_USER: alice["id"]})
        assert response.status_code == 409
        assert response.json() == {"code": "account_changed"}
        for private in (project["id"], project["title"], project["personal_contribution"]):
            assert private not in response.text
        assert alice_other.get(PROJECTS, headers={EXPECTED_USER: alice["id"]}).json()["items"] == []
        assert client.get(PROJECTS, headers={EXPECTED_USER: bob["id"]}).json()["items"] == [project]
