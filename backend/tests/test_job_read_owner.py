import pytest
from fastapi.testclient import TestClient
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client
from test_jobs import PYTHON
from test_jobs import seeded as seeded
from test_skill_reviews import manual

EXPECTED_USER = "X-Expected-User-ID"
JOBS = "/api/me/jobs"
SAVED = "/api/me/saved-jobs"
BOOKMARK = f"{SAVED}/demo-python-backend"


@pytest.mark.parametrize("path", [JOBS, PYTHON, SAVED])
def test_job_read_requires_expected_user_and_an_authenticated_session(client, seeded, path):
    # A claimed identity is not sufficient to authenticate.
    assert client.get(path, headers={EXPECTED_USER: "claimed"}).status_code == 401
    account = register(client).json()
    client.headers.pop(EXPECTED_USER)
    for headers, status, code in [
        ({}, 400, "expected_user_required"),
        ({EXPECTED_USER: ""}, 400, "expected_user_required"),
        ({EXPECTED_USER: "someone-else"}, 409, "account_changed"),
    ]:
        response = client.get(path, headers=headers)
        assert response.status_code == status
        assert response.json() == {"code": code}
    assert client.get(path, headers={EXPECTED_USER: account["id"]}).status_code == 200


def test_stale_job_tab_cannot_read_new_account_comparison_or_bookmarks(client, application, seeded):
    alice = register(client).json()
    with TestClient(application, headers=ORIGIN) as alice_other:
        assert alice_other.post(
            "/api/auth/login", json={"email": alice["email"], "password": PASSWORD}
        ).status_code == 200
        alice_headers = {EXPECTED_USER: alice["id"]}
        assert client.get("/api/auth/me").json()["id"] == alice["id"]
        bob = register(client, "bob@example.com").json()
        project = client.post(
            "/api/me/projects", json={"title": "Bob private project"}
        ).json()
        claim = manual(client, project, "Python").json()
        assert client.put(BOOKMARK).status_code == 200
        detail = client.get(PYTHON).json()
        assert detail["saved"] is True
        assert detail["comparison"]["required"][0]["sources"][0]["project_id"] == project["id"]
        assert client.get(SAVED).json()["items"]

        # Cookie belongs to Bob but the stale tab still expects Alice.
        for path in (JOBS, PYTHON, SAVED):
            response = client.get(path, headers=alice_headers)
            assert response.status_code == 409
            assert response.json() == {"code": "account_changed"}
            for private in (project["id"], project["title"], claim["id"]):
                assert private not in response.text
        assert alice_other.get(SAVED, headers=alice_headers).json()["items"] == []
        assert client.get(SAVED, headers={EXPECTED_USER: bob["id"]}).json()["items"]
