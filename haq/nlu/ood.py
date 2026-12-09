"""Out-of-distribution score from extractor signals (0..1)."""
from __future__ import annotations

from haq.engine.types import SymptomProfile


def ood_score(p: SymptomProfile) -> float:
    return min(1.0, 0.6 * len(set(p.ood_signals)))
