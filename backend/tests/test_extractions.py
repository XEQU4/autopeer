import asyncio
import json
import time
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from uuid import uuid4

import httpx2
import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session
from test_accounts import ORIGIN, register
from test_accounts import application as application
from test_accounts import client as client

from alembic import command
from app.core.config import Settings
from app.main import create_app
from app.models import ExtractionRun, Project, SkillSuggestion, timestamp
from app.routes import extractions
from app.services import llm
from app.services.extraction_fixture import SAMPLE, fixture_output
from app.services.extraction_prompt import PROMPT_VERSION


def setup_project(client):
    register(client)
    return client.post("/api/me/projects", json=SAMPLE).json()


def start(client, project, **changes):
    return client.post(
        f"/api/me/projects/{project['id']}/extractions",
        json={
            "request_id": str(uuid4()),
            "project_version": project["version"],
            "output_language": "en",
            **changes,
        },
    )


def mock_ollama(monkeypatch, body=None, status=200, slow=False, show=None):
    requests = []
    body = fixture_output("en").model_dump() if body is None else body

    async def handler(request):
        requests.append(json.loads(request.content))
        if request.url.path == "/api/show":
            return httpx2.Response(200, json=show or {"thinking": {"values": [True, False]}})
        if slow:
            await asyncio.sleep(3)
        if status != 200:
            return httpx2.Response(status, json={"error": "private provider diagnostic"})
        response_body = body
        if isinstance(body, dict) and "suggestions" in body:
            user_message = json.loads(requests[-1]["messages"][-1]["content"])
            fragments = user_message["source_fragments"]
            response_body = {**body, "suggestions": []}
            for suggestion in body["suggestions"]:
                if "source_excerpt" not in suggestion:
                    response_body["suggestions"].append(suggestion)
                    continue
                matched = next(
                    (key for key, fragment in fragments.items()
                     if suggestion["source_excerpt"] in fragment["text"]),
                    None,
                )
                if matched is None:
                    response_body["suggestions"].append(suggestion)
                    continue
                response_body["suggestions"].append(
                    {key: value for key, value in suggestion.items() if key != "source_excerpt"}
                    | {"evidence_fragment_id": matched}
                )
        return httpx2.Response(
            200,
            json={
                "model": "qwen3:4b-actual",
                "done": True,
                "done_reason": "stop",
                "message": {
                    "content": (
                        json.dumps(response_body)
                        if not isinstance(response_body, str)
                        else response_body
                    ),
                    "thinking": "NEVER STORE THIS TRACE",
                },
            },
        )

    original = httpx2.AsyncClient
    monkeypatch.setattr(
        llm.httpx2,
        "AsyncClient",
        lambda **kwargs: original(**kwargs, transport=httpx2.MockTransport(handler)),
    )
    return requests


def test_valid_persistent_results_and_idempotency(client, application, monkeypatch):
    project = setup_project(client)
    requests = mock_ollama(monkeypatch)
    key = str(uuid4())
    response = start(client, project, request_id=key)
    assert response.status_code == 200
    result = response.json()
    assert result["status"] == "succeeded" and result["model"] == "qwen3:4b-actual"
    assert result["input_snapshot"] == SAMPLE and result["project_version"] == 1
    assert result["provider"] == "ollama" and result["stale"] is False
    assert result["suggestions"][0]["requires_confirmation"] is True
    assert result["suggestions"][0]["id"] and "TRACE" not in json.dumps(result)
    assert client.get(f"/api/me/extractions/{result['id']}").json() == result
    assert start(client, project, request_id=key).json() == result
    assert len(requests) == 2  # one capability lookup, one model request
    payload = requests[-1]
    assert payload["think"] is False and payload["stream"] is False
    assert payload["format"]["properties"]["suggestions"]
    assert "evidence_fragment_id" in payload["format"]["$defs"]["EvidenceReference"]["properties"]
    assert payload["options"]["num_predict"] == 2048
    assert [m["role"] for m in payload["messages"]] == ["system", "user"]
    assert start(client, project, request_id=key, output_language="ru").status_code == 409
    newer = start(client, project).json()
    assert newer["id"] != result["id"]
    assert newer["suggestions"][0]["id"] != result["suggestions"][0]["id"]
    assert client.get(f"/api/me/projects/{project['id']}").json() == project
    assert len(client.get(f"/api/me/projects/{project['id']}/extractions").json()["items"]) == 2
    with Session(application.state.engine) as db:
        assert db.scalar(select(func.count()).select_from(SkillSuggestion)) == 2


