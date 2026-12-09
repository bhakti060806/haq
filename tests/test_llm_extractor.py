"""Live Claude extractor check — opt-in: `uv run pytest -m llm` (needs credentials)."""
import pytest

from haq.engine.rules import diagnose
from haq.engine.types import RuleId
from haq.nlu.extractor import extract_profile


@pytest.mark.llm
def test_llm_extracts_merger_case():
    p = extract_profile([("problem", "माझी विधवा पेन्शन चार महिने आली नाही, खाते देना बँकेत आहे")], mode="llm")
    assert p.extractor == "LLM"
    assert p.merged_from == "Dena Bank"
    assert diagnose(p).rule_id is RuleId.RULE_02_MERGER_DORMANT


def test_llm_failure_falls_back_to_lexicon(monkeypatch):
    from haq.nlu import llm_claude

    def boom(*a, **k):
        raise RuntimeError("network down")

    monkeypatch.setattr(llm_claude, "extract", boom)
    p = extract_profile([("problem", "देना बँक")], mode="llm")
    assert p.extractor == "LEXICON" and p.merged_from == "Dena Bank"
