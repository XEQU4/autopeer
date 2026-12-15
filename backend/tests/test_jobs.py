import json
from datetime import date

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, register
from test_accounts import application as application
from test_accounts import client as client
from test_extractions import setup_project, start
from test_skill_reviews import decide, manual

from alembic import command
from app.catalog import DEMO_FILE, seed_catalog, set_status
from app.core.config import Settings
from app.job_schemas import JobValues
from app.main import create_app
from app.models import Job
from app.services import llm, matching

PYTHON = "/api/me/jobs/demo-python-backend"


@pytest.fixture
def seeded(application):
    with Session(application.state.engine) as db:
        assert seed_catalog(db) == 50


def states(result):
    return {item["skill"]: item["state"] for item in result["comparison"]["required"]}


def test_ac02_current_python_and_manual_fastapi_without_llm(
    client, application, seeded, monkeypatch
):
    def forbidden(*_args, **_kwargs):
        raise AssertionError("Catalog must never call an LLM")

    monkeypatch.setattr(llm, "extract", forbidden)
    project = setup_project(client)
    manual(client, project, "Python")
    manual(client, project, "FastAPI")
    response = client.get(PYTHON)
    assert response.status_code == 200
    data = response.json()
    assert states(data) == {"Python": "matched", "FastAPI": "matched", "Docker": "not_found"}
    assert data["comparison"]["required_coverage"] == {
        "matched": 2,
        "listed_tools": 3,
        "unknown": 0,
    }
    assert data["comparison"]["required"][1]["sources"][0]["source_kind"] == "manual"
    assert data["eligible_skill_count"] == 2
    assert all(word not in response.text for word in ["probability", "score", "partially_related"])
    assert data["job"]["nontechnical"] and "satisfied" not in response.text
    assert client.get("/api/me/jobs").status_code == 200


def test_owner_wide_dedup_retains_sources_and_reflects_changes(client, seeded):
    project = setup_project(client)
    second = client.post("/api/me/projects", json={"title": "Other private project"}).json()
    one = manual(client, project, "Python").json()
    manual(client, second, "PYTHON")
    data = client.get(PYTHON).json()
    sources = data["comparison"]["required"][0]["sources"]
    assert data["eligible_skill_count"] == 1
    assert data["comparison"]["required_coverage"]["matched"] == 1
    assert {source["project_id"] for source in sources} == {project["id"], second["id"]}
    changed = client.patch(
        f"/api/me/projects/{project['id']}", json={"version": 1, "title": "Changed"}
    ).json()
    assert changed["version"] == 2
    assert [
        s["project_id"] for s in client.get(PYTHON).json()["comparison"]["required"][0]["sources"]
    ] == [second["id"]]
    client.delete(f"/api/me/projects/{second['id']}")
    assert states(client.get(PYTHON).json())["Python"] == "not_found"
    assert client.get(PYTHON).json()["eligible_skill_count"] == 0
    assert one["source_version"] == 1  # no rebasing by comparison


def test_pending_rejected_removed_stale_and_raw_text_never_count(client, application, seeded):
    project = setup_project(client)
    application.state.settings.llm_provider = "fixture"
    run = start(client, project).json()
    assert states(client.get(PYTHON).json())["Python"] == "not_found"
    rejected = decide(client, project, "reject", suggestion=run["suggestions"][0]).json()
    assert client.get(PYTHON).json()["eligible_skill_count"] == 0
    decide(client, project, "restore", review=rejected)
    fastapi = manual(client, project, "FastAPI").json()
    decide(client, project, "remove", review=fastapi)
    docker = manual(client, project, "Docker").json()
    client.patch(
        f"/api/me/projects/{project['id']}", json={"version": 1, "summary": "Current text"}
    )
    data = client.get(PYTHON).json()
    assert set(states(data).values()) == {"not_found"}
    assert data["eligible_skill_count"] == 0
    assert docker["decision"] == "confirmed"


