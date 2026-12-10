"""Deterministic tool endpoints for the hosted Sarvam Sevika voice agent.

The agent only converses; these endpoints own lookup, diagnosis, routing, ticketing and the
SMS slip, reusing the same engine and case service as the browser call. The agent speaks
`speak_mr` verbatim, so the hedged wording and privacy masking stay under our control.
"""
from __future__ import annotations

import hmac
import re

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from haq import cases
from haq.config import get_settings
from haq.db.models import RegistryBeneficiary
from haq.db.session import get_db
from haq.engine.rules import diagnose
from haq.engine.types import PrivacyMode, Scheme, SymptomProfile
from haq.nlu.extractor import extract_profile
from haq.nlu.ood import ood_score
from haq.policy.lookup import rule_policy
from haq.privacy.masking import normalize_phone
from haq.privacy.redact import normalize_digits, redact
from haq.registry import sandbox_adapter as reg
from haq.triage.dialogue import CallResult
from haq.triage.prompts import DEST_SPOKEN, PROMPTS


def require_tool_token(authorization: str | None = Header(default=None)) -> None:
    """Bearer check when HAQ_TOOL_TOKEN is set (it must be, whenever the API is tunnelled publicly)."""
    token = get_settings().tool_token
    if token and not hmac.compare_digest(authorization or "", f"Bearer {token}"):
        raise HTTPException(401, "bad tool token")


router = APIRouter(prefix="/api/tools", dependencies=[Depends(require_tool_token)])
CHANNEL = "SARVAM_AGENT"
MR = PROMPTS["mr"]


def _phone(raw: str | None) -> str | None:
    try:
        return normalize_phone(raw) if raw else None
    except (ValueError, TypeError):
        return None  # unparseable caller id: the case is still recorded, just without a callback number


def _ppo(raw: str | None) -> str | None:
    digits = re.sub(r"\D", "", normalize_digits(raw or ""))
    return digits if len(digits) == 6 else None


def _record(db: Session, profile: SymptomProfile, rec: RegistryBeneficiary | None,
            privacy_confirmed: bool, phone: str | None, said: str) -> dict:
    dx = diagnose(profile, reg.facts(rec) if rec else None, ood_score(profile))
    mode = PrivacyMode.FULL if privacy_confirmed else PrivacyMode.SMS_ONLY
    pol = rule_policy(dx.rule_id)
    if mode is PrivacyMode.FULL:
        speak = MR["readout_full"].format(cause=pol["cause_mr"], destination=DEST_SPOKEN["mr"][dx.destination])
    else:
        speak = MR["readout_masked"]  # shared phone: details go on the SMS only
    speak = f"{speak} {MR['closing']}"
    transcript = [("CALLER", said)] if said else []
    t = cases.record_call(db, CallResult(lang="mr", privacy_mode=mode, profile=profile, diagnosis=dx,
                                         registry_record=rec, transcript=transcript + [("HAQ", speak)]),
                          channel=CHANNEL, phone=phone)
    return {
        "found": rec is not None,
        "needs_symptoms": False,
        "case_id": t.case_id,
        "resolution_source": dx.resolution_source.value,
        "destination": dx.destination.value,
        "confidence": dx.confidence.value,
        "diagnosis_mr": pol["cause_mr"] if mode is PrivacyMode.FULL else None,
        "documents_mr": pol["documents_mr"] if mode is PrivacyMode.FULL else None,
        "sms_slip_sent": True,
        "callback_date": t.day7_due_date.isoformat(),
        "speak_mr": speak,
    }


class LookupIn(BaseModel):
    ppo_number: str = Field(max_length=40)
    caller_phone: str | None = Field(default=None, max_length=20)
    privacy_confirmed: bool = False


@router.post("/lookup_ppo")
def lookup_ppo(body: LookupIn, db: Session = Depends(get_db)):
    ppo = _ppo(body.ppo_number)
    rec = reg.find_by_ppo(db, ppo) if ppo else None
    if rec is None:
        return {"found": False, "needs_symptoms": True, "speak_mr": MR["ppo_not_found"]}
    if rec.sandbox_status_code == "OK":  # record exists but shows no error: same as the call FSM, ask symptoms
        return {"found": True, "needs_symptoms": True, "speak_mr": f"{MR['registry_found']} काही सोपे प्रश्न विचारते."}
    return _record(db, SymptomProfile(), rec, body.privacy_confirmed, _phone(body.caller_phone), f"PPO {ppo}")


class SymptomsIn(BaseModel):
    caller_phone: str | None = Field(default=None, max_length=20)
    privacy_confirmed: bool = False
    ppo_number: str | None = Field(default=None, max_length=40)  # set when lookup_ppo said needs_symptoms
    scheme: str | None = Field(default=None, max_length=100)
    stalled_months: int | None = Field(default=None, ge=0, le=240)
    bank_name: str | None = Field(default=None, max_length=100)
    recent_account_change: bool | None = None
    life_cert_months_ago: int | None = Field(default=None, ge=0, le=240)
    raw_summary: str | None = Field(default=None, max_length=1000)


@router.post("/diagnose_symptoms")
def diagnose_symptoms(body: SymptomsIn, db: Session = Depends(get_db)):
    # Free text goes through the same redactor + deterministic lexicon as a live call
    # (bank canonicalisation, merger check, disability/UDID, OOD signals) ...
    turns = [(q, t) for q, t in (("problem", " ".join(filter(None, (body.scheme, body.raw_summary)))),
                                 ("bank", body.bank_name or "")) if t]
    p = extract_profile(turns, mode="lexicon") if turns else SymptomProfile()
    # ... then the agent's typed answers win over anything inferred from text.
    if body.scheme and body.scheme.upper() in Scheme.__members__:
        p.scheme = Scheme(body.scheme.upper())
    for f in ("stalled_months", "recent_account_change", "life_cert_months_ago"):
        if (v := getattr(body, f)) is not None:
            setattr(p, f, v)
    ppo = _ppo(body.ppo_number)
    rec = reg.find_by_ppo(db, ppo) if ppo else None
    said = redact(" | ".join(t for _, t in turns))
    return _record(db, p, rec, body.privacy_confirmed, _phone(body.caller_phone), said)
