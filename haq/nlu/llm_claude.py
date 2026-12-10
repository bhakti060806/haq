"""Neural slot extractor on Claude (structured output). Never diagnoses.

The model fills typed slots only; the deterministic engine decides cause,
destination and confidence. Input transcript is already redacted.
"""
from __future__ import annotations

import anthropic
from pydantic import BaseModel, Field

from haq.config import get_settings
from haq.engine.types import Scheme, SymptomProfile
from haq.policy.lookup import canonical_bank, merger_successor

SYSTEM = """You extract facts from a Marathi/Hindi/code-mixed phone call with an elderly \
Maharashtra pensioner whose SJSA pension (SGNAY or Shravanbal) has stopped.
Fill ONLY the fields, using null when the caller did not clearly say it. Do not guess, \
do not diagnose, do not give advice. Never output digits of Aadhaar, account numbers, OTPs or PINs.
- scheme: "SGNAY" (Sanjay Gandhi Niradhar, widow, disability) or "SHRAVANBAL" (senior 65+).
- stalled_months: months since money stopped.
- bank_mentioned: bank name as said by the caller.
- recent_account_change: opened a new bank account or joined another DBT scheme recently.
- passbook_inactive_6m: account dormant / no passbook activity for 6+ months.
- life_cert_months_ago: months since last annual life certificate (hayat pramanpatra).
- is_disabled, has_udid, turned_65, never_received: booleans.
- slot_confidence: one {slot, confidence 0..1} entry per filled field (use the field names above; bank_mentioned -> "bank_raw").
- ood_signals: short tags for anything outside pension-payment stalls (e.g. ration card, \
loan, beneficiary deceased, reduced amount, bribe/agent) or contradictory answers."""


class SlotConfidence(BaseModel):
    slot: str
    confidence: float


class LlmSlots(BaseModel):
    scheme: Scheme | None = None
    stalled_months: int | None = None
    bank_mentioned: str | None = None
    recent_account_change: bool | None = None
    passbook_inactive_6m: bool | None = None
    life_cert_months_ago: int | None = None
    is_disabled: bool | None = None
    has_udid: bool | None = None
    turned_65: bool | None = None
    never_received: bool | None = None
    slot_confidence: list[SlotConfidence] = Field(default_factory=list)
    ood_signals: list[str] = Field(default_factory=list)


def extract(turns: list[tuple[str, str]], client: anthropic.Anthropic | None = None) -> SymptomProfile:
    client = client or anthropic.Anthropic()
    transcript = "\n".join(f"[Q:{q}] {t}" for q, t in turns)
    resp = client.messages.parse(
        model=get_settings().llm_model,
        max_tokens=1024,
        output_config={"effort": "low"},
        system=SYSTEM,
        messages=[{"role": "user", "content": transcript}],
        output_format=LlmSlots,
    )
    s = resp.parsed_output
    if s is None:
        raise ValueError(f"no structured output (stop_reason={resp.stop_reason})")
    return to_profile(s, "LLM")


def to_profile(s: LlmSlots, extractor: str) -> SymptomProfile:
    p = SymptomProfile(
        scheme=s.scheme,
        stalled_months=s.stalled_months,
        recent_account_change=s.recent_account_change,
        passbook_inactive_6m=s.passbook_inactive_6m,
        life_cert_months_ago=s.life_cert_months_ago,
        is_disabled=s.is_disabled,
        has_udid=s.has_udid,
        turned_65=s.turned_65,
        never_received=s.never_received,
        slot_confidence={c.slot: c.confidence for c in s.slot_confidence},
        ood_signals=list(s.ood_signals),
        extractor=extractor,
    )
    # Merger check stays symbolic: canonicalise the spoken bank name ourselves.
    if s.bank_mentioned and (bank := canonical_bank(s.bank_mentioned)):
        p.bank_raw, p.bank_canonical = bank, bank
        if succ := merger_successor(bank):
            p.merged_from, p.bank_canonical = bank, succ
    return p