def test_ac03_bob_cannot_obtain_alice_evidence_or_choose_owner(client, application, seeded):
    alice_project = setup_project(client)
    claim = manual(client, alice_project, "Python").json()
    alice_data = client.get(PYTHON).json()
    assert alice_data["comparison"]["required"][0]["sources"]
    with TestClient(application, headers=ORIGIN) as bob:
        register(bob, "bob@example.com")
        for path in ("/api/me/jobs", PYTHON, PYTHON + "?owner_id=" + alice_project["id"]):
            response = bob.get(path)
            assert response.status_code == 200
            assert response.json()["eligible_skill_count"] == 0
            for private in (
                alice_project["title"],
                alice_project["id"],
                claim["id"],
                claim["personal_use"],
            ):
                assert private not in response.text
        assert bob.get(f"/api/me/projects/{alice_project['id']}").status_code == 404
    with TestClient(application, headers=ORIGIN) as guest:
        assert guest.get("/api/me/jobs").status_code == 401
        assert guest.get(PYTHON).status_code == 401


def test_exact_aliases_deduplicate_requirements_but_keep_tools_distinct(
    client, application, seeded
):
    project = setup_project(client)
    for skill in ("JS", "React", "Postgres", "FastAPI"):
        manual(client, project, skill)
    names = [
        "JavaScript",
        "JS",
        "Java",
        "React",
        "React Native",
        "PostgreSQL",
        "Postgres",
        "SQL",
        "FastAPI",
        "Python",
        "Advanced Python",
    ]
    with Session(application.state.engine) as db:
        job = db.get(Job, "demo-python-backend")
        job.required = [
            {"text": {"en": name, "ru": name}, "kind": "tool", "skill": name} for name in names
        ]
        job.preferred = [{"text": {"en": "JS", "ru": "JS"}, "kind": "tool", "skill": "JS"}]
        db.commit()
    data = client.get(PYTHON).json()
    assert states(data) == {
        "JavaScript": "matched",
        "Java": "not_found",
        "React": "matched",
        "React Native": "not_found",
        "PostgreSQL": "matched",
        "SQL": "not_found",
        "FastAPI": "matched",
        "Python": "not_found",
        "Advanced Python": "not_found",
    }
    assert data["comparison"]["required_coverage"] == {
        "matched": 4,
        "listed_tools": 9,
        "unknown": 0,
    }
    assert data["comparison"]["preferred_coverage"]["matched"] == 1
    manual(client, project, "Python")
    updated = states(client.get(PYTHON).json())
    assert updated["Python"] == "matched"
    assert updated["Advanced Python"] == "not_found"


def test_missing_requirements_never_mean_perfect_coverage(client, application, seeded):
    project = setup_project(client)
    manual(client, project)
    data = client.get("/api/me/jobs/demo-general-it").json()
    assert data["comparison"]["required_coverage"] == {
        "matched": 0,
        "listed_tools": 0,
        "unknown": 1,
    }
    assert data["comparison"]["required"][0]["state"] == "unknown"
    assert data["comparison"]["preferred"] == []
    with Session(application.state.engine) as db:
        db.get(Job, "demo-general-it").required = []
        db.commit()
    assert client.get("/api/me/jobs/demo-general-it").json()["comparison"]["required_coverage"] == {
        "matched": 0,
        "listed_tools": 0,
        "unknown": 0,
    }


def real_job(**changes):
    demo = json.loads(DEMO_FILE.read_text(encoding="utf-8"))[0]
    return JobValues.model_validate(
        {
            **demo,
            "id": "isolated-real-source-test",
            "is_demo": False,
            "source_url": "https://vacancies.example.test/opening/1",
            "source_name": {"en": "Isolated test source"},
            "prepared_at": None,
            "published_at": "2026-09-01",
            "last_checked_at": "2026-10-01",
            **changes,
        }
    )


@pytest.mark.parametrize(
    "changes,expected,reason",
    [
        ({"last_checked_at": "2026-09-22"}, "active", "checked"),
        ({"last_checked_at": "2026-09-21"}, "stale", "check_outdated"),
        ({"last_checked_at": None}, "stale", "not_checked"),
        ({"last_checked_at": "2026-10-23"}, "stale", "check_outdated"),
        ({"status": "stale"}, "stale", "operator"),
        ({"status": "expired"}, "expired", "operator"),
        ({"expires_at": "2026-10-22"}, "expired", "expired_date"),
        ({"status": "removed", "expires_at": "2026-10-01"}, "removed", "operator"),
    ],
)
def test_ac06_real_freshness_controlled_dates(changes, expected, reason):
    result = matching.job_result(real_job(**changes), date(2026, 10, 22))
    assert result.effective_status == expected and result.freshness_reason == reason


