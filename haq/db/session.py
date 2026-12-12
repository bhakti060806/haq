from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from haq.config import get_settings
from haq.db.models import Base


def make_engine(url: str | None = None) -> Engine:
    url = url or get_settings().database_url
    kw: dict = {"connect_args": {"check_same_thread": False}} if url.startswith("sqlite") else {}
    if url == "sqlite://":
        kw["poolclass"] = StaticPool  # shared in-memory DB for tests
    eng = create_engine(url, **kw)
    if url.startswith("sqlite"):
        event.listen(eng, "connect", lambda c, _: c.execute("PRAGMA foreign_keys=ON"))
    Base.metadata.create_all(eng)
    _add_new_columns(eng)
    return eng


def _add_new_columns(eng: Engine) -> None:
    """create_all never alters tables: add columns that are new since the local haq.db was made.
    shortcut: add-only, no types changed or dropped; switch to Alembic if the schema keeps moving."""
    insp = inspect(eng)
    with eng.begin() as conn:
        for table in Base.metadata.sorted_tables:
            have = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name not in have:
                    ddl = col.type.compile(eng.dialect)
                    default = f" DEFAULT '{col.default.arg}'" if col.default is not None and isinstance(col.default.arg, str) else ""
                    conn.execute(text(f'ALTER TABLE {table.name} ADD COLUMN {col.name} {ddl}{default}'))
                    if (table.name, col.name) in BACKFILL:
                        conn.execute(text(BACKFILL[table.name, col.name]))


# Fill new ticket columns from data older tickets already hold elsewhere.
BACKFILL = {
    ("tickets", "sms_slip"): "UPDATE tickets SET sms_slip = (SELECT body FROM sms_messages m "
                             "WHERE m.case_id = tickets.case_id AND m.kind = 'SLIP' ORDER BY m.id LIMIT 1)",
    ("tickets", "privacy_mode"): "UPDATE tickets SET privacy_mode = COALESCE((SELECT privacy_mode FROM call_sessions s "
                                 "WHERE s.id = tickets.session_id), 'SMS_ONLY')",
}


_engine: Engine | None = None
SessionLocal = sessionmaker(expire_on_commit=False)


def init_db(url: str | None = None) -> Engine:
    global _engine
    _engine = make_engine(url)
    SessionLocal.configure(bind=_engine)
    return _engine


def get_db() -> Iterator[Session]:
    if _engine is None:
        init_db()
    with SessionLocal() as db:
        yield db
