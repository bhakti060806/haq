"""Shared domain types for the deterministic engine."""
from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum


class Scheme(StrEnum):
    SGNAY = "SGNAY"            # Sanjay Gandhi Niradhar Anudan Yojana
    SHRAVANBAL = "SHRAVANBAL"  # Shravanbal Seva Rajya Nivruttivetan Yojana


class RuleId(StrEnum):
    RULE_01_NPCI = "RULE_01_NPCI"
    RULE_02_MERGER_DORMANT = "RULE_02_MERGER_DORMANT"
    RULE_03_LIFE_CERT = "RULE_03_LIFE_CERT"
    RULE_04_SANCTION_UDID = "RULE_04_SANCTION_UDID"
    RULE_05_OOD_ESCALATE = "RULE_05_OOD_ESCALATE"


class FailureMode(StrEnum):
    NPCI_MAPPER_INACTIVE = "NPCI_MAPPER_INACTIVE"
    MERGER_IFSC_OR_DORMANT = "MERGER_IFSC_OR_DORMANT"
    LIFE_CERT_LAPSED = "LIFE_CERT_LAPSED"
    SANCTION_OR_UDID_HOLD = "SANCTION_OR_UDID_HOLD"
    OOD_ESCALATE = "OOD_ESCALATE"


class Destination(StrEnum):
    BANK = "BANK"
    CSC = "CSC"


class Confidence(StrEnum):
    HIGH = "HIGH"
    LOW = "LOW"


class ResolutionSource(StrEnum):
    SANDBOX_REGISTRY_MATCH = "SANDBOX_REGISTRY_MATCH"
    SYMPTOM_TRIAGE_FALLBACK = "SYMPTOM_TRIAGE_FALLBACK"


class PrivacyMode(StrEnum):
    FULL = "FULL"
    SMS_ONLY = "SMS_ONLY"


RULE_META: dict[RuleId, tuple[FailureMode, Destination]] = {
    RuleId.RULE_01_NPCI: (FailureMode.NPCI_MAPPER_INACTIVE, Destination.BANK),
    RuleId.RULE_02_MERGER_DORMANT: (FailureMode.MERGER_IFSC_OR_DORMANT, Destination.BANK),
    RuleId.RULE_03_LIFE_CERT: (FailureMode.LIFE_CERT_LAPSED, Destination.CSC),
    RuleId.RULE_04_SANCTION_UDID: (FailureMode.SANCTION_OR_UDID_HOLD, Destination.CSC),
    RuleId.RULE_05_OOD_ESCALATE: (FailureMode.OOD_ESCALATE, Destination.CSC),
}


@dataclass
class SymptomProfile:
    """Typed slots filled by the neural (or lexicon) extractor. None = unknown."""

    scheme: Scheme | None = None
    stalled_months: int | None = None
    bank_raw: str | None = None
    bank_canonical: str | None = None
    merged_from: str | None = None          # set when bank_raw is a merged PSU bank
    recent_account_change: bool | None = None  # new account / other DBT scheme enrolment
    passbook_inactive_6m: bool | None = None
    life_cert_months_ago: int | None = None
    is_disabled: bool | None = None
    has_udid: bool | None = None
    turned_65: bool | None = None
    never_received: bool | None = None
    slot_confidence: dict[str, float] = field(default_factory=dict)
    ood_signals: list[str] = field(default_factory=list)
    extractor: str = "LEXICON"


@dataclass(frozen=True)
class Diagnosis:
    rule_id: RuleId
    failure_mode: FailureMode
    destination: Destination
    confidence: Confidence
    resolution_source: ResolutionSource
    evidence: tuple[str, ...]
    gr_ref: str | None = None
