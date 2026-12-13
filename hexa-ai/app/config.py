from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Runtime configuration loaded from environment variables or `.env`."""

    app_env: str = Field(default="development", validation_alias="APP_ENV")
    app_reload: bool = Field(default=False, validation_alias="APP_RELOAD")
    gemini_api_key: str = Field(default="", validation_alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-3.5-flash-lite", validation_alias="GEMINI_MODEL")
    gemini_timeout_seconds: float = Field(default=12.0, ge=2.0, le=60.0, validation_alias="GEMINI_TIMEOUT_SECONDS")
    client_url: str = Field(default="http://localhost:5173", validation_alias="CLIENT_URL")
    hexa_api_url: str = Field(default="http://localhost:4000", validation_alias="HEXA_API_URL")
    hexa_account_context_path: str = Field(default="", validation_alias="HEXA_ACCOUNT_CONTEXT_PATH")
    internal_api_secret: str = Field(default="", validation_alias="INTERNAL_API_SECRET")
    trust_proxy_headers: bool = Field(default=False, validation_alias="TRUST_PROXY_HEADERS")
    port: int = Field(default=8000, validation_alias="PORT")
    max_history_messages: int = Field(default=12, ge=0, le=30, validation_alias="MAX_HISTORY_MESSAGES")
    max_message_chars: int = Field(default=4000, ge=100, le=12000, validation_alias="MAX_MESSAGE_CHARS")
    requests_per_minute: int = Field(default=20, ge=1, le=600, validation_alias="REQUESTS_PER_MINUTE")
    behavior_requests_per_minute: int = Field(default=90, ge=1, le=1200, validation_alias="BEHAVIOR_REQUESTS_PER_MINUTE")
    support_requests_per_minute: int = Field(default=60, ge=1, le=1000, validation_alias="SUPPORT_REQUESTS_PER_MINUTE")
    gemini_temperature: float = Field(default=0.2, ge=0, le=2, validation_alias="GEMINI_TEMPERATURE")
    gemini_max_output_tokens: int = Field(default=700, ge=64, le=4096, validation_alias="GEMINI_MAX_OUTPUT_TOKENS")
    hexa_api_timeout_seconds: float = Field(default=5.0, ge=1.0, le=30.0, validation_alias="HEXA_API_TIMEOUT_SECONDS")

    model_config = SettingsConfigDict(
        env_file=(str(BASE_DIR / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
        case_sensitive=False,
    )

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.client_url.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.app_env.strip().lower() == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
