from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy import create_engine, event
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
    return eng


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
