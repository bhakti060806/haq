"""Missed call → instant Sarvam outbound callback: parsing, +91 normalisation, dedup, dispatch."""
import pytest
from fastapi.testclient import TestClient

from haq.api import main, tools
from haq.config import get_settings
from haq.db import session as dbs

JSON = {"Accept": "application/json"}
CFG = {"sarvam_api_key": "key", "sarvam_org_id": "org1", "sarvam_workspace_id": "ws1",
       "sarvam_connection_id": "conn1", "agent_phone": "+918000000000"}


class Resp:
    def raise_for_status(self):
        pass


@pytest.fixture
def sent(monkeypatch):
    calls = []
    monkeypatch.setattr(tools.httpx, "post", lambda url, **kw: calls.append({"url": url, **kw}) or Resp())
    for k, v in CFG.items():
        monkeypatch.setattr(get_settings(), k, v)
    return calls


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "init_db", lambda: dbs.init_db("sqlite://"))
    tools.reset_demo()
    tools._last_callback.clear()
    with TestClient(main.app) as c:
        yield c


@pytest.mark.parametrize("raw", ["9876543210", "09876543210", "+91 98765 43210", "919876543210", "९८७६५४३२१०"])
def test_india_e164(raw):
    assert tools.india_e164(raw) == "+919876543210"


@pytest.mark.parametrize("raw", ["", "12345", "5876543210", "+1 415 555 0100 22", "+4479876543210"])
def test_india_e164_rejects_non_indian_mobiles(raw):
    assert tools.india_e164(raw) is None


def test_exotel_get_places_sarvam_callback(client, sent):
    r = client.get("/api/webhook/missed-call", params={"CallFrom": "09876543210", "CallSid": "x"}, headers=JSON).json()
    assert r == {"status": "callback_queued", "caller": "XXXXXX3210"}
    assert client.get("/api/call/status").json()["active"]  # stage lights up at once
    (call,) = sent
    assert call["url"] == "https://apps.sarvam.ai/api/outbounds/v1/orgs/org1/workspaces/ws1/outbounds"
    assert call["headers"] == {"X-API-Key": "key"}
    assert call["json"] == {
        "app_config": {"app_id": "Haq-Sevika--81e14c82-1cc4", "app_version": 4,
                       "connection_config": {"connection_id": "conn1", "agent_phone_number": "+918000000000"}},
        "user_config": {"user_phone_number": "+919876543210"},
    }


@pytest.mark.parametrize("kw", [{"data": {"From": "+919123456789"}, "headers": JSON},
                                {"json": {"caller_phone": "9123456789"}}, {"json": {"from_number": "919123456789"}}])
def test_post_form_and_json(client, sent, kw):
    assert client.post("/api/webhook/missed-call", **kw).json()["status"] == "callback_queued"
    assert sent[0]["json"]["user_config"]["user_phone_number"] == "+919123456789"


def test_repeat_rings_within_30s_fire_one_callback(client, sent, monkeypatch):
    now = [1000.0]
    monkeypatch.setattr(tools.time, "monotonic", lambda: now[0])
    for _ in range(3):
        r = client.get("/api/webhook/missed-call", params={"CallFrom": "9876543210"}, headers=JSON).json()
    assert r["status"] == "duplicate_ignored" and len(sent) == 1
    assert client.get("/api/webhook/missed-call", params={"CallFrom": "9123456789"}, headers=JSON).json()["status"] == "callback_queued"
    now[0] += 31
    assert client.get("/api/webhook/missed-call", params={"CallFrom": "9876543210"}, headers=JSON).json()["status"] == "callback_queued"
    assert len(sent) == 3


def test_bad_caller_is_rejected(client, sent):
    assert client.get("/api/webhook/missed-call", headers=JSON).status_code == 422
    assert client.post("/api/webhook/missed-call", json={"From": "+14155550100"}).status_code == 422
    assert sent == []


