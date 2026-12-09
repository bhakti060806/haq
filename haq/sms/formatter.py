"""6-line Marathi Unicode SMS "Bank & CSC Slip" (RESEARCH_NOTEBOOK §4 template).

Hedged by construction (cause strings start with "बहुधा"/"Likely"); contains no
Aadhaar or full account digits. Runs the redactor on the final text as a guard.
"""
from __future__ import annotations

from datetime import date, timedelta

from haq.engine.types import Destination, Diagnosis, Scheme
from haq.policy.lookup import rule_policy, scheme_names
from haq.privacy.redact import redact

DAY7_OFFSET = timedelta(days=7)


def day7_date(created: date) -> date:
    return created + DAY7_OFFSET


def destination_text(d: Diagnosis, bank_name: str | None, branch: str | None) -> str:
    if d.destination is Destination.BANK and bank_name:  # specific branch when known
        return f"{bank_name}" + (f", {branch} शाखा" if branch else " शाखा")
    return rule_policy(d.rule_id)["destination_mr"]


def format_slip(
    *,
    case_id: str,
    scheme: Scheme | None,
    diagnosis: Diagnosis,
    created: date,
    bank_name: str | None = None,
    branch: str | None = None,
    masked: bool = False,
) -> str:
    """masked=True (shared-phone SMS_ONLY mode): no bank/branch names on the slip."""
    if masked:
        bank_name = branch = None
    pol = rule_policy(diagnosis.rule_id)
    scheme_mr = scheme_names(scheme)["name_mr"] if scheme else "पेन्शन योजना (खात्री नाही)"
    lines = [
        f"HAQ PENSION SLIP | Case: {case_id}",
        f"Yojana: {scheme_mr}",
        f"Shakya Karan: {pol['cause_mr']}",
        f"Kuthe Jave: {destination_text(diagnosis, bank_name, branch)}",
        f"Kay Nyave: {pol['documents_mr']}",
        f'Counter Sathi: "{pol["clerk_instruction_mr"]}" | Callback: {day7_date(created).strftime("%d-%m-%Y")}',
    ]
    return redact("\n".join(lines))
