import asyncio
import json

import httpx2
import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.extraction_schemas import ModelExtractionOutput, build_source_fragments, resolve_evidence
from app.services import llm
from app.services.extraction_fixture import SAMPLE


@pytest.mark.parametrize(
    "thinking,expected",
    [
        ({"thinking": {"values": [True, False]}}, False),
        ({"thinking": {"values": ["low", "medium", "high"]}}, None),
        ({"capabilities": ["thinking"], "details": {"family": "qwen3"}}, False),
        ({"capabilities": ["thinking"], "details": {"family": "different"}}, None),
        ({"thinking": {"values": [True]}, "capabilities": ["thinking"],
          "details": {"family": "qwen3"}}, False),
        ({"thinking": {"values": [True]}, "capabilities": ["thinking"],
          "details": {"family": "different"}}, None),
        ({"thinking": {"values": ["low", "high"]}, "capabilities": ["thinking"],
          "details": {"family": "qwen3"}}, None),
    ],
)
def test_thinking_compatibility_and_empty_success(monkeypatch, thinking, expected):
    calls = []

    def handler(request):
        if request.url.path == "/api/show":
            return httpx2.Response(200, json=thinking)
        calls.append(json.loads(request.content))
        return httpx2.Response(
            200,
            json={
                "model": "test-model",
                "done": True,
                "done_reason": "stop",
                "message": {
                    "content": '{"suggestions":[],"questions":[]}',
                    "thinking": "private trace",
                },
            },
        )

    original = httpx2.AsyncClient
    monkeypatch.setattr(
        llm.httpx2,
        "AsyncClient",
        lambda **kwargs: original(**kwargs, transport=httpx2.MockTransport(handler)),
    )
    output, model = asyncio.run(llm.extract(Settings(_env_file=None), SAMPLE, "en"))
    assert not output.suggestions and not output.questions and model == "test-model"
    assert calls[0].get("think") is expected
    if expected is None:
        assert "think" not in calls[0]


@pytest.mark.parametrize(
    "response",
    [
        {"done": False},
        {"done": True, "done_reason": "length"},
        {
            "done": True,
            "done_reason": "stop",
            "model": "test",
            "message": {"thinking": "not content"},
        },
    ],
)
def test_truncated_or_missing_content_rejected(monkeypatch, response):
    def handler(request):
        return httpx2.Response(200, json={} if request.url.path == "/api/show" else response)

    original = httpx2.AsyncClient
    monkeypatch.setattr(
        llm.httpx2,
        "AsyncClient",
        lambda **kwargs: original(**kwargs, transport=httpx2.MockTransport(handler)),
    )
    with pytest.raises(llm.ExtractionFailure, match="invalid_output"):
        asyncio.run(llm.extract(Settings(_env_file=None), SAMPLE, "en"))


def test_connection_failure_is_not_fixture(monkeypatch):
    def handler(request):
        raise httpx2.ConnectError("private diagnostic")

    original = httpx2.AsyncClient
    monkeypatch.setattr(
        llm.httpx2,
        "AsyncClient",
        lambda **kwargs: original(**kwargs, transport=httpx2.MockTransport(handler)),
    )
    with pytest.raises(llm.ExtractionFailure, match="provider_unavailable"):
        asyncio.run(llm.extract(Settings(_env_file=None), SAMPLE, "en"))


def test_remote_ollama_address_does_not_receive_input():
    settings = Settings(_env_file=None, ollama_base_url="https://example.com")
    with pytest.raises(llm.ExtractionFailure, match="local_provider_required"):
        asyncio.run(llm.extract(settings, SAMPLE, "en"))


def test_reference_resolves_exact_original_multiline_and_russian_text():
    snapshot = {
        "title": "Логи",
        "summary": "Команда создала сервис.\nОн анализирует логи.",
        "personal_role": "Разработчик",
        "personal_contribution": "Я также настроил FastAPI.\nЯ не использовал Docker.",
    }
    fragments = build_source_fragments(snapshot)
    reference = next(
        key for key, item in fragments.items()
        if item["source_field"] == "personal_contribution"
    )
    output = ModelExtractionOutput.model_validate({
        "suggestions": [{
            "canonical_skill": "FastAPI", "category": "framework",
            "usage_context": "Создал endpoint.", "evidence_fragment_id": reference,
            "evidence_level": "self_reported", "confidence_note": "Personal work is stated.",
            "requires_confirmation": True,
        }], "questions": [],
    })
    resolved = resolve_evidence(output, fragments)
    assert resolved.suggestions[0].source_excerpt == (
        "Я также настроил FastAPI.\nЯ не использовал Docker."
    )
    assert resolved.suggestions[0].requires_confirmation is True


def test_valid_reference_preserves_also_and_source_field():
    text = "I also implemented FastAPI endpoints.\nMy teammate configured Docker."
    fragments = build_source_fragments({
        "title": "Team API", "summary": "A web API.", "personal_role": "Developer",
        "personal_contribution": text,
    })
    reference = next(
        key for key, item in fragments.items()
        if item["source_field"] == "personal_contribution"
    )
    output = ModelExtractionOutput.model_validate({
        "suggestions": [{
            "canonical_skill": "FastAPI", "category": "framework",
            "usage_context": "Implemented API endpoints.",
            "evidence_fragment_id": reference,
            "evidence_level": "self_reported",
            "confidence_note": "The project text states personal endpoint work.",
            "requires_confirmation": True,
        }],
        "questions": [],
    })
    resolved = resolve_evidence(output, fragments)
    assert fragments[reference]["source_field"] == "personal_contribution"
    assert resolved.suggestions[0].source_excerpt == text


@pytest.mark.parametrize("reference", ["unknown", ""])
def test_invalid_reference_is_rejected(reference):
    fragments = build_source_fragments(SAMPLE)
    data = {
        "suggestions": [{"canonical_skill": "Python", "category": "programming_language",
            "usage_context": "Used Python.", "evidence_fragment_id": reference,
            "evidence_level": "self_reported", "confidence_note": "Personal use stated.",
            "requires_confirmation": True}], "questions": [],
    }
    if reference == "":
        with pytest.raises(ValidationError):
            ModelExtractionOutput.model_validate(data)
    else:
        with pytest.raises(ValueError, match="unknown_evidence_reference"):
            resolve_evidence(ModelExtractionOutput.model_validate(data), fragments)


def test_missing_reference_is_rejected():
    with pytest.raises(ValidationError):
        ModelExtractionOutput.model_validate({"suggestions": [{
            "canonical_skill": "Python", "category": "programming_language",
            "usage_context": "Used Python.", "evidence_level": "self_reported",
            "confidence_note": "Personal use stated.", "requires_confirmation": True,
        }], "questions": []})
