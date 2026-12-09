"""Voice + telephony seams. Only mocks ship until vendor keys exist.

Real adapters (Sarvam STT/TTS via Pipecat, Exotel/Twilio callbacks) plug in by
implementing these Protocols; selected with HAQ_TELEPHONY / HAQ_SPEECH.
Raw audio is never persisted: adapters hold it in memory per turn only.
"""
from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass, field
from typing import Protocol

log = logging.getLogger(__name__)


class SpeechToText(Protocol):
    def transcribe(self, audio: bytes, lang: str) -> tuple[str, float | None]: ...


class TextToSpeech(Protocol):
    def synthesize(self, text: str, lang: str) -> bytes: ...


class Telephony(Protocol):
    name: str

    def place_call(self, to_e164: str, purpose: str, ref: str | None = None) -> str: ...


@dataclass
class MockTelephony:
    """Records outbound calls instead of dialling (stage uses Browser Mic mode)."""

    name: str = "mock"
    placed: list[dict] = field(default_factory=list)

    def place_call(self, to_e164: str, purpose: str, ref: str | None = None) -> str:
        call_id = f"mock-{uuid.uuid4().hex[:8]}"
        self.placed.append({"call_id": call_id, "to": "XXXXXX" + to_e164[-4:], "purpose": purpose, "ref": ref})
        log.info("mock %s call to XXXXXX%s (ref=%s)", purpose, to_e164[-4:], ref)
        return call_id


_telephony = MockTelephony()


def get_telephony() -> Telephony:
    return _telephony
