import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy.orm import Session
from test_accounts import application as application
from test_accounts import client as client
from test_extractions import setup_project
from test_jobs import seeded as seeded
from test_skill_reviews import manual

from app.catalog import seed_catalog
from app.job_schemas import JobValues
from app.main import create_app
from app.models import Job


def test_unknown_metadata_is_preserved_without_inventing_a_match(client, application, seeded):
    project = setup_project(client)
    assert manual(client, project, "Python").status_code == 200
    saved = client.put("/api/me/saved-jobs/demo-python-backend")
    assert saved.status_code == 200

    # Synthetic test data only; the URL is deliberately non-routable.
    values = {
        "id": "synthetic-unknown-fields",
        "title": {"en": "Synthetic vacancy"},
        "employer": {"en": "Synthetic employer"},
        "description": {"en": "Synthetic source text."},
        "role": "unknown",
        "level": "unknown",
        "location": {"en": "Synthetic location"},
        "arrangement": "unknown",
        "employment_type": "unknown",
        "required": [
            {"text": {"en": "Python mentioned without classification"}, "kind": "unknown"}
        ],
        "preferred": [],
        "nontechnical": [],
        "is_demo": False,
        "source_name": {"en": "Synthetic source"},
        "source_url": "https://vacancies.example.test/synthetic",
    }
    job = JobValues.model_validate(values)
    with pytest.raises(ValidationError):
        JobValues.model_validate({**values, "source_url": None})
    with Session(application.state.engine) as db:
        db.add(Job(**job.model_dump(mode="json")))
        db.commit()
        assert seed_catalog(db) == 0

    filtered = client.get("/api/me/jobs?role=unknown")
    assert filtered.status_code == 200
    assert [card["job"]["id"] for card in filtered.json()["items"]] == [job.id]
    detail = client.get(f"/api/me/jobs/{job.id}")
    assert detail.status_code == 200
    result = detail.json()
    fields = ("role", "level", "arrangement", "employment_type")
    assert {key: result["job"][key] for key in fields} == {
        "role": "unknown",
        "level": "unknown",
        "arrangement": "unknown",
        "employment_type": "unknown",
    }
    assert result["job"]["source_url"] == values["source_url"]
    assert result["job"]["effective_status"] == "stale"
    assert result["eligible_skill_count"] == 1
    assert result["comparison"]["required_coverage"] == {
        "matched": 0, "listed_tools": 0, "unknown": 1
    }
    assert result["comparison"]["required"][0]["state"] == "unknown"
    assert result["comparison"]["required"][0]["sources"] == []

    restarted = create_app(application.state.settings)
    with TestClient(restarted, headers=dict(client.headers), cookies=client.cookies) as other:
        assert other.get(f"/api/me/jobs/{job.id}").json() == result
        item = other.get("/api/me/saved-jobs").json()["items"][0]
        assert item["saved_at"] == saved.json()["saved_at"]
        assert other.get("/api/me/jobs").json()["total_available"] == 51
