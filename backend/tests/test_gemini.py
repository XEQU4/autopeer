import asyncio
import json
from uuid import uuid4

import httpx2
import pytest
from pydantic import SecretStr
from test_accounts import application as application
from test_accounts import client as client
from test_accounts import register

from app.core.config import Settings
from app.extraction_schemas import ModelExtractionOutput
from app.services import llm
from app.services.extraction_fixture import SAMPLE


def gemini_settings(**overrides):
    values = {
        "llm_provider": "gemini", "allow_remote_llm": True,
        "gemini_api_key": "synthetic-key", "gemini_model": "gemini-2.5-flash-lite",
    }
    return Settings(_env_file=None, **(values | overrides))


def valid_content(**changes):
    suggestion = {
        "canonical_skill": "Python", "category": "programming_language",
        "usage_context": "Wrote scripts.", "evidence_fragment_id": "f04-p001",
        "evidence_level": "self_reported", "confidence_note": "Personal work is stated.",
        "requires_confirmation": True,
    }
    return {"suggestions": [suggestion | changes], "questions": []}


def gemini_response(content=None, reason="STOP"):
    text = json.dumps(valid_content() if content is None else content)
    return {"candidates": [{
        "finishReason": reason,
        "content": {"parts": [{"text": text}]},
    }]}


def install_transport(monkeypatch, handler):
    original = httpx2.AsyncClient
    monkeypatch.setattr(
        llm.httpx2, "AsyncClient",
        lambda **kwargs: original(**kwargs, transport=httpx2.MockTransport(handler)),
    )


def test_gemini_request_uses_server_key_and_validates_reference(monkeypatch):
    requests = []

    def handler(request):
        requests.append(request)
        return httpx2.Response(200, json=gemini_response())

    install_transport(monkeypatch, handler)
    output, model = asyncio.run(llm.extract(gemini_settings(), SAMPLE, "en"))
    assert model == "gemini-2.5-flash-lite"
    assert len(requests) == 1
    request = requests[0]
    assert request.url.host == "generativelanguage.googleapis.com"
    assert request.url.path == "/v1beta/models/gemini-2.5-flash-lite:generateContent"
    assert "synthetic-key" not in str(request.url)
    assert request.headers["x-goog-api-key"] == "synthetic-key"
    body = json.loads(request.content)
    assert body["generationConfig"]["responseMimeType"] == "application/json"
    schema = body["generationConfig"]["responseJsonSchema"]
    assert '"const"' not in json.dumps(schema)
    assert '"maxLength"' not in json.dumps(schema)
    assert '"maxItems"' not in json.dumps(schema)
    original_schema = ModelExtractionOutput.model_json_schema()
    assert original_schema["properties"]["suggestions"]["maxItems"] == 20
    assert original_schema["properties"]["questions"]["maxItems"] == 8
    assert output.suggestions[0].source_excerpt == SAMPLE["personal_contribution"]
    assert output.suggestions[0].requires_confirmation is True


@pytest.mark.parametrize("field,items", [
    ("suggestions", [valid_content()["suggestions"][0]] * 21),
    ("questions", ["Question?"] * 9),
])
def test_gemini_rejects_oversized_arrays_after_schema_conversion(monkeypatch, field, items):
    content = valid_content() | {field: items}
    install_transport(
        monkeypatch, lambda _request: httpx2.Response(200, json=gemini_response(content))
    )
    with pytest.raises(llm.ExtractionFailure, match="invalid_output"):
        asyncio.run(llm.extract(gemini_settings(), SAMPLE, "en"))


@pytest.mark.parametrize(
    "status,response,code",
    [
        (401, {}, "gemini_auth_failed"),
        (403, {}, "gemini_auth_failed"),
        (400, {"error": {"details": [{"reason": "API_KEY_INVALID"}]}}, "gemini_auth_failed"),
        (400, {}, "provider_unavailable"),
        (429, {}, "gemini_quota_exceeded"),
        (404, {}, "model_unavailable"),
        (500, {}, "provider_unavailable"),
        (200, gemini_response(reason="MAX_TOKENS"), "invalid_output"),
        (200, gemini_response(reason="SAFETY"), "gemini_response_blocked"),
        (200, {"promptFeedback": {"blockReason": "SAFETY"}}, "gemini_response_blocked"),
        (200, gemini_response(valid_content(evidence_fragment_id="unknown")), "invalid_output"),
        (200, gemini_response(valid_content(requires_confirmation=False)), "invalid_output"),
    ],
)
def test_gemini_failures_do_not_fallback(monkeypatch, status, response, code):
    calls = []

    def handler(request):
        calls.append(request.url.host)
        return httpx2.Response(status, json=response)

    install_transport(monkeypatch, handler)
    with pytest.raises(llm.ExtractionFailure, match=code):
        asyncio.run(llm.extract(gemini_settings(), SAMPLE, "en"))
    assert calls == ["generativelanguage.googleapis.com"]


