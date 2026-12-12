"""Runtime configuration. Secrets come from the environment / .env only."""
from __future__ import annotations

from datetime import date
from functools import lru_cache

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

DATA_MODE_LABEL = "SJSA / PFMS Sandbox Adapter"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="HAQ_", extra="ignore")

    database_url: str = "sqlite:///./haq.db"
    # HMAC secret for phone hashing and Fernet key for the contact vault.
    phone_hash_secret: str = "dev-only-not-a-secret"
    vault_key: str | None = None
    # "lexicon" (deterministic, offline), "llm" (Claude) or "sarvam"; LLMs fall back to lexicon on error.
    extractor: str = "lexicon"
    llm_model: str = "claude-haiku-5-5"
    sarvam_llm_model: str = "sarvam-105b-conversations"
    # "sarvam" = server STT/TTS for /call; anything else (or no key) = browser speech / text mode.
    voice_provider: str = "mock"
    tts_speaker: str = "priya"
    # Bearer token the hosted Sarvam agent must send to /api/tools/*. Unset = open (local dev only).
    tool_token: str | None = None  # Bulbul v3 female "Sevika" voice
    sarvam_api_key: str | None = Field(default=None, validation_alias="SARVAM_API_KEY")
    # Missed-call → instant Sarvam outbound callback.
    sarvam_org_id: str | None = Field(default=None, validation_alias="SARVAM_ORG_ID")
    sarvam_workspace_id: str | None = Field(default=None, validation_alias="SARVAM_WORKSPACE_ID")
    sarvam_connection_id: str | None = Field(default=None, validation_alias="SARVAM_CONNECTION_ID")
    agent_phone: str | None = Field(default=None, validation_alias="HAQ_AGENT_PHONE")
    sarvam_app_id: str = Field(default="Haq-Sevika--81e14c82-1cc4", validation_alias="SARVAM_APP_ID")
    sarvam_app_version: int = Field(default=4, validation_alias="SARVAM_APP_VERSION")
    # mock (= console) records only; fast2sms / twilio also send for real, in the background.
    sms_provider: str = Field(default="mock", validation_alias=AliasChoices("SMS_PROVIDER", "HAQ_SMS_PROVIDER"))
    fast2sms_api_key: str | None = Field(default=None, validation_alias="FAST2SMS_API_KEY")
    twilio_account_sid: str | None = Field(default=None, validation_alias="TWILIO_ACCOUNT_SID")
    twilio_auth_token: str | None = Field(default=None, validation_alias="TWILIO_AUTH_TOKEN")
    twilio_from: str | None = Field(default=None, validation_alias="TWILIO_FROM_NUMBER")
    # Fixed demo clock (YYYY-MM-DD). None = real date.
    demo_today: date | None = date(2026, 12, 10)
    # Comma-separated browser origins allowed to call the API (add the Vercel dashboard URL in prod).
    cors_origins: str = "http://localhost:3000"

    # Thresholds
    ood_threshold: float = 0.5
    slot_confidence_min: float = 0.6
    cluster_min_cases: int = 3
    cluster_window_days: int = 14


@lru_cache
def get_settings() -> Settings:
    return Settings()


def today() -> date:
    s = get_settings()
    return s.demo_today or date.today()
