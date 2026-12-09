"""Template-rendered Aaple Sarkar / CPGRAMS grievance draft (no free LLM text)."""
from __future__ import annotations

from haq.db.models import ExtractedProfile, RegistryBeneficiary, Ticket
from haq.engine.types import RuleId, Scheme
from haq.policy.lookup import rule_policy, scheme_names


def render(t: Ticket, prof: ExtractedProfile | None, rec: RegistryBeneficiary | None) -> dict[str, str]:
    pol = rule_policy(RuleId(t.rule_id))
    names = scheme_names(Scheme(t.scheme)) if t.scheme else {"name_en": "SJSA pension", "name_mr": "SJSA पेन्शन"}
    ref = f"PPO/Application ref {t.ppo_ref}" if t.ppo_ref else "PPO/Application ref: to be verified at CSC"
    months = f"{t.stalled_months} month(s)" if t.stalled_months else "an unconfirmed period"
    bank = (rec.bank_name if rec else None) or (prof.bank_canonical if prof else None) or "not stated"
    merged = f" (formerly {prof.merged_from})" if prof and prof.merged_from else ""
    gr = f" Relevant GR: {t.gr_ref}." if t.gr_ref else ""
    en = (
        f"Subject: Pension payment stalled — {names['name_en']} — Haq case {t.case_id}\n\n"
        f"Respected Sir/Madam,\nThe beneficiary ({ref}, registered mobile {t.phone_masked or 'on file'}) "
        f"has not received the monthly pension under {names['name_en']} for {months}. "
        f"Bank: {bank}{merged}. {pol['cause_en']} "
        f"Requested action: {pol['clerk_instruction_en']}{gr}\n"
        f"Evidence summary: {', '.join(t.evidence_json)}.\n"
        f"Kindly verify on the SJSA/PFMS system and restore payment.\n— Filed via CSC operator, Haq case {t.case_id}"
    )
    mr = (
        f"विषय: पेन्शन थांबली — {names['name_mr']} — हक केस {t.case_id}\n\n"
        f"महोदय/महोदया,\nलाभार्थी ({ref}, नोंदणीकृत मोबाईल {t.phone_masked or 'नोंदीत'}) यांना "
        f"{names['name_mr']} अंतर्गत मासिक पेन्शन {t.stalled_months or 'काही'} महिने मिळालेली नाही. "
        f"बँक: {bank}{merged}. शक्य कारण: {pol['cause_mr']} "
        f"विनंती: {pol['clerk_instruction_mr']}.\n"
        f"कृपया SJSA/PFMS प्रणालीवर तपासून पेन्शन पुन्हा सुरू करावी.\n— CSC चालकामार्फत, हक केस {t.case_id}"
    )
    return {"text_en": en, "text_mr": mr}
