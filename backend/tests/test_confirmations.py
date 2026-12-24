"""Confirming that an email address belongs to the person who typed it."""

from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient

from bizzagent import mail
from bizzagent.config import settings
from bizzagent.db import models as m
from bizzagent.db.session import write_session
from bizzagent.main import app
from bizzagent.security.limits import confirmation_mails
from bizzagent.services.accounts import reset_link
from conftest import PASSWORD

SignUp = Callable[..., tuple[TestClient, str]]
Outbox = list[tuple[Any, ...]]
KIDUS = "kidus@example.com"
RIGHT = "kidus.right@example.com"


def code_in(message: tuple[Any, ...]) -> str:
    return str(message[3]["link"].split("/verify#")[1])


def confirm(code: str) -> Any:
    return TestClient(app).post("/v1/auth/confirm", json={"code": code})


def error(answer: Any) -> tuple[int, str]:
    return answer.status_code, answer.json()["error"]["code"]


def move(client: TestClient, email: str, password: str = PASSWORD) -> Any:
    return client.post("/v1/me/email", json={"email": email, "password": password})


def login(email: str) -> int:
    body = {"email": email, "password": PASSWORD}
    return TestClient(app).post("/v1/auth/login", json=body).status_code


def test_signing_up_sends_a_link_that_works_once(sign_up: SignUp, outbox: Outbox) -> None:
    client, _ = sign_up(language="om")
    assert outbox[0][:3] == (KIDUS, "confirm", "om")
    assert client.get("/v1/me").json()["unconfirmedEmail"] == KIDUS
    code = code_in(outbox[0])
    answer = confirm(code)
    assert answer.status_code == 200
    assert not answer.cookies
    assert client.get("/v1/me").json()["unconfirmedEmail"] is None
    assert error(confirm(code)) == (404, "confirm_invalid")
    assert len(outbox) == 1


def test_a_link_ends_after_a_day_and_when_a_newer_one_is_sent(
    sign_up: SignUp, outbox: Outbox
) -> None:
    client, _ = sign_up()
    assert client.post("/v1/me/email/resend").status_code == 204
    first, second = (code_in(message) for message in outbox)
    assert confirm(first).status_code == 404
    with write_session() as session:
        row = session.query(m.EmailConfirmation).one()
        assert second not in row.token_hash
        row.expires_at -= timedelta(hours=25)
    assert confirm(second).status_code == 404


def test_sharing_waits_for_the_address_and_nothing_else_does(
    sign_up: SignUp, outbox: Outbox
) -> None:
    owner, ws = sign_up()
    refused = (403, "email_unconfirmed")
    agent = {"workspace": ws, "name": "Claude Code"}
    assert owner.put(f"/v1/workspaces/{ws}/idea", json={"idea": "Lunch"}).status_code == 200
    assert error(owner.post(f"/v1/workspaces/{ws}/invitations", json={"role": "member"})) == refused
    assert error(owner.post("/v1/me/connectors", json=agent)) == refused
    confirm(code_in(outbox[0]))
    assert owner.post("/v1/me/connectors", json=agent).status_code == 201
    code = owner.post(f"/v1/workspaces/{ws}/invitations", json={"role": "member"}).json()["code"]

    friend, _ = sign_up("Mahlet")
    assert error(friend.post("/v1/invitations/accept", json={"code": code})) == refused
    confirm(code_in(outbox[1]))
    assert friend.post("/v1/invitations/accept", json={"code": code}).json() == {"id": ws}


def test_a_server_without_mail_asks_for_nothing(sign_up: SignUp) -> None:
    client, ws = sign_up()
    me = client.get("/v1/me").json()
    assert (me["canSendMail"], me["unconfirmedEmail"]) == (False, None)
    invitation = client.post(f"/v1/workspaces/{ws}/invitations", json={"role": "member"})
    assert invitation.status_code == 201
    assert error(client.post("/v1/me/email/resend")) == (409, "no_mail")
    assert error(move(client, RIGHT)) == (409, "no_mail")


