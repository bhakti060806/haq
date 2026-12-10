import pytest
from fastapi.testclient import TestClient

from haq.api import main
from haq.db import session as dbs


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "init_db", lambda: dbs.init_db("sqlite://"))
    with TestClient(main.app) as c:
        yield c


def test_simulate_to_day7_escalation(client):
    r = client.post("/api/demo/simulate", json={"lang": "mr", "phone": "9123400101", "utterances": ["हो", "408204"]})
    assert r.status_code == 200
    case = r.json()["case_id"]
    assert r.json()["ticket"]["destination"] == "BANK"

    m = client.get("/api/metrics").json()
    assert m["data_mode"] == "SJSA / PFMS Sandbox Adapter" and m["total_triaged"] == 1

    detail = client.get(f"/api/tickets/{case}").json()
    assert detail["registry"]["account_last4"] and "phone" not in detail
    assert len(detail["sms"][0]["body"].split("\n")) == 6

    g = client.post(f"/api/tickets/{case}/grievance").json()
    assert case in g["text_en"] and "Likely cause" in g["text_en"]

    r = client.post(f"/api/tickets/{case}/day7", json={"answer": "no"}).json()
    assert r["ticket"]["status"] == "CSC_PRIORITY_ESCALATED" and r["ticket"]["destination"] == "CSC"


def test_cluster_alert_triggers_at_three(client):
    for i, ppo in enumerate(["408201", "408202", "408203"]):
        client.post("/api/demo/simulate", json={"phone": f"912340020{i}", "utterances": ["हो", ppo]})
    alerts = client.get("/api/alerts/clusters").json()
    assert any(a["kind"] == "TALUKA" and a["key"] == "Baramati" and a["open_cases"] == 3 for a in alerts)


def test_browser_call_ws(client):
    with client.websocket_connect("/demo/browser-call") as ws:
        ws.send_json({"type": "start", "lang": "mr"})
        first = ws.receive_json()
        assert any("OTP" in x for x in first["haq_text"])
        assert first["voice"] == "browser" and first["haq_audio"] is None
        ws.send_json({"type": "utterance", "text": "हो"})
        ws.receive_json()
        ws.send_json({"type": "utterance", "text": "415302"})
        last = ws.receive_json()
        assert last["fsm_state"] == "DONE" and last["case_id"].startswith("HQ-")


def test_browser_call_audio_turns(client, monkeypatch):
    class FakeSpeech:
        def transcribe(self, audio, lang, mime):
            if audio == b"bad":
                raise RuntimeError("api down")
            return "हो"

        def synthesize(self, text, lang):
            return "UklGRg=="

    monkeypatch.setattr(main, "get_speech", FakeSpeech)
    with client.websocket_connect("/demo/browser-call") as ws:
        ws.send_json({"type": "start", "lang": "mr"})
        first = ws.receive_json()
        assert first["voice"] == "sarvam" and first["haq_audio"] == "UklGRg=="
        ws.send_json({"type": "audio", "mime": "audio/webm;codecs=opus", "data": "YmFk"})  # b"bad"
        err = ws.receive_json()
        assert err["stt_error"] and err["fsm_state"] == first["fsm_state"]  # call did not advance
        ws.send_json({"type": "audio", "mime": "audio/webm", "data": "AAAA"})
        ok = ws.receive_json()
        assert ok["caller_text"] == "हो" and ok["haq_text"]


def test_unknown_case_404(client):
    assert client.get("/api/tickets/HQ-9999").status_code == 404


def test_missed_call_queues_callback_and_masks(client):
    from haq.voice.providers import get_telephony

    r = client.post("/webhooks/missed-call", data={"CallFrom": "09123400555"})
    assert r.json()["caller"] == "XXXXXX0555"
    assert get_telephony().placed[-1]["to"] == "XXXXXX0555"


def test_day7_scheduler_places_due_calls(client, monkeypatch):
    from datetime import date

    from haq.callbacks import day7
    from haq.db.session import SessionLocal

    client.post("/api/demo/simulate", json={"phone": "9123400777", "utterances": ["हो", "408205"]})
    monkeypatch.setattr(day7, "today", lambda: date(2026, 12, 17))
    with SessionLocal() as db:
        assert len(day7.place_due_callbacks(db)) == 1
        assert day7.place_due_callbacks(db) == []  # not placed twice