def test_real_source_contract_and_unavailable_states(client, application, seeded, monkeypatch):
    register(client)
    monkeypatch.setattr(matching, "today", lambda: date(2026, 10, 22))
    value = real_job(last_checked_at=None)
    with Session(application.state.engine) as db:
        db.add(Job(**value.model_dump(mode="json")))
        set_status(db, "demo-qa", "expired")
        set_status(db, "demo-soc", "removed")
    catalog = client.get("/api/me/jobs").json()
    ids = [item["job"]["id"] for item in catalog["items"]]
    assert "demo-qa" not in ids and "demo-soc" not in ids
    assert value.id in ids
    real = client.get("/api/me/jobs/" + value.id).json()["job"]
    assert real["source_url"] == value.source_url and real["effective_status"] == "stale"
    assert real["last_checked_at"] is None and real["prepared_at"] is None
    assert client.get("/api/me/jobs/demo-qa").json()["job"]["effective_status"] == "expired"
    assert client.get("/api/me/jobs/demo-soc").status_code == 404
    assert client.get("/api/me/jobs/not-a-job").status_code == 404


def test_demo_preparation_is_not_external_freshness(client, seeded, monkeypatch):
    register(client)
    monkeypatch.setattr(matching, "today", lambda: date(2030, 1, 1))
    rows = client.get("/api/me/jobs").json()["items"]
    seed = {item["id"]: item for item in json.loads(DEMO_FILE.read_text(encoding="utf-8"))}
    assert len(rows) == 50
    for row in rows:
        job = row["job"]
        assert job["is_demo"] and job["prepared_at"] == seed[job["id"]]["prepared_at"]
        assert job["source_url"] is job["published_at"] is job["last_checked_at"] is None
        assert job["effective_status"] == "active" and job["freshness_reason"] == "demo"
        assert any(label in job["employer"]["en"].casefold() for label in ("demo", "fictional"))
        assert any(label in job["employer"]["ru"].casefold() for label in ("демо", "вымышлен"))


@pytest.mark.parametrize(
    "url",
    ["javascript:alert(1)", "file:///tmp/job", "https://user:secret@example.test/job", "not-a-url"],
)
def test_invalid_external_urls_rejected(url):
    with pytest.raises(ValidationError):
        real_job(source_url=url)


def test_demo_cannot_fabricate_dates_or_external_links():
    demo = json.loads(DEMO_FILE.read_text(encoding="utf-8"))[0]
    for changes in (
        {"published_at": "2026-10-01"},
        {"last_checked_at": "2026-10-01"},
        {"source_url": "https://example.test/job"},
        {"prepared_at": None},
    ):
        with pytest.raises(ValidationError):
            JobValues.model_validate({**demo, **changes})


def test_seed_is_insert_only_and_preserves_status_and_user_records(client, application, seeded):
    project = setup_project(client)
    claim = manual(client, project).json()
    with Session(application.state.engine) as db:
        set_status(db, "demo-python-backend", "removed")
        db.get(Job, "demo-frontend").description = {
            "en": "Local edited description",
            "ru": "Локальная правка",
        }
        db.commit()
        assert seed_catalog(db) == 0
        assert db.scalar(select(func.count()).select_from(Job)) == 50
        assert db.get(Job, "demo-python-backend").status == "removed"
        assert db.get(Job, "demo-frontend").description["en"] == "Local edited description"
    assert client.get(f"/api/me/projects/{project['id']}").json() == project
    assert (
        client.get(f"/api/me/projects/{project['id']}/skill-reviews/{claim['id']}").json() == claim
    )


