import socket

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import app


def test_health_needs_no_external_services(monkeypatch):
    def reject_connection(*args, **kwargs):
        raise AssertionError("Health must not open an external connection")

    with TestClient(app) as client:
        # Windows asyncio creates an internal socket pair on entering TestClient.
        # Block connections only after its event loop has been initialized.
        monkeypatch.setattr(socket.socket, "connect", reject_connection)
        response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_unknown_api_route_is_json_404():
    with TestClient(app) as client:
        response = client.get("/api/missing")
    assert response.status_code == 404
    assert response.headers["content-type"] == "application/json"
    assert response.json() == {"detail": "Not Found"}


def test_settings_parse_server_environment_without_a_key(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("ALLOW_REMOTE_LLM", "false")
    monkeypatch.setenv("LLM_TIMEOUT_SECONDS", "30")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    settings = Settings(_env_file=None)
    assert settings.llm_provider == "gemini"
    assert settings.allow_remote_llm is False
    assert settings.llm_timeout_seconds == 30
    assert settings.gemini_api_key.get_secret_value() == ""
