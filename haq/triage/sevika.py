"""Sevika ("ताई") acknowledgement on Sarvam chat: one short, warm sentence that precedes the
next templated question. It never asks, diagnoses or promises; anything that breaks the
guardrails (or any API error) falls back to the fixed template."""
from __future__ import annotations

import logging
import re

from haq.config import get_settings
from haq.triage.prompts import PROMPTS
from haq.voice.providers import sarvam_post

log = logging.getLogger(__name__)

SYSTEM = {
    "mr": "तुम्ही 'हक' पेन्शन हेल्पलाइनवरील प्रेमळ सेविका ताई आहात. वृद्ध व्यक्तीने आत्ता जे सांगितले त्याची "
          "एका छोट्या, आपुलकीच्या मराठी वाक्यात दखल घ्या (स्त्रीलिंगी क्रियापदे).",
    "hi": "आप 'हक' पेंशन हेल्पलाइन की स्नेही सेविका दीदी हैं. बुज़ुर्ग ने अभी जो कहा उसे एक छोटे, "
          "अपनेपन भरे हिंदी वाक्य में स्वीकार करें (स्त्रीलिंग क्रियाएँ).",
}
RULES = ("\nRules: ONE sentence, at most 12 words, no question, no numbers, no advice, no diagnosis, "
         "never promise payment, never mention or ask for Aadhaar, OTP, PIN, passwords or account numbers. "
         "Output only the sentence.")
# Digits, sensitive identifiers, certainty/promises: reject and use the template.
FORBIDDEN = re.compile(
    r"[0-9०-९?]|आधार|aadhaar|otp|ओटीपी|\bpin\b|पिन|पासवर्ड|password|क्रमांक|नंबर|account|खाते|खाता"
    r"|नक्की|निश्चित|ज़रूर|जरूर|definitely|guarantee|मिळतील|मिलेंगे|येतील|आएंगे", re.I)


def acknowledge(lang: str, heard: str) -> str:
    template = PROMPTS[lang]["ack"]
    s = get_settings()
    try:
        j = sarvam_post("/v1/chat/completions", s.sarvam_api_key or "", timeout=8, json={
            "model": s.sarvam_llm_model,
            "messages": [{"role": "system", "content": SYSTEM[lang] + RULES},
                         {"role": "user", "content": heard[:500]}],
            "max_tokens": 512,
            "temperature": 0.3,
        })
        ack = (j["choices"][0]["message"]["content"] or "").strip().splitlines()[0].strip(" \"'“”")
    except Exception as exc:  # offline, auth, timeout, empty
        log.warning("Sevika ack failed (%s); using template", type(exc).__name__)
        return template
    return ack if 0 < len(ack) <= 120 and not FORBIDDEN.search(ack) else template


# ---------------------------------------------------------------- deterministic summary
# Spoken verbatim by the voice agent after a diagnosis. Fixed templates only (no LLM): hedged
# cause, ticket ID, ONE counter, SMS confirmation. Each sentence stays under 20 words.
# TODO(native-review): Marathi/Hindi wording.
SUMMARY = {
    "mr": {
        "thanks": "धन्यवाद, तुमची माहिती मिळाली.",
        "masked": "फोन इतरांनाही ऐकू येऊ शकतो, म्हणून तपशील फक्त SMS वर पाठवला आहे.",
        "cause": "शक्य कारण: {cause}",
        "cause_low": "नक्की कारण अजून कळले नाही, केंद्रातील चालक तुमची माहिती तपासतील.",
        "go_BANK": "कृपया फक्त तुमच्या बँक शाखेत जा, BANK काउंटरवर.",
        "go_BANK_named": "कृपया फक्त {bank} शाखेत जा, BANK काउंटरवर.",
        "go_CSC": "कृपया फक्त जवळच्या CSC महा ई-सेवा केंद्रात जा.",
        "ticket": "तुमचा तिकीट क्रमांक {case_id} आहे.",
        "sms": "सहा ओळींची पावती SMS ने पाठवली आहे, ती काउंटरवर दाखवा.",
        "closing": "सात दिवसांनी ताई परत फोन करेल. काळजी घ्या.",
    },
    "hi": {
        "thanks": "धन्यवाद, आपकी जानकारी मिल गई.",
        "masked": "फोन दूसरों को भी सुनाई दे सकता है, इसलिए जानकारी सिर्फ़ SMS पर भेजी है.",
        "cause": "संभावित कारण: {cause}",
        "cause_low": "सही कारण अभी पता नहीं चला, केंद्र संचालक आपकी जानकारी जाँचेंगे.",
        "go_BANK": "कृपया सिर्फ़ अपनी बैंक शाखा जाइए, BANK काउंटर पर.",
        "go_BANK_named": "कृपया सिर्फ़ {bank} शाखा जाइए, BANK काउंटर पर.",
        "go_CSC": "कृपया सिर्फ़ नज़दीकी CSC महा ई-सेवा केंद्र जाइए.",
        "ticket": "आपका टिकट नंबर {case_id} है.",
        "sms": "छह लाइन की पर्ची SMS से भेज दी है, काउंटर पर दिखाइए.",
        "closing": "सात दिन बाद दीदी फिर फोन करेंगी. अपना ख़याल रखिए.",
    },
}
_HEDGE_PREFIX = re.compile(r"^(बहुधा|शायद)\s+")


def summary(lang: str, *, case_id: str, destination: str, cause: str | None, privacy_full: bool,
            bank: str | None = None) -> str:
    """cause: the rule's hedged cause string, or None for LOW confidence. Shared phone
    (privacy_full=False): no cause and no bank/branch name is spoken."""
    t = SUMMARY[lang]
    parts = [t["thanks"]]
    if privacy_full:
        parts.append(t["cause"].format(cause=_HEDGE_PREFIX.sub("", cause)) if cause else t["cause_low"])
    else:
        parts.append(t["masked"])
    if destination == "BANK":
        parts.append(t["go_BANK_named"].format(bank=bank) if bank and privacy_full else t["go_BANK"])
    else:
        parts.append(t["go_CSC"])
    parts += [t["ticket"].format(case_id=case_id), t["sms"], t["closing"]]
    return " ".join(parts)


CONFIRM_NAME = {
    "mr": ("हा PPO नंबर {name} यांच्या नावावर आहे, हे बरोबर आहे का?",
           "हा PPO नंबर तुमच्याच नावावर आहे का? फक्त हो किंवा नाही सांगा."),
    "hi": ("यह PPO नंबर {name} जी के नाम पर है, क्या यह सही है?",
           "क्या यह PPO नंबर आपके ही नाम पर है? बस हाँ या ना बताइए."),
}


def confirm_name(lang: str, name: str | None) -> str:
    """Name cross-check after a PPO match; name=None (shared phone) asks without saying it."""
    named, masked = CONFIRM_NAME[lang]
    return named.format(name=name) if name else masked
