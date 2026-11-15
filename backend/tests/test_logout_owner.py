from fastapi.testclient import TestClient
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client

EXPECTED = "X-Expected-User-ID"
LOGOUT = "/api/auth/logout"


def test_logout_requires_matching_expected_user(client):
    assert client.post(LOGOUT, headers={EXPECTED: "claimed"}).status_code == 401
    alice = register(client).json()
    client.headers.pop(EXPECTED)
    for headers, status, code in [
        ({}, 400, "expected_user_required"),
        ({EXPECTED: ""}, 400, "expected_user_required"),
        ({EXPECTED: "someone-else"}, 409, "account_changed"),
    ]:
        response = client.post(LOGOUT, headers=headers)
        assert response.status_code == status
        assert response.json() == {"code": code}
        assert "set-cookie" not in response.headers
        assert client.get("/api/auth/me").json()["id"] == alice["id"]
    response = client.post(LOGOUT, headers={EXPECTED: alice["id"]})
    assert response.status_code == 204
    assert "set-cookie" not in response.headers
    assert client.get("/api/auth/me").status_code == 401


def test_stale_logout_does_not_revoke_or_clear_new_account_session(client, application):
    alice = register(client).json()
    with TestClient(application, headers=ORIGIN) as alice_other:
        assert alice_other.post(
            "/api/auth/login", json={"email": alice["email"], "password": PASSWORD}
        ).status_code == 200
        assert client.get("/api/auth/me").json()["id"] == alice["id"]
        bob = register(client, "bob@example.com").json()
        with TestClient(application, headers=ORIGIN) as bob_other:
            assert bob_other.post(
                "/api/auth/login", json={"email": bob["email"], "password": PASSWORD}
            ).status_code == 200
            response = client.post(LOGOUT, headers={EXPECTED: alice["id"]})
            assert response.status_code == 409
            assert response.json() == {"code": "account_changed"}
            assert "set-cookie" not in response.headers
            assert client.get("/api/auth/me").json()["id"] == bob["id"]
            assert bob_other.get("/api/auth/me").json()["id"] == bob["id"]
            assert alice_other.get("/api/auth/me").json()["id"] == alice["id"]
            assert client.post(LOGOUT, headers={EXPECTED: bob["id"]}).status_code == 204
            assert client.get("/api/auth/me").status_code == 401
            assert bob_other.get("/api/auth/me").json()["id"] == bob["id"]
            assert alice_other.get("/api/auth/me").json()["id"] == alice["id"]