@pytest.mark.parametrize(
    "output",
    [
        "{broken",
        {},
        {"suggestions": [], "questions": [], "approved": True},
        {
            "suggestions": [
                {
                    **fixture_output("en").model_dump()["suggestions"][0],
                    "source_excerpt": "I deployed Kubernetes.",
                }
            ],
            "questions": [],
        },
        *[
            {
                "suggestions": [
                    {**fixture_output("en").model_dump()["suggestions"][0], **override}
                ],
                "questions": [],
            }
            for override in [
                {"requires_confirmation": False},
                {"requires_confirmation": 1},
                {"evidence_level": "verified"},
                {"canonical_skill": " "},
                {"category": "expert"},
            ]
        ],
    ],
)
def test_invalid_output_never_becomes_empty_success(client, application, monkeypatch, output):
    project = setup_project(client)
    mock_ollama(monkeypatch, output)
    result = start(client, project).json()
    assert result["status"] == "failed" and result["error_code"] == "invalid_output"
    assert result["suggestions"] == []
    assert client.get(f"/api/me/projects/{project['id']}").json() == project
    with Session(application.state.engine) as db:
        assert db.scalar(select(func.count()).select_from(SkillSuggestion)) == 0


def test_omitted_word_in_source_excerpt_is_rejected_and_prompt_preserves_exact_span(
    client, application, monkeypatch
):
    register(client)
    snapshot = {
        "title": "Authentication Log Analyzer",
        "summary": "Our team built a tool for analyzing authentication logs.",
        "personal_role": "Backend Developer",
        "personal_contribution": "I also implemented HTTP endpoints using FastAPI.",
    }
    project = client.post("/api/me/projects", json=snapshot).json()
    output = {
        "suggestions": [
            {
                "canonical_skill": "FastAPI",
                "category": "framework",
                "usage_context": "Implemented HTTP endpoints using FastAPI.",
                # Reproduces the live model's omission of the saved word "also".
                "source_excerpt": "I implemented HTTP endpoints using FastAPI.",
                "evidence_level": "self_reported",
                "confidence_note": "The saved text describes personal endpoint work.",
                "requires_confirmation": True,
            }
        ],
        "questions": [],
    }
    requests = mock_ollama(monkeypatch, output)
    result = start(client, project).json()
    assert result["status"] == "failed" and result["error_code"] == "invalid_output"
    assert result["suggestions"] == []
    prompt = requests[-1]["messages"][0]["content"]
    assert "evidence_fragment_id" in prompt
    assert "source_fragments" in requests[-1]["messages"][-1]["content"]
    with Session(application.state.engine) as db:
        assert db.scalar(select(func.count()).select_from(SkillSuggestion)) == 0


def test_long_source_fragment_is_preserved_when_referenced(client, monkeypatch):
    register(client)
    contribution = (
        "I wrote Python scripts. " + "The project processed records. " * 70
        + "My teammate configured Docker; I did not configure Docker."
    )
    assert 2000 < len(contribution) <= 10_000
    snapshot = {
        "title": "Team project",
        "summary": "Our team built a tool.",
        "personal_role": "Developer",
        "personal_contribution": contribution,
    }
    project = client.post("/api/me/projects", json=snapshot).json()
    mock_ollama(monkeypatch, {
        "suggestions": [{
            "canonical_skill": "Python", "category": "programming_language",
            "usage_context": "Wrote scripts.", "evidence_fragment_id": "f04-p001",
            "evidence_level": "self_reported", "confidence_note": "Personal work was stated.",
            "requires_confirmation": True,
        }],
        "questions": [],
    })
    result = start(client, project).json()
    assert result["status"] == "succeeded"
    assert result["suggestions"][0]["source_excerpt"] == contribution
    assert result["suggestions"][0]["requires_confirmation"] is True
    assert client.get(f"/api/me/extractions/{result['id']}").json() == result
    assert client.get(f"/api/me/projects/{project['id']}/confirmed-skills").json() == []


def test_uncertainty_and_empty_are_valid(client, monkeypatch):
    project = setup_project(client)
    mock_ollama(
        monkeypatch, {"suggestions": [], "questions": ["Which tools did you personally use?"]}
    )
    result = start(client, project).json()
    assert result["status"] == "succeeded" and len(result["questions"]) == 1


