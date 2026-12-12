"""Case service: persists a finished call as a ticket, sends SMS, runs Day-7,
operator updates and ground-truth logging. Every mutation is audited and published."""
from __future__ import annotations

from datetime import date
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from haq import events
from haq.config import today
from haq.db.models import (
    AuditLog,
    CallSession,
    ContactVault,
    Day7Callback,
    ExtractedProfile,
    GroundTruthLabel,
    RegistryBeneficiary,
    SmsMessage,
    Ticket,
    TranscriptTurn,
    utcnow,
)
from haq.engine.types import Destination, FailureMode, PrivacyMode, RuleId, Scheme
from haq.policy.lookup import rule_policy
from haq.privacy.masking import hash_phone, mask_phone
from haq.privacy.redact import redact
from haq.privacy.vault import open_phone, seal_phone
from haq.sms.dispatcher import get_provider
from haq.sms.formatter import day7_date, format_slip
from haq.triage.dialogue import CallResult

CASE_START = 1001
OPEN_STATUSES = ("NEW", "SMS_SENT", "AT_COUNTER", "GRIEVANCE_FILED", "CSC_PRIORITY_ESCALATED")
STATUSES = OPEN_STATUSES + ("VERIFIED_RESOLVED", "CLOSED_UNRESOLVED")
FOLLOWUPS = ("PENDING", "CALLBACK_SCHEDULED", "RESOLVED")


def _next_case_id(db: Session) -> str:
    n = db.scalar(select(func.count()).select_from(Ticket)) or 0
    while True:
        cid = f"HQ-{CASE_START + n}"
        if db.get(Ticket, cid) is None:
            return cid
        n += 1


def audit(db: Session, actor: str, action: str, case_id: str | None, before=None, after=None) -> None:
    db.add(AuditLog(actor=actor, action=action, case_id=case_id, before_json=before, after_json=after))


def ticket_row(t: Ticket) -> dict[str, Any]:
    return {
        "case_id": t.case_id,
        "phone_masked": t.phone_masked,
        "ppo_ref": t.ppo_ref,
        "privacy_mode": t.privacy_mode,
        "beneficiary_name": t.beneficiary.display_alias if t.beneficiary else None,  # sandbox alias
        "cause_en": rule_policy(RuleId(t.rule_id))["cause_en"],
        "documents_mr": rule_policy(RuleId(t.rule_id))["documents_mr"].split(", "),
        "documents_en": rule_policy(RuleId(t.rule_id))["documents_en"].split(", "),
        "sms_slip": t.sms_slip,
        "day7_followup": t.day7_followup,
        "resolution_source": t.resolution_source,
        "scheme": t.scheme,
        "stalled_months": t.stalled_months,
        "district": t.district,
        "taluka": t.taluka,
        "bank_branch_key": t.bank_branch_key,
        "rule_id": t.rule_id,
        "failure_mode": t.failure_mode,
        "confidence": t.confidence,
        "destination": t.destination,
        "status": t.status,
        "day7_due_date": t.day7_due_date.isoformat(),
        "grievance_receipt_no": t.grievance_receipt_no,
        "created_at": t.created_at.isoformat(),
    }


def _vault_phone(db: Session, phone: str | None) -> None:
    if phone and db.get(ContactVault, hash_phone(phone)) is None:
        db.add(ContactVault(phone_hash=hash_phone(phone), phone_e164_encrypted=seal_phone(phone)))


def _dial(db: Session, phone_hash: str | None) -> str | None:
    v = db.get(ContactVault, phone_hash) if phone_hash else None
    return open_phone(v.phone_e164_encrypted) if v else None


def send_sms(db: Session, t: Ticket, kind: str, body: str) -> SmsMessage:
    body = redact(body)
    res = get_provider().send(_dial(db, t.phone_hash), body)
    msg = SmsMessage(case_id=t.case_id, kind=kind, body=body, provider=res.provider,
                     provider_msg_id=res.provider_msg_id, status=res.status)
    db.add(msg)
    audit(db, "SYSTEM", f"sms.{kind.lower()}", t.case_id, after={"status": res.status})
    return msg


