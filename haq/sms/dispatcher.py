"""SMS dispatch. `mock` records only (the slip is always persisted on the ticket, so the
dashboard mirror never waits on DLT); `fast2sms` / `twilio` send on a background thread so
the voice-tool response is not held up by the provider."""
from __future__ import annotations

import logging
import threading
import uuid
from dataclasses import dataclass
from typing import Protocol

import httpx

from haq.config import get_settings

log = logging.getLogger(__name__)


@dataclass
class SendResult:
    provider: str
    provider_msg_id: str | None
    status: str


class SmsProvider(Protocol):
    name: str

    def send(self, to_e164: str | None, body: str) -> SendResult: ...


def _masked(to: str | None) -> str:
    return ("XXXXXX" + to[-4:]) if to else "unknown"


class ConsoleProvider:
    name = "mock"
    outbox: list[tuple[str, str]] = []  # (masked recipient, body) — for demo/tests

    def send(self, to_e164: str | None, body: str) -> SendResult:
        self.outbox.append((_masked(to_e164), body))
        log.info("SMS to %s:\n%s", _masked(to_e164), body)
        return SendResult(self.name, f"mock-{uuid.uuid4().hex[:8]}", "SENT")


class _BackgroundProvider:
    """Fire-and-forget: returns QUEUED at once; the outcome is only logged.
    shortcut: final delivery status is not written back to sms_messages; add a status webhook if needed."""

    name = "base"

    def _post(self, to10: str, body: str) -> None:
        raise NotImplementedError

    def send(self, to_e164: str | None, body: str) -> SendResult:
        if not to_e164:
            return SendResult(self.name, None, "NO_NUMBER")
        to10 = to_e164[-10:]

        def run() -> None:
            try:
                self._post(to10, body)
                log.info("SMS via %s to %s sent", self.name, _masked(to10))
            except Exception as exc:  # network/auth/DLT: never surface the number or key
                log.warning("SMS via %s to %s failed (%s)", self.name, _masked(to10), type(exc).__name__)

        threading.Thread(target=run, daemon=True).start()
        return SendResult(self.name, None, "QUEUED")


class Fast2SmsProvider(_BackgroundProvider):
    name = "fast2sms"

    def __init__(self, api_key: str):
        self.api_key = api_key

    def _post(self, to10: str, body: str) -> None:
        r = httpx.post("https://www.fast2sms.com/dev/bulkV2", timeout=10, headers={"authorization": self.api_key},
                       json={"route": "q", "message": body, "language": "unicode", "numbers": to10})
        r.raise_for_status()


class TwilioProvider(_BackgroundProvider):
    name = "twilio"

    def __init__(self, sid: str, token: str, from_number: str):
        self.sid, self.token, self.from_number = sid, token, from_number

    def _post(self, to10: str, body: str) -> None:
        r = httpx.post(f"https://api.twilio.com/2010-04-01/Accounts/{self.sid}/Messages.json", timeout=10,
                       auth=(self.sid, self.token), data={"From": self.from_number, "To": f"+91{to10}", "Body": body})
        r.raise_for_status()


def get_provider() -> SmsProvider:
    s = get_settings()
    name = s.sms_provider.lower()
    if name == "fast2sms" and s.fast2sms_api_key:
        return Fast2SmsProvider(s.fast2sms_api_key)
    if name == "twilio" and s.twilio_account_sid and s.twilio_auth_token and s.twilio_from:
        return TwilioProvider(s.twilio_account_sid, s.twilio_auth_token, s.twilio_from)
    if name not in ("mock", "console"):
        log.warning("SMS provider %r not configured; using mock", name)
    return ConsoleProvider()
