import ipaddress
import json

import httpx2

from app.extraction_schemas import ExtractionOutput, validate_evidence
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


async def extract(settings, snapshot: dict, language: str) -> tuple[ExtractionOutput, str]:
    if settings.llm_provider == "fixture":
        if snapshot != SAMPLE:
            raise ExtractionFailure("fixture_mismatch")
        return validate_evidence(fixture_output(language), snapshot), FIXTURE_MODEL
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
            schema = ExtractionOutput.model_json_schema()
            payload = {
                "model": settings.ollama_model,
                "stream": False,
                "format": schema,
                "messages": messages(snapshot, language, schema),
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
            output = ExtractionOutput.model_validate(json.loads(content))
            return validate_evidence(output, snapshot), model
    except httpx2.TimeoutException:
        raise ExtractionFailure("extraction_timeout") from None
    except httpx2.RequestError:
        raise ExtractionFailure("provider_unavailable") from None
    except (ValueError, KeyError, TypeError, AttributeError):
        raise ExtractionFailure("invalid_output") from None
