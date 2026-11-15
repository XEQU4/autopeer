from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client
from test_skill_reviews import manual

from app.models import SkillIdentity, SkillReview, SkillReviewRequest

EXPECTED_USER = "X-Expected-User-ID"
PROJECTS = "/api/me/projects"


def review_command():
    return {
        "request_id": str(uuid4()),
        "project_version": 1,
        "expected_revision": 0,
        "action": "manual",
        "canonical_skill": "Python",
        "category": "programming_language",
        "usage_context": "A personally written parser",
        "personal_use": "I wrote and tested the parser myself.",
    }


def counts(application):
    with Session(application.state.engine) as db:
        return tuple(
            db.scalar(select(func.count()).select_from(model))
            for model in (SkillReview, SkillIdentity, SkillReviewRequest)
        )


def test_review_endpoints_require_authenticated_expected_user(client, application):
    path = f"{PROJECTS}/missing/skill-reviews"
    assert client.get(path, headers={EXPECTED_USER: "claimed"}).status_code == 401
    assert (
        client.post(path, json=review_command(), headers={EXPECTED_USER: "claimed"}).status_code
        == 401
    )
    account = register(client).json()
    project = client.post(PROJECTS, json={"title": "Private project"}).json()
    claim = manual(client, project).json()
    base = f"{PROJECTS}/{project['id']}"
    paths = [
        f"{base}/skill-reviews",
        f"{base}/skill-reviews/{claim['id']}",
        f"{base}/confirmed-skills",
    ]
    before = counts(application)
    client.headers.pop(EXPECTED_USER)
    for method, path in [("get", path) for path in paths] + [("post", paths[0])]:
        for headers, status, code in [
            ({}, 400, "expected_user_required"),
            ({EXPECTED_USER: ""}, 400, "expected_user_required"),
            ({EXPECTED_USER: "someone-else"}, 409, "account_changed"),
        ]:
            args = {"headers": headers}
            if method == "post":
                args["json"] = review_command()
            result = getattr(client, method)(path, **args)
            assert result.status_code == status
            assert result.json() == {"code": code}
            assert counts(application) == before
    for path in paths:
        assert client.get(path, headers={EXPECTED_USER: account["id"]}).status_code == 200
    assert (
        client.post(paths[0], json=review_command(), headers={EXPECTED_USER: account["id"]})
        .status_code
        == 200
    )


def test_stale_tab_cannot_read_or_change_new_accounts_reviews(client, application):
    alice = register(client).json()
    with TestClient(application, headers=ORIGIN) as alice_other:
        assert alice_other.post(
            "/api/auth/login", json={"email": alice["email"], "password": PASSWORD}
        ).status_code == 200
        bob = register(client, "bob@example.com").json()
        project = client.post(PROJECTS, json={"title": "Bob's private project"}).json()
        claim = manual(client, project).json()
        base = f"{PROJECTS}/{project['id']}"
        paths = [
            f"{base}/skill-reviews",
            f"{base}/skill-reviews/{claim['id']}",
            f"{base}/confirmed-skills",
        ]
        before = counts(application)
        expected_alice = {EXPECTED_USER: alice["id"]}
        for path in paths:
            assert client.get(path, headers={EXPECTED_USER: bob["id"]}).status_code == 200
            response = client.get(path, headers=expected_alice)
            assert response.status_code == 409
            assert response.json() == {"code": "account_changed"}
            assert claim["personal_use"] not in response.text
            assert alice_other.get(path, headers=expected_alice).status_code == 404
        response = client.post(paths[0], json=review_command(), headers=expected_alice)
        assert response.status_code == 409
        assert response.json() == {"code": "account_changed"}
        edit = {
            **review_command(),
            "action": "edit",
            "review_id": claim["id"],
            "expected_revision": claim["revision"],
        }
        response = client.post(paths[0], json=edit, headers=expected_alice)
        assert response.status_code == 409
        assert response.json() == {"code": "account_changed"}
        assert counts(application) == before
        assert client.get(paths[1], headers={EXPECTED_USER: bob["id"]}).json() == claim


def test_stale_tab_cannot_create_review_for_new_account(client, application):
    alice = register(client).json()
    register(client, "bob@example.com")
    project = client.post(PROJECTS, json={"title": "Bob project"}).json()
    path = f"{PROJECTS}/{project['id']}/skill-reviews"
    before = counts(application)
    result = client.post(path, json=review_command(), headers={EXPECTED_USER: alice["id"]})
    assert result.status_code == 409
    assert result.json() == {"code": "account_changed"}
    assert counts(application) == before
