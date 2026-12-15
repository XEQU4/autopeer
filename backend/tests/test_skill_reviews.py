from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, PASSWORD, register
from test_accounts import application as application
from test_accounts import client as client
from test_extractions import mock_ollama, setup_project, start

from alembic import command
from app.core.config import Settings
from app.main import create_app
from app.models import SkillIdentity, SkillReview, SkillReviewRequest
from app.services.extraction_fixture import fixture_output


def endpoint(project):
    return f"/api/me/projects/{project['id']}"


def decide(client, project, action, review=None, suggestion=None, **values):
    body = dict(
        request_id=str(uuid4()),
        project_version=project["version"],
        expected_revision=review["revision"] if review else 0,
        action=action,
    )
    if review:
        body["review_id"] = review["id"]
    if suggestion:
        body["suggestion_id"] = suggestion["id"]
    return client.post(endpoint(project) + "/skill-reviews", json={**body, **values})


def manual(client, project, name="FastAPI", **values):
    return decide(
        client,
        project,
        "manual",
        canonical_skill=name,
        category="framework",
        usage_context="Health endpoint",
        personal_use="I wrote the endpoint myself.",
        **values,
    )


def facts(client, project):
    return client.get(endpoint(project) + "/confirmed-skills").json()


def reviews(client, project):
    return client.get(endpoint(project) + "/skill-reviews").json()


def test_confirm_persists_login_and_rerun_without_mutating_ai(client, monkeypatch):
    project = setup_project(client)
    mock_ollama(monkeypatch)
    run = start(client, project).json()
    confirmed = decide(client, project, "confirm", suggestion=run["suggestions"][0]).json()
    assert confirmed["decision"] == "confirmed" and confirmed["revision"] == 1
    assert confirmed["evidence_level"] == "self_reported"
    assert confirmed["original_run"] == run
    assert confirmed["personal_use"] is None
    assert facts(client, project) == [confirmed]
    client.post("/api/auth/logout")
    assert client.get(endpoint(project) + "/skill-reviews").status_code == 401
    client.post("/api/auth/login", json={"email": "alice@example.com", "password": PASSWORD})
    newer = start(client, project).json()
    assert (
        reviews(client, project)["suggestion_reviews"][newer["suggestions"][0]["id"]]
        == confirmed["id"]
    )
    assert facts(client, project) == [confirmed]
    assert client.get(f"/api/me/extractions/{run['id']}").json() == run
    assert client.get(endpoint(project)).json() == project


def test_ac01_erroneous_teammate_docker_rejection_and_explicit_restore(client, monkeypatch):
    project = setup_project(client)
    # Deliberate erroneous test double. The honest demo fixture remains Python-only.
    wrong = fixture_output("en").model_dump()["suggestions"][0]
    wrong.update(
        canonical_skill="Docker", category="devops", source_excerpt="My teammate configured Docker."
    )
    mock_ollama(monkeypatch, {"suggestions": [wrong], "questions": []})
    run = start(client, project).json()
    rejected = decide(client, project, "reject", suggestion=run["suggestions"][0]).json()
    assert rejected["decision"] == "rejected" and facts(client, project) == []
    newer = start(client, project).json()
    assert reviews(client, project)["items"] == [rejected]
    assert (
        reviews(client, project)["suggestion_reviews"][newer["suggestions"][0]["id"]]
        == rejected["id"]
    )
    assert decide(client, project, "confirm", review=rejected).status_code == 409
    restored = decide(client, project, "restore", review=rejected).json()
    assert restored["decision"] == "pending" and facts(client, project) == []
    other = client.post("/api/me/projects", json={"title": "Independent evidence"}).json()
    assert manual(client, other, "Docker").status_code == 200
    assert facts(client, project) == []


def test_edits_keep_original_identity_and_require_authored_source(client, monkeypatch):
    project = setup_project(client)
    mock_ollama(monkeypatch)
    run = start(client, project).json()
    suggestion = run["suggestions"][0]
    values = dict(canonical_skill="FastAPI", category="framework", usage_context="API endpoint")
    assert decide(client, project, "edit", suggestion=suggestion, **values).status_code == 422
    assert reviews(client, project)["items"] == []
    edited = decide(
        client,
        project,
        "edit",
        suggestion=suggestion,
        **values,
        personal_use="I implemented a health endpoint with FastAPI.",
    ).json()
    assert edited["original_suggestion"] == suggestion
    assert edited["canonical_skill"] == "FastAPI"
    newer = start(client, project).json()
    assert (
        reviews(client, project)["suggestion_reviews"][newer["suggestions"][0]["id"]]
        == edited["id"]
    )
    assert facts(client, project) == [edited]
    assert manual(client, project, "Python").status_code == 409
    assert manual(client, project, "FASTAPI").status_code == 409
    removed = decide(client, project, "remove", review=edited).json()
    start(client, project)
    assert removed["decision"] == "removed" and facts(client, project) == []
    assert reviews(client, project)["items"] == [removed]


