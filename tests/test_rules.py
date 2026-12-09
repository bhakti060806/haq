from haq.engine.rules import RegistryFacts, diagnose
from haq.engine.types import Confidence, Destination, ResolutionSource, RuleId, SymptomProfile


def test_registry_code_maps_high():
    d = diagnose(SymptomProfile(), RegistryFacts("408201", "PFMS_OLD_MERGED_IFSC"))
    assert (d.rule_id, d.destination, d.confidence) == (RuleId.RULE_02_MERGER_DORMANT, Destination.BANK, Confidence.HIGH)
    assert d.resolution_source is ResolutionSource.SANDBOX_REGISTRY_MATCH


def test_no_signal_escalates_low_csc():
    d = diagnose(SymptomProfile())
    assert (d.rule_id, d.destination, d.confidence) == (RuleId.RULE_05_OOD_ESCALATE, Destination.CSC, Confidence.LOW)


def test_conflicting_destinations_escalate():
    d = diagnose(SymptomProfile(recent_account_change=True, life_cert_months_ago=20))
    assert d.rule_id is RuleId.RULE_05_OOD_ESCALATE
    assert "conflict:BANK_vs_CSC" in d.evidence


def test_same_destination_picks_priority():
    d = diagnose(SymptomProfile(recent_account_change=True, passbook_inactive_6m=True))
    assert d.rule_id is RuleId.RULE_01_NPCI and d.confidence is Confidence.HIGH


def test_low_slot_confidence_escalates():
    p = SymptomProfile(recent_account_change=True, slot_confidence={"recent_account_change": 0.3})
    d = diagnose(p)
    assert d.rule_id is RuleId.RULE_05_OOD_ESCALATE and d.confidence is Confidence.LOW


def test_ood_score_overrides_rules():
    d = diagnose(SymptomProfile(recent_account_change=True), ood_score=0.9)
    assert d.rule_id is RuleId.RULE_05_OOD_ESCALATE


def test_udid_rule_carries_gr_citation():
    d = diagnose(SymptomProfile(is_disabled=True, has_udid=False))
    assert d.rule_id is RuleId.RULE_04_SANCTION_UDID and "27 Mar 2026" in (d.gr_ref or "")


def test_life_cert_under_12_months_does_not_fire():
    assert diagnose(SymptomProfile(life_cert_months_ago=6)).rule_id is RuleId.RULE_05_OOD_ESCALATE
