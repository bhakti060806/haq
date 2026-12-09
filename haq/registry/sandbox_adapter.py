"""SJSA / PFMS Sandbox Adapter — Registry Lookup over simulated records only.

No scraping or live calls to sas.mahait.org / pfms.nic.in, ever.
"""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from haq.config import DATA_MODE_LABEL
from haq.db.models import RegistryBeneficiary
from haq.engine.rules import RegistryFacts
from haq.privacy.masking import hash_phone

ADAPTER_LABEL = DATA_MODE_LABEL


def find_by_phone(db: Session, phone: str) -> RegistryBeneficiary | None:
    try:
        h = hash_phone(phone)
    except ValueError:
        return None
    return db.scalars(select(RegistryBeneficiary).where(RegistryBeneficiary.phone_hash == h)).first()


def find_by_ppo(db: Session, ppo_ref: str) -> RegistryBeneficiary | None:
    return db.get(RegistryBeneficiary, ppo_ref)


def facts(rec: RegistryBeneficiary) -> RegistryFacts:
    return RegistryFacts(ppo_ref=rec.ppo_ref, sandbox_status_code=rec.sandbox_status_code)
