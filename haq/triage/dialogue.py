"""Pure, deterministic call dialogue FSM (no I/O; registry lookups injected).

PRIVACY_GATE -> [IDENTIFY_PPO] -> (registry result | TRIAGE Q1..Q5) -> DONE

Slots are re-extracted after every caller turn (the PPO turn included), so a caller who
answers several questions at once skips the redundant ones. The optional `ack` hook (Sevika
LLM phrasing) only prefixes a short acknowledgement to the next templated question.
"""
from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from haq.engine.rules import RegistryFacts, diagnose
from haq.engine.types import Diagnosis, PrivacyMode, SymptomProfile
from haq.nlu.extractor import extract_profile
from haq.nlu.ood import ood_score
from haq.policy.lookup import rule_policy
from haq.privacy.redact import normalize_digits, redact
from haq.triage.prompts import DEST_SPOKEN, PROMPTS

# Registry lookup returns (facts, record-or-None). The record is opaque here.
Lookup = Callable[[str], tuple[RegistryFacts, Any] | None]

QUESTIONS = ["problem", "stalled", "bank", "changes", "life_cert"]

HI_MARKERS = {"है", "हैं", "हूँ", "हूं", "नहीं", "हाँ", "हां", "था", "थी", "मेरी", "मेरा", "कभी", "क्या", "जी"}
MR_MARKERS = {"आहे", "नाही", "होय", "हो", "माझी", "माझा", "आली", "आले", "केलं", "केले", "मला", "कधीच"}
YES_WORDS = {"हो", "होय", "हां", "हाँ", "जी", "हा", "yes", "haan", "ho", "hoy", "बरोबर", "हम्म"}
DIGIT_WORDS = {
    "शून्य": "0", "एक": "1", "दोन": "2", "तीन": "3", "चार": "4", "पाच": "5", "सहा": "6",
    "सात": "7", "आठ": "8", "नऊ": "9", "दो": "2", "पांच": "5", "पाँच": "5", "छह": "6", "नौ": "9",
    "zero": "0", "one": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6",
    "seven": "7", "eight": "8", "nine": "9",
}


def _words(text: str) -> list[str]:
    return re.findall(r"[\wऀ-ॿ]+", text.lower())


def detect_lang(text: str, default: str) -> str:
    w = set(_words(text))
    hi, mr = len(w & HI_MARKERS), len(w & MR_MARKERS)
    return "hi" if hi > mr else "mr" if mr > hi else default


def extract_ppo(text: str) -> str | None:
    t = normalize_digits(text)
    if m := re.search(r"(?<!\d)(\d[ \-]?){5}\d(?!\d)", t):
        return re.sub(r"\D", "", m.group(0))
    digits = "".join(DIGIT_WORDS.get(w, "") for w in _words(t) if w in DIGIT_WORDS)
    return digits if len(digits) == 6 else None


@dataclass
class CallResult:
    lang: str
    privacy_mode: PrivacyMode
    profile: SymptomProfile
    diagnosis: Diagnosis
    registry_record: Any | None
    transcript: list[tuple[str, str]]  # (speaker, redacted text)


