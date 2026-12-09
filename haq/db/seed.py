"""Sandbox registry seed — simulated records only, clearly fake phone numbers
(90000xxxxx). Stage personas follow docs/FINALE_DEMO.md §1; their phones can be
pointed at team handsets via HAQ_DEMO_PHONES (comma-separated, 4 numbers, .env only)."""
from __future__ import annotations

import os
from datetime import date

from sqlalchemy.orm import Session

from haq.db.models import RegistryBeneficiary
from haq.privacy.masking import hash_phone, mask_phone

# (ppo, phone, alias, scheme, category, amount, district, taluka, bank, branch, ifsc, last4,
#  code, last_paid, life_cert, udid)
_DEFAULT_PERSONA_PHONES = ["9000000001", "9000000002", "9000000003", "9000000004"]


def _persona_phones() -> list[str]:
    raw = os.environ.get("HAQ_DEMO_PHONES", "")
    phones = [p.strip() for p in raw.split(",") if p.strip()]
    return phones if len(phones) == 4 else _DEFAULT_PERSONA_PHONES


def _persona_rows() -> list[tuple]:
    ph = _persona_phones()
    return [
        ("408219", ph[0], "Sumanbai Shinde", "SHRAVANBAL", "GENERAL", 1500, "Pune", "Daund",
         "Bank of Maharashtra", "Daund", "MAHB0SANDBX", "4219", "PFMS_NPCI_INACTIVE",
         "2026-08", date(2026, 4, 2), None),
        ("408220", ph[1], "Rameshwar Kale", "SGNAY", "GENERAL", 1500, "Pune", "Baramati",
         "Bank of Baroda", "Baramati (ex-Dena)", "BKDN0SANDBX", "4220", "PFMS_OLD_MERGED_IFSC",
         "2026-08", date(2026, 3, 11), None),
        ("408221", ph[2], "Laxmibai Pawar", "SHRAVANBAL", "GENERAL", 1500, "Pune", "Indapur",
         "State Bank of India", "Indapur", "SBIN0SANDBX", "4221", "SAS_LIFE_CERT_EXPIRED",
         "2026-09", date(2025, 9, 5), None),
        ("408222", ph[3], "Ganesh Jadhav", "SGNAY", "DISABLED", 2500, "Pune", "Shirur",
         "Union Bank of India", "Shirur", "UBIN0SANDBX", "4222", "SAS_UDID_MISSING_2026",
         "2026-04", date(2026, 1, 14), "MISSING"),
    ]


_ROWS: list[tuple] = [
    # Cluster (FINALE_DEMO §1): 15 pensioners at one ex-Dena Bank branch, now Bank of Baroda,
    # still paid against the pre-merger IFSC → Cluster Alert Banner.
    *[
        (f"40{8200 + i}", f"90000{10000 + i}", f"Sandbox Baramati {i}", "SGNAY", "WIDOW", 1500,
         "Pune", "Baramati", "Bank of Baroda", "Baramati (ex-Dena)", "BKDN0SANDBX",
         f"{1100 + i}", "PFMS_OLD_MERGED_IFSC", "2026-08", date(2026, 3, 1), None)
        for i in range(1, 16)
    ],
    # Cluster: life certificates lapsed in one taluka.
    *[
        (f"41{5300 + i}", f"90000{20000 + i}", f"Sandbox Ashti {i}", "SHRAVANBAL", "GENERAL", 1500,
         "Beed", "Ashti", "State Bank of India", "Ashti", "SBIN0SANDBX",
         f"{2200 + i}", "SAS_LIFE_CERT_EXPIRED", "2026-09", date(2025, 8, 15), None)
        for i in range(1, 6)
    ],
    # NPCI mapper inactive (scattered).
    *[
        (f"42{6400 + i}", f"90000{30000 + i}", f"Sandbox Jalna {i}", "SGNAY", "GENERAL", 1500,
         "Jalna", "Ambad", "Bank of Maharashtra", "Ambad", "MAHB0SANDBX",
         f"{3300 + i}", "PFMS_NPCI_INACTIVE", "2026-07", date(2026, 2, 10), None)
        for i in range(1, 5)
    ],
    # Disabled beneficiaries without UDID after the 27 Mar 2026 GR.
    *[
        (f"43{7500 + i}", f"90000{40000 + i}", f"Sandbox Paithan {i}", "SGNAY", "DISABLED", 2500,
         "Chhatrapati Sambhajinagar", "Paithan", "Union Bank of India", "Paithan", "UBIN0SANDBX",
         f"{4400 + i}", "SAS_UDID_MISSING_2026", "2026-04", date(2026, 1, 20), "MISSING")
        for i in range(1, 4)
    ],
    # Registry OK (paid on record) — forces symptom triage even when matched.
    *[
        (f"44{8600 + i}", f"90000{50000 + i}", f"Sandbox Malegaon {i}", "SHRAVANBAL", "GENERAL", 1500,
         "Nashik", "Malegaon", "District Central Co-operative Bank", "Malegaon", "DCCB0SANDBX",
         f"{5500 + i}", "OK", "2026-11", date(2026, 6, 1), None)
        for i in range(1, 4)
    ],
]


def seed_registry(db: Session) -> int:
    n = 0
    for (ppo, phone, alias, scheme, cat, amt, dist, tal, bank, branch, ifsc, last4,
         code, last_paid, lc, udid) in [*_persona_rows(), *_ROWS]:
        if db.get(RegistryBeneficiary, ppo):
            continue
        db.add(RegistryBeneficiary(
            ppo_ref=ppo, phone_hash=hash_phone(phone), phone_masked=mask_phone(phone),
            display_alias=alias, scheme=scheme, category=cat, monthly_amount_inr=amt,
            district=dist, taluka=tal, bank_name=bank, branch_name=branch, ifsc=ifsc,
            account_last4=last4, sandbox_status_code=code, last_paid_month=last_paid,
            life_cert_date=lc, udid_status=udid,
        ))
        n += 1
    db.commit()
    return n


# Background tickets so the dashboard opens with a live queue and the cluster banner.
DEMO_CLUSTER_PPOS = [f"40{8200 + i}" for i in range(1, 16)] + [
    "415301", "415302", "426401", "426402", "437501", "437502",
]


def seed_demo_tickets(db: Session) -> int:
    """Runs each background case through the real FSM + rule engine (channel SEED)."""
    from sqlalchemy import select

    from haq.cases import record_call
    from haq.db.models import Ticket
    from haq.registry import sandbox_adapter as reg
    from haq.triage.dialogue import Dialogue

    if db.scalar(select(Ticket.case_id).limit(1)):
        return 0

    def lookup(ref: str):
        rec = reg.find_by_ppo(db, ref)
        return (reg.facts(rec), rec) if rec else None

    for ppo in DEMO_CLUSTER_PPOS:
        d = Dialogue(lookup_phone=lambda _p: None, lookup_ppo=lookup, extractor_mode="lexicon")
        d.start()
        d.hear("नाही")  # privacy unconfirmed → SMS_ONLY: no personal details spoken
        d.hear(ppo)
        while not d.done:
            d.hear("")
        record_call(db, d.result, channel="SEED", phone=None)
    return len(DEMO_CLUSTER_PPOS)


if __name__ == "__main__":
    import sys

    from haq.db.session import SessionLocal, init_db

    init_db()
    with SessionLocal() as db:
        print("registry rows added:", seed_registry(db))
        if "--demo" in sys.argv:
            print("demo tickets added:", seed_demo_tickets(db))