def record_call(
    db: Session,
    result: CallResult,
    *,
    channel: str,
    phone: str | None,
    created: date | None = None,
) -> Ticket:
    created = created or today()
    dx, prof = result.diagnosis, result.profile
    rec: RegistryBeneficiary | None = result.registry_record
    phone_hash = hash_phone(phone) if phone else (rec.phone_hash if rec else None)
    phone_masked = mask_phone(phone) if phone else (rec.phone_masked if rec else None)
    _vault_phone(db, phone)

    sess = CallSession(
        channel=channel, lang=result.lang, phone_hash=phone_hash, phone_masked=phone_masked,
        privacy_mode=result.privacy_mode.value, fsm_state="DONE",
        resolution_source=dx.resolution_source.value, ended_at=utcnow(),
        audio_purged_at=utcnow(),  # no raw audio is ever persisted
    )
    db.add(sess)
    db.flush()
    for i, (speaker, text) in enumerate(result.transcript):
        db.add(TranscriptTurn(session_id=sess.id, seq=i, speaker=speaker, text_redacted=redact(text)))
    db.add(ExtractedProfile(
        session_id=sess.id, extractor=prof.extractor,
        scheme=prof.scheme.value if prof.scheme else None, stalled_months=prof.stalled_months,
        bank_raw=prof.bank_raw, bank_canonical=prof.bank_canonical, merged_from=prof.merged_from,
        recent_account_change=prof.recent_account_change, passbook_inactive_6m=prof.passbook_inactive_6m,
        life_cert_months_ago=prof.life_cert_months_ago, is_disabled=prof.is_disabled,
        has_udid=prof.has_udid, turned_65=prof.turned_65, never_received=prof.never_received,
        slot_confidence_json=prof.slot_confidence, ood_signals_json=prof.ood_signals,
    ))

    bank = rec.bank_name if rec else prof.bank_canonical
    branch = rec.branch_name if rec else None
    scheme = (rec.scheme if rec else None) or (prof.scheme.value if prof.scheme else None)
    t = Ticket(
        case_id=_next_case_id(db), session_id=sess.id, ppo_ref=rec.ppo_ref if rec else None,
        phone_hash=phone_hash, phone_masked=phone_masked,
        district=rec.district if rec else None, taluka=rec.taluka if rec else None,
        bank_branch_key=f"{bank}|{branch or '-'}" if bank else None,
        scheme=scheme, stalled_months=prof.stalled_months,
        resolution_source=dx.resolution_source.value, rule_id=dx.rule_id.value,
        failure_mode=dx.failure_mode.value, confidence=dx.confidence.value,
        destination=dx.destination.value, evidence_json=list(dx.evidence), gr_ref=dx.gr_ref,
        day7_due_date=day7_date(created), status="NEW", privacy_mode=result.privacy_mode.value,
    )
    db.add(t)
    db.flush()  # ticket row must exist before FK children
    db.add(Day7Callback(case_id=t.case_id, scheduled_for=t.day7_due_date))
    audit(db, "SYSTEM", "ticket.created", t.case_id, after=ticket_row_light(t))

    t.sms_slip = slip = format_slip(
        case_id=t.case_id, scheme=Scheme(scheme) if scheme else None, diagnosis=dx, created=created,
        bank_name=bank, branch=branch, masked=result.privacy_mode is PrivacyMode.SMS_ONLY, lang=result.lang,
    )
    send_sms(db, t, "SLIP", slip)
    t.status = "SMS_SENT"
    db.commit()
    events.publish("ticket.created", ticket_row(t))
    return t


