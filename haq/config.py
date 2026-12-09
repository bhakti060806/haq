"""Runtime configuration. Secrets come from the environment / .env only."""
from __future__ import annotations

from datetime import date
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

DATA_MODE_LABEL = "SJSA / PFMS Sandbox Adapter"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="HAQ_", extra="ignore")

    database_url: str = "sqlite:///./haq.db"
    # HMAC secret for phone hashing and Fernet key for the contact vault.
    phone_hash_secret: str = "dev-only-not-a-secret"
    vault_key: str | None = None
    # "lexicon" (deterministic, offline) or "llm" (Claude, lexicon fallback on error).
    extractor: str = "lexicon"
    llm_model: str = "claude-haiku-5-5"
    sms_provider: str = "console"  # console | fast2sms | twilio
    # Fixed demo clock (YYYY-MM-DD). None = real date.
    demo_today: date | None = date(2026, 12, 10)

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