def test_a_mistyped_address_can_be_corrected(sign_up: SignUp, outbox: Outbox) -> None:
    client, _ = sign_up()
    assert error(move(client, RIGHT, "wrong")) == (401, "bad_credentials")
    assert move(client, RIGHT.upper()).status_code == 204
    assert client.get("/v1/me").json()["unconfirmedEmail"] == RIGHT
    assert confirm(code_in(outbox[0])).status_code == 404
    assert (login(KIDUS), login(RIGHT)) == (200, 401)
    assert client.post("/v1/me/email/resend").status_code == 204
    assert confirm(code_in(outbox[2])).status_code == 200
    assert (login(KIDUS), login(RIGHT)) == (401, 200)
    # The first address was never confirmed, so it belongs to a stranger: it is told nothing.
    assert [message[0] for message in outbox] == [KIDUS, RIGHT, RIGHT]


def test_a_confirmed_address_is_told_when_it_is_replaced(sign_up: SignUp, outbox: Outbox) -> None:
    client, _ = sign_up(language="am")
    confirm(code_in(outbox[0]))
    move(client, RIGHT)
    old = reset_link(KIDUS)
    assert old is not None
    assert confirm(code_in(outbox[1])).status_code == 200
    assert outbox[2][:3] == (KIDUS, "moved", "am")
    body = {"code": old[0].split("#")[1], "password": "another long password"}
    assert TestClient(app).post("/v1/auth/reset", json=body).status_code == 404


def test_a_change_can_be_dropped(sign_up: SignUp, outbox: Outbox) -> None:
    client, _ = sign_up()
    confirm(code_in(outbox[0]))
    move(client, RIGHT)
    assert move(client, KIDUS).status_code == 204
    assert client.get("/v1/me").json()["unconfirmedEmail"] is None
    assert confirm(code_in(outbox[1])).status_code == 404
    assert len(outbox) == 2


def test_an_address_with_an_account_cannot_be_taken(sign_up: SignUp, outbox: Outbox) -> None:
    client, _ = sign_up()
    assert move(client, RIGHT).status_code == 204
    sign_up("Sara", email=RIGHT)
    assert error(move(client, RIGHT)) == (409, "email_taken")
    # Also when the account was made after the link was sent.
    assert error(confirm(code_in(outbox[1]))) == (409, "email_taken")
    assert client.get("/v1/me").json()["email"] == KIDUS


def test_taking_an_account_back_stops_a_waiting_change(sign_up: SignUp, outbox: Outbox) -> None:
    """Someone signs up with another person's address and prepares to keep the account."""
    stranger, _ = sign_up()
    move(stranger, "stranger@example.com")
    link = reset_link(KIDUS)
    assert link is not None
    body = {"code": link[0].split("#")[1], "password": "another long password"}
    assert TestClient(app).post("/v1/auth/reset", json=body).status_code == 200
    assert confirm(code_in(outbox[1])).status_code == 404


def test_nobody_can_be_flooded(sign_up: SignUp, outbox: Outbox) -> None:
    client, _ = sign_up()
    answers = [client.post("/v1/me/email/resend").status_code for _ in range(5)]
    assert answers == [204] * 4 + [429]
    # Another account cannot use up someone's inbox either.
    confirmation_mails.clear()
    for _ in range(5):
        confirmation_mails.allow(RIGHT)
    assert error(move(client, RIGHT)) == (429, "mail_limit")
    assert len(outbox) == 5


def test_a_mail_that_did_not_leave_is_reported(
    sign_up: SignUp, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "smtp_host", "mail.example.com")
    monkeypatch.setattr(settings, "mail_from", "hello@example.com")
    monkeypatch.setattr(mail, "send", lambda *_, **__: False)
    client, _ = sign_up()
    assert error(client.post("/v1/me/email/resend")) == (502, "mail_failed")
