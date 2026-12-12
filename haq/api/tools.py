"""Deterministic tool endpoints for the hosted Sarvam Sevika voice agent.

The agent only converses; these endpoints own lookup, diagnosis, routing, ticketing and the
SMS slip, reusing the same engine and case service as the browser call. The agent speaks
`speak` (in the requested language; `speak_mr` / `speak_hi` are both returned) verbatim, so the
hedged wording, ticket ID and privacy masking stay under our control.
"""
from __future__ import annotations

import hmac
import logging
import re
import time
from typing import Literal

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request, Response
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
from haq.privacy.masking import mask_phone, normalize_phone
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


log = logging.getLogger(__name__)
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
# The number a missed-call callback is dialling. The agent's caller_phone variable is fixed
# (its console default), so tools fall back to this to send the ticket + SMS to the real caller.
# Kept apart from _triage: the on-start hook restarts the tracker but must not drop it.
_callback_phone: str | None = None
AGENT_DEFAULT_PHONE = "8999254945"  # caller_phone default stored on the Haq-Sevika agent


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
    global _callback_phone
    set_call_active(False)
    _reset_triage()
    _callback_phone = None


def call_status() -> dict:
    global _call_started, _callback_phone
    if _call_started is not None and time.monotonic() - _call_started > CALL_TTL_S:
        _call_started = _callback_phone = None  # a stale number must not claim the next call
    elapsed = int(time.monotonic() - _call_started) if _call_started is not None else 0
    return {"active": _call_started is not None, "elapsed_seconds": elapsed, **_triage,
            "slots_captured": list(_triage["slots_captured"])}


call_router = APIRouter(prefix="/api/call")


@call_router.post("/active", dependencies=[Depends(require_tool_token)])
def notify_call_connected():
    """Sarvam `notify_call_connected` on-start hook: flips the stage UI into the live-call view.
    caller_phone (token-protected, never on the public status) is the missed-call number, if any."""
    set_call_active(True)
    return {**call_status(), "caller_phone": _callback_phone}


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


def _caller(raw: str | None) -> str | None:
    """The agent's caller_phone, unless it is empty or the agent's fixed default while a
    missed-call callback is live: then the number Haq actually dialled."""
    p = _phone(raw)
    if (p is None or p == AGENT_DEFAULT_PHONE) and _callback_phone:
        return _phone(_callback_phone)
    return p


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
    global _callback_phone
    _triage["case_id"] = t.case_id
    _callback_phone = None  # this caller has their ticket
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
    return _record(db, SymptomProfile(), rec, body.privacy_confirmed, _caller(body.caller_phone), f"PPO {ppo}", lang)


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
    return _record(db, p, rec, body.privacy_confirmed, _caller(body.caller_phone), said, body.language)


# ---------------------------------------------------------------- missed call → instant callback
# The caller rings and hangs up (₹0 for them); Sarvam's agent dials straight back.
DEDUP_S = 30  # one missed call rings several times: only the first ring places a callback
OUTBOUND_URL = "https://apps.sarvam.ai/api/outbounds/v1/orgs/{org}/workspaces/{ws}/outbounds"
CALLER_KEYS = ("CallFrom", "From", "caller_phone", "from_number")
_last_callback: dict[str, float] = {}  # +91 number -> monotonic time of last callback
HANGUP_XML = "<Response><Hangup/></Response>"


def india_e164(raw: str) -> str | None:
    """+91XXXXXXXXXX for an Indian mobile (10 digits, 0-prefixed or 91-prefixed), else None.
    Never truncates a longer foreign number into a different Indian one."""
    d = re.sub(r"\D", "", normalize_digits(raw))
    if len(d) == 11 and d.startswith("0"):
        d = d[1:]
    elif len(d) == 12 and d.startswith("91"):
        d = d[2:]
    return f"+91{d}" if re.fullmatch(r"[6-9]\d{9}", d) else None


def sarvam_outbound(to_e164: str) -> None:
    """Background task: ask Sarvam to call the citizen back with the Haq-Sevika agent."""
    s = get_settings()
    need = (s.sarvam_api_key, s.sarvam_org_id, s.sarvam_workspace_id, s.sarvam_connection_id, s.agent_phone)
    if not all(need):
        log.warning("Sarvam outbound not configured; no callback to %s", mask_phone(to_e164))
        reset_demo()
        return
    try:
        r = httpx.post(OUTBOUND_URL.format(org=s.sarvam_org_id, ws=s.sarvam_workspace_id), timeout=15,
                       headers={"X-API-Key": s.sarvam_api_key}, json={
                           "app_config": {
                               "app_id": s.sarvam_app_id, "app_version": s.sarvam_app_version,
                               "connection_config": {"connection_id": s.sarvam_connection_id,
                                                     "agent_phone_number": s.agent_phone},
                           },
                           "user_config": {"user_phone_number": to_e164},
                       })
        r.raise_for_status()
        log.info("Sarvam callback placed to %s", mask_phone(to_e164))
    except Exception as exc:  # never log the number or key
        log.warning("Sarvam callback to %s failed (%s)", mask_phone(to_e164), type(exc).__name__)
        reset_demo()  # don't leave the stage (or the number) on a call that never happened


webhook_router = APIRouter(prefix="/api/webhook")


@webhook_router.api_route("/missed-call", methods=["GET", "POST"])
async def missed_call_callback(request: Request, background: BackgroundTasks,
                               authorization: str | None = Header(default=None)):
    """Exotel (GET query params) or Twilio/Plivo (form or JSON POST). When HAQ_TOOL_TOKEN is set
    the provider must send it as `?token=` (or a Bearer header): otherwise anyone could make
    Haq dial any number."""
    data: dict = dict(request.query_params)
    token = get_settings().tool_token
    if token and not (hmac.compare_digest(data.get("token", ""), token)
                      or hmac.compare_digest(authorization or "", f"Bearer {token}")):
        raise HTTPException(401, "bad webhook token")
    ctype = request.headers.get("content-type", "")
    if request.method == "POST":
        try:
            data |= dict(await request.form()) if "form" in ctype else (await request.json() or {})
        except Exception:
            pass  # empty or malformed body: fall back to query params
    # Telephony providers (Vobiz/Exotel: query params or form posts) expect call-control XML;
    # a JSON body or an explicit JSON Accept gets JSON.
    wants_json = "json" in ctype or "application/json" in request.headers.get("accept", "")

    def reply(status: str, caller: str | None = None):
        if wants_json:
            if status == "invalid_caller":
                raise HTTPException(422, "caller is not an Indian mobile number")
            return {"status": status, "caller": mask_phone(caller)}
        return Response(content=HANGUP_XML, media_type="application/xml")  # end the ring; Haq calls back

    raw = next((str(data[k]) for k in CALLER_KEYS if data.get(k)), "")
    caller = india_e164(raw)
    if caller is None:  # hidden / foreign caller id: hang up, nothing to call back
        return reply("invalid_caller")
    now = time.monotonic()
    for num, at in list(_last_callback.items()):
        if now - at >= DEDUP_S:
            del _last_callback[num]
    if caller in _last_callback:
        return reply("duplicate_ignored", caller)
    global _callback_phone
    _last_callback[caller] = now
    set_call_active(True)  # stage orb lights up before Sarvam even dials
    _callback_phone = caller
    background.add_task(sarvam_outbound, caller)
    return reply("callback_queued", caller)
