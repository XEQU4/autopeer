from fastapi.testclient import TestClient
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client

PROJECTS = "/api/me/projects"
EXPECTED_USER = "X-Expected-User-ID"


def test_project_detail_requires_matching_expected_user_and_session(client):
    assert client.get(f"{PROJECTS}/unknown", headers={EXPECTED_USER: "claimed"}).status_code == 401
    account = register(client).json()
    project = client.post(PROJECTS, json={"title": "Private draft"}).json()
    path = f"{PROJECTS}/{project['id']}"
    client.headers.pop(EXPECTED_USER)
    for headers, status, code in [
        ({}, 400, "expected_user_required"),
        ({EXPECTED_USER: ""}, 400, "expected_user_required"),
        ({EXPECTED_USER: "someone-else"}, 409, "account_changed"),
    ]:
        response = client.get(path, headers=headers)
        assert response.status_code == status
        assert response.json() == {"code": code}
    assert client.get(path, headers={EXPECTED_USER: account["id"]}).json() == project
    assert client.get(
        f"{PROJECTS}/unknown", headers={EXPECTED_USER: account["id"]}
    ).status_code == 404


def test_stale_tab_cannot_read_new_accounts_project(client, application):
    alice = register(client).json()
    alice_project = client.post(PROJECTS, json={"title": "Alice private draft"}).json()
    with TestClient(application, headers=ORIGIN) as alice_other:
        assert alice_other.post(
            "/api/auth/login", json={"email": alice["email"], "password": PASSWORD}
        ).status_code == 200
        assert client.get("/api/auth/me").json()["id"] == alice["id"]
        bob = register(client, "bob@example.com").json()
        bob_project = client.post(PROJECTS, json={
            "title": "Bob private draft", "personal_contribution": "Bob private work"
        }).json()
        path = f"{PROJECTS}/{bob_project['id']}"
        assert client.get(path, headers={EXPECTED_USER: bob["id"]}).json() == bob_project
        response = client.get(path, headers={EXPECTED_USER: alice["id"]})
        assert response.status_code == 409
        assert response.json() == {"code": "account_changed"}
        for private in (
            bob_project["id"], bob_project["title"], bob_project["personal_contribution"]
        ):
            assert private not in response.text
        assert client.get(f"{PROJECTS}/{alice_project['id']}").status_code == 404
        assert alice_other.get(path, headers={EXPECTED_USER: alice["id"]}).status_code == 404
        assert alice_other.get(
            f"{PROJECTS}/{alice_project['id']}", headers={EXPECTED_USER: alice["id"]}
        ).json() == alice_project
