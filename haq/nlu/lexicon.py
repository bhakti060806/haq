"""Deterministic lexicon slot extractor (offline fallback; default in tests).

Ported in spirit from Round 1 `src/nlu/lexicons.ts` + `parse.ts`, re-targeted to
the SJSA 5-question triage. Every Marathi/Hindi entry: TODO(native-review).
"""
from __future__ import annotations

import re
from collections.abc import Iterable

from haq.engine.types import Scheme, SymptomProfile
from haq.policy.lookup import canonical_bank, merger_successor
from haq.privacy.redact import normalize_digits

Turn = tuple[str, str]  # (question_key, caller_text)

NUM_WORDS = {
    # Marathi
    "एक": 1, "दोन": 2, "तीन": 3, "चार": 4, "पाच": 5, "सहा": 6, "सात": 7, "आठ": 8,
    "नऊ": 9, "दहा": 10, "अकरा": 11, "बारा": 12,
    # Hindi
    "दो": 2, "पांच": 5, "पाँच": 5, "छह": 6, "छः": 6, "नौ": 9, "दस": 10, "ग्यारह": 11, "बारह": 12,
    # English
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12,
}
_NUM = r"(\d{1,2}|" + "|".join(sorted(map(re.escape, NUM_WORDS), key=len, reverse=True)) + r")"
MONTHS_RE = re.compile(_NUM + r"\s*(?:महिन्यां|महिन्या|महिने|महिना|महीनों|महीने|महीना|months?|mahine)")
YEARS_RE = re.compile(_NUM + r"\s*(?:वर्षां|वर्षे|वर्ष|सालों|साल|years?|varsh)")

NEGATION = re.compile(r"(नाही|नाहीत|नाय|नहीं|नही|\bnahi\b|\bnahin\b|\bnot\b|\bno\b|कधीच)")
DONT_KNOW = ("माहित नाही", "माहिती नाही", "कळत नाही", "आठवत नाही", "पता नहीं", "मालूम नहीं",
             "याद नहीं", "don't know", "dont know", "not sure")
YES = ("हो", "होय", "हां", "हाँ", "जी", "हा", "yes", "haan", "ho", "hoy")
NO = ("नाही", "नाय", "नहीं", "नही", "no", "nahi")

LIFE_WORDS = ("हयात", "हयाती", "जीवन प्रमाण", "जीवनप्रमाण", "life cert", "लाईफ सर्टिफिकेट",
              "लाइफ सर्टिफिकेट", "जिवंत असल्याचा दाखला", "जीवित प्रमाण", "हयातीचा दाखला")
LAST_YEAR = ("मागच्या वर्षी", "गेल्या वर्षी", "मागील वर्षी", "पिछले साल", "पिछले वर्ष", "last year")
RECENT = ("या वर्षी", "ह्या वर्षी", "या महिन्यात", "मागच्या महिन्यात", "नुकतंच", "नुकतेच",
          "इस साल", "अभी", "हाल ही", "पिछले महीने", "this year", "last month", "recently")
UDID_WORDS = ("udid", "यूडीआयडी", "युडीआयडी", "यूडीआईडी", "यूडीआइडी", "युडीआईडी")
DISABLED_WORDS = ("अपंग", "दिव्यांग", "विकलांग", "viklang", "handicap", "disabled", "divyang")
WIDOW_WORDS = ("विधवा", "widow", "vidhva")
SGNAY_WORDS = ("संजय गांधी", "sanjay gandhi", "निराधार", "niradhar")
SHRAVAN_WORDS = ("श्रावणबाळ", "श्रावणबाल", "श्रावण बाळ", "shravanbal", "shravan bal", "वृद्धापकाळ")
AGE65 = re.compile(r"(65|पासष्ट|पैंसठ)\s*(?:वर्ष|वर्षे|वर्षांचा|वर्षांची|साल|ची|चा|के|की)")
NEVER = ("कधीच आली नाही", "कधीच आले नाही", "कधीच मिळाली नाही", "एकदाही", "पहिला हप्ता",
         "कभी नहीं आई", "कभी नहीं आया", "कभी नहीं मिली", "एक बार भी नहीं", "पहली किस्त",
         "never received", "never came", "never got")
ACCOUNT_CHANGE = ("नवीन खाते", "नवीन खातं", "नवं खातं", "नवे खाते", "दुसरं खातं", "दुसरे खाते",
                  "खाते बदल", "खातं बदल", "नया खाता", "नया अकाउंट", "दूसरा खाता", "खाता बदल",
                  "new account", "नवीन अकाउंट", "लाडकी बहीण", "ladki bahin", "किसान सन्मान",
                  "pm kisan", "पीएम किसान", "दुसऱ्या योजनेत", "दूसरी योजना")
DORMANT = ("खाते बंद", "खातं बंद", "खाता बंद", "बंद पडलं", "बंद पडले", "निष्क्रिय", "dormant",
           "inactive", "व्यवहार नाही", "लेनदेन नहीं", "पासबुक भरले नाही", "पासबुक भरलं नाही")
