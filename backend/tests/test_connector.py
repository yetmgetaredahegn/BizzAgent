"""The user's own agent over MCP (FR-MCP-001, FR-MCP-002)."""

import json
from collections.abc import Callable, Iterator
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient

from bizzagent.connector.tools import ACTIONS
from bizzagent.db import models as m
from bizzagent.db.session import write_session
from bizzagent.main import app
from bizzagent.rules.journey import _RULES
from conftest import PASSWORD

SignUp = Callable[..., tuple[TestClient, str]]


@pytest.fixture
def agent() -> Iterator[TestClient]:
    """A client without a cookie, with the server's start-up run."""
    with TestClient(app) as client:
        yield client


def connect(client: TestClient, ws: str, can_write: bool = False) -> dict[str, Any]:
    body = {"workspace": ws, "name": "Claude Code", "canWrite": can_write}
    answer = client.post("/v1/me/connectors", json=body)
    assert answer.status_code == 201, answer.text
    return dict(answer.json())


def rpc(agent: TestClient, token: str, method: str, params: dict[str, Any] | None = None) -> Any:
    return agent.post(
        "/mcp",
        json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}},
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/json, text/event-stream",
            "MCP-Protocol-Version": "2025-06-18",
        },
    )


def use(agent: TestClient, token: str, name: str, **arguments: Any) -> Any:
    answer = rpc(agent, token, "tools/call", {"name": name, "arguments": arguments})
    assert answer.status_code == 200, answer.text
    return answer.json()["result"]


def test_an_agent_reads_one_workspace_with_sources(sign_up: SignUp, agent: TestClient) -> None:
    client, ws = sign_up(idea="Lunch for office workers")
    token = connect(client, ws)["token"]
    names = {t["name"] for t in rpc(agent, token, "tools/list").json()["result"]["tools"]}
    assert "next_steps" in names
    assert not {n for n in names if "interview" in n or "sent" in n or "verdict" in n}
    steps = use(agent, token, "next_steps")["structuredContent"]
    assert steps["next_actions"][0]["action"] == "thresholds"
    assert steps["next_actions"][0]["open"].startswith("http://localhost:3000/w/")
    file = use(agent, token, "business_file")["structuredContent"]
    assert file["idea"] == "Lunch for office workers"
    assert file["rounds"][0]["verdict"] == "not_enough_evidence"
    found = use(agent, token, "local_rules", question="Can an unregistered person apply?")
    facts = found["structuredContent"]["facts"]
    assert "et.startup.unregistered" in {f["id"] for f in facts}
    assert all(f["source"]["url"].startswith("https://") for f in facts)
    nothing = use(agent, token, "local_rules", question="VAT threshold")["structuredContent"]
    assert nothing["facts"] == []


def test_private_savings_never_reach_an_agent(sign_up: SignUp, agent: TestClient) -> None:
    client, ws = sign_up()
    client.put("/v1/me/runway", json={"savings": 987654, "monthlySpend": 12345})
    token = connect(client, ws)["token"]
    for tool in ("next_steps", "business_file", "possible_customers"):
        text = json.dumps(use(agent, token, tool))
        assert "987654" not in text
        assert "12345" not in text
        assert "unway" not in text


def test_sums_come_from_calc(sign_up: SignUp, agent: TestClient) -> None:
    client, ws = sign_up()
    token = connect(client, ws)["token"]
    numbers = {"fixed_costs_per_month": 9000, "price": 250, "cost_per_sale": 100}
    assert use(agent, token, "calculate_break_even", **numbers)["structuredContent"]["value"] == 60
    refused = use(agent, token, "calculate_break_even", **{**numbers, "price": 50})
    assert refused["isError"]
    assert "above the variable cost" in refused["content"][0]["text"]


def test_adding_people_needs_permission(sign_up: SignUp, agent: TestClient) -> None:
    client, ws = sign_up()
    reader, writer = connect(client, ws)["token"], connect(client, ws, True)["token"]
    assert use(agent, reader, "add_possible_customer", who="Hana")["isError"]
    assert not use(agent, writer, "add_possible_customer", who="Hana", where="Telegram").get(
        "isError"
    )
    people = use(agent, reader, "possible_customers")["structuredContent"]["people"]
    assert [p["who"] for p in people] == ["Hana"]


def test_only_a_live_connector_token_opens_the_door(sign_up: SignUp, agent: TestClient) -> None:
    client, ws = sign_up()
    made = connect(client, ws)
    session_token = client.cookies["bizzagent_session"]
    for wrong in ("", "nonsense", session_token):
        assert rpc(agent, wrong, "tools/list").status_code == 401
    bearer = {"Authorization": f"Bearer {made['token']}"}
    assert agent.get("/v1/me", headers=bearer).status_code == 401
    listed = client.get("/v1/me/connectors").json()
    assert "token" not in listed[0]
    assert made["token"] not in json.dumps(listed)
    assert rpc(agent, made["token"], "tools/list").status_code == 200
    assert client.get("/v1/me/connectors").json()[0]["lastUsedAt"]
    assert client.delete(f"/v1/me/connectors/{made['id']}").status_code == 204
    assert rpc(agent, made["token"], "tools/list").status_code == 401


def test_tokens_expire_and_end_with_the_password(sign_up: SignUp, agent: TestClient) -> None:
    client, ws = sign_up()
    old, other = connect(client, ws), connect(client, ws)
    with write_session() as session:
        row = session.get(m.ConnectorToken, old["id"])
        assert row is not None
        row.expires_at -= timedelta(days=91)
    assert rpc(agent, old["token"], "tools/list").status_code == 401
    client.post("/v1/me/password", json={"current": PASSWORD, "password": "a brand new password"})
    assert rpc(agent, other["token"], "tools/list").status_code == 401


def test_people_only_connect_and_remove_their_own(sign_up: SignUp, agent: TestClient) -> None:
    client, ws = sign_up()
    made = connect(client, ws)
    other, _ = sign_up("Hana")
    body = {"workspace": ws, "name": "x"}
    assert other.post("/v1/me/connectors", json=body).status_code == 404
    assert other.delete(f"/v1/me/connectors/{made['id']}").status_code == 404
    code = client.post(f"/v1/workspaces/{ws}/invitations", json={"role": "viewer"}).json()["code"]
    other.post("/v1/invitations/accept", json={"code": code})
    assert other.post("/v1/me/connectors", json={**body, "canWrite": True}).status_code == 403
    viewer = connect(other, ws)["token"]
    assert rpc(agent, viewer, "tools/list").status_code == 200
    hana = next(p for p in client.get(f"/v1/workspaces/{ws}/members").json() if p["name"] == "Hana")
    client.delete(f"/v1/workspaces/{ws}/members/{hana['id']}")
    assert rpc(agent, viewer, "tools/list").status_code == 401


def test_every_action_is_explained() -> None:
    assert {action.id for _, action in _RULES} == set(ACTIONS)
