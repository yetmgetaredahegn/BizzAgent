from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from bizzagent.config import settings
from bizzagent.main import app
from conftest import PASSWORD

SignUp = Callable[..., tuple[TestClient, str]]


def code_of(response) -> str:  # type: ignore[no-untyped-def]
    return response.json()["error"]["code"]


def test_sign_up_sets_a_private_cookie(sign_up: SignUp) -> None:
    client, _ = sign_up()
    assert client.get("/v1/me").json()["email"] == "kidus@example.com"
    other = TestClient(app)
    response = other.post(
        "/v1/auth/login", json={"email": "KIDUS@example.com", "password": PASSWORD}
    )
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie
    assert PASSWORD not in response.text


def test_cookie_is_secure_in_production(sign_up: SignUp, monkeypatch: pytest.MonkeyPatch) -> None:
    sign_up()
    monkeypatch.setattr(settings, "env", "prod")
    body = {"email": "kidus@example.com", "password": PASSWORD}
    response = TestClient(app).post("/v1/auth/login", json=body)
    assert "secure" in response.headers["set-cookie"].lower()


def test_wrong_password_and_unknown_email_look_the_same(sign_up: SignUp) -> None:
    sign_up()
    client = TestClient(app)
    wrong = client.post("/v1/auth/login", json={"email": "kidus@example.com", "password": "no"})
    unknown = client.post("/v1/auth/login", json={"email": "no@example.com", "password": "no"})
    assert (wrong.status_code, wrong.json()) == (unknown.status_code, unknown.json())
    assert wrong.status_code == 401


def test_sign_in_attempts_are_limited(sign_up: SignUp) -> None:
    sign_up()
    client = TestClient(app)
    body = {"email": "kidus@example.com", "password": "no"}
    codes = [client.post("/v1/auth/login", json=body).status_code for _ in range(11)]
    assert codes[-1] == 429 and set(codes[:-1]) == {401}


def test_duplicate_email_is_refused(sign_up: SignUp) -> None:
    sign_up()
    body = {"email": "Kidus@example.com", "password": PASSWORD, "name": "X", "workspace": "Y"}
    response = TestClient(app).post("/v1/auth/signup", json=body)
    assert response.status_code == 409 and code_of(response) == "email_taken"


def test_logout_ends_the_session_on_the_server(sign_up: SignUp) -> None:
    client, _ = sign_up()
    token = client.cookies["bizzagent_session"]
    client.post("/v1/auth/logout")
    response = TestClient(app).get("/v1/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_other_sites_cannot_write(sign_up: SignUp) -> None:
    client, ws = sign_up()
    url = f"/v1/workspaces/{ws}/idea"
    foreign = client.put(url, json={"idea": "x"}, headers={"Origin": "https://evil.example"})
    assert foreign.status_code == 403 and code_of(foreign) == "origin_refused"
    own = client.put(url, json={"idea": "x"}, headers={"Origin": settings.origins[0]})
    assert own.status_code == 200


def test_validation_errors_do_not_echo_the_password() -> None:
    body = {"email": "bad", "password": "short-pw", "name": "K", "workspace": "W"}
    response = TestClient(app).post("/v1/auth/signup", json=body)
    assert response.status_code == 422
    assert "short-pw" not in response.text


def test_strangers_see_404_everywhere(sign_up: SignUp) -> None:
    _, ws = sign_up("Kidus")
    stranger, _ = sign_up("Abel")
    base = f"/v1/workspaces/{ws}"
    for path in ("journey", "validation", "setup", "activity", "members", "designation/pack"):
        assert stranger.get(f"{base}/{path}").status_code == 404, path
    assert stranger.put(f"{base}/idea", json={"idea": "mine"}).status_code == 404
    assert stranger.post(f"{base}/invitations", json={"role": "co_founder"}).status_code == 404


def test_invite_join_once_and_viewer_cannot_write(sign_up: SignUp) -> None:
    owner, ws = sign_up("Kidus")
    guest, _ = sign_up("Hana")
    third, _ = sign_up("Abel")
    invite = owner.post(f"/v1/workspaces/{ws}/invitations", json={"role": "viewer"}).json()
    assert guest.post("/v1/invitations/accept", json={"code": invite["code"]}).json() == {"id": ws}
    used = third.post("/v1/invitations/accept", json={"code": invite["code"]})
    assert used.status_code == 404
    view = guest.get(f"/v1/workspaces/{ws}/validation").json()
    assert (view["canManage"], view["canLog"]) == (False, False)
    assert guest.put(f"/v1/workspaces/{ws}/idea", json={"idea": "x"}).status_code == 403
    assert guest.get(f"/v1/workspaces/{ws}/designation/pack").status_code == 403


def test_runway_stays_private_from_a_co_founder(sign_up: SignUp) -> None:
    kidus, ws = sign_up("Kidus")
    mahlet, _ = sign_up("Mahlet")
    code = kidus.post(f"/v1/workspaces/{ws}/invitations", json={"role": "co_founder"}).json()
    mahlet.post("/v1/invitations/accept", json={"code": code["code"]})
    saved = kidus.put("/v1/me/runway", json={"savings": 90000, "monthlySpend": 15000})
    assert saved.json()["result"]["value"] == 6
    assert kidus.get(f"/v1/workspaces/{ws}/journey").json()["runway"]["value"] == 6
    assert mahlet.get(f"/v1/workspaces/{ws}/journey").json()["runway"] is None
    assert "90000" not in mahlet.get("/v1/me/export").text


def test_delete_account_hands_over_or_removes(sign_up: SignUp) -> None:
    kidus, ws = sign_up("Kidus")
    mahlet, own = sign_up("Mahlet")
    code = kidus.post(f"/v1/workspaces/{ws}/invitations", json={"role": "co_founder"}).json()
    mahlet.post("/v1/invitations/accept", json={"code": code["code"]})
    assert kidus.post("/v1/me/delete", json={"password": "wrong"}).status_code == 401
    assert kidus.post("/v1/me/delete", json={"password": PASSWORD}).status_code == 204
    roles = {w["id"]: w["role"] for w in mahlet.get("/v1/me").json()["workspaces"]}
    assert roles == {ws: "owner", own: "owner"}
    assert kidus.get("/v1/me").status_code == 401


def test_owner_cannot_be_removed(sign_up: SignUp) -> None:
    owner, ws = sign_up()
    me = owner.get(f"/v1/workspaces/{ws}/members").json()[0]["id"]
    assert owner.delete(f"/v1/workspaces/{ws}/members/{me}").status_code == 409


def test_export_contains_the_work(sign_up: SignUp) -> None:
    client, ws = sign_up(idea="Lunch in 30 minutes")
    data = client.get("/v1/me/export").json()
    assert data["workspaces"][0]["validation"]["idea"] == "Lunch in 30 minutes"
    assert "password" not in str(data).lower()
