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