def add_turn(db: Session, t: Ticket, speaker: str, text: str) -> None:
    """Append a turn after the ticket exists (e.g. a spoken summary that quotes the ticket ID)."""
    seq = db.scalar(select(func.count()).select_from(TranscriptTurn).where(TranscriptTurn.session_id == t.session_id))
    db.add(TranscriptTurn(session_id=t.session_id, seq=seq or 0, speaker=speaker, text_redacted=redact(text)))
    db.commit()


def ticket_row_light(t: Ticket) -> dict[str, Any]:
    return {"rule_id": t.rule_id, "destination": t.destination, "confidence": t.confidence}


def set_status(db: Session, t: Ticket, *, status: str | None, receipt_no: str | None, actor: str,
               followup: str | None = None) -> Ticket:
    before = {"status": t.status, "receipt": t.grievance_receipt_no, "followup": t.day7_followup}
    if followup:
        if followup not in FOLLOWUPS:
            raise ValueError(f"unknown follow-up {followup}")
        t.day7_followup = followup
        if followup == "RESOLVED" and not status:
            status = "VERIFIED_RESOLVED"
    if status:
        if status not in STATUSES:
            raise ValueError(f"unknown status {status}")
        t.status = status
    if receipt_no:
        t.grievance_receipt_no = redact(receipt_no)[:40]
        t.status = "GRIEVANCE_FILED" if not status else t.status
        send_sms(db, t, "RECEIPT_CONFIRM",
                 f"HAQ | Case: {t.case_id}\nतुमची तक्रार नोंदवली आहे. पोच क्रमांक: {t.grievance_receipt_no}")
    audit(db, actor, "ticket.updated", t.case_id, before,
          {"status": t.status, "receipt": t.grievance_receipt_no, "followup": t.day7_followup})
    db.commit()
    events.publish("ticket.updated", ticket_row(t))
    return t


def run_day7(db: Session, t: Ticket, *, answer: str | None, trigger: str) -> Day7Callback:
    cb = db.scalars(select(Day7Callback).where(Day7Callback.case_id == t.case_id,
                                               Day7Callback.outcome == "PENDING")).first()
    if cb is None:
        cb = Day7Callback(case_id=t.case_id, scheduled_for=today())
        db.add(cb)
    cb.trigger, cb.completed_at = trigger, utcnow()
    before = {"status": t.status}
    if answer == "yes":
        cb.outcome, t.status, t.day7_followup = "ARRIVED", "VERIFIED_RESOLVED", "RESOLVED"
    elif answer == "no":
        cb.outcome = "NOT_ARRIVED"
        t.status = "CSC_PRIORITY_ESCALATED"
        if t.destination == Destination.BANK.value:
            t.destination = Destination.CSC.value  # bank fix failed → formal portal grievance at CSC
        send_sms(db, t, "DAY7_FOLLOWUP",
                 f"HAQ | Case: {t.case_id}\nपेन्शन अजून आली नाही. कृपया जवळच्या CSC / महा ई-सेवा केंद्रात जा; तक्रार प्राधान्याने नोंदवली जाईल.")
    else:
        cb.outcome = "NO_ANSWER"
    cb.escalated_status = t.status
    audit(db, f"{trigger}", "day7.completed", t.case_id, before, {"status": t.status, "outcome": cb.outcome})
    db.commit()
    events.publish("ticket.updated", ticket_row(t))
    return cb


def log_ground_truth(db: Session, t: Ticket, *, verified: str, notes: str | None, operator_ref: str) -> GroundTruthLabel:
    FailureMode(verified)  # validates
    g = GroundTruthLabel(case_id=t.case_id, predicted_failure_mode=t.failure_mode,
                         verified_root_cause=verified, agrees=verified == t.failure_mode,
                         operator_ref=operator_ref, notes_redacted=redact(notes) if notes else None)
    db.add(g)
    audit(db, f"OPERATOR:{operator_ref}", "ground_truth.logged", t.case_id, after={"verified": verified})
    db.commit()
    return g
