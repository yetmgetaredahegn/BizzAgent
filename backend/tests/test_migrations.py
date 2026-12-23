"""The schema moves forward without losing data (docs/ops/RUNBOOK.md)."""

import sqlite3
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text

from bizzagent.config import settings
from bizzagent.db import models as m
from bizzagent.db.backup import backup
from bizzagent.db.migrate import config, upgrade
from bizzagent.db.session import get_engine, reset_engine
from bizzagent.main import app
from conftest import PASSWORD


def test_the_migrations_build_exactly_the_models() -> None:
    """If this fails, run ``python -m bizzagent.db.new_migration "what changed"``."""
    with get_engine().connect() as connection:
        context = MigrationContext.configure(connection, opts={"compare_type": True})
        assert compare_metadata(context, m.Base.metadata) == []


def test_a_database_from_before_migrations_keeps_its_data() -> None:
    newer = ("model_credentials", "interview_guides", "leads")
    engine = create_engine(settings.database_url)
    with engine.begin() as connection:
        # The first version, as it was before versions were recorded and three tables were added.
        command.upgrade(config(connection), "0001")
        for table in (*newer, "alembic_version"):
            connection.execute(text(f"DROP TABLE {table}"))
        connection.execute(
            text(
                "INSERT INTO users (id, email, password_hash, name, language, created_at) "
                "VALUES ('u1', 'kidus@example.com', 'x', 'Kidus', 'en', '2026-12-01 00:00:00')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO workspaces (id, name, type, idea, max_rounds, designation_answers,"
                " equity, created_at)"
                " VALUES ('w1', 'Kuri', 'team', 'Lunch', 2, '{}', '{}', '2026-12-01 00:00:00')"
            )
        )
        connection.execute(
            text("INSERT INTO memberships (workspace_id, user_id, role) VALUES ('w1','u1','owner')")
        )
    engine.dispose()
    reset_engine()
    with get_engine().connect() as connection:
        assert connection.execute(text("SELECT name FROM users")).scalar() == "Kidus"
        # Changing the workspaces table must not take its members with it.
        assert connection.execute(text("SELECT role FROM memberships")).scalar() == "owner"
        assert connection.execute(text("SELECT readiness FROM workspaces")).scalar() == "{}"
        assert connection.execute(text("PRAGMA foreign_keys")).scalar() == 1
    assert set(newer) <= set(inspect(get_engine()).get_table_names())


def test_upgrading_twice_changes_nothing() -> None:
    upgrade(get_engine())
    upgrade(get_engine())


def test_a_restart_keeps_people_signed_in() -> None:
    client = TestClient(app)
    body = {"email": "sara@example.com", "password": PASSWORD, "name": "Sara"}
    client.post("/v1/auth/signup", json={**body, "workspace": "Kuri", "kind": "team"})
    reset_engine()
    assert client.get("/v1/me").json()["name"] == "Sara"


def test_a_backup_of_a_running_server_holds_the_latest_data(tmp_path: Path) -> None:
    client = TestClient(app)
    body = {"email": "sara@example.com", "password": PASSWORD, "name": "Sara"}
    client.post("/v1/auth/signup", json={**body, "workspace": "Kuri", "kind": "team"})
    target = tmp_path / "copy.db"
    backup(target)
    assert sqlite3.connect(target).execute("SELECT name FROM users").fetchall() == [("Sara",)]
    assert target.stat().st_mode & 0o777 == 0o600
    with pytest.raises(FileExistsError):
        backup(target)
    assert target.exists()
