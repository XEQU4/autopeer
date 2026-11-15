from fastapi.testclient import TestClient
from test_accounts import ORIGIN, PASSWORD, register, save_profile
from test_accounts import application as application
from test_accounts import client as client

PATH = "/api/me/profile"
EXPECTED_USER = "X-Expected-User-ID"


def test_profile_read_requires_matching_expected_user(client):
    assert client.get(PATH, headers={EXPECTED_USER: "someone"}).status_code == 401
    account = register(client).json()
    client.headers.pop(EXPECTED_USER)
    for headers, code, status in [
        ({}, "expected_user_required", 400),
        ({EXPECTED_USER: ""}, "expected_user_required", 400),
        ({EXPECTED_USER: "someone-else"}, "account_changed", 409),
    ]:
        response = client.get(PATH, headers=headers)
        assert response.status_code == status
        assert response.json() == {"code": code}
    assert client.get(PATH, headers={EXPECTED_USER: account["id"]}).status_code == 200


def test_stale_tab_cannot_read_new_accounts_profile(client, application):
    alice = register(client).json()
    assert save_profile(client, "Alice private name").status_code == 200
    with TestClient(application, headers=ORIGIN) as alice_other:
        assert alice_other.post(
            "/api/auth/login", json={"email": alice["email"], "password": PASSWORD}
        ).status_code == 200
        alice_headers = {EXPECTED_USER: alice["id"]}
        assert client.get("/api/auth/me").json()["id"] == alice["id"]
        bob = register(client, "bob@example.com").json()
        assert save_profile(client, "Bob private name").status_code == 200
        assert client.get(PATH, headers={EXPECTED_USER: bob["id"]}).json()["display_name"] == (
            "Bob private name"
        )
        response = client.get(PATH, headers=alice_headers)
        assert response.status_code == 409
        assert response.json() == {"code": "account_changed"}
        assert "Bob private name" not in response.text
        assert alice_other.get(PATH, headers=alice_headers).json()["display_name"] == (
            "Alice private name"
        )
