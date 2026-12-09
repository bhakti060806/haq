"""Phone normalisation, masking and keyed hashing. Never log raw numbers."""
from __future__ import annotations

import hashlib
import hmac
import re

from haq.config import get_settings
from haq.privacy.redact import normalize_digits


def normalize_phone(raw: str) -> str:
    """Return the 10-digit Indian mobile number (drops +91 / leading 0)."""
    digits = re.sub(r"\D", "", normalize_digits(raw))
    if len(digits) < 10:
        raise ValueError("phone number too short")
    return digits[-10:]


def mask_phone(raw: str) -> str:
    return "XXXXXX" + normalize_phone(raw)[-4:]


def hash_phone(raw: str) -> str:
    key = get_settings().phone_hash_secret.encode()
    return hmac.new(key, normalize_phone(raw).encode(), hashlib.sha256).hexdigest()
