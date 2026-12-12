"""Sarvam agent tool endpoints: deterministic diagnosis, ticket + SMS, privacy, auth."""
import pytest
from fastapi.testclient import TestClient

from haq.api import main
from haq.config import get_settings
from haq.db import session as dbs


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "init_db", lambda: dbs.init_db("sqlite://"))
    main.tools.reset_demo()  # call state is process-global
    with TestClient(main.app) as c:
        yield c


def test_lookup_ppo_registry_error_creates_bank_ticket(client):
    r = client.post("/api/tools/lookup_ppo", json={"ppo_number": "४२६४०१", "caller_phone": "+91 98765 43210",
                                                   "privacy_confirmed": True, "confirm_name": True}).json()
    assert r["found"] and r["destination"] == "BANK" and r["resolution_source"] == "SANDBOX_REGISTRY_MATCH"
    assert r["diagnosis_mr"].startswith("बहुधा") and r["documents_mr"] and r["sms_slip_sent"]
    d = client.get(f"/api/tickets/{r['case_id']}").json()
    assert d["phone_masked"] == "XXXXXX3210" and len(d["sms"][0]["body"].split("\n")) == 6


def test_lookup_ppo_unknown_or_ok_record_asks_symptoms(client):
    assert client.post("/api/tools/lookup_ppo", json={"ppo_number": "999999"}).json()["needs_symptoms"]
    r = client.post("/api/tools/lookup_ppo", json={"ppo_number": "448601", "confirm_name": True}).json()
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


# ---------------------------------------------------------------- finale polish
import re  # noqa: E402
import time  # noqa: E402

from sqlalchemy import inspect, text  # noqa: E402

from haq.db.session import make_engine  # noqa: E402
from haq.sms import dispatcher  # noqa: E402

HQ = re.compile(r"^HQ-\d{4}$")


def _sentences(s: str) -> list[str]:
    return [x for x in re.split(r"[.।]\s*", s) if x.strip()]


def test_ticket_id_on_response_slip_and_row(client):
    r = client.post("/api/tools/lookup_ppo", json={"ppo_number": "426401", "privacy_confirmed": True, "confirm_name": True}).json()
    assert HQ.match(r["case_id"])
    row = next(t for t in client.get("/api/tickets").json() if t["case_id"] == r["case_id"])
    slip = row["sms_slip"].split("\n")
    assert len(slip) == 6 and r["case_id"] in slip[0]
    assert row["sms_slip"] == client.get(f"/api/tickets/{r['case_id']}").json()["sms"][0]["body"]
    assert row["ppo_ref"] == "426401" and row["privacy_mode"] == "FULL" and row["documents_mr"]
    assert row["day7_followup"] == "PENDING"


def test_speak_mr_and_hi_are_short_hedged_and_complete(client):
    r = client.post("/api/tools/diagnose_symptoms", json={**_DENA, "privacy_confirmed": True, "language": "hi"}).json()
    assert r["speak"] == r["speak_hi"]
    for s, hedge in ((r["speak_mr"], "शक्य कारण"), (r["speak_hi"], "संभावित कारण")):
        assert r["case_id"] in s and "BANK" in s and "SMS" in s and hedge in s
        assert "Bank of Baroda" in s  # privacy confirmed: specific branch may be spoken
        assert all(len(x.split()) < 20 for x in _sentences(s))
        assert "बहुधा" not in s and "शायद" not in s  # one hedge, not two
    turns = client.get(f"/api/tickets/{r['case_id']}").json()["transcript"]
    assert turns[-1] == {"speaker": "HAQ", "text": r["speak_hi"]}


def test_csc_counter_spoken(client):
    r = client.post("/api/tools/diagnose_symptoms", json={
        "privacy_confirmed": True, "scheme": "SHRAVANBAL", "stalled_months": 2, "life_cert_months_ago": 20,
        "recent_account_change": False}).json()
    assert "CSC" in r["speak_mr"] and "BANK" not in r["speak_mr"] and r["speak"] == r["speak_mr"]


