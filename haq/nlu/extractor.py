"""Extractor facade: Claude or Sarvam when configured, lexicon otherwise / on any failure."""
from __future__ import annotations

import logging

from haq.config import get_settings
from haq.engine.types import SymptomProfile
from haq.nlu import lexicon
from haq.privacy.redact import redact

log = logging.getLogger(__name__)


def extract_profile(turns: list[tuple[str, str]], mode: str | None = None) -> SymptomProfile:
    turns = [(q, redact(t)) for q, t in turns]
    mode = mode or get_settings().extractor
    if mode in ("llm", "sarvam"):
        try:
            from haq.nlu import llm_claude, llm_sarvam

            return (llm_sarvam if mode == "sarvam" else llm_claude).extract(turns)
        except Exception as exc:  # network, auth, refusal, schema — fall back, never block a call
            log.warning("LLM extractor failed (%s); using lexicon", type(exc).__name__)
    return lexicon.extract(turns)
