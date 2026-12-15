from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, register
from test_accounts import application as application
from test_accounts import client as client
from test_extractions import setup_project
from test_jobs import seeded as seeded
from test_skill_reviews import manual

from app.models import Job


def ids(response):
    assert response.status_code == 200
    return {item["job"]["id"] for item in response.json()["items"]}


def profile(client, *, roles, city=None, work=None):
    response = client.patch(
        "/api/me/profile",
        json={
            "display_name": "Test user",
            "target_roles": roles,
            "city": city,
            "work_preference": work,
        },
    )
    assert response.status_code == 200


def test_preferences_are_opt_in_and_empty_profile_does_not_invent_choices(client, seeded):
    register(client)
    full = ids(client.get("/api/me/jobs"))
    assert len(full) == 50
    assert ids(client.get("/api/me/jobs?fit_preferences=true")) == full
    assert ids(client.get("/api/me/jobs?has_matching_skill=true")) == set()
    profile(client, roles=["backend_intern"], city="astana", work="hybrid")
    selected = ids(client.get("/api/me/jobs?fit_preferences=true"))
    assert "demo-python-backend" in selected
    assert selected < full
    assert ids(client.get("/api/me/jobs")) == full
    assert ids(client.get("/api/me/jobs?fit_preferences=true&role=frontend")) == set()
    assert "demo-python-backend" in ids(
        client.get("/api/me/jobs?fit_preferences=true&q=python")
    )


def test_unmapped_roles_flexible_and_national_remote_are_conservative(client, seeded):
    register(client)
    profile(client, roles=["mobile_developer_intern"], city=None, work="flexible")
    assert ids(client.get("/api/me/jobs?fit_preferences=true")) == set()
    profile(client, roles=["backend_intern", "mobile_developer_intern"], city="other")
    other = ids(client.get("/api/me/jobs?fit_preferences=true"))
    assert "demo-v2-python-testing-remote" in other
    assert "demo-python-backend" not in other
    profile(client, roles=["frontend_intern"], city="astana", work="remote")
    remote = ids(client.get("/api/me/jobs?fit_preferences=true"))
    assert "demo-v2-html-accessibility-remote" in remote
    assert "demo-frontend" not in remote  # Remote, but explicitly based in Almaty.
    profile(client, roles=["frontend_intern"], city=None, work="flexible")
    assert "demo-frontend" in ids(client.get("/api/me/jobs?fit_preferences=true"))


def test_confirmed_current_skill_in_required_or_preferred_only(client, application, seeded):
    project = setup_project(client)
    assert ids(client.get("/api/me/jobs?has_matching_skill=true")) == set()
    assert manual(client, project, "Python").status_code == 200
    with Session(application.state.engine) as db:
        unknown = db.get(Job, "demo-general-it")
        unknown.required = [
            {"text": {"en": "Python", "ru": "Python"}, "kind": "unknown", "skill": None}
        ]
        unknown.preferred = []
        db.commit()
    matches = ids(client.get("/api/me/jobs?has_matching_skill=true"))
    assert "demo-python-backend" in matches  # required
    assert "demo-qa" in matches  # preferred
    assert "demo-general-it" not in matches  # unknown is never an explicit tool
    assert all(
        item["required_coverage"]["matched"] or item["preferred_coverage"]["matched"]
        for item in client.get("/api/me/jobs?has_matching_skill=true").json()["items"]
    )
    profile(client, roles=["backend_intern"], city="astana", work="hybrid")
    combined = ids(client.get("/api/me/jobs?fit_preferences=true&has_matching_skill=true"))
    assert "demo-python-backend" in combined
    assert combined <= matches
    assert client.patch(
        f"/api/me/projects/{project['id']}", json={"version": 1, "title": "Changed"}
    ).status_code == 200
    assert ids(client.get("/api/me/jobs?has_matching_skill=true")) == set()


def test_filter_never_uses_another_users_profile_or_skills(client, application, seeded):
    project = setup_project(client)
    manual(client, project, "Python")
    profile(client, roles=["backend_intern"], city="astana", work="hybrid")
    with TestClient(application, headers=ORIGIN) as bob:
        register(bob, "bob@example.com")
        profile(bob, roles=["qa_intern"])
        assert ids(bob.get("/api/me/jobs?has_matching_skill=true")) == set()
        own = bob.get("/api/me/jobs?fit_preferences=true").json()["items"]
        assert own and all(item["job"]["role"] == "qa" for item in own)
        assert "demo-python-backend" in ids(client.get("/api/me/jobs?has_matching_skill=true"))
