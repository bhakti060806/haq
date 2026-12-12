"""Deterministic tool endpoints for the hosted Sarvam Sevika voice agent.

The agent only converses; these endpoints own lookup, diagnosis, routing, ticketing and the
SMS slip, reusing the same engine and case service as the browser call. The agent speaks
`speak` (in the requested language; `speak_mr` / `speak_hi` are both returned) verbatim, so the
hedged wording, ticket ID and privacy masking stay under our control.
"""
from __future__ import annotations

import hmac
import re
import time
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from haq import cases
from haq.config import get_settings
from haq.db.models import RegistryBeneficiary
from haq.db.session import get_db
from haq.engine.rules import diagnose
from haq.engine.types import Confidence, PrivacyMode, Scheme, SymptomProfile
from haq.nlu.extractor import extract_profile
from haq.nlu.ood import ood_score
from haq.policy.lookup import rule_policy
from haq.privacy.masking import normalize_phone
from haq.privacy.redact import normalize_digits, redact
from haq.registry import sandbox_adapter as reg
from haq.triage import sevika
from haq.triage.dialogue import CallResult
from haq.triage.prompts import PROMPTS


def require_tool_token(authorization: str | None = Header(default=None)) -> None:
    """Bearer check when HAQ_TOOL_TOKEN is set (it must be, whenever the API is tunnelled publicly)."""
    token = get_settings().tool_token
    if token and not hmac.compare_digest(authorization or "", f"Bearer {token}"):
        raise HTTPException(401, "bad tool token")


router = APIRouter(prefix="/api/tools", dependencies=[Depends(require_tool_token)])
CHANNEL = "SARVAM_AGENT"
Lang = Literal["mr", "hi"]


# ---------------------------------------------------------------- live call state
# One stage, one call at a time: in-memory state the dashboard polls. The agent sets it at
# call start (or any tool call does); a created ticket ends the call but keeps the triage
# progress on screen until the next call or a demo reset; it expires if the call drops silently.
# shortcut: per-process and single-call; move to the DB if the API ever runs multi-worker.
CALL_TTL_S = 180
SLOTS = ("scheme", "stalled_months", "bank_name", "recent_account_change", "life_cert_months_ago")
_call_started: float | None = None
_triage: dict = {}


def _reset_triage() -> None:
    _triage.clear()
    # step: None | "ppo_verify" | "symptom_triage"
    _triage.update(step=None, name_verified=False, slots_captured=[], case_id=None)


_reset_triage()


def set_call_active(active: bool) -> None:
    global _call_started
    if active:
        _reset_triage()  # a new call starts from a clean tracker
    _call_started = time.monotonic() if active else None


def _touch() -> None:
    """A tool call means a call is in progress, even if notify_call_connected never came."""
    if not call_status()["active"]:
        set_call_active(True)


def reset_demo() -> None:
    set_call_active(False)
    _reset_triage()


def call_status() -> dict:
    global _call_started
    if _call_started is not None and time.monotonic() - _call_started > CALL_TTL_S:
        _call_started = None
    elapsed = int(time.monotonic() - _call_started) if _call_started is not None else 0
    return {"active": _call_started is not None, "elapsed_seconds": elapsed, **_triage,
            "slots_captured": list(_triage["slots_captured"])}


call_router = APIRouter(prefix="/api/call")


@call_router.post("/active", dependencies=[Depends(require_tool_token)])
def notify_call_connected():
    """Sarvam `notify_call_connected` tool: flips the stage UI into the live-call view."""
    set_call_active(True)
    return call_status()


@call_router.get("/status")
def get_call_status():
    return call_status()


def _speak(lang: Lang, mr: str, hi: str) -> dict:
    return {"speak": mr if lang == "mr" else hi, "speak_mr": mr, "speak_hi": hi}


def _phone(raw: str | None) -> str | None:
    try:
        return normalize_phone(raw) if raw else None
    except (ValueError, TypeError):
        return None  # unparseable caller id: the case is still recorded, just without a callback number


