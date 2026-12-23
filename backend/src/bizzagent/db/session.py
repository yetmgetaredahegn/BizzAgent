"""Engine and sessions.

SQLite runs in WAL mode with foreign keys on. ``write_session`` takes the write
lock at the start (``BEGIN IMMEDIATE``), so a check followed by an insert, such
as "is this round still open?", cannot race another request.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from bizzagent.config import settings
from bizzagent.db.models import Base

_engine: Engine | None = None


def _configure_sqlite(engine: Engine) -> None:
    @event.listens_for(engine, "connect")
    def on_connect(connection: Any, _record: Any) -> None:
        # Let SQLAlchemy's "begin" event below decide how a transaction starts.
        connection.isolation_level = None
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()

    @event.listens_for(engine, "begin")
    def on_begin(connection: Any) -> None:
        mode = connection.get_execution_options().get("sqlite_begin", "DEFERRED")
        connection.exec_driver_sql(f"BEGIN {mode}")


def get_engine() -> Engine:
    global _engine
    if _engine is None:
        url = make_url(settings.database_url)
        if url.get_backend_name() == "sqlite" and url.database:
            settings.var_dir.mkdir(parents=True, exist_ok=True)
        _engine = create_engine(url)
        if url.get_backend_name() == "sqlite":
            _configure_sqlite(_engine)
        Base.metadata.create_all(_engine)
    return _engine


def reset_engine() -> None:
    """Drop the cached engine (tests point it at a fresh database)."""
    global _engine
    if _engine is not None:
        _engine.dispose()
    _engine = None


@contextmanager
def read_session() -> Iterator[Session]:
    with Session(get_engine(), expire_on_commit=False) as session:
        yield session


@contextmanager
def write_session() -> Iterator[Session]:
    """Commits on success and rolls back on any error."""
    engine = get_engine().execution_options(sqlite_begin="IMMEDIATE")
    with Session(engine, expire_on_commit=False) as session, session.begin():
        yield session


def ping() -> None:
    with get_engine().connect() as connection:
        connection.execute(text("SELECT 1"))
