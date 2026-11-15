import ipaddress
import json
import re
from asyncio import sleep

import httpx2

from app.extraction_schemas import (
    ExtractionOutput,
    ModelExtractionOutput,
    build_source_fragments,
    resolve_evidence,
    validate_evidence,
)
from app.services.extraction_fixture import FIXTURE_MODEL, SAMPLE, fixture_output
from app.services.extraction_prompt import messages


class ExtractionFailure(Exception):
    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


def processing_timeout(settings) -> int:
    # One local request, never an unbounded worker. Preserve the configured value below this cap.
    return min(settings.llm_timeout_seconds, 300)


def local_host(host: str) -> bool:
    if host in {"localhost", "host.docker.internal"}:
        return True
    try:
        address = ipaddress.ip_address(host)
        return address.is_loopback or address.is_private
    except ValueError:
        return False


def provider_config_error(settings) -> str | None:
    if settings.llm_provider != "gemini":
        return None
    if not settings.allow_remote_llm:
        return "remote_llm_disabled"
    if not settings.gemini_api_key.get_secret_value().strip():
        return "gemini_key_missing"
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}", settings.gemini_model):
        return "model_unavailable"
    return None


def gemini_schema(value):
    """Convert Pydantic JSON Schema to Gemini's documented supported subset.

    The complete strict schema is still enforced locally after the response.
    """
    if isinstance(value, list):
        return [gemini_schema(item) for item in value]
    if not isinstance(value, dict):
        return value
    result = {
        key: gemini_schema(item)
        for key, item in value.items()
        # Gemini 3.5 Flash-Lite rejected this schema with maxItems (HTTP 400).
        # Pydantic still enforces the original array limits after generation.
        if key not in {"minLength", "maxLength", "maxItems", "const"}
    }
    if "const" in value and isinstance(value["const"], str):
        result["enum"] = [value["const"]]
    return result


async def extract_gemini(settings, snapshot: dict, language: str) -> tuple[ExtractionOutput, str]:
    error = provider_config_error(settings)
    if error:
        raise ExtractionFailure(error)
    fragments = build_source_fragments(snapshot)
    schema = ModelExtractionOutput.model_json_schema()
    prompt = messages(snapshot, language, schema, fragments)
    if len(json.dumps(prompt, ensure_ascii=False).encode()) > 14000:
        raise ExtractionFailure("extraction_input_too_long")
    payload = {
        "systemInstruction": {"parts": [{"text": prompt[0]["content"]}]},
        "contents": [{"role": "user", "parts": [{"text": prompt[1]["content"]}]}],
        "generationConfig": {
            "temperature": 0,
            "maxOutputTokens": 8192,
            "responseMimeType": "application/json",
            "responseJsonSchema": gemini_schema(schema),
        },
    }
    try:
        async with httpx2.AsyncClient(
            base_url="https://generativelanguage.googleapis.com",
            timeout=processing_timeout(settings), trust_env=False, follow_redirects=False,
        ) as client:
            for attempt in range(3):
                response = await client.post(
                    f"/v1beta/models/{settings.gemini_model}:generateContent",
                    headers={"x-goog-api-key": settings.gemini_api_key.get_secret_value()},
                    json=payload,
                )
                if response.status_code != 503 or attempt == 2:
                    break
                # The enclosing extraction deadline also covers these waits.
                await sleep(2**attempt)
        if response.status_code == 503:
            raise ExtractionFailure("gemini_service_unavailable")
        if response.status_code in {401, 403}:
            raise ExtractionFailure("gemini_auth_failed")
        if response.status_code == 400 and len(response.content) <= 1_000_000:
            try:
                details = response.json()["error"]["details"]
                if any(item.get("reason") == "API_KEY_INVALID" for item in details):
                    raise ExtractionFailure("gemini_auth_failed")
            except (ValueError, KeyError, TypeError, AttributeError):
                pass
        if response.status_code == 429:
            raise ExtractionFailure("gemini_quota_exceeded")
        if response.status_code == 404:
            raise ExtractionFailure("model_unavailable")
        if response.status_code != 200:
            raise ExtractionFailure("provider_unavailable")
        if len(response.content) > 1_000_000:
            raise ExtractionFailure("invalid_output")
        result = response.json()
        candidates = result.get("candidates", [])
        if not candidates and result.get("promptFeedback", {}).get("blockReason"):
            raise ExtractionFailure("gemini_response_blocked")
        if len(candidates) != 1:
            raise ExtractionFailure("invalid_output")
        candidate = candidates[0]
        if candidate.get("finishReason") in {"SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII"}:
            raise ExtractionFailure("gemini_response_blocked")
        if candidate.get("finishReason") != "STOP":
            raise ExtractionFailure("invalid_output")
        parts = candidate["content"]["parts"]
        content = "".join(part.get("text", "") for part in parts if not part.get("thought"))
        if not content or len(content) > 64_000:
            raise ExtractionFailure("invalid_output")
        output = ModelExtractionOutput.model_validate(json.loads(content))
        return resolve_evidence(output, fragments), settings.gemini_model
    except httpx2.TimeoutException:
        raise ExtractionFailure("extraction_timeout") from None
    except httpx2.RequestError:
        raise ExtractionFailure("provider_unavailable") from None
    except (ValueError, KeyError, TypeError, AttributeError):
        raise ExtractionFailure("invalid_output") from None