@pytest.mark.parametrize("with_suggestion", [False, True])
def test_no_questions_preserves_versions_and_history_on_failure(
    client, monkeypatch, with_suggestion
):
    project = setup_project(client)
    with monkeypatch.context() as old_mock:
        mock_ollama(old_mock, {"suggestions": [], "questions": ["Original clarification?"]})
        old_mock.setattr(extractions, "PROMPT_VERSION", "historical-prompt")
        historical = start(client, project).json()
    assert historical["status"] == "succeeded"
    assert historical["prompt_version"] == "historical-prompt"

    monkeypatch.setattr(extractions, "PROMPT_VERSION", PROMPT_VERSION)
    output = fixture_output("en").model_dump() if with_suggestion else {
        "suggestions": [], "questions": []
    }
    with monkeypatch.context() as current_mock:
        mock_ollama(current_mock, output)
        current = start(client, project).json()
    assert current["status"] == "succeeded" and current["questions"] == []
    assert current["prompt_version"] == PROMPT_VERSION
    assert current["id"] != historical["id"]
    if with_suggestion:
        assert current["suggestions"][0]["requires_confirmation"] is True
        assert current["suggestions"][0]["source_excerpt"] in SAMPLE["personal_contribution"]

    with monkeypatch.context() as failure_mock:
        mock_ollama(failure_mock, status=503)
        failed = start(client, project).json()
    assert failed["status"] == "failed" and failed["error_code"] == "provider_unavailable"
    assert client.get(f"/api/me/projects/{project['id']}").json() == project
    for original in [historical, current]:
        assert client.get(f"/api/me/extractions/{original['id']}").json() == original


@pytest.mark.parametrize(
    "status,expected", [(404, "model_unavailable"), (503, "provider_unavailable")]
)
def test_provider_errors_preserve_draft(client, monkeypatch, status, expected):
    project = setup_project(client)
    mock_ollama(monkeypatch, status=status)
    result = start(client, project).json()
    assert result["error_code"] == expected
    assert "diagnostic" not in json.dumps(result)
    assert client.get(f"/api/me/projects/{project['id']}").json() == project


def test_ac05_overall_timeout_preserves_project(client, application, monkeypatch):
    project = setup_project(client)
    application.state.settings.llm_timeout_seconds = 1
    requests = mock_ollama(monkeypatch, slow=True)
    began = time.monotonic()
    result = start(client, project).json()
    assert time.monotonic() - began < 2.5
    assert result["error_code"] == "extraction_timeout" and result["status"] == "failed"
    assert result["suggestions"] == [] and len(requests) == 2
    assert client.get(f"/api/me/projects/{project['id']}").json() == project
    assert application.state.settings.llm_provider == "ollama"


def test_owner_scope_and_unauthenticated(client, application):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)
    run = start(client, project).json()
    with TestClient(application, headers=ORIGIN) as bob:
        for path in [
            "/api/me/extraction-config",
            f"/api/me/extractions/{run['id']}",
            f"/api/me/projects/{project['id']}/extractions",
        ]:
            assert bob.get(path).status_code == 401
        assert start(bob, project).status_code == 401
        register(bob, "bob@example.com")
        for project_id in [project["id"], "unknown"]:
            assert start(bob, {**project, "id": project_id}).json() == {"code": "project_not_found"}
            response = bob.get(f"/api/me/projects/{project_id}/extractions")
            assert response.status_code == 404 and response.json() == {"code": "project_not_found"}
        for run_id in [run["id"], "unknown"]:
            response = bob.get(f"/api/me/extractions/{run_id}")
            assert response.status_code == 404 and response.json() == {
                "code": "extraction_not_found"
            }


def test_fixture_requires_exact_sample_and_stays_labeled(client, application):
    application.state.settings.llm_provider = "fixture"
    project = setup_project(client)
    assert client.get("/api/me/extraction-config").json()["demo_project"] == SAMPLE
    result = start(client, project, output_language="ru").json()
    assert result["provider"] == "fixture" and result["status"] == "succeeded"
    assert [s["canonical_skill"] for s in result["suggestions"]] == ["Python"]
    assert "Разбор" in result["suggestions"][0]["usage_context"]
    changed = client.patch(
        f"/api/me/projects/{project['id']}", json={"version": 1, "title": "Edited sample"}
    ).json()
    assert start(client, changed).json()["error_code"] == "fixture_mismatch"
    application.state.settings.llm_provider = "ollama"
    reread = client.get(f"/api/me/extractions/{result['id']}").json()
    assert reread["provider"] == "fixture" and reread["stale"] is True
    assert reread["input_snapshot"] == SAMPLE


@pytest.mark.parametrize("operation", ["edit", "delete"])
def test_change_during_processing_no_database_lock(client, application, monkeypatch, operation):
    project = setup_project(client)

    async def inference(settings, snapshot, language):
        with Session(application.state.engine) as db:
            run = db.scalar(select(ExtractionRun))
            assert run.status == "processing"  # committed before inference
            if operation == "edit":
                db.execute(
                    update(Project)
                    .where(Project.id == project["id"])
                    .values(version=2, personal_contribution="New saved contribution")
                )
            else:
                db.execute(delete(Project).where(Project.id == project["id"]))
            db.commit()  # must not be blocked by the extraction request's transaction
        return fixture_output(language), "mock-model"

    monkeypatch.setattr(llm, "extract", inference)
    result = start(client, project)
    if operation == "edit":
        assert result.json()["stale"] and result.json()["input_snapshot"] == SAMPLE
        assert start(client, project).status_code == 409
    else:
        assert result.status_code == 404
        with Session(application.state.engine) as db:
            assert db.scalar(select(func.count()).select_from(ExtractionRun)) == 0
            assert db.scalar(select(func.count()).select_from(SkillSuggestion)) == 0


