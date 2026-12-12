"""SQLAlchemy models. By design there is NO column for Aadhaar, full account
numbers, PINs, OTPs or raw audio (enforced by tests/test_schema_privacy.py)."""
from __future__ import annotations

import uuid
from datetime import date, datetime, timezone

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from haq.config import DATA_MODE_LABEL


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class RegistryBeneficiary(Base):
    """Simulated SJSA / PFMS sandbox record (never real data)."""

    __tablename__ = "registry_beneficiaries"
    ppo_ref: Mapped[str] = mapped_column(String(6), primary_key=True)
    phone_hash: Mapped[str] = mapped_column(String(64), index=True)
    phone_masked: Mapped[str] = mapped_column(String(16))
    display_alias: Mapped[str] = mapped_column(String(64))
    scheme: Mapped[str] = mapped_column(String(16))
    category: Mapped[str] = mapped_column(String(16))
    monthly_amount_inr: Mapped[int] = mapped_column(Integer)
    district: Mapped[str] = mapped_column(String(64))
    taluka: Mapped[str] = mapped_column(String(64))
    bank_name: Mapped[str] = mapped_column(String(64))
    branch_name: Mapped[str] = mapped_column(String(64))
    ifsc: Mapped[str] = mapped_column(String(11))
    account_last4: Mapped[str] = mapped_column(String(4))
    sandbox_status_code: Mapped[str] = mapped_column(String(32))
    last_paid_month: Mapped[str | None] = mapped_column(String(7))
    life_cert_date: Mapped[date | None] = mapped_column(Date)
    udid_status: Mapped[str | None] = mapped_column(String(16))
    data_source: Mapped[str] = mapped_column(String(64), default=DATA_MODE_LABEL)


class CallSession(Base):
    __tablename__ = "call_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    channel: Mapped[str] = mapped_column(String(16))
    lang: Mapped[str] = mapped_column(String(2), default="mr")
    phone_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    phone_masked: Mapped[str | None] = mapped_column(String(16))
    privacy_mode: Mapped[str] = mapped_column(String(10), default="SMS_ONLY")
    fsm_state: Mapped[str] = mapped_column(String(32))
    resolution_source: Mapped[str | None] = mapped_column(String(32))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    audio_purged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    turns: Mapped[list[TranscriptTurn]] = relationship(order_by="TranscriptTurn.seq")


class TranscriptTurn(Base):
    __tablename__ = "transcript_turns"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("call_sessions.id"), index=True)
    seq: Mapped[int] = mapped_column(Integer)
    speaker: Mapped[str] = mapped_column(String(8))
    text_redacted: Mapped[str] = mapped_column(Text)
    stt_confidence: Mapped[float | None] = mapped_column(Float)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ExtractedProfile(Base):
    __tablename__ = "extracted_profiles"
    session_id: Mapped[str] = mapped_column(ForeignKey("call_sessions.id"), primary_key=True)
    extractor: Mapped[str] = mapped_column(String(8))
    scheme: Mapped[str | None] = mapped_column(String(16))
    stalled_months: Mapped[int | None] = mapped_column(Integer)
    bank_raw: Mapped[str | None] = mapped_column(String(64))
    bank_canonical: Mapped[str | None] = mapped_column(String(64))
    merged_from: Mapped[str | None] = mapped_column(String(64))
    recent_account_change: Mapped[bool | None] = mapped_column(Boolean)
    passbook_inactive_6m: Mapped[bool | None] = mapped_column(Boolean)
    life_cert_months_ago: Mapped[int | None] = mapped_column(Integer)
    is_disabled: Mapped[bool | None] = mapped_column(Boolean)
    has_udid: Mapped[bool | None] = mapped_column(Boolean)
    turned_65: Mapped[bool | None] = mapped_column(Boolean)
    never_received: Mapped[bool | None] = mapped_column(Boolean)
    slot_confidence_json: Mapped[dict] = mapped_column(JSON, default=dict)
    ood_score: Mapped[float] = mapped_column(Float, default=0.0)
    ood_signals_json: Mapped[list] = mapped_column(JSON, default=list)


class Ticket(Base):
    __tablename__ = "tickets"
    case_id: Mapped[str] = mapped_column(String(16), primary_key=True)
    session_id: Mapped[str | None] = mapped_column(ForeignKey("call_sessions.id"))
    ppo_ref: Mapped[str | None] = mapped_column(ForeignKey("registry_beneficiaries.ppo_ref"))
    phone_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    phone_masked: Mapped[str | None] = mapped_column(String(16))
    district: Mapped[str | None] = mapped_column(String(64))
    taluka: Mapped[str | None] = mapped_column(String(64), index=True)
    bank_branch_key: Mapped[str | None] = mapped_column(String(128), index=True)
    scheme: Mapped[str | None] = mapped_column(String(16))
    stalled_months: Mapped[int | None] = mapped_column(Integer)
    resolution_source: Mapped[str] = mapped_column(String(32))
    rule_id: Mapped[str] = mapped_column(String(32))
    failure_mode: Mapped[str] = mapped_column(String(32))
    confidence: Mapped[str] = mapped_column(String(4))
    destination: Mapped[str] = mapped_column(String(4))
    status: Mapped[str] = mapped_column(String(32), default="NEW", index=True)
    evidence_json: Mapped[list] = mapped_column(JSON, default=list)
    gr_ref: Mapped[str | None] = mapped_column(String(160))
    grievance_receipt_no: Mapped[str | None] = mapped_column(String(40))
    privacy_mode: Mapped[str] = mapped_column(String(10), default="SMS_ONLY")
    sms_slip: Mapped[str | None] = mapped_column(Text)  # rendered 6-line slip, for the dashboard phone mirror
    day7_followup: Mapped[str] = mapped_column(String(20), default="PENDING")
    beneficiary: Mapped[RegistryBeneficiary | None] = relationship()
    day7_due_date: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class SmsMessage(Base):
    __tablename__ = "sms_messages"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("tickets.case_id"), index=True)
    kind: Mapped[str] = mapped_column(String(16))
    body: Mapped[str] = mapped_column(Text)
    provider: Mapped[str] = mapped_column(String(16))
    provider_msg_id: Mapped[str | None] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(16))
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Day7Callback(Base):
    __tablename__ = "day7_callbacks"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("tickets.case_id"), index=True)
    scheduled_for: Mapped[date] = mapped_column(Date)
    trigger: Mapped[str | None] = mapped_column(String(16))
    outcome: Mapped[str] = mapped_column(String(16), default="PENDING")
    escalated_status: Mapped[str | None] = mapped_column(String(32))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class GroundTruthLabel(Base):
    __tablename__ = "ground_truth_labels"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("tickets.case_id"), index=True)
    predicted_failure_mode: Mapped[str] = mapped_column(String(32))
    verified_root_cause: Mapped[str] = mapped_column(String(32))
    agrees: Mapped[bool] = mapped_column(Boolean)
    operator_ref: Mapped[str] = mapped_column(String(32))
    notes_redacted: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    actor: Mapped[str] = mapped_column(String(48))
    case_id: Mapped[str | None] = mapped_column(String(16), index=True)
    action: Mapped[str] = mapped_column(String(48))
    before_json: Mapped[dict | None] = mapped_column(JSON)
    after_json: Mapped[dict | None] = mapped_column(JSON)


class ContactVault(Base):
    """Encrypted dialable number for receipts and Day-7 callbacks. Never served by the API."""

    __tablename__ = "contact_vault"
    phone_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    phone_e164_encrypted: Mapped[str] = mapped_column(Text)
