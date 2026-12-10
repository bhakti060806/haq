"""Sarvam agent tool endpoints: deterministic diagnosis, ticket + SMS, privacy, auth."""
import pytest
from fastapi.testclient import TestClient

from haq.api import main
from haq.config import get_settings
from haq.db import session as dbs


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "init_db", lambda: dbs.init_db("sqlite://"))
    with TestClient(main.app) as c:
        yield c


def test_lookup_ppo_registry_error_creates_bank_ticket(client):
    r = client.post("/api/tools/lookup_ppo", json={"ppo_number": "४२६४०१", "caller_phone": "+91 98765 43210",
                                                   "privacy_confirmed": True}).json()
    assert r["found"] and r["destination"] == "BANK" and r["resolution_source"] == "SANDBOX_REGISTRY_MATCH"
    assert r["diagnosis_mr"].startswith("बहुधा") and r["documents_mr"] and r["sms_slip_sent"]
    d = client.get(f"/api/tickets/{r['case_id']}").json()
    assert d["phone_masked"] == "XXXXXX3210" and len(d["sms"][0]["body"].split("\n")) == 6


def test_lookup_ppo_unknown_or_ok_record_asks_symptoms(client):
    assert client.post("/api/tools/lookup_ppo", json={"ppo_number": "999999"}).json()["needs_symptoms"]
    r = client.post("/api/tools/lookup_ppo", json={"ppo_number": "448601"}).json()
    assert r["found"] and r["needs_symptoms"] and "case_id" not in r
    assert client.get("/api/metrics").json()["total_triaged"] == 0


def test_diagnose_symptoms_merger_bank_and_redaction(client):
    r = client.post("/api/tools/diagnose_symptoms", json={
        "caller_phone": "9123400777", "privacy_confirmed": True, "scheme": "SGNAY", "stalled_months": 4,
        "bank_name": "देना बँक", "recent_account_change": False,
        "raw_summary": "विधवा पेन्शन चार महिने आली नाही, आधार 123456789012"}).json()
    assert r["destination"] == "BANK" and r["resolution_source"] == "SYMPTOM_TRIAGE_FALLBACK"
    d = client.get(f"/api/tickets/{r['case_id']}").json()
    assert "123456789012" not in str(d)
    assert d["profile"]["merged_from"] == "Dena Bank" and "Bank" in d["sms"][0]["body"]


def test_diagnose_symptoms_shared_phone_masks_speech_and_slip(client):
    r = client.post("/api/tools/diagnose_symptoms", json={
        "privacy_confirmed": False, "scheme": "SHRAVANBAL", "bank_name": "देना बँक", "stalled_months": 3}).json()
    assert r["diagnosis_mr"] is None and "बहुधा" not in r["speak_mr"]
    slip = client.get(f"/api/tickets/{r['case_id']}").json()["sms"][0]["body"]
    assert "Bank" not in slip.split("\n")[3]  # no bank/branch name on the masked slip


def test_diagnose_symptoms_life_cert_routes_csc(client):
    r = client.post("/api/tools/diagnose_symptoms", json={
        "privacy_confirmed": True, "scheme": "shravanbal", "stalled_months": 2, "life_cert_months_ago": 20,
        "recent_account_change": False}).json()
    assert r["destination"] == "CSC" and r["confidence"] == "HIGH"


def test_tool_token_enforced_when_set(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "tool_token", "s3cret")
    assert client.post("/api/tools/lookup_ppo", json={"ppo_number": "999999"}).status_code == 401
    ok = client.post("/api/tools/lookup_ppo", json={"ppo_number": "999999"},
                     headers={"Authorization": "Bearer s3cret"})
    assert ok.status_code == 200
