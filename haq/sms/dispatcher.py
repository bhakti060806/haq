"""SMS dispatch. Console provider records only; real providers land in Phase 3."""
from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from typing import Protocol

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


class ConsoleProvider:
    name = "console"
    outbox: list[tuple[str, str]] = []  # (masked recipient, body) — for demo/tests

    def send(self, to_e164: str | None, body: str) -> SendResult:
        masked = ("XXXXXX" + to_e164[-4:]) if to_e164 else "unknown"
        self.outbox.append((masked, body))
        log.info("SMS to %s:\n%s", masked, body)
        return SendResult(self.name, f"console-{uuid.uuid4().hex[:8]}", "SENT")


def get_provider() -> SmsProvider:
    name = get_settings().sms_provider
    if name == "console":
        return ConsoleProvider()
    raise NotImplementedError(f"SMS provider {name!r} arrives in Phase 3")