async def extract(settings, snapshot: dict, language: str) -> tuple[ExtractionOutput, str]:
    if settings.llm_provider == "fixture":
        if snapshot != SAMPLE:
            raise ExtractionFailure("fixture_mismatch")
        return validate_evidence(fixture_output(language), snapshot), FIXTURE_MODEL
    if settings.llm_provider == "gemini":
        return await extract_gemini(settings, snapshot, language)
    if settings.llm_provider != "ollama":
        raise ExtractionFailure("unsupported_provider")
    if not local_host(settings.ollama_base_url.host or ""):
        raise ExtractionFailure("local_provider_required")
    try:
        async with httpx2.AsyncClient(
            base_url=str(settings.ollama_base_url).rstrip("/"),
            timeout=processing_timeout(settings),
            trust_env=False,
            follow_redirects=False,
        ) as client:
            show = await client.post("/api/show", json={"model": settings.ollama_model})
            if show.status_code == 404:
                raise ExtractionFailure("model_unavailable")
            if show.status_code != 200:
                raise ExtractionFailure("provider_unavailable")
            metadata = show.json()
            if metadata.get("remote_model") or metadata.get("remote_host"):
                raise ExtractionFailure("unsupported_provider")
            schema = ModelExtractionOutput.model_json_schema()
            fragments = build_source_fragments(snapshot)
            payload = {
                "model": settings.ollama_model,
                "stream": False,
                "format": schema,
                "messages": messages(snapshot, language, schema, fragments),
                "options": {"temperature": 0, "num_predict": 2048, "num_ctx": 16384},
            }
            # Conservative byte budget keeps the whole prompt within context, even for
            # byte-level tokenization; never silently truncate the saved input.
            if len(json.dumps(payload["messages"], ensure_ascii=False).encode()) > 14000:
                raise ExtractionFailure("extraction_input_too_long")
            # Prefer advertised controls. The installed Ollama 0.40.0 / Qwen3 reports
            # [true] yet accepts think=false (live-tested, with no thinking returned).
            # Keep this compatibility exception family-specific, never for named levels.
            thinking = metadata.get("thinking", {})
            family = metadata.get("details", {}).get("family")
            if any(value is False for value in thinking.get("values", [])) or (
                "thinking" in metadata.get("capabilities", [])
                and (
                    (not thinking and family in {"qwen3", "qwen3moe"})
                    or (family == "qwen3" and thinking.get("values") == [True])
                )
            ):
                payload["think"] = False
            response = await client.post("/api/chat", json=payload)
            if response.status_code == 404:
                raise ExtractionFailure("model_unavailable")
            if response.status_code != 200:
                raise ExtractionFailure("provider_unavailable")
            if len(response.content) > 1_000_000:
                raise ExtractionFailure("invalid_output")
            result = response.json()
            # Deliberately ignore message.thinking, provider errors, and raw diagnostic data.
            if result.get("done") is not True or result.get("done_reason") != "stop":
                raise ExtractionFailure("invalid_output")
            content = result["message"]["content"]
            model = result["model"]
            if not isinstance(content, str) or len(content) > 64_000:
                raise ExtractionFailure("invalid_output")
            if not isinstance(model, str) or not model.strip() or len(model) > 200:
                raise ExtractionFailure("invalid_output")
            output = ModelExtractionOutput.model_validate(json.loads(content))
            return resolve_evidence(output, fragments), model
    except httpx2.TimeoutException:
        raise ExtractionFailure("extraction_timeout") from None
    except httpx2.RequestError:
        raise ExtractionFailure("provider_unavailable") from None
    except (ValueError, KeyError, TypeError, AttributeError):
        raise ExtractionFailure("invalid_output") from None
