"""6-line bilingual (English label + Devanagari value) SMS "Bank & CSC Slip".

Values are Marathi for lang="mr", Hindi for lang="hi". Hedged by construction (cause strings
start with "बहुधा"/"शायद"); contains no Aadhaar or full account digits. Runs the redactor on
the final text as a guard.
"""
from __future__ import annotations

from datetime import date, timedelta

from haq.engine.types import Destination, Diagnosis, Scheme
from haq.policy.lookup import rule_policy, scheme_names
from haq.privacy.redact import redact

DAY7_OFFSET = timedelta(days=7)
# TODO(native-review)
TEXT = {
    "mr": {"unknown_scheme": "पेन्शन योजना (खात्री नाही)", "branch": "शाखा",
           "followup": "सात दिवसांनी ({date}) आम्ही फोन करून पेन्शन आली का विचारू."},
    "hi": {"unknown_scheme": "पेंशन योजना (पक्का नहीं)", "branch": "शाखा",
           "followup": "सात दिन बाद ({date}) हम फोन करके पूछेंगे कि पेंशन आई या नहीं."},
}


def day7_date(created: date) -> date:
    return created + DAY7_OFFSET


def destination_text(d: Diagnosis, bank_name: str | None, branch: str | None, lang: str = "mr") -> str:
    if d.destination is Destination.BANK and bank_name:  # specific branch when known
        place = f"{bank_name}, {branch} {TEXT[lang]['branch']}" if branch else f"{bank_name} {TEXT[lang]['branch']}"
    else:
        place = rule_policy(d.rule_id)[f"destination_{lang}"]
    return f"{place} ({d.destination.value})"


def format_slip(
    *,
    case_id: str,
    scheme: Scheme | None,
    diagnosis: Diagnosis,
    created: date,
    bank_name: str | None = None,
    branch: str | None = None,
    masked: bool = False,
    lang: str = "mr",
) -> str:
    """masked=True (shared-phone SMS_ONLY mode): no bank/branch names on the slip."""
    lang = lang if lang in TEXT else "mr"
    if masked:
        bank_name = branch = None
    pol, t = rule_policy(diagnosis.rule_id), TEXT[lang]
    lines = [
        f"Case / प्रकरण: {case_id}",
        f"Scheme / योजना: {scheme_names(scheme)[f'name_{lang}'] if scheme else t['unknown_scheme']}",
        f"Reason / कारण: {pol[f'cause_{lang}']}",
        f"Where to go / कुठे जावे: {destination_text(diagnosis, bank_name, branch, lang)}",
        f"Documents / कागदपत्रे: {pol[f'documents_{lang}']}",
        f"Follow-up / पाठपुरावा: {t['followup'].format(date=day7_date(created).strftime('%d-%m-%Y'))}",
    ]
    return redact("\n".join(lines))