def test_manual_no_extraction_and_idempotency_conflict(client):
    project = setup_project(client)
    key = str(uuid4())
    claim = manual(client, project, request_id=key).json()
    assert claim["origin"] == "manual" and claim["original_run"] is None
    assert (
        claim["original_suggestion"] is None
        and claim["source_snapshot"]["title"] == project["title"]
    )
    assert manual(client, project, request_id=key).json() == claim
    assert manual(client, project, "Python", request_id=key).status_code == 409
    assert manual(client, project).status_code == 409
    removed = decide(client, project, "remove", review=claim).json()
    assert manual(client, project, request_id=key).json() == removed
    assert facts(client, project) == []
    assert (
        decide(
            client,
            project,
            "edit",
            review=claim,
            canonical_skill="FastAPI",
            category="framework",
            usage_context="stale tab",
            personal_use="old edit",
        ).status_code
        == 409
    )
    assert client.get(endpoint(project) + "/extractions").json()["items"] == []


@pytest.mark.parametrize(
    "names,expected",
    [
        (["JS", "JavaScript", "java"], ["JavaScript", "Java"]),
        (["Postgres", "postgresql", "SQL"], ["PostgreSQL", "SQL"]),
        (["react.js", "React", "React Native"], ["React", "React Native"]),
    ],
)
def test_small_alias_map_without_merging_related_skills(client, names, expected):
    project = setup_project(client)
    assert manual(client, project, names[0]).status_code == 200
    assert manual(client, project, names[1]).status_code == 409
    assert manual(client, project, names[2]).status_code == 200
    assert sorted(x["canonical_skill"] for x in facts(client, project)) == sorted(expected)


def test_source_freshness_and_explicit_revalidation_preserve_snapshots(client, monkeypatch):
    project = setup_project(client)
    mock_ollama(monkeypatch)
    run = start(client, project).json()
    claim = decide(client, project, "confirm", suggestion=run["suggestions"][0]).json()
    changed = client.patch(
        endpoint(project),
        json={
            "version": 1,
            "personal_contribution": project["personal_contribution"] + " I now maintain the API.",
        },
    ).json()
    assert changed["state"] == "draft"
    stale = reviews(client, changed)["items"][0]
    assert stale["decision"] == "confirmed" and stale["needs_source_review"] is True
    assert stale["source_snapshot"] == claim["source_snapshot"] and facts(client, changed) == []
    assert decide(client, changed, "edit", review=stale).status_code == 409
    newrun = start(client, changed).json()
    assert reviews(client, changed)["items"][0] == stale
    assert newrun["project_version"] == 2 and newrun["status"] == "succeeded"
    rebased = decide(
        client,
        changed,
        "revalidate",
        review=stale,
        canonical_skill="Python",
        category="programming_language",
        usage_context="API maintenance",
        personal_use="I still maintain Python endpoints in the current project.",
    ).json()
    assert rebased["source_version"] == 2 and not rebased["needs_source_review"]
    assert rebased["previous_sources"][0]["source_snapshot"] == claim["source_snapshot"]
    assert rebased["original_suggestion"] == run["suggestions"][0]
    assert facts(client, changed) == [rebased]


def test_stale_unreviewed_cannot_be_confirmed_or_edited(client, monkeypatch):
    project = setup_project(client)
    mock_ollama(monkeypatch)
    suggestion = start(client, project).json()["suggestions"][0]
    changed = client.patch(endpoint(project), json={"version": 1, "title": "Updated"}).json()
    for action in ("confirm", "edit"):
        assert (
            decide(client, changed, action, suggestion=suggestion).json()["code"]
            == "stale_suggestion"
        )
    assert reviews(client, changed)["items"] == []
    assert manual(client, changed).status_code == 200


def test_ownership_for_guessed_project_review_suggestion_ids_and_deletion(
    client, application, monkeypatch
):
    project = setup_project(client)
    mock_ollama(monkeypatch)
    suggestion = start(client, project).json()["suggestions"][0]
    claim = decide(client, project, "reject", suggestion=suggestion).json()
    with TestClient(application, headers=ORIGIN) as other:
        register(other, "bob@example.com")
        own = other.post("/api/me/projects", json={"title": "Bob"}).json()
        for path in ("/skill-reviews", f"/skill-reviews/{claim['id']}", "/confirmed-skills"):
            assert other.get(endpoint(project) + path).status_code == 404
        for action in ("restore", "remove", "edit", "confirm", "reject", "revalidate"):
            assert decide(other, project, action, review=claim).status_code == 404
            assert decide(other, own, action, review=claim).status_code == 404
        assert decide(other, own, "confirm", suggestion=suggestion).status_code == 404
        assert other.delete(endpoint(project)).status_code == 404
    assert reviews(client, project)["items"] == [claim]
    assert client.delete(endpoint(project)).status_code == 204
    for model in (SkillReview, SkillIdentity, SkillReviewRequest):
        with Session(application.state.engine) as db:
            assert db.scalar(select(func.count()).select_from(model)) == 0
    assert client.get(endpoint(project) + "/skill-reviews").status_code == 404