def test_repeated_click_while_processing_does_not_call_twice(client, monkeypatch):
    project = setup_project(client)
    entered, release = Event(), Event()
    calls = []

    async def inference(settings, snapshot, language):
        calls.append(1)
        entered.set()
        await asyncio.to_thread(release.wait, 5)
        return fixture_output(language), "mock-model"

    monkeypatch.setattr(llm, "extract", inference)
    key = str(uuid4())
    with ThreadPoolExecutor(max_workers=1) as pool:
        pending = pool.submit(start, client, project, request_id=key)
        try:
            assert entered.wait(3)
            duplicate = start(client, project, request_id=key)
            assert duplicate.status_code == 202 and duplicate.json()["status"] == "processing"
            assert len(calls) == 1
        finally:
            release.set()
        final = pending.result(timeout=5).json()
    assert final["id"] == duplicate.json()["id"] and final["status"] == "succeeded"


def test_missing_inputs_and_disabled_cloud(client, application):
    register(client)
    draft = client.post("/api/me/projects", json={"title": "Only title"}).json()
    assert start(client, draft).json() == {"code": "project_incomplete"}
    application.state.settings.llm_provider = "gemini"
    application.state.settings.allow_remote_llm = False
    project = client.post("/api/me/projects", json=SAMPLE).json()
    assert client.get("/api/me/extraction-config").json()["supported"] is False
    assert start(client, project).json()["code"] == "remote_consent_required"
    assert start(client, project, remote_consent=True).json()["error_code"] == "remote_llm_disabled"


@pytest.mark.parametrize(
    "changes",
    [
        {"input_snapshot": SAMPLE},
        {"provider": "fixture"},
        {"owner_user_id": "other"},
        {"project_version": True},
        {"output_language": "fr"},
        {"request_id": "invalid"},
    ],
)
def test_only_saved_input_and_server_provider_are_allowed(client, changes):
    project = setup_project(client)
    assert start(client, project, **changes).status_code == 422
    assert client.get(f"/api/me/projects/{project['id']}/extractions").json()["items"] == []


def test_alias_deduplication_keeps_distinct_tools(client, monkeypatch):
    project = setup_project(client)
    template = fixture_output("en").model_dump()["suggestions"][0]
    # Mechanical normalization test, not a semantic-quality evaluation.
    names = [
        "PYTHON",
        "python",
        "Postgres",
        "PostgreSQL",
        "SQL",
        "React",
        "React Native",
        "Java",
        "JS",
        "JavaScript",
    ]
    mock_ollama(
        monkeypatch,
        {"suggestions": [{**template, "canonical_skill": name} for name in names], "questions": []},
    )
    result = start(client, project).json()
    assert [s["canonical_skill"] for s in result["suggestions"]] == [
        "Python",
        "PostgreSQL",
        "SQL",
        "React",
        "React Native",
        "Java",
        "JavaScript",
    ]


def test_upgrade_phase04_and_restart_interrupted_runs(tmp_path):
    url = f"sqlite:///{(tmp_path / 'upgrade.db').as_posix()}"
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    command.upgrade(config, "0002_projects")
    settings = Settings(_env_file=None, database_url=url, llm_provider="fixture")
    old = create_app(settings)
    with TestClient(old, headers=ORIGIN) as client:
        project = setup_project(client)
        cookie = client.cookies
        account = client.get("/api/auth/me").json()
        command.upgrade(config, "head")
        result = start(client, project).json()
        with Session(old.state.engine) as db:
            db.add(
                ExtractionRun(
                    owner_user_id=account["id"],
                    project_id=project["id"],
                    request_id=str(uuid4()),
                    project_version=1,
                    input_snapshot=SAMPLE,
                    provider="ollama",
                    requested_model="qwen3:4b",
                    prompt_version="test",
                    output_language="en",
                    deadline_at=timestamp() + 300,
                )
            )
            db.commit()
    headers = {**ORIGIN, "X-Expected-User-ID": account["id"]}
    with TestClient(create_app(settings), headers=headers, cookies=cookie) as restarted:
        assert restarted.get("/api/auth/me").json() == account
        assert restarted.get(
            f"/api/me/projects/{project['id']}", headers={"X-Expected-User-ID": account["id"]}
        ).json() == project
        assert restarted.get(f"/api/me/extractions/{result['id']}").json() == result
        rows = restarted.get(f"/api/me/projects/{project['id']}/extractions").json()["items"]
        assert any(
            r["error_code"] == "extraction_interrupted" and r["status"] == "failed" for r in rows
        )
