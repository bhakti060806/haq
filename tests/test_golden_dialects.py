"""Golden dialect suite: full call -> deterministic diagnosis -> ticket -> SMS slip."""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from haq.cases import record_call
from haq.db.models import SmsMessage
from tests.conftest import run_call

CASES = json.loads((Path(__file__).parent / "golden_cases.json").read_text(encoding="utf-8"))["cases"]
LONG_DIGITS = re.compile(r"\d{10,}")


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_golden(db, case):
    exp = case["expect"]
    d = run_call(db, case["phone"], case["turns"], case["lang"])
    r = d.result
    dx = r.diagnosis

    assert dx.rule_id.value == exp["rule_id"], dx.evidence
    assert dx.destination.value == exp["destination"]
    assert dx.confidence.value == exp["confidence"]
    assert dx.resolution_source.value == exp["source"]
    if "privacy" in exp:
        assert r.privacy_mode.value == exp["privacy"]
    if "merged_from" in exp:
        assert r.profile.merged_from == exp["merged_from"]
    if "lang" in exp:
        assert r.lang == exp["lang"]

    haq_spoken = " ".join(t for s, t in r.transcript if s == "HAQ")
    for banned in exp.get("haq_must_not_contain", []):
        assert banned not in haq_spoken, banned

    t = record_call(db, r, channel="TEXT_SIM", phone=case["phone"])
    assert t.destination in ("BANK", "CSC")
    slip = db.query(SmsMessage).filter_by(case_id=t.case_id, kind="SLIP").one().body
    lines = slip.split("\n")
    assert len(lines) == 6
    assert lines[0] == f"Case / प्रकरण: {t.case_id}"
    assert lines[2].startswith("Reason / कारण:")
    if dx.rule_id.value != "RULE_05_OOD_ESCALATE":
        assert ("बहुधा" if r.lang == "mr" else "शायद") in lines[2]  # hedged, never "definitely"
    for banned in exp.get("sms_must_not_contain", []):
        assert banned not in slip, banned
    assert not LONG_DIGITS.search(slip)