def test_concurrent_duplicate_submission_and_competing_edits(client, application):
    project = setup_project(client)
    key = str(uuid4())

    def submit(_):
        headers = {**ORIGIN, "X-Expected-User-ID": client.headers["X-Expected-User-ID"]}
        with TestClient(application, headers=headers, cookies=client.cookies) as parallel:
            return manual(parallel, project, request_id=key)

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(submit, range(2)))
    assert all(r.status_code == 200 for r in responses)
    assert responses[0].json() == responses[1].json()
    assert len(facts(client, project)) == 1
    claim = responses[0].json()

    def edit(index):
        headers = {**ORIGIN, "X-Expected-User-ID": client.headers["X-Expected-User-ID"]}
        with TestClient(application, headers=headers, cookies=client.cookies) as parallel:
            return decide(
                parallel,
                project,
                "edit",
                review=claim,
                canonical_skill="FastAPI",
                category="framework",
                usage_context=f"Edit {index}",
                personal_use="My endpoint",
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(edit, range(2)))
    assert sorted(r.status_code for r in results) == [200, 409]


def test_upgrade_preserves_account_project_extraction_and_session(tmp_path):
    url = f"sqlite:///{(tmp_path / 'upgrade.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    # The current extraction writer requires its additive order table; seed valid
    # evidence first, then exercise the upgrade from the original predecessor.
    command.upgrade(config, "head")
    settings = Settings(_env_file=None, database_url=url, llm_provider="fixture")
    with TestClient(create_app(settings), headers=ORIGIN) as old:
        project = setup_project(old)
        account = old.get("/api/auth/me").json()
        run = start(old, project).json()
        cookies = old.cookies
        command.downgrade(config, "0003_extractions")
    command.upgrade(config, "head")
    headers = {**ORIGIN, "X-Expected-User-ID": account["id"]}
    with TestClient(create_app(settings), headers=headers, cookies=cookies) as upgraded:
        assert upgraded.get("/api/auth/me").json() == account
        assert upgraded.get(
            endpoint(project), headers={"X-Expected-User-ID": account["id"]}
        ).json() == project
        assert upgraded.get(f"/api/me/extractions/{run['id']}").json() == run
        assert reviews(upgraded, project)["items"] == []
        claim = decide(upgraded, project, "confirm", suggestion=run["suggestions"][0]).json()
        assert claim["original_run"]["provider"] == "fixture"
        assert facts(upgraded, project) == [claim]


def test_manual_equivalent_rerun_and_failed_latest_preserve_claim(client, monkeypatch):
    project = setup_project(client)
    claim = manual(client, project, "PYTHON").json()
    with monkeypatch.context() as mock:
        mock_ollama(mock)
        run = start(client, project).json()
    with monkeypatch.context() as mock:
        mock_ollama(mock, status=503)
        for _ in range(11):
            assert start(client, project).json()["status"] == "failed"
    assert (
        reviews(client, project)["suggestion_reviews"][run["suggestions"][0]["id"]] == claim["id"]
    )
    assert facts(client, project) == [claim]
    successful = client.get(endpoint(project) + "/extractions?status=succeeded&limit=1").json()
    assert successful["items"] == [run]
    assert claim["origin"] == "manual" and claim["original_suggestion"] is None


def test_restore_stale_claim_needs_authored_current_source(client):
    project = setup_project(client)
    claim = manual(client, project).json()
    removed = decide(client, project, "remove", review=claim).json()
    changed = client.patch(
        endpoint(project), json={"version": 1, "title": "Current project"}
    ).json()
    restored = decide(client, changed, "restore", review=removed).json()
    assert restored["decision"] == "pending" and restored["needs_source_review"]
    assert decide(client, changed, "confirm", review=restored).json()["code"] == "stale_suggestion"
    assert facts(client, changed) == []
    confirmed = decide(
        client,
        changed,
        "revalidate",
        review=restored,
        canonical_skill="FastAPI",
        category="framework",
        usage_context="Current endpoint",
        personal_use="I maintain the current endpoint.",
    ).json()
    assert facts(client, changed) == [confirmed]
