"""Full API flow with the named sample fixture; this is not a live model test."""

from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_accounts import application as application
from test_accounts import client as client
from test_accounts import register, save_profile
from test_extractions import start
from test_skill_reviews import decide

from app.catalog import seed_catalog
from app.main import create_app
from app.services.extraction_fixture import FIXTURE_MODEL, SAMPLE


def test_fixture_project_review_filter_compare_and_saved_job_survive_restart(client, application):
    application.state.settings.llm_provider = "fixture"
    with Session(application.state.engine) as db:
        assert seed_catalog(db) == 50

    registered = register(client, "flow@example.com")
    assert registered.status_code == 201
    assert save_profile(client).json()["onboarding_completed"] is True
    created = client.post(
        "/api/me/projects", json={**SAMPLE, "request_id": str(uuid4())}
    )
    assert created.status_code == 201
    project = created.json()

    run_response = start(client, project)
    assert run_response.status_code == 200
    run = run_response.json()
    assert run["provider"] == "fixture" and run["model"] == FIXTURE_MODEL
    assert run["input_snapshot"] == SAMPLE
    assert [s["canonical_skill"] for s in run["suggestions"]] == ["Python"]
    suggestion = run["suggestions"][0]
    assert suggestion["source_excerpt"] in SAMPLE["personal_contribution"]
    assert suggestion["requires_confirmation"] is True

    filters = "/api/me/jobs?fit_preferences=true&has_matching_skill=true"
    assert client.get(filters).json()["items"] == []
    confirmed = decide(client, project, "confirm", suggestion=suggestion)
    assert confirmed.status_code == 200
    assert confirmed.json()["evidence_level"] == "self_reported"
    assert confirmed.json()["decision"] == "confirmed"

    results = client.get(filters)
    assert results.status_code == 200
    assert "demo-python-backend" in {row["job"]["id"] for row in results.json()["items"]}
    detail_url = "/api/me/jobs/demo-python-backend"
    detail = client.get(detail_url).json()
    states = {item["skill"]: item for item in detail["comparison"]["required"]}
    assert states["Python"]["state"] == "matched"
    assert states["Python"]["sources"][0]["source_text"] == suggestion["source_excerpt"]
    assert states["Python"]["sources"][0]["fixture"] is True
    assert states["Docker"]["state"] == "not_found"
    assert states["FastAPI"]["state"] == "not_found"
    assert detail["job"]["is_demo"] is True

    saved_response = client.put("/api/me/saved-jobs/demo-python-backend")
    assert saved_response.status_code == 200
    saved_at = saved_response.json()["saved_at"]
    restarted = create_app(application.state.settings)
    with TestClient(restarted, headers=dict(client.headers), cookies=client.cookies) as second:
        assert second.get(f"/api/me/extractions/{run['id']}").json()["id"] == run["id"]
        assert second.get(detail_url).json()["saved"] is True
        assert second.get(filters).json()["eligible_skill_count"] == 1
        saved = second.get("/api/me/saved-jobs").json()["items"]
        assert len(saved) == 1 and saved[0]["saved_at"] == saved_at
        assert saved[0]["job_id"] == "demo-python-backend"
