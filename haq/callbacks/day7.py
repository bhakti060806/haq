"""Day-7 scheduler: places verification calls for due callbacks.

The answer ("did your pension arrive?") comes back through POST /api/tickets/{id}/day7
(demo button, or the real call's DTMF handler once telephony is live).
"""
from __future__ import annotations

import asyncio
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from haq.cases import _dial, audit
from haq.config import today
from haq.db.models import Day7Callback, Ticket
from haq.voice.providers import get_telephony

log = logging.getLogger(__name__)


def place_due_callbacks(db: Session) -> list[str]:
    due = db.scalars(select(Day7Callback).where(
        Day7Callback.outcome == "PENDING", Day7Callback.trigger.is_(None),
        Day7Callback.scheduled_for <= today())).all()
    placed = []
    for cb in due:
        t = db.get(Ticket, cb.case_id)
        number = _dial(db, t.phone_hash) if t else None
        if number is None:
            continue  # no vaulted number (e.g. seeded case): demo button only
        get_telephony().place_call(number, "DAY7", cb.case_id)
        cb.trigger = "SCHEDULER"
        audit(db, "SYSTEM", "day7.call_placed", cb.case_id)
        placed.append(cb.case_id)
    db.commit()
    return placed


async def run_forever(session_factory, interval_s: int = 300) -> None:
    while True:
        try:
            with session_factory() as db:
                place_due_callbacks(db)
        except Exception:  # keep the loop alive on stage
            log.exception("day7 scheduler tick failed")
        await asyncio.sleep(interval_s)
