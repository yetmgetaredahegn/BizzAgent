"""Brings the database to the newest schema when the server starts.

Each change to ``models.py`` needs a revision in ``migrations/versions``; a test
fails when they differ (docs/ops/RUNBOOK.md, "Changing the database").
"""

from pathlib import Path

from sqlalchemy import Connection, Engine

MIGRATIONS = Path(__file__).parent / "migrations"


def config(connection: Connection):  # type: ignore[no-untyped-def]
    from alembic.config import Config

    settings = Config()
    settings.set_main_option("script_location", str(MIGRATIONS))
    settings.attributes["connection"] = connection
    return settings


def upgrade(engine: Engine) -> None:
    from alembic import command

    # The write lock is taken first, so two servers starting together upgrade one after the other.
    with engine.execution_options(sqlite_begin="IMMEDIATE").connect() as connection:
        driver = connection.connection.driver_connection
        sqlite = engine.dialect.name == "sqlite"
        if sqlite and driver is not None:
            # SQLite changes a column by rebuilding the table. With foreign keys on, dropping the
            # old copy would delete every row that points at it. Only possible before a transaction.
            driver.execute("PRAGMA foreign_keys=OFF")
        try:
            with connection.begin():
                command.upgrade(config(connection), "head")
        finally:
            if sqlite and driver is not None:
                driver.execute("PRAGMA foreign_keys=ON")