OFF_TOPIC = ("रेशन", "राशन", "ration", "घरकुल", "गॅस", "gas cylinder", "कर्ज", "loan", "पीक विमा",
             "crop insurance", "वीज बिल", "बिजली बिल")
PARTIAL = ("कमी पैसे", "कमी आले", "कमी आली", "अर्धे पैसे", "कम पैसे", "आधा पैसा", "less money")
DECEASED = ("वारले", "वारली", "मृत्यू", "गुजर गए", "गुज़र गए", "देहांत", "died", "passed away")
AGENT = ("एजंट", "दलाल", "लाच", "रिश्वत", "bribe", "agent ne paise")

CLAUSE_SPLIT = re.compile(r"[,.।!?;]|\s(?:पण|आणि|परंतु|लेकिन|और|पर|but|and)\s")


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", normalize_digits(text).lower()).strip()


def _num(tok: str) -> int:
    return int(tok) if tok.isdigit() else NUM_WORDS[tok]


def _has(text: str, words: Iterable[str]) -> bool:
    return any(w in text for w in words)


def _first(text: str, words: Iterable[str]) -> str | None:
    return next((w for w in words if w in text), None)


def _is_token_answer(text: str, tokens: Iterable[str]) -> bool:
    words = set(re.findall(r"[\wऀ-ॿ]+", text))
    return any(t in words for t in tokens)


def extract(turns: list[Turn]) -> SymptomProfile:
    p = SymptomProfile(extractor="LEXICON")
    conf: dict[str, float] = {}

    for qkey, raw in turns:
        text = _norm(raw)
        if not text:
            continue
        dont_know = _has(text, DONT_KNOW)

        # Scheme / category
        if _has(text, SHRAVAN_WORDS):
            p.scheme = Scheme.SHRAVANBAL
        elif _has(text, SGNAY_WORDS) or _has(text, WIDOW_WORDS):
            p.scheme = p.scheme or Scheme.SGNAY
        if _has(text, DISABLED_WORDS):
            p.is_disabled = True
            p.scheme = p.scheme or Scheme.SGNAY
        if AGE65.search(text):
            p.turned_65 = True

        # Bank + PSU merger check
        bank = canonical_bank(text)
        if bank:
            p.bank_raw, p.bank_canonical = bank, bank
            succ = merger_successor(bank)
            if succ:
                p.merged_from, p.bank_canonical = bank, succ
            conf["bank_raw"] = 0.9

        if _has(text, NEVER):
            p.never_received = True
            conf["never_received"] = 0.9
        if _has(text, DORMANT):
            p.passbook_inactive_6m = True
            conf["passbook_inactive_6m"] = 0.85

        for clause in CLAUSE_SPLIT.split(text):
            clause = clause.strip()
            if not clause:
                continue
            negated = bool(NEGATION.search(clause))
            if _has(clause, ACCOUNT_CHANGE):
                # "नवीन खाते उघडलं नाही" = no change; an earlier explicit yes wins.
                p.recent_account_change = p.recent_account_change or not negated
                conf["recent_account_change"] = 0.9
            if _has(clause, UDID_WORDS):
                p.has_udid = not negated
                conf["has_udid"] = 0.9
            life_ctx = _has(clause, LIFE_WORDS) or qkey == "life_cert"
            if life_ctx and not _has(clause, DONT_KNOW):
                if (m := YEARS_RE.search(clause)):
                    p.life_cert_months_ago, conf["life_cert_months_ago"] = _num(m.group(1)) * 12, 0.9
                elif _has(clause, LAST_YEAR):
                    p.life_cert_months_ago, conf["life_cert_months_ago"] = 13, 0.7
                elif _has(clause, RECENT):
                    p.life_cert_months_ago, conf["life_cert_months_ago"] = 2, 0.85
                elif (m := MONTHS_RE.search(clause)):
                    p.life_cert_months_ago, conf["life_cert_months_ago"] = _num(m.group(1)), 0.85
                elif negated and _has(clause, LIFE_WORDS + ("केलं", "केले", "किया", "done")):
                    p.life_cert_months_ago, conf["life_cert_months_ago"] = 24, 0.8
                continue
            if (m := MONTHS_RE.search(clause)) and p.stalled_months is None:
                p.stalled_months = _num(m.group(1))
                conf["stalled_months"] = 0.9

        # Direct yes/no answers to closed questions
        if not dont_know and qkey == "changes" and p.recent_account_change is None:
            if _is_token_answer(text, NO) and not _is_token_answer(text, YES):
                p.recent_account_change = False
                p.passbook_inactive_6m = p.passbook_inactive_6m or False

        # OOD signals
        if (w := _first(text, OFF_TOPIC)):
            p.ood_signals.append(f"off_topic:{w}")
        if _has(text, PARTIAL):
            p.ood_signals.append("partial_amount")
        if _has(text, DECEASED):
            p.ood_signals.append("deceased_beneficiary")
        if _has(text, AGENT):
            p.ood_signals.append("agent_or_bribe")

    p.slot_confidence = conf
    return p