def test_privacy_unconfirmed_strips_bank_from_speech_and_slip(client):
    r = client.post("/api/tools/diagnose_symptoms", json={**_DENA, "privacy_confirmed": False}).json()
    row = next(t for t in client.get("/api/tickets").json() if t["case_id"] == r["case_id"])
    for s in (r["speak_mr"], r["speak_hi"], row["sms_slip"]):
        assert "Baroda" not in s and "Dena" not in s and "देना" not in s
    assert "शक्य कारण" not in r["speak_mr"] and r["case_id"] in r["speak_mr"] and "BANK" in r["speak_mr"]
    assert row["privacy_mode"] == "SMS_ONLY"


def test_day7_followup_selector(client):
    cid = client.post("/api/demo/trigger/dena").json()["case_id"]
    assert client.patch(f"/api/tickets/{cid}", json={"day7_followup": "CALLBACK_SCHEDULED"}).json()["day7_followup"] == "CALLBACK_SCHEDULED"
    t = client.patch(f"/api/tickets/{cid}", json={"day7_followup": "RESOLVED"}).json()
    assert t["status"] == "VERIFIED_RESOLVED"
    assert client.patch(f"/api/tickets/{cid}", json={"day7_followup": "MAYBE"}).status_code == 422


def test_demo_triggers(client):
    assert client.post("/api/demo/trigger/ppo").json()["resolution_source"] == "SANDBOX_REGISTRY_MATCH"
    assert client.post("/api/demo/trigger/privacy").json()["diagnosis_mr"] is None
    assert client.post("/api/demo/trigger/nope").status_code == 422
    assert client.post("/api/demo/trigger/no_ppo").json()["status"] == "needs_symptoms"
    r = client.post("/api/demo/trigger/ppo_match").json()
    assert r["status"] == "confirm_name" and r["beneficiary_name"] == "Sumanbai Shinde"


def test_real_sms_provider_is_non_blocking(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "sms_provider", "fast2sms")
    monkeypatch.setattr(s, "fast2sms_api_key", None)
    assert isinstance(dispatcher.get_provider(), dispatcher.ConsoleProvider)  # unconfigured -> mock
    monkeypatch.setattr(s, "fast2sms_api_key", "k")
    p = dispatcher.get_provider()
    monkeypatch.setattr(p, "_post", lambda to, body: time.sleep(1))
    t0 = time.perf_counter()
    assert p.send("9876543210", "slip").status == "QUEUED"
    assert time.perf_counter() - t0 < 0.3


def test_old_db_gets_new_ticket_columns(tmp_path):
    url = f"sqlite:///{tmp_path}/old.db"
    with make_engine(url).begin() as c:
        c.execute(text("ALTER TABLE tickets DROP COLUMN sms_slip"))
    assert "sms_slip" in {c["name"] for c in inspect(make_engine(url)).get_columns("tickets")}


_DENA = {"scheme": "SGNAY", "stalled_months": 4, "bank_name": "देना बँक", "recent_account_change": False}


LABELS = ("Case / प्रकरण: ", "Scheme / योजना: ", "Reason / कारण: ", "Where to go / कुठे जावे: ",
          "Documents / कागदपत्रे: ", "Follow-up / पाठपुरावा: ")


def _slip(client, case_id):
    return next(t for t in client.get("/api/tickets").json() if t["case_id"] == case_id)["sms_slip"].split("\n")


def test_bilingual_slip_marathi(client):
    r = client.post("/api/tools/diagnose_symptoms", json={**_DENA, "privacy_confirmed": True}).json()
    lines = _slip(client, r["case_id"])
    assert [ln[:len(lb)] for ln, lb in zip(lines, LABELS)] == list(LABELS)
    assert lines[0].endswith(r["case_id"]) and "संजय गांधी" in lines[1]
    assert "बहुधा" in lines[2] and "Bank of Baroda" in lines[3] and lines[3].endswith("(BANK)")
    assert "पासबुक" in lines[4] and "17-12-2026" in lines[5] and "Shakya" not in "\n".join(lines)


def test_bilingual_slip_hindi_and_csc(client):
    r = client.post("/api/tools/diagnose_symptoms", json={
        "privacy_confirmed": True, "scheme": "SHRAVANBAL", "stalled_months": 2, "life_cert_months_ago": 20,
        "recent_account_change": False, "language": "hi"}).json()
    lines = _slip(client, r["case_id"])
    assert "शायद" in lines[2] and "नज़दीकी CSC" in lines[3] and lines[3].endswith("(CSC)")
    assert "हम फोन करके" in lines[5]