def test_failed_or_unconfigured_outbound_clears_stage(client, sent, monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_connection_id", None)
    client.get("/api/webhook/missed-call", params={"CallFrom": "9876543210"})
    assert sent == [] and not client.get("/api/call/status").json()["active"]
    monkeypatch.setattr(get_settings(), "sarvam_connection_id", "conn1")
    monkeypatch.setattr(tools.httpx, "post", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down")))
    client.get("/api/webhook/missed-call", params={"CallFrom": "9123456789"})
    assert not client.get("/api/call/status").json()["active"]


def test_token_required_when_set(client, sent, monkeypatch):
    monkeypatch.setattr(get_settings(), "tool_token", "s3cret")
    assert client.get("/api/webhook/missed-call", params={"CallFrom": "9876543210"}).status_code == 401
    ok = client.get("/api/webhook/missed-call", params={"CallFrom": "9876543210", "token": "s3cret"}, headers=JSON)
    assert ok.json()["status"] == "callback_queued"


@pytest.mark.parametrize("kw", [{"params": {"From": "9876543210"}}, {"data": {"From": "+919876543210"}}])
def test_vobiz_gets_hangup_xml_and_callback_is_queued(client, sent, kw):
    r = client.request("GET" if "params" in kw else "POST", "/api/webhook/missed-call", **kw)
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/xml")
    assert r.text == "<Response><Hangup/></Response>"
    assert sent[0]["json"]["user_config"]["user_phone_number"] == "+919876543210"


def test_vobiz_duplicate_and_hidden_caller_still_get_hangup_xml(client, sent):
    for params in ({"From": "9876543210"}, {"From": "9876543210"}, {"From": "anonymous"}):
        r = client.get("/api/webhook/missed-call", params=params)
        assert r.status_code == 200 and r.text == "<Response><Hangup/></Response>"
    assert len(sent) == 1


def _ticket_phone(client, case_id):
    return client.get(f"/api/tickets/{case_id}").json()["phone_masked"]


def test_missed_call_number_reaches_ticket_instead_of_agent_default(client, sent):
    client.post("/api/webhook/missed-call", json={"From": "9876543210"})
    hook = client.post("/api/call/active").json()  # on-start hook: number survives the tracker reset
    assert hook["caller_phone"] == "+919876543210" and hook["active"]
    assert "caller_phone" not in client.get("/api/call/status").json()  # never on the public endpoint
    r = client.post("/api/tools/lookup_ppo", json={"ppo_number": "408219", "privacy_confirmed": True,
                                                   "confirm_name": True, "caller_phone": "8999254945"}).json()
    assert _ticket_phone(client, r["case_id"]) == "XXXXXX3210"
    assert client.post("/api/call/active").json()["caller_phone"] is None  # cleared after the ticket
    # no live callback: the agent's value is used as is
    r = client.post("/api/tools/diagnose_symptoms", json={"caller_phone": "8999254945", "scheme": "SGNAY"}).json()
    assert _ticket_phone(client, r["case_id"]) == "XXXXXX4945"


def test_real_caller_phone_wins_and_empty_falls_back(client, sent):
    client.post("/api/webhook/missed-call", json={"From": "9876543210"})
    r = client.post("/api/tools/diagnose_symptoms", json={"caller_phone": "9123456789", "scheme": "SGNAY"}).json()
    assert _ticket_phone(client, r["case_id"]) == "XXXXXX6789"  # a real number from the agent is kept
    client.post("/api/webhook/missed-call", json={"From": "9000011111"})
    r = client.post("/api/tools/diagnose_symptoms", json={"scheme": "SGNAY"}).json()
    assert _ticket_phone(client, r["case_id"]) == "XXXXXX1111"


def test_demo_reset_and_failed_callback_drop_the_number(client, sent, monkeypatch):
    client.post("/api/webhook/missed-call", json={"From": "9876543210"})
    client.post("/api/demo/reset")
    assert client.post("/api/call/active").json()["caller_phone"] is None
    monkeypatch.setattr(tools.httpx, "post", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down")))
    client.post("/api/webhook/missed-call", json={"From": "9123456789"})
    assert tools._callback_phone is None
