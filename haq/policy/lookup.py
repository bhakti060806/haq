"""Static GR policy + PSU bank merger lookup (versioned JSON, code-reviewed)."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from haq.engine.types import RuleId, Scheme

_DIR = Path(__file__).parent


@lru_cache
def _load(name: str) -> dict[str, Any]:
    return json.loads((_DIR / name).read_text(encoding="utf-8"))


def rule_policy(rule_id: RuleId) -> dict[str, Any]:
    return _load("gr_rules.json")["rules"][rule_id.value]


def scheme_names(scheme: Scheme) -> dict[str, str]:
    return _load("gr_rules.json")["schemes"][scheme.value]


def canonical_bank(text: str) -> str | None:
    """Return the canonical bank named in free text (longest alias wins)."""
    low = text.lower()
    best: tuple[int, str] | None = None
    for bank, aliases in _load("bank_mergers.json")["aliases"].items():
        for alias in aliases:
            if alias.lower() in low and (best is None or len(alias) > best[0]):
                best = (len(alias), bank)
    return best[1] if best else None


def merger_successor(bank: str) -> str | None:
    return _load("bank_mergers.json")["mergers"].get(bank)