def test_seed_upgrade_from_eight_preserves_edits_bookmark_and_user_data(
    client, application, tmp_path
):
    original_ids = {
        "demo-python-backend",
        "demo-frontend",
        "demo-qa",
        "demo-data-analysis",
        "demo-soc",
        "demo-junior-security",
        "demo-devops",
        "demo-general-it",
    }
    full_seed = json.loads(DEMO_FILE.read_text(encoding="utf-8"))
    old_seed = [job for job in full_seed if job["id"] in original_ids]
    assert {job["id"] for job in old_seed} == original_ids
    old_file = tmp_path / "old-demo-jobs.json"
    old_file.write_text(json.dumps(old_seed, ensure_ascii=False), encoding="utf-8")

    project = setup_project(client)
    claim = manual(client, project).json()
    with Session(application.state.engine) as db:
        assert seed_catalog(db, old_file) == 8
    saved = client.put("/api/me/saved-jobs/demo-python-backend")
    assert saved.status_code == 200

    with Session(application.state.engine) as db:
        set_status(db, "demo-python-backend", "stale")
        db.get(Job, "demo-frontend").description = {
            "en": "Locally edited description",
            "ru": "Локальное описание",
        }
        db.commit()
        assert seed_catalog(db) == 42
        assert db.scalar(select(func.count()).select_from(Job)) == 50
        assert db.get(Job, "demo-python-backend").status == "stale"
        assert db.get(Job, "demo-frontend").description["en"] == "Locally edited description"
        assert seed_catalog(db) == 0

    bookmark = client.get("/api/me/saved-jobs").json()["items"][0]
    assert bookmark["job_id"] == "demo-python-backend"
    assert bookmark["saved_at"] == saved.json()["saved_at"]
    assert bookmark["vacancy"]["job"]["effective_status"] == "stale"
    assert client.get(f"/api/me/projects/{project['id']}").json() == project
    assert (
        client.get(f"/api/me/projects/{project['id']}/skill-reviews/{claim['id']}").json() == claim
    )


def test_search_role_reset_and_stable_order(client, seeded):
    register(client)
    before = client.get("/api/me/jobs").json()
    assert before["total_available"] == 50 and before["eligible_skill_count"] == 0
    python = client.get("/api/me/jobs?q=PYTHON&role=backend").json()["items"]
    assert "demo-python-backend" in {item["job"]["id"] for item in python}
    assert all(
        item["job"]["role"] == "backend"
        and any("python" in title.casefold() for title in item["job"]["title"].values())
        for item in python
    )
    analytics = client.get("/api/me/jobs?q=аналитик").json()["items"]
    assert {"demo-data-analysis", "demo-soc"} <= {item["job"]["id"] for item in analytics}
    assert all(
        any("аналитик" in title.casefold() for title in item["job"]["title"].values())
        for item in analytics
    )
    assert client.get("/api/me/jobs?q=no-such-title").json()["items"] == []
    assert client.get("/api/me/jobs?role=invalid").status_code == 422
    assert client.get("/api/me/jobs").json() == before
    assert client.get(PYTHON).headers["cache-control"] == "no-store"


def test_upgrade_preserves_accounts_projects_reviews_extractions(tmp_path):
    url = f"sqlite:///{(tmp_path / 'upgrade.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    # Seed through the current writer, then remove only later additive schema.
    command.upgrade(config, "head")
    settings = Settings(_env_file=None, database_url=url, llm_provider="fixture")
    with TestClient(create_app(settings), headers=ORIGIN) as old:
        project = setup_project(old)
        account = old.get("/api/auth/me").json()
        run = start(old, project).json()
        claim = decide(old, project, "confirm", suggestion=run["suggestions"][0]).json()
        cookie = old.cookies
        command.downgrade(config, "0004_skill_reviews")
    command.upgrade(config, "head")
    app = create_app(settings)
    with Session(app.state.engine) as db:
        assert seed_catalog(db) == 50
    with TestClient(app, headers=ORIGIN, cookies=cookie) as upgraded:
        upgraded.headers["X-Expected-User-ID"] = account["id"]
        assert upgraded.get("/api/auth/me").json() == account
        assert upgraded.get(f"/api/me/projects/{project['id']}").json() == project
        assert upgraded.get(f"/api/me/extractions/{run['id']}").json() == run
        assert (
            upgraded.get(f"/api/me/projects/{project['id']}/skill-reviews/{claim['id']}").json()
            == claim
        )
        evidence = upgraded.get(PYTHON).json()["comparison"]["required"][0]["sources"][0]
        assert evidence["fixture"] and evidence["source_kind"] == "ai"
        assert evidence["source_text"] == run["suggestions"][0]["source_excerpt"]
