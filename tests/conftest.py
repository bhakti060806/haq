from __future__ import annotations

import os

import pytest

# Offline by default even if .env enables live Sarvam/Claude (env beats .env in pydantic-settings).
os.environ["HAQ_VOICE_PROVIDER"] = "mock"
os.environ["HAQ_EXTRACTOR"] = "lexicon"
os.environ["HAQ_TOOL_TOKEN"] = ""  # tool endpoints open in tests; token path tested explicitly
from sqlalchemy.orm import Session, sessionmaker

from haq.db.seed import seed_registry
from haq.db.session import make_engine
from haq.registry import sandbox_adapter as reg
from haq.sms.dispatcher import ConsoleProvider
from haq.triage.dialogue import Dialogue


@pytest.fixture
def db() -> Session:
    eng = make_engine("sqlite://")
    with sessionmaker(bind=eng, expire_on_commit=False)() as s:
        seed_registry(s)
        yield s
    ConsoleProvider.outbox.clear()


def make_dialogue(db: Session, phone: str | None, lang: str = "mr") -> Dialogue:
    def by_phone(p: str):
        rec = reg.find_by_phone(db, p)
        return (reg.facts(rec), rec) if rec else None

    def by_ppo(ref: str):
        rec = reg.find_by_ppo(db, ref)
        return (reg.facts(rec), rec) if rec else None

    return Dialogue(lookup_phone=by_phone, lookup_ppo=by_ppo, lang=lang, caller_phone=phone,
                    extractor_mode="lexicon")


def run_call(db: Session, phone: str | None, turns: list[str], lang: str = "mr") -> Dialogue:
    d = make_dialogue(db, phone, lang)
    d.start()
    for u in turns:
        if d.done:
            break
        d.hear(u)
    while not d.done:  # caller went silent: unanswered questions stay unknown
        d.hear("")
    return d
