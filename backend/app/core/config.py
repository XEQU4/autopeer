from pathlib import Path
from typing import Literal

from pydantic import AnyHttpUrl, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Server-only configuration for explicitly selected AI providers."""

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[3] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    llm_provider: Literal["ollama", "gemini", "fixture"] = "ollama"
    ollama_base_url: AnyHttpUrl = "http://127.0.0.1:11434"
    ollama_model: str = "qwen3:4b"
    gemini_api_key: SecretStr = SecretStr("")
    gemini_model: str = "gemini-2.5-flash-lite"
    llm_timeout_seconds: int = Field(default=90, gt=0)
    allow_remote_llm: bool = False

    database_url: str = "sqlite:///./data/autopeer.db"
    trusted_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    # Local HTTP demo only. Set true when serving over HTTPS.
    session_cookie_secure: bool = False

    # Authentication throttling (in-process; one API process is the supported deployment).
    auth_attempts_per_client: int = Field(default=30, gt=0)
    auth_client_window_seconds: int = Field(default=300, gt=0)
    login_failures_per_email: int = Field(default=5, gt=0)
    login_failure_window_seconds: int = Field(default=900, gt=0)
