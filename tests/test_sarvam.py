"""Sarvam adapters with the network stubbed: happy path + fallbacks."""
import json

import pytest

from haq.config import get_settings
from haq.engine.rules import diagnose
from haq.engine.types import RuleId
from haq.nlu.extractor import extract_profile
from haq.voice import providers


class Resp:
    def __init__(self, body, status=200):
        self.body, self.status_code = body, status

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(self.status_code)

    def json(self):
        return self.body


@pytest.fixture
def sarvam(monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_api_key", "test-key")
    calls = []

    def stub(reply):
        def post(url, headers, **kw):
            calls.append((url, headers, kw))
            return reply(url) if callable(reply) else reply
        monkeypatch.setattr(providers.httpx, "post", post)
    return stub, calls


def chat(content):
    return Resp({"choices": [{"message": {"content": content}}]})


def test_sarvam_extractor_validates_slots(sarvam):
    stub, calls = sarvam
    stub(chat('```json\n{"scheme": "SGNAY", "stalled_months": 4, "bank_mentioned": "देना बँक"}\n```'))
    p = extract_profile([("problem", "माझी पेन्शन चार महिने आली नाही, खाते देना बँकेत, नंबर 123456789012")], mode="sarvam")
    assert p.extractor == "SARVAM" and p.merged_from == "Dena Bank"
    assert diagnose(p).rule_id is RuleId.RULE_02_MERGER_DORMANT
    url, headers, kw = calls[0]
    assert url.endswith("/v1/chat/completions") and headers == {"api-subscription-key": "test-key"}
    body = kw["json"]
    assert body["model"] == "sarvam-105b-conversations" and body["max_tokens"] == 512
    assert body["response_format"] == {"type": "json_object"}
    assert "123456789012" not in json.dumps(body, ensure_ascii=False)  # redacted before leaving the box


@pytest.mark.parametrize("reply", [chat('{"scheme": "PM-KISAN"}'), chat("sorry"), Resp({}, 500)])
def test_sarvam_extractor_falls_back_to_lexicon(sarvam, reply):
    stub, _ = sarvam
    stub(reply)
    p = extract_profile([("problem", "देना बँक")], mode="sarvam")
    assert p.extractor == "LEXICON" and p.merged_from == "Dena Bank"


def test_sarvam_extractor_without_key_falls_back(monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_api_key", None)
    assert extract_profile([("problem", "देना बँक")], mode="sarvam").extractor == "LEXICON"


def test_sarvam_speech_stt_redacts_and_tts_returns_b64(sarvam):
    stub, calls = sarvam
    stub(lambda url: Resp({"transcript": " माझा नंबर 9876543210 आहे "}) if "speech-to-text" in url
         else Resp({"audios": ["UklGRg=="]}))
    sp = providers.SarvamSpeech("test-key")
    text = sp.transcribe(b"\x00", "hi", "audio/webm")
    assert "9876543210" not in text and text.startswith("माझा")
    assert calls[0][2]["data"] == {"language_code": "hi-IN"} and calls[0][2]["files"]["file"][0] == "turn.webm"
    assert sp.synthesize("नमस्कार", "mr") == "UklGRg=="
    tts = calls[1][2]["json"]
    assert tts["target_language_code"] == "mr-IN" and tts["model"] == "bulbul:v3"
    assert tts["speaker"] == "priya" and tts["pace"] == 0.95


def test_get_speech_needs_provider_and_key(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "voice_provider", "sarvam")
    monkeypatch.setattr(s, "sarvam_api_key", None)
    assert providers.get_speech() is None
    monkeypatch.setattr(s, "sarvam_api_key", "k")
    assert isinstance(providers.get_speech(), providers.SarvamSpeech)


@pytest.mark.parametrize("content,warm", [
    ("आजी, तुमची अडचण मी नीट समजून घेतली.", True),
    ("कृपया तुमचा आधार सांगा.", False),            # sensitive identifier
    ("चार महिने झाले, समजलं.", True),
    ("तुमचे पैसे नक्की येतील.", False),             # promise
    ("तुमचा OTP काय आहे", False),
    ("ठीक आहे, पुढचा प्रश्न?", False),             # asks its own question
])
def test_sevika_ack_guardrails(sarvam, content, warm):
    from haq.triage import sevika
    stub, calls = sarvam
    stub(chat(content))
    ack = sevika.acknowledge("mr", "माझी पेन्शन आली नाही")
    assert ack == (content if warm else "बरं, समजलं.")
    assert calls[0][2]["json"]["model"] == "sarvam-105b-conversations"


def test_sevika_ack_offline_uses_template(sarvam):
    from haq.triage import sevika
    stub, _ = sarvam
    stub(Resp({}, 503))
    assert sevika.acknowledge("hi", "पेंशन नहीं आई") == "जी, समझ गई."
