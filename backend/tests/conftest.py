from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from bizzagent import mail
from bizzagent.config import settings
from bizzagent.db.session import reset_engine
from bizzagent.main import app
from bizzagent.security.limits import (
    confirmation_mails,
    connector_calls,
    login_attempts,
    model_calls,
    reset_requests,
)


@pytest.fixture(autouse=True)
def fresh_database(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{tmp_path / 'test.db'}")
    monkeypatch.setattr(settings, "var_dir", tmp_path)
    reset_engine()
    login_attempts.clear()
    model_calls.clear()
    reset_requests.clear()
    connector_calls.clear()
    confirmation_mails.clear()
    yield
    reset_engine()


PASSWORD = "a long enough password"


@pytest.fixture
def sign_up() -> Callable[..., tuple[TestClient, str]]:
    """Register a fictional builder; return their client and workspace id."""

    def make(name: str = "Kidus", **extra: Any) -> tuple[TestClient, str]:
        client = TestClient(app)
        body = {
            "email": f"{name.lower()}@example.com",
            "password": PASSWORD,
            "name": name,
            "workspace": "Kuri",
            "kind": "team",
            **extra,
        }
        assert client.post("/v1/auth/signup", json=body).status_code == 201
        return client, client.get("/v1/me").json()["workspaces"][0]["id"]

    return make


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> list[tuple[Any, ...]]:
    """A server that sends mail. Each entry is (to, template, language, values)."""
    sent: list[tuple[Any, ...]] = []

    def send(*args: Any, **values: Any) -> bool:
        sent.append((*args, values))
        return True

    monkeypatch.setattr(settings, "smtp_host", "mail.example.com")
    monkeypatch.setattr(settings, "mail_from", "BizzAgent <hello@example.com>")
    monkeypatch.setattr(mail, "send", send)
    return sent