def test_bilingual_slip_masked_has_no_bank_name(client):
    r = client.post("/api/tools/diagnose_symptoms", json={**_DENA, "privacy_confirmed": False}).json()
    lines = _slip(client, r["case_id"])
    assert lines[3] == "Where to go / कुठे जावे: तुमची बँक शाखा (BANK)" and len(lines) == 6


def test_call_state_active_status_and_auto_reset(client, monkeypatch):
    from haq.api import tools as tools_mod
    st = client.get("/api/call/status").json()
    assert not st["active"] and st["elapsed_seconds"] == 0 and st["step"] is None
    assert client.post("/api/call/active").json()["active"]
    assert client.get("/api/call/status").json()["active"]
    # a lookup that only asks for symptoms keeps the call going ...
    client.post("/api/tools/lookup_ppo", json={"ppo_number": "999999"})
    assert client.get("/api/call/status").json()["active"]
    # ... a created ticket ends it
    client.post("/api/tools/lookup_ppo", json={"ppo_number": "426401", "privacy_confirmed": True, "confirm_name": True})
    assert not client.get("/api/call/status").json()["active"]
    # demo toggle on/off, and expiry
    assert client.post("/api/demo/call-active").json()["active"]
    assert not client.post("/api/demo/call-active", json={"active": False}).json()["active"]
    client.post("/api/demo/call-active")
    monkeypatch.setattr(tools_mod, "CALL_TTL_S", -1)
    assert not client.get("/api/call/status").json()["active"]


def test_call_active_needs_token_when_set(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "tool_token", "s3cret")
    assert client.post("/api/call/active").status_code == 401
    assert client.post("/api/call/active", headers={"Authorization": "Bearer s3cret"}).json()["active"]
    assert client.get("/api/call/status").status_code == 200
    client.post("/api/demo/call-active", json={"active": False})


def test_ppo_match_asks_name_before_ticket(client):
    r = client.post("/api/tools/lookup_ppo", json={"ppo_number": "408219", "privacy_confirmed": True}).json()
    assert r["status"] == "confirm_name" and r["beneficiary_name"] == "Sumanbai Shinde" and "case_id" not in r
    assert "Sumanbai Shinde" in r["speak_mr"] and "बरोबर आहे का" in r["speak_mr"] and "Sumanbai" in r["speak_hi"]
    st = client.get("/api/call/status").json()
    assert st["active"] and st["step"] == "ppo_verify" and not st["name_verified"]
    assert client.get("/api/metrics").json()["total_triaged"] == 0
    r = client.post("/api/tools/lookup_ppo", json={"ppo_number": "408219", "privacy_confirmed": True,
                                                   "confirm_name": True}).json()
    assert r["status"] == "ticket_created" and HQ.match(r["case_id"])
    st = client.get("/api/call/status").json()
    assert not st["active"] and st["name_verified"] and st["case_id"] == r["case_id"]  # tracker stays on screen
    row = next(t for t in client.get("/api/tickets").json() if t["case_id"] == r["case_id"])
    assert row["beneficiary_name"] == "Sumanbai Shinde" and row["cause_en"].startswith("Likely")


def test_name_not_spoken_on_shared_phone(client):
    r = client.post("/api/tools/lookup_ppo", json={"ppo_number": "408219"}).json()
    assert r["status"] == "confirm_name" and r["beneficiary_name"] is None
    assert "Sumanbai" not in r["speak_mr"] + r["speak_hi"]


def test_symptom_path_tracks_slots_and_demo_reset(client):
    client.post("/api/tools/lookup_ppo", json={"ppo_number": "none"})
    assert client.get("/api/call/status").json()["step"] == "symptom_triage"
    client.post("/api/tools/diagnose_symptoms", json={**_DENA, "privacy_confirmed": True})
    st = client.get("/api/call/status").json()
    assert st["slots_captured"] == ["scheme", "stalled_months", "bank_name", "recent_account_change"]
    assert st["case_id"] and not st["active"]
    st = client.post("/api/demo/reset").json()
    assert not st["active"] and st["step"] is None and st["case_id"] is None and st["slots_captured"] == []