def _ppo(raw: str | None) -> str | None:
    digits = re.sub(r"\D", "", normalize_digits(raw or ""))
    return digits if len(digits) == 6 else None


def _record(db: Session, profile: SymptomProfile, rec: RegistryBeneficiary | None,
            privacy_confirmed: bool, phone: str | None, said: str, lang: Lang) -> dict:
    dx = diagnose(profile, reg.facts(rec) if rec else None, ood_score(profile))
    mode = PrivacyMode.FULL if privacy_confirmed else PrivacyMode.SMS_ONLY
    pol = rule_policy(dx.rule_id)
    sure = dx.confidence is Confidence.HIGH
    t = cases.record_call(db, CallResult(lang=lang, privacy_mode=mode, profile=profile, diagnosis=dx,
                                         registry_record=rec, transcript=[("CALLER", said)] if said else []),
                          channel=CHANNEL, phone=phone)
    kw = dict(case_id=t.case_id, destination=dx.destination.value, privacy_full=mode is PrivacyMode.FULL,
              bank=rec.bank_name if rec else profile.bank_canonical)
    speech = _speak(lang, sevika.summary("mr", cause=pol["cause_mr"] if sure else None, **kw),
                    sevika.summary("hi", cause=pol["cause_hi"] if sure else None, **kw))
    cases.add_turn(db, t, "HAQ", speech["speak"])
    _triage["case_id"] = t.case_id
    set_call_active(False)  # after commit: a poller that sees "inactive" will also see the ticket
    return {
        "status": "ticket_created",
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
        **speech,
    }


class LookupIn(BaseModel):
    ppo_number: str = Field(max_length=40)
    caller_phone: str | None = Field(default=None, max_length=20)
    privacy_confirmed: bool = False
    confirm_name: bool = False  # True once the caller agreed the record's name is theirs
    language: Lang = "mr"


@router.post("/lookup_ppo")
def lookup_ppo(body: LookupIn, db: Session = Depends(get_db)):
    _touch()
    ppo = _ppo(body.ppo_number)
    rec = reg.find_by_ppo(db, ppo) if ppo else None
    lang = body.language
    if rec is None:
        _triage["step"] = "symptom_triage"
        return {"status": "needs_symptoms", "found": False, "needs_symptoms": True,
                **_speak(lang, PROMPTS["mr"]["ppo_not_found"], PROMPTS["hi"]["ppo_not_found"])}
    _triage["step"] = "ppo_verify"
    if not body.confirm_name:
        # Cross-check before acting on someone else's record. The name is only spoken (or
        # returned) when the speakerphone check passed.
        name = rec.display_alias if body.privacy_confirmed else None
        return {"status": "confirm_name", "found": True, "needs_symptoms": False, "beneficiary_name": name,
                **_speak(lang, sevika.confirm_name("mr", name), sevika.confirm_name("hi", name))}
    _triage["name_verified"] = True
    if rec.sandbox_status_code == "OK":  # record exists but shows no error: same as the call FSM, ask symptoms
        _triage["step"] = "symptom_triage"
        return {"status": "needs_symptoms", "found": True, "needs_symptoms": True,
                **_speak(lang, f"{PROMPTS['mr']['registry_found']} काही सोपे प्रश्न विचारते.",
                         f"{PROMPTS['hi']['registry_found']} कुछ आसान सवाल पूछती हूँ.")}
    return _record(db, SymptomProfile(), rec, body.privacy_confirmed, _phone(body.caller_phone), f"PPO {ppo}", lang)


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
    language: Lang = "mr"


@router.post("/diagnose_symptoms")
def diagnose_symptoms(body: SymptomsIn, db: Session = Depends(get_db)):
    _touch()
    if not _triage["name_verified"]:
        _triage["step"] = "symptom_triage"
    _triage["slots_captured"] = [f for f in SLOTS if getattr(body, f) not in (None, "")]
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
    return _record(db, p, rec, body.privacy_confirmed, _phone(body.caller_phone), said, body.language)
