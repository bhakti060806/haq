"""Deterministic diagnosis: sandbox registry code map + symptom rules + OOD gate.

No LLM is consulted here. Inputs are typed slots; outputs are one rule, one
destination, one confidence. LOW confidence always escalates to RULE_05 → CSC.
"""
from __future__ import annotations

from dataclasses import dataclass

from haq.config import get_settings
from haq.engine.types import (
    RULE_META,
    Confidence,
    Destination,
    Diagnosis,
    ResolutionSource,
    RuleId,
    SymptomProfile,
)
from haq.policy.lookup import rule_policy

REGISTRY_CODE_MAP: dict[str, RuleId] = {
    "PFMS_NPCI_INACTIVE": RuleId.RULE_01_NPCI,
    "PFMS_OLD_MERGED_IFSC": RuleId.RULE_02_MERGER_DORMANT,
    "SAS_LIFE_CERT_EXPIRED": RuleId.RULE_03_LIFE_CERT,
    "SAS_UDID_MISSING_2026": RuleId.RULE_04_SANCTION_UDID,
}

LIFE_CERT_MAX_MONTHS = 12

# When several rules fire for the SAME destination, the more specific one leads.
PRIORITY = [
    RuleId.RULE_04_SANCTION_UDID,
    RuleId.RULE_03_LIFE_CERT,
    RuleId.RULE_01_NPCI,
    RuleId.RULE_02_MERGER_DORMANT,
]

# Slots each rule relies on; a low-confidence trigger slot forces escalation.
TRIGGER_SLOTS: dict[RuleId, tuple[str, ...]] = {
    RuleId.RULE_01_NPCI: ("recent_account_change",),
    RuleId.RULE_02_MERGER_DORMANT: ("bank_raw", "passbook_inactive_6m"),
    RuleId.RULE_03_LIFE_CERT: ("life_cert_months_ago",),
    RuleId.RULE_04_SANCTION_UDID: ("never_received", "is_disabled", "has_udid", "turned_65"),
}


@dataclass(frozen=True)
class RegistryFacts:
    ppo_ref: str
    sandbox_status_code: str


def _build(rule: RuleId, conf: Confidence, src: ResolutionSource, ev: list[str]) -> Diagnosis:
    mode, dest = RULE_META[rule]
    if conf is Confidence.LOW:
        rule, (mode, dest) = RuleId.RULE_05_OOD_ESCALATE, RULE_META[RuleId.RULE_05_OOD_ESCALATE]
    return Diagnosis(
        rule_id=rule,
        failure_mode=mode,
        destination=dest,
        confidence=conf,
        resolution_source=src,
        evidence=tuple(ev),
        gr_ref=rule_policy(rule)["gr_ref"],
    )


def fired_rules(p: SymptomProfile) -> dict[RuleId, list[str]]:
    fired: dict[RuleId, list[str]] = {}
    r4 = []
    if p.never_received:
        r4.append("never_received=true")
    if p.is_disabled and p.has_udid is False:
        r4.append("disabled_without_udid")
    if p.turned_65:
        r4.append("turned_65=true")
    if r4:
        fired[RuleId.RULE_04_SANCTION_UDID] = r4
    if p.life_cert_months_ago is not None and p.life_cert_months_ago >= LIFE_CERT_MAX_MONTHS:
        fired[RuleId.RULE_03_LIFE_CERT] = [f"life_cert_months_ago={p.life_cert_months_ago}"]
    if p.recent_account_change:
        fired[RuleId.RULE_01_NPCI] = ["recent_account_change=true"]
    r2 = []
    if p.merged_from:
        r2.append(f"merged_bank={p.merged_from}->{p.bank_canonical}")
    if p.passbook_inactive_6m:
        r2.append("passbook_inactive_6m=true")
    if r2:
        fired[RuleId.RULE_02_MERGER_DORMANT] = r2
    return fired


def diagnose(
    profile: SymptomProfile,
    registry: RegistryFacts | None = None,
    ood_score: float = 0.0,
) -> Diagnosis:
    s = get_settings()

    # Mode A — sandbox registry match with a mapped error code.
    if registry is not None:
        rule = REGISTRY_CODE_MAP.get(registry.sandbox_status_code)
        if rule is not None:
            return _build(
                rule,
                Confidence.HIGH,
                ResolutionSource.SANDBOX_REGISTRY_MATCH,
                [f"ppo={registry.ppo_ref}", f"sandbox_code={registry.sandbox_status_code}"],
            )
    src = (
        ResolutionSource.SANDBOX_REGISTRY_MATCH
        if registry is not None
        else ResolutionSource.SYMPTOM_TRIAGE_FALLBACK
    )
    base = [f"sandbox_code={registry.sandbox_status_code}"] if registry else ["registry=no_match"]

    # Mode B — symptom rules.
    if ood_score >= s.ood_threshold:
        ev = base + [f"ood_score={ood_score:.2f}"] + [f"ood:{x}" for x in profile.ood_signals]
        return _build(RuleId.RULE_05_OOD_ESCALATE, Confidence.LOW, src, ev)

    fired = fired_rules(profile)
    if not fired:
        return _build(RuleId.RULE_05_OOD_ESCALATE, Confidence.LOW, src, base + ["no_rule_fired"])

    destinations = {RULE_META[r][1] for r in fired}
    ev = base + [e for r in fired for e in fired[r]]
    if len(destinations) > 1:
        return _build(RuleId.RULE_05_OOD_ESCALATE, Confidence.LOW, src, ev + ["conflict:BANK_vs_CSC"])

    lead = next(r for r in PRIORITY if r in fired)
    weak = [
        slot
        for r in fired
        for slot in TRIGGER_SLOTS[r]
        if profile.slot_confidence.get(slot, 1.0) < s.slot_confidence_min
    ]
    if weak:
        return _build(lead, Confidence.LOW, src, ev + [f"low_slot_conf:{w}" for w in weak])
    return _build(lead, Confidence.HIGH, src, ev)


def single_destination(d: Diagnosis) -> Destination:
    return d.destination
