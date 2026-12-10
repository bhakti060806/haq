"""Voice + telephony seams.

Speech: Sarvam STT/TTS when HAQ_VOICE_PROVIDER=sarvam and SARVAM_API_KEY is set;
otherwise get_speech() returns None and /call uses browser speech / typed text.
Telephony: mock until Exotel/Twilio keys exist.
Raw audio is never persisted: adapters hold it in memory per turn only.
"""
from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass, field
from typing import Protocol

import httpx

from haq.config import get_settings
from haq.privacy.redact import redact

log = logging.getLogger(__name__)


SARVAM_URL = "https://api.sarvam.ai"
LOCALE = {"mr": "mr-IN", "hi": "hi-IN"}


class SpeechToText(Protocol):
    def transcribe(self, audio: bytes, lang: str, mime: str) -> str: ...


class TextToSpeech(Protocol):
    def synthesize(self, text: str, lang: str) -> str: ...  # base64 WAV


def sarvam_post(path: str, api_key: str, **kw) -> dict:
    kw.setdefault("timeout", 30)
    r = httpx.post(f"{SARVAM_URL}{path}", headers={"api-subscription-key": api_key}, **kw)
    r.raise_for_status()
    return r.json()


@dataclass
class SarvamSpeech:
    api_key: str

    def transcribe(self, audio: bytes, lang: str, mime: str) -> str:
        """Redacted transcript; raises on API error (caller falls back to typed text)."""
        ext = mime.split("/")[-1].split(";")[0] or "webm"
        j = sarvam_post("/speech-to-text", self.api_key, files={"file": (f"turn.{ext}", audio, mime)},
                        data={"language_code": LOCALE.get(lang, "mr-IN")})
        return redact(str(j.get("transcript", "")).strip())

    def synthesize(self, text: str, lang: str) -> str:
        # Prompts spell numbers in words and Sevika acks reject digits, so nothing needs digit normalising here.
        j = sarvam_post("/text-to-speech", self.api_key, json={
            "text": text[:1500], "target_language_code": LOCALE.get(lang, "mr-IN"),
            "model": "bulbul:v3", "speaker": get_settings().tts_speaker,
            "pace": 0.95,  # a touch slower for elderly listeners
        })
        return j["audios"][0]


def get_speech() -> SarvamSpeech | None:
    s = get_settings()
    return SarvamSpeech(s.sarvam_api_key) if s.voice_provider == "sarvam" and s.sarvam_api_key else None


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
