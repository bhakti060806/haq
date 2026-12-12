"""FastAPI app: dashboard API + SSE + demo simulate + browser-call WebSocket."""
from __future__ import annotations

import asyncio
import base64
import json
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from haq import cases, events, grievance
from haq.config import DATA_MODE_LABEL, get_settings
from haq.db.models import (
    AuditLog, Day7Callback, ExtractedProfile, GroundTruthLabel, RegistryBeneficiary,
    SmsMessage, Ticket, TranscriptTurn,
)
from haq.db.seed import seed_registry
from haq.db.session import SessionLocal, get_db, init_db
from haq.registry import sandbox_adapter as reg
from haq.callbacks import day7 as day7_scheduler
from haq.privacy.masking import mask_phone, normalize_phone
from haq.api import tools
from haq.triage import sevika
from haq.triage.dialogue import Dialogue
from haq.voice.providers import get_speech, get_telephony

log = logging.getLogger(__name__)

MAX_AUDIO_B64 = 4_000_000  # ~3 MB per turn (about a minute of opus)
OPERATOR_REF = "demo-vle"  # finale: single demo operator, no login
PORTALS = [
    {"name": "SJSA SAS portal", "url": "https://sas.mahait.org"},
    {"name": "Aaple Sarkar grievance", "url": "https://aaplesarkar.mahaonline.gov.in"},
    {"name": "PFMS", "url": "https://pfms.nic.in"},
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_registry(db)
    task = asyncio.create_task(day7_scheduler.run_forever(SessionLocal))
    yield
    task.cancel()


app = FastAPI(title="Haq API", lifespan=lifespan)
app.include_router(tools.router)
app.include_router(tools.call_router)
app.include_router(tools.webhook_router)
app.add_middleware(CORSMiddleware, allow_methods=["*"], allow_headers=["*"],
                   allow_origins=[o.strip() for o in get_settings().cors_origins.split(",") if o.strip()])


def _ticket(db: Session, case_id: str) -> Ticket:
    t = db.get(Ticket, case_id)
    if t is None:
        raise HTTPException(404, "case not found")
    return t


def make_dialogue(db: Session, phone: str | None, lang: str) -> Dialogue:
    def by_phone(p: str):
        rec = reg.find_by_phone(db, p)
        return (reg.facts(rec), rec) if rec else None

    def by_ppo(ref: str):
        rec = reg.find_by_ppo(db, ref)
        return (reg.facts(rec), rec) if rec else None

    # Sevika LLM acks only in live Sarvam mode; otherwise the fixed template ack.
    return Dialogue(lookup_phone=by_phone, lookup_ppo=by_ppo, lang=lang, caller_phone=phone,
                    ack=sevika.acknowledge if get_speech() else None)


# ---------------------------------------------------------------- dashboard
@app.get("/api/metrics")
def metrics(db: Session = Depends(get_db)):
    count = lambda *w: db.scalar(select(func.count()).select_from(Ticket).where(*w)) or 0  # noqa: E731
    return {
        "data_mode": DATA_MODE_LABEL,
        "total_triaged": count(),
        "wasted_trips_avoided": count(Ticket.confidence == "HIGH"),
        "verified_resolved": count(Ticket.status == "VERIFIED_RESOLVED"),
    }


@app.get("/api/tickets")
def list_tickets(status: str | None = None, destination: str | None = None, taluka: str | None = None,
                 db: Session = Depends(get_db)):
    q = select(Ticket).order_by(Ticket.created_at.desc())
    for col, val in ((Ticket.status, status), (Ticket.destination, destination), (Ticket.taluka, taluka)):
        if val:
            q = q.where(col == val)
    return [cases.ticket_row(t) for t in db.scalars(q)]


@app.get("/api/tickets/{case_id}")
def ticket_detail(case_id: str, db: Session = Depends(get_db)):
    t = _ticket(db, case_id)
    prof = db.get(ExtractedProfile, t.session_id) if t.session_id else None
    turns = db.scalars(select(TranscriptTurn).where(TranscriptTurn.session_id == t.session_id)
                       .order_by(TranscriptTurn.seq)).all() if t.session_id else []
    rec = db.get(RegistryBeneficiary, t.ppo_ref) if t.ppo_ref else None
    return {
        **cases.ticket_row(t),
        "data_mode": DATA_MODE_LABEL,
        "ppo_ref": t.ppo_ref,
        "evidence": t.evidence_json,
        "gr_ref": t.gr_ref,
        "registry": None if rec is None else {
            "display_alias": rec.display_alias, "category": rec.category, "bank_name": rec.bank_name,
            "branch_name": rec.branch_name, "ifsc": rec.ifsc, "account_last4": rec.account_last4,
            "sandbox_status_code": rec.sandbox_status_code, "last_paid_month": rec.last_paid_month,
        },
        "profile": None if prof is None else {
            c: getattr(prof, c) for c in (
                "extractor", "scheme", "stalled_months", "bank_raw", "bank_canonical", "merged_from",
                "recent_account_change", "passbook_inactive_6m", "life_cert_months_ago", "is_disabled",
                "has_udid", "turned_65", "never_received", "ood_score")
        } | {"ood_signals": prof.ood_signals_json, "slot_confidence": prof.slot_confidence_json},
        "transcript": [{"speaker": x.speaker, "text": x.text_redacted} for x in turns],
        "sms": [{"kind": m.kind, "body": m.body, "status": m.status, "sent_at": m.sent_at.isoformat()}
                for m in db.scalars(select(SmsMessage).where(SmsMessage.case_id == case_id))],
        "callbacks": [{"scheduled_for": c.scheduled_for.isoformat(), "trigger": c.trigger, "outcome": c.outcome}
                      for c in db.scalars(select(Day7Callback).where(Day7Callback.case_id == case_id))],
        "ground_truth": [{"verified_root_cause": g.verified_root_cause, "agrees": g.agrees, "notes": g.notes_redacted}
                         for g in db.scalars(select(GroundTruthLabel).where(GroundTruthLabel.case_id == case_id))],
        "audit": [{"ts": a.ts.isoformat(), "actor": a.actor, "action": a.action}
                  for a in db.scalars(select(AuditLog).where(AuditLog.case_id == case_id).order_by(AuditLog.id))],
    }


class TicketPatch(BaseModel):
    status: str | None = None
    day7_followup: str | None = None
    grievance_receipt_no: str | None = Field(default=None, max_length=40)


@app.patch("/api/tickets/{case_id}")
def patch_ticket(case_id: str, body: TicketPatch, db: Session = Depends(get_db)):
    try:
        t = cases.set_status(db, _ticket(db, case_id), status=body.status,
                             receipt_no=body.grievance_receipt_no, actor=f"OPERATOR:{OPERATOR_REF}",
                             followup=body.day7_followup)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    return cases.ticket_row(t)


@app.post("/api/tickets/{case_id}/grievance")
def make_grievance(case_id: str, db: Session = Depends(get_db)):
    t = _ticket(db, case_id)
    prof = db.get(ExtractedProfile, t.session_id) if t.session_id else None
    rec = db.get(RegistryBeneficiary, t.ppo_ref) if t.ppo_ref else None
    return grievance.render(t, prof, rec)


class GroundTruthIn(BaseModel):
    verified_root_cause: str
    notes: str | None = Field(default=None, max_length=500)


@app.post("/api/tickets/{case_id}/ground-truth")
def ground_truth(case_id: str, body: GroundTruthIn, db: Session = Depends(get_db)):
    try:
        g = cases.log_ground_truth(db, _ticket(db, case_id), verified=body.verified_root_cause,
                                   notes=body.notes, operator_ref=OPERATOR_REF)
    except ValueError as e:
        raise HTTPException(422, "unknown failure mode") from e
    return {"agrees": g.agrees, "verified_root_cause": g.verified_root_cause}


class Day7In(BaseModel):
    answer: Literal["yes", "no"] | None = None


@app.post("/api/tickets/{case_id}/day7")
def day7(case_id: str, body: Day7In, db: Session = Depends(get_db)):
    t = _ticket(db, case_id)
    cb = cases.run_day7(db, t, answer=body.answer, trigger="DEMO_BUTTON")
    return {"outcome": cb.outcome, "ticket": cases.ticket_row(t)}


@app.get("/api/alerts/clusters")
def clusters(db: Session = Depends(get_db)):
    s = get_settings()
    since = datetime.now(timezone.utc) - timedelta(days=s.cluster_window_days)
    out = []
    for kind, col in (("BANK_BRANCH", Ticket.bank_branch_key), ("TALUKA", Ticket.taluka)):
        q = (select(col, func.count(), func.group_concat(Ticket.failure_mode.distinct()))
             .where(Ticket.status.in_(cases.OPEN_STATUSES), Ticket.created_at >= since, col.is_not(None))
             .group_by(col).having(func.count() >= s.cluster_min_cases).order_by(func.count().desc()))
        for key, n, modes in db.execute(q):
            out.append({"kind": kind, "key": key, "open_cases": n, "failure_modes": sorted(modes.split(","))})
    return out


@app.get("/api/portals")
def portals():
    return PORTALS


@app.get("/api/stream")
async def stream():
    async def gen():
        sub = events.subscribe()
        try:
            yield "event: hello\ndata: {}\n\n"
            while True:
                try:
                    ev = await asyncio.wait_for(sub[1].get(), timeout=15)
                    yield f"event: {ev['event']}\ndata: {json.dumps(ev['data'], ensure_ascii=False)}\n\n"
                except TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            events.unsubscribe(sub)

    return StreamingResponse(gen(), media_type="text/event-stream")


# ---------------------------------------------------------------- demo / voice
class SimulateIn(BaseModel):
    lang: Literal["mr", "hi"] = "mr"
    phone: str | None = None
    utterances: list[str] = Field(max_length=20)


@app.post("/api/demo/simulate")
def simulate(body: SimulateIn, db: Session = Depends(get_db)):
    d = make_dialogue(db, body.phone, body.lang)
    d.start()
    for u in body.utterances:
        if d.done:
            break
        d.hear(u)
    while not d.done:
        d.hear("")
    t = cases.record_call(db, d.result, channel="TEXT_SIM", phone=body.phone)
    return {"case_id": t.case_id, "transcript": [{"speaker": s, "text": x} for s, x in d.transcript],
            "ticket": cases.ticket_row(t)}


DEMO_DENA = {"scheme": "SGNAY", "stalled_months": 4, "bank_name": "देना बँक", "recent_account_change": False,
             "raw_summary": "विधवा पेन्शन चार महिने आली नाही"}


@app.post("/api/demo/trigger/{kind}")
def demo_trigger(kind: Literal["no_ppo", "ppo_match", "ppo", "dena", "privacy"], db: Session = Depends(get_db)):
    """Stage backup: runs the same deterministic tool path the Sarvam agent uses.
    no_ppo = caller has no PPO (symptom path); ppo_match = PPO found, name not yet confirmed;
    ppo = caller confirmed the name."""
    if kind == "no_ppo":
        return tools.lookup_ppo(tools.LookupIn(ppo_number="none"), db)
    if kind in ("ppo_match", "ppo"):
        return tools.lookup_ppo(tools.LookupIn(ppo_number="408219", privacy_confirmed=True,
                                               confirm_name=kind == "ppo"), db)
    return tools.diagnose_symptoms(tools.SymptomsIn(**DEMO_DENA, privacy_confirmed=kind == "dena"), db)


class CallToggle(BaseModel):
    active: bool = True


@app.post("/api/demo/call-active")
def demo_call_active(body: CallToggle | None = None):
    """Local fallback for the Start / End Live Call button (no token, like the demo triggers)."""
    tools.set_call_active(body.active if body else True)
    return tools.call_status()


@app.post("/api/demo/reset")
def demo_reset():
    """New Demo: clear the live call and triage tracker so both stage panels start clean."""
    tools.reset_demo()
    return tools.call_status()


@app.websocket("/demo/browser-call")
async def browser_call(ws: WebSocket):
    """Browser Mic mode. Protocol: {"type":"start","phone"?, "lang"?}, then per caller turn either
    {"type":"utterance","text":...} (browser STT / typed) or {"type":"audio","mime":...,"data":base64}
    (Sarvam STT). Replies carry haq_audio (base64 WAV) when Sarvam TTS is live, else null."""
    await ws.accept()
    db = SessionLocal()
    d: Dialogue | None = None
    speech = get_speech()

    async def reply(lines: list[str], **extra):
        audio = None
        if speech and lines:
            try:
                audio = await asyncio.to_thread(speech.synthesize, " ".join(lines), d.lang)
            except Exception as exc:  # page falls back to browser speech
                log.warning("Sarvam TTS failed (%s)", type(exc).__name__)
        await ws.send_json({"haq_text": lines, "fsm_state": d.state, "haq_audio": audio, **extra})

    try:
        while True:
            msg = await ws.receive_json()
            kind = msg.get("type")
            if kind == "start":
                d = make_dialogue(db, msg.get("phone"), msg.get("lang", "mr"))
                await reply(d.start(), voice="sarvam" if speech else "browser")
                continue
            if d is None or d.done:
                continue
            extra = {}
            if kind == "audio":
                text = ""
                data = str(msg.get("data", ""))
                mime = str(msg.get("mime") or "audio/webm").split(";")[0]
                if speech and data and len(data) <= MAX_AUDIO_B64 and mime.startswith("audio/"):
                    try:
                        audio = base64.b64decode(data, validate=True)
                        text = await asyncio.to_thread(speech.transcribe, audio, d.lang, mime)
                    except Exception as exc:  # bad base64, network, auth
                        log.warning("Sarvam STT failed (%s)", type(exc).__name__)
                if not text:  # don't advance the call on a failed/empty hearing
                    await ws.send_json({"haq_text": [], "fsm_state": d.state, "haq_audio": None, "stt_error": True})
                    continue
                extra["caller_text"] = text
            elif kind == "utterance":
                text = str(msg.get("text", ""))[:1000]
            else:
                continue
            lines = await asyncio.to_thread(d.hear, text)  # extractor/ack may call Sarvam
            if d.done:
                extra["case_id"] = cases.record_call(db, d.result, channel="BROWSER_MIC", phone=d.caller_phone).case_id
            await reply(lines, **extra)
    except WebSocketDisconnect:
        pass
    finally:
        db.close()


@app.post("/webhooks/missed-call")
async def missed_call(request: Request):
    """Provider-agnostic missed-call hook (Exotel/Twilio post `From`/`CallFrom`).
    The caller is never answered (₹0); Haq dials back."""
    form = dict(await request.form()) if "form" in request.headers.get("content-type", "") else await request.json()
    raw = form.get("From") or form.get("CallFrom") or form.get("from")
    try:
        number = "+91" + normalize_phone(str(raw))
    except (ValueError, TypeError):
        raise HTTPException(422, "missing caller number") from None
    call_id = get_telephony().place_call(number, "TRIAGE")
    return {"status": "callback_queued", "caller": mask_phone(number), "call_id": call_id}
