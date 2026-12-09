"""Encrypted contact vault: the only place a dialable number is stored.

Needed for receipt SMS and the Day-7 callback. Values are Fernet-encrypted and
must never be returned from any API or written to logs.
"""
from __future__ import annotations

from cryptography.fernet import Fernet

from haq.config import get_settings
from haq.privacy.masking import normalize_phone

_dev_key: bytes | None = None


def _fernet() -> Fernet:
    global _dev_key
    key = get_settings().vault_key
    if key:
        return Fernet(key.encode())
    # Dev/test fallback: ephemeral per-process key (vault unreadable after restart).
    if _dev_key is None:
        _dev_key = Fernet.generate_key()
    return Fernet(_dev_key)


def seal_phone(raw: str) -> str:
    return _fernet().encrypt(("+91" + normalize_phone(raw)).encode()).decode()


def open_phone(token: str) -> str:
    return _fernet().decrypt(token.encode()).decode()