@pytest.mark.parametrize("error,code", [
    (httpx2.ConnectError, "provider_unavailable"),
    (httpx2.ReadTimeout, "extraction_timeout"),
])
def test_gemini_does_not_retry_network_or_timeout_errors(monkeypatch, error, code):
    calls, waits = [], []

    async def no_wait(seconds):
        waits.append(seconds)

    def handler(request):
        calls.append(request.url.host)
        raise error("private diagnostic", request=request)

    monkeypatch.setattr(llm, "sleep", no_wait)
    install_transport(monkeypatch, handler)
    with pytest.raises(llm.ExtractionFailure, match=f"^{code}$"):
        asyncio.run(llm.extract(gemini_settings(), SAMPLE, "en"))
    assert calls == ["generativelanguage.googleapis.com"] and waits == []


def test_gemini_retries_only_503_with_identical_request(monkeypatch):
    requests = []
    waits = []

    async def no_wait(seconds):
        waits.append(seconds)

    def handler(request):
        requests.append((request.url, request.content))
        return httpx2.Response(503) if len(requests) == 1 else httpx2.Response(
            200, json=gemini_response()
        )

    monkeypatch.setattr(llm, "sleep", no_wait)
    install_transport(monkeypatch, handler)
    result, model = asyncio.run(llm.extract(gemini_settings(), SAMPLE, "en"))
    assert model == "gemini-2.5-flash-lite"
    assert [item.canonical_skill for item in result.suggestions] == ["Python"]
    assert len(requests) == 2 and requests[0] == requests[1]
    assert waits == [1]


def test_gemini_exhausts_only_two_503_retries(monkeypatch):
    calls, waits = [], []

    async def no_wait(seconds):
        waits.append(seconds)

    def handler(request):
        calls.append(request.url.host)
        return httpx2.Response(503, text="private diagnostic")

    monkeypatch.setattr(llm, "sleep", no_wait)
    install_transport(monkeypatch, handler)
    with pytest.raises(llm.ExtractionFailure, match="^gemini_service_unavailable$"):
        asyncio.run(llm.extract(gemini_settings(), SAMPLE, "en"))
    assert calls == ["generativelanguage.googleapis.com"] * 3
    assert waits == [1, 2]


def test_cancelling_gemini_retry_wait_stops_further_requests(monkeypatch):
    calls = []

    async def check():
        waiting = asyncio.Event()

        async def pause(_seconds):
            waiting.set()
            await asyncio.Event().wait()

        def handler(request):
            calls.append(request.url.host)
            return httpx2.Response(503)

        monkeypatch.setattr(llm, "sleep", pause)
        install_transport(monkeypatch, handler)
        task = asyncio.create_task(llm.extract(gemini_settings(), SAMPLE, "en"))
        await waiting.wait()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(check())
    assert calls == ["generativelanguage.googleapis.com"]


@pytest.mark.parametrize(
    "settings,code",
    [
        (gemini_settings(allow_remote_llm=False), "remote_llm_disabled"),
        (gemini_settings(gemini_api_key=""), "gemini_key_missing"),
        (gemini_settings(gemini_model="../../bad"), "model_unavailable"),
    ],
)
def test_gemini_configuration_rejected_without_network(monkeypatch, settings, code):
    def forbidden(*_args, **_kwargs):
        raise AssertionError("Network must not be used")

    monkeypatch.setattr(llm.httpx2, "AsyncClient", forbidden)
    with pytest.raises(llm.ExtractionFailure, match=code):
        asyncio.run(llm.extract(settings, SAMPLE, "en"))


def test_gemini_consent_required_and_result_persisted(client, application, monkeypatch):
    register(client)
    settings = application.state.settings
    settings.llm_provider = "gemini"
    settings.allow_remote_llm = True
    settings.gemini_api_key = SecretStr("synthetic-key")
    settings.gemini_model = "gemini-2.5-flash-lite"
    calls = []

    def handler(request):
        calls.append(request.url.host)
        return httpx2.Response(200, json=gemini_response())

    install_transport(monkeypatch, handler)
    config = client.get("/api/me/extraction-config")
    assert config.json()["supported"] is True
    assert "synthetic-key" not in config.text
    project = client.post("/api/me/projects", json=SAMPLE).json()
    endpoint = f"/api/me/projects/{project['id']}/extractions"
    body = {"request_id": str(uuid4()), "project_version": 1, "output_language": "en"}
    assert client.post(endpoint, json=body).json() == {"code": "remote_consent_required"}
    assert client.post(endpoint, json=body | {"remote_consent": "true"}).status_code == 422
    assert calls == []
    assert client.get(endpoint).json()["items"] == []
    result = client.post(endpoint, json=body | {"remote_consent": True}).json()
    assert result["status"] == "succeeded" and result["provider"] == "gemini"
    assert result["suggestions"][0]["source_excerpt"] == SAMPLE["personal_contribution"]
    assert result["suggestions"][0]["requires_confirmation"] is True
    assert client.get(f"/api/me/extractions/{result['id']}").json() == result
    assert client.get(f"/api/me/projects/{project['id']}/confirmed-skills").json() == []
    assert calls == ["generativelanguage.googleapis.com"]


