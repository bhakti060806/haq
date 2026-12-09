"""PII redaction for transcripts. Ported from Round 1 `src/nlu/redact.ts`, widened.

Redacts:
  * any run of 10+ digits (Latin 0-9 or Devanagari ०-९, spaces/hyphens allowed
    between digits) — catches phone, Aadhaar (12) and bank account numbers;
  * a 4–8 digit code spoken right after "OTP"/"PIN" words.
Deliberately keeps 6-digit PPO/Application refs (e.g. 408219).
"""
from __future__ import annotations

import re

_D = r"[0-9०-९]"
_DEV_TO_LATIN = str.maketrans("०१२३४५६७८९", "0123456789")

LONG_DIGIT_RUN = re.compile(rf"(?<!{_D})(?:{_D}[ \-]?){{9,}}{_D}(?!{_D})")
SECRET_CODE = re.compile(
    rf"(?i)(otp|o\.t\.p|pin|ओटीपी|ओ टी पी|पिन)(\W{{0,12}})(?:{_D}[ \-]?){{3,7}}{_D}(?!{_D})"
)

REDACTED_NUMBER = "[REDACTED-NUMBER]"
REDACTED_SECRET = "[REDACTED-SECRET]"


def redact(text: str) -> str:
    text = SECRET_CODE.sub(lambda m: f"{m.group(1)}{m.group(2)}{REDACTED_SECRET}", text)
    return LONG_DIGIT_RUN.sub(REDACTED_NUMBER, text)


def normalize_digits(text: str) -> str:
    return text.translate(_DEV_TO_LATIN)