@dataclass
class Dialogue:
    lookup_phone: Lookup
    lookup_ppo: Lookup
    lang: str = "mr"
    caller_phone: str | None = None
    extractor_mode: str | None = None
    ack: Callable[[str, str], str] | None = None  # (lang, redacted caller text) -> one short sentence
    state: str = "IDLE"
    privacy_mode: PrivacyMode = PrivacyMode.SMS_ONLY
    transcript: list[tuple[str, str]] = field(default_factory=list)
    answers: list[tuple[str, str]] = field(default_factory=list)
    registry: tuple[RegistryFacts, Any] | None = None
    result: CallResult | None = None
    _pending_q: str | None = None

    # -- helpers ---------------------------------------------------------
    def _p(self, key: str, **kw: str) -> str:
        return PROMPTS[self.lang][key].format(**kw)

    def _say(self, *lines: str) -> list[str]:
        for ln in lines:
            self.transcript.append(("HAQ", ln))
        return list(lines)

    @property
    def done(self) -> bool:
        return self.state == "DONE"

    # -- events ----------------------------------------------------------
    def start(self) -> list[str]:
        self.state = "PRIVACY_GATE"
        return self._say(self._p("anti_scam"), self._p("privacy"))

    def hear(self, utterance: str) -> list[str]:
        """Feed one caller utterance; returns Haq's next spoken lines."""
        text = redact(utterance or "")
        self.transcript.append(("CALLER", text))
        if self.state == "PRIVACY_GATE":
            return self._on_privacy(text)
        if self.state == "IDENTIFY_PPO":
            return self._on_ppo(text)
        if self.state == "TRIAGE":
            self.answers.append((self._pending_q or "problem", text))
            if self._pending_q == "problem":
                self.lang = detect_lang(text, self.lang)
            return self._next_question(heard=text)
        return []

    def _on_privacy(self, text: str) -> list[str]:
        self.lang = detect_lang(text, self.lang)
        confirmed = bool(set(_words(text)) & YES_WORDS) and "नाही" not in text and "नहीं" not in text
        self.privacy_mode = PrivacyMode.FULL if confirmed else PrivacyMode.SMS_ONLY
        out = [] if confirmed else self._say(self._p("privacy_off"))
        if self.caller_phone and (hit := self.lookup_phone(self.caller_phone)):
            self.registry = hit
            return out + self._say(self._p("registry_found")) + self._after_registry()
        self.state = "IDENTIFY_PPO"
        return out + self._say(self._p("ask_ppo"))

    def _on_ppo(self, text: str) -> list[str]:
        ppo = extract_ppo(text)
        if ppo and (hit := self.lookup_ppo(ppo)):
            self.registry = hit
            return self._say(self._p("registry_found")) + self._after_registry()
        self.state = "TRIAGE"
        if not ppo and text.strip():  # "no PPO, but my widow pension stopped 4 months ago..." still counts
            self.answers.append(("ppo", text))
        return self._say(self._p("ppo_not_found")) + self._next_question()

    def _after_registry(self) -> list[str]:
        facts = self.registry[0] if self.registry else None
        if facts and facts.sandbox_status_code != "OK":
            return self._finish()
        # Record exists but shows no error: fall back to symptom triage.
        self.state = "TRIAGE"
        return self._next_question()

    def _next_question(self, heard: str = "") -> list[str]:
        asked = {q for q, _ in self.answers}
        p = extract_profile(self.answers, self.extractor_mode) if self.answers else SymptomProfile()
        filled = {
            "problem": p.scheme is not None,
            "stalled": p.stalled_months is not None or bool(p.never_received),
            "bank": p.bank_raw is not None,
            "changes": p.recent_account_change is not None or bool(p.passbook_inactive_6m),
            "life_cert": p.life_cert_months_ago is not None or bool(p.never_received),
        }
        for q in QUESTIONS:
            if q not in asked and not filled[q]:
                self._pending_q = q
                return self._say(f"{self._ack(heard)} {self._p(f'q_{q}')}" if heard.strip() else self._p(f"q_{q}"))
        return self._finish()

    def _ack(self, heard: str) -> str:
        # Shared phone: never let generated text echo what the caller said.
        if self.ack and self.privacy_mode is PrivacyMode.FULL:
            return self.ack(self.lang, heard)
        return self._p("ack")

    def _finish(self) -> list[str]:
        profile = extract_profile(self.answers, self.extractor_mode) if self.answers else SymptomProfile()
        facts = self.registry[0] if self.registry else None
        dx = diagnose(profile, facts, ood_score(profile))
        self.state = "DONE"
        self.result = CallResult(
            lang=self.lang,
            privacy_mode=self.privacy_mode,
            profile=profile,
            diagnosis=dx,
            registry_record=self.registry[1] if self.registry else None,
            transcript=self.transcript,
        )
        if self.privacy_mode is PrivacyMode.FULL:
            cause = rule_policy(dx.rule_id)[f"cause_{self.lang}"]
            readout = self._p("readout_full", cause=cause, destination=DEST_SPOKEN[self.lang][dx.destination])
        else:
            readout = self._p("readout_masked")
        return self._say(readout, self._p("closing"))
