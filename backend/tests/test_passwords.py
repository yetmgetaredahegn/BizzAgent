"""Forgotten and changed passwords."""

import smtplib
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from bizzagent import mail
from bizzagent.config import settings
from bizzagent.db import models as m
from bizzagent.db.session import write_session
from bizzagent.main import app
from bizzagent.services.accounts import reset_link
from conftest import PASSWORD

SignUp = Callable[..., tuple[TestClient, str]]
KIDUS = "kidus@example.com"
NEW = "another long password"


def login(password: str) -> int:
    body = {"email": KIDUS, "password": password}
    return TestClient(app).post("/v1/auth/login", json=body).status_code


def code_for(email: str) -> str:
    found = reset_link(email)
    assert found is not None
    return found[0].split("/reset#")[1]


def reset(code: str, password: str = NEW) -> Any:
    return TestClient(app).post("/v1/auth/reset", json={"code": code, "password": password})


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> list[tuple[Any, ...]]:
    sent: list[tuple[Any, ...]] = []
    monkeypatch.setattr(settings, "smtp_host", "mail.example.com")
    monkeypatch.setattr(settings, "mail_from", "BizzAgent <hello@example.com>")
    monkeypatch.setattr(mail, "send", lambda *a, **k: sent.append((*a, k)))
    return sent


def test_a_link_works_once_and_ends_every_session(sign_up: SignUp) -> None:
    client, _ = sign_up()
    code = code_for(KIDUS)
    answer = reset(code)
    assert answer.status_code == 200
    assert "bizzagent_session" in answer.cookies
    assert client.get("/v1/me").status_code == 401
    assert (login(PASSWORD), login(NEW)) == (401, 200)
    again = reset(code)
    assert (again.status_code, again.json()["error"]["code"]) == (404, "reset_invalid")


def test_only_the_newest_link_works_and_only_for_an_hour(sign_up: SignUp) -> None:
    sign_up()
    first, second = code_for(KIDUS), code_for(KIDUS)
    assert reset(first).status_code == 404
    with write_session() as session:
        row = session.query(m.PasswordReset).one()
        assert second not in row.token_hash
        row.expires_at -= timedelta(minutes=61)
    assert reset(second).status_code == 404
    assert login(PASSWORD) == 200


def test_asking_never_tells_who_has_an_account(
    sign_up: SignUp, outbox: list[tuple[Any, ...]]
) -> None:
    client, _ = sign_up(language="am")
    known = client.post("/v1/auth/forgot", json={"email": KIDUS.upper()})
    unknown = client.post("/v1/auth/forgot", json={"email": "nobody@example.com"})
    assert known.json() == unknown.json() == {"mail": True}
    assert len(outbox) == 1
    _, name, language, values = outbox[0]
    assert (name, language) == ("reset", "am")
    assert reset(values["link"].split("#")[1]).status_code == 200


def test_an_inbox_cannot_be_flooded(sign_up: SignUp, outbox: list[tuple[Any, ...]]) -> None:
    client, _ = sign_up()
    for _ in range(6):
        assert client.post("/v1/auth/forgot", json={"email": KIDUS}).json() == {"mail": True}
    assert len(outbox) == 3


def test_without_a_mail_server_the_page_is_told_so(sign_up: SignUp) -> None:
    client, _ = sign_up()
    assert client.post("/v1/auth/forgot", json={"email": KIDUS}).json() == {"mail": False}


def test_changing_the_password_signs_out_other_devices(sign_up: SignUp) -> None:
    client, _ = sign_up()
    other = TestClient(app)
    other.post("/v1/auth/login", json={"email": KIDUS, "password": PASSWORD})
    link = code_for(KIDUS)
    wrong = client.post("/v1/me/password", json={"current": "wrong", "password": NEW})
    assert wrong.json()["error"]["code"] == "bad_credentials"
    body = {"current": PASSWORD, "password": NEW}
    assert client.post("/v1/me/password", json=body).status_code == 200
    assert client.get("/v1/me").status_code == 200
    assert other.get("/v1/me").status_code == 401
    assert reset(link).status_code == 404
    assert login(NEW) == 200


@pytest.mark.parametrize("language", ["en", "am", "om"])
def test_mail_is_encrypted_before_signing_in(
    monkeypatch: pytest.MonkeyPatch, language: str
) -> None:
    steps: list[Any] = []

    class Server:
        def __init__(self, host: str, port: int, timeout: int) -> None:
            steps.append((host, port))

        def __enter__(self) -> "Server":
            return self

        def __exit__(self, *_: object) -> None: ...

        def starttls(self, context: Any) -> None:
            steps.append(("tls", context.check_hostname))

        def login(self, user: str, password: str) -> None:
            steps.append((user, password))

        def send_message(self, message: Any) -> None:
            steps.append(message)

    monkeypatch.setattr(smtplib, "SMTP", Server)
    monkeypatch.setattr(settings, "smtp_host", "mail.example.com")
    monkeypatch.setattr(settings, "smtp_user", "hello")
    monkeypatch.setattr(settings, "smtp_password", SecretStr("secret"))
    monkeypatch.setattr(settings, "mail_from", "hello@example.com")
    assert mail.send(KIDUS, "reset", language, link="https://x.example/reset#abc", minutes=60)
    assert steps[:3] == [("mail.example.com", 587), ("tls", True), ("hello", "secret")]
    assert steps[3]["To"] == KIDUS
    assert "https://x.example/reset#abc" in steps[3].get_content()


def test_a_refused_mail_is_logged_without_the_address(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    def refuse(*_: object, **__: object) -> None:
        raise smtplib.SMTPRecipientsRefused({KIDUS: (550, b"no")})

    monkeypatch.setattr(smtplib, "SMTP", refuse)
    assert not mail.send(KIDUS, "reset", "en", link="x", minutes=60)
    assert "SMTPRecipientsRefused" in caplog.text
    assert KIDUS not in caplog.text