def test_gemini_503_then_success_creates_only_one_successful_run(client, application, monkeypatch):
    register(client)
    settings = application.state.settings
    settings.llm_provider = "gemini"
    settings.allow_remote_llm = True
    settings.gemini_api_key = SecretStr("synthetic-key")
    settings.gemini_model = "gemini-2.5-flash-lite"
    calls = []

    async def no_wait(_seconds):
        return None

    def handler(request):
        calls.append(request.url.host)
        return httpx2.Response(503) if len(calls) == 1 else httpx2.Response(
            200, json=gemini_response()
        )

    monkeypatch.setattr(llm, "sleep", no_wait)
    install_transport(monkeypatch, handler)
    project = client.post("/api/me/projects", json=SAMPLE).json()
    endpoint = f"/api/me/projects/{project['id']}/extractions"
    result = client.post(endpoint, json={
        "request_id": str(uuid4()), "project_version": 1,
        "output_language": "en", "remote_consent": True,
    }).json()
    assert result["status"] == "succeeded"
    assert result["suggestions"][0]["source_excerpt"] == SAMPLE["personal_contribution"]
    assert calls == ["generativelanguage.googleapis.com"] * 2
    assert client.get(endpoint).json()["items"] == [result]


def test_gemini_exhausted_retries_persist_one_failed_run_and_keep_previous_result(
    client, application, monkeypatch
):
    register(client)
    settings = application.state.settings
    settings.llm_provider = "gemini"
    settings.allow_remote_llm = True
    settings.gemini_api_key = SecretStr("synthetic-key")
    settings.gemini_model = "gemini-2.5-flash-lite"
    calls = []

    async def no_wait(_seconds):
        return None

    def handler(request):
        calls.append(request.url.host)
        return httpx2.Response(200, json=gemini_response()) if len(calls) == 1 else httpx2.Response(
            503, text="private diagnostic"
        )

    monkeypatch.setattr(llm, "sleep", no_wait)
    install_transport(monkeypatch, handler)
    project = client.post("/api/me/projects", json=SAMPLE).json()
    endpoint = f"/api/me/projects/{project['id']}/extractions"

    def start():
        return client.post(endpoint, json={
            "request_id": str(uuid4()), "project_version": 1,
            "output_language": "en", "remote_consent": True,
        })

    success = start().json()
    assert success["status"] == "succeeded"
    failure = start().json()
    assert failure["status"] == "failed"
    assert failure["error_code"] == "gemini_service_unavailable"
    assert failure["suggestions"] == []
    assert "private diagnostic" not in json.dumps(failure)
    assert len(calls) == 4  # One successful run, one failed run with two retries.
    assert client.get(f"/api/me/extractions/{success['id']}").json() == success
    assert client.get(f"/api/me/extractions/{failure['id']}").json() == failure
    assert len(client.get(endpoint).json()["items"]) == 2
    assert client.get(f"/api/me/projects/{project['id']}").json() == project


def test_gemini_retry_wait_obeys_application_deadline(client, application, monkeypatch):
    register(client)
    settings = application.state.settings
    settings.llm_provider = "gemini"
    settings.allow_remote_llm = True
    settings.gemini_api_key = SecretStr("synthetic-key")
    settings.gemini_model = "gemini-2.5-flash-lite"
    settings.llm_timeout_seconds = 1
    calls = []

    async def blocked_wait(_seconds):
        await asyncio.Event().wait()

    def handler(request):
        calls.append(request.url.host)
        return httpx2.Response(503)

    monkeypatch.setattr(llm, "sleep", blocked_wait)
    install_transport(monkeypatch, handler)
    project = client.post("/api/me/projects", json=SAMPLE).json()
    endpoint = f"/api/me/projects/{project['id']}/extractions"
    response = client.post(endpoint, json={
        "request_id": str(uuid4()), "project_version": 1,
        "output_language": "en", "remote_consent": True,
    })
    assert response.status_code == 200
    result = response.json()
    assert result["status"] == "failed" and result["error_code"] == "extraction_timeout"
    assert result["suggestions"] == []
    assert calls == ["generativelanguage.googleapis.com"]
    assert client.get(f"/api/me/extractions/{result['id']}").json() == result
