from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient

from bizzagent.services.builder import add_working_days

SignUp = Callable[..., tuple[TestClient, str]]
CRITERIA = [
    {"id": "x", "signal": "problem", "minCount": 2, "of": 3},
    {"id": "y", "signal": "pay", "minCount": 2, "of": 3, "minBirr": 200},
]


@pytest.fixture
def kuri(sign_up: SignUp) -> tuple[TestClient, str]:
    client, ws = sign_up(idea="Lunch for office workers in 30 minutes")
    return client, f"/v1/workspaces/{ws}"


def log(client: TestClient, base: str, problem: bool, pay: float | None) -> Any:
    body = {"who": "Office worker", "problem": problem, "payBirr": pay, "note": ""}
    return client.post(f"{base}/validation/evidence", json=body)


def confirm(client: TestClient, base: str, max_rounds: int = 2) -> None:
    body = {"criteria": CRITERIA, "maxRounds": max_rounds}
    assert client.put(f"{base}/validation/thresholds", json=body).status_code == 200
    assert client.post(f"{base}/validation/confirm").status_code == 200


def error(response: Any) -> tuple[int, str]:
    return response.status_code, response.json()["error"]["code"]


def test_verdict_uses_user_thresholds(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri
    assert error(log(client, base, True, 300)) == (409, "thresholds_not_confirmed")
    confirm(client, base)
    log(client, base, True, 300)
    locked = client.put(f"{base}/validation/thresholds", json={"criteria": CRITERIA})
    assert error(locked) == (409, "thresholds_locked")
    view = log(client, base, True, 200).json()
    assert view["rounds"][0]["verdict"] == "go"
    assert error(log(client, base, True, 200)) == (409, "round_full")


def test_pivot_then_stop(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri
    confirm(client, base)
    early = client.post(f"{base}/validation/rounds", json={"segment": "Students"})
    assert error(early) == (409, "round_not_pivot")
    log(client, base, False, None)
    assert log(client, base, False, None).json()["canStartRound"] is True
    view = client.post(f"{base}/validation/rounds", json={"segment": "Students"}).json()
    assert view["rounds"][1]["thresholds"]["confirmedAt"] is None
    assert error(log(client, base, True, 300)) == (409, "thresholds_not_confirmed")
    # The number of rounds was fixed before the first interview.
    client.put(f"{base}/validation/thresholds", json={"criteria": CRITERIA, "maxRounds": 3})
    client.post(f"{base}/validation/confirm")
    log(client, base, False, None)
    view = log(client, base, False, None).json()
    assert view["maxRounds"] == 2
    assert view["rounds"][1]["verdict"] == "stop"
    assert view["canStartRound"] is False


def test_parallel_interviews_cannot_overfill_a_round(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri
    confirm(client, base)
    token = client.cookies["bizzagent_session"]

    def post(_: int) -> int:
        body = {"who": "Office worker", "problem": True, "payBirr": 300}
        headers = {"Authorization": f"Bearer {token}"}
        other = TestClient(client.app)
        return other.post(f"{base}/validation/evidence", json=body, headers=headers).status_code

    with ThreadPoolExecutor(6) as pool:
        codes = sorted(pool.map(post, range(6)))
    assert codes == [201, 201, 409, 409, 409, 409]
    assert len(client.get(f"{base}/validation").json()["rounds"][0]["evidence"]) == 2


def test_bad_thresholds_are_refused(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri
    bad = [{**CRITERIA[1], "minBirr": None}]
    response = client.put(f"{base}/validation/thresholds", json={"criteria": bad})
    assert error(response) == (422, "invalid_thresholds")
    assert error(client.post(f"{base}/validation/confirm")) == (422, "invalid_thresholds")


def test_first_round_says_who_it_talks_to(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri
    body = {"criteria": CRITERIA, "segment": "Office workers"}
    client.put(f"{base}/validation/thresholds", json=body)
    # Leaving it out later keeps what was there.
    view = client.put(f"{base}/validation/thresholds", json={"criteria": CRITERIA}).json()
    assert view["rounds"][0]["segment"] == "Office workers"


def test_journey_follows_the_evidence(sign_up: SignUp) -> None:
    client, ws = sign_up()
    base = f"/v1/workspaces/{ws}"

    def ids() -> list[str]:
        return [a["id"] for a in client.get(f"{base}/journey").json()["nextActions"]]

    assert ids() == ["writeIdea", "runway"]
    client.put(f"{base}/idea", json={"idea": "Lunch"})
    assert ids() == ["thresholds", "runway"]
    confirm(client, base)
    assert ids() == ["findPeople", "interviews", "runway"]
    log(client, base, True, 300)
    log(client, base, True, 300)
    assert ids() == ["firstCustomer", "runway", "designationOpen"]
    states = [s["state"] for s in client.get(f"{base}/journey").json()["steps"]]
    assert states == ["done", "done", "now", "now"]


def test_equity(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri
    plan = {
        "founders": [{"name": "Kidus", "pct": 60}, {"name": "Mahlet", "pct": 30}],
        "vestMonths": 48,
        "cliffMonths": 12,
        "startedAt": "2020-01-01",
    }
    equity = client.put(f"{base}/equity", json=plan).json()["equity"]
    assert equity["split"]["warnings"] == ["calc.warn.sharesNot100"]
    assert equity["vested"][0]["vestedPct"]["value"] == 100
    late_cliff = client.put(f"{base}/equity", json={**plan, "cliffMonths": 60})
    assert error(late_cliff) == (422, "invalid_equity")


ANSWERS = {
    "fitsDefinition": True,
    "ownsProduct": True,
    "founderPct": 100,
    "publicCompany": False,
    "status": "unregistered",
}


def designation(client: TestClient, base: str, **changes: Any) -> dict[str, Any]:
    response = client.put(f"{base}/designation/answers", json={**ANSWERS, **changes})
    assert response.status_code == 200
    return response.json()["designation"]


def test_designation_is_never_eligible_on_unreviewed_entries(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri
    assert client.get(f"{base}/setup").json()["designation"]["result"] == "cannot_tell"
    view = designation(client, base)
    assert view["result"] == "likely_eligible"
    assert {c["status"] for c in view["criteria"]} == {"unverified"}


def test_legal_claim_requires_citation(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri
    view = designation(client, base)
    for claim in [*view["criteria"], *view["facts"]]:
        assert claim["citation"]["excerpt"] and claim["citation"]["url"].startswith("https://")


@pytest.mark.parametrize(
    ("changes", "failing"),
    [
        ({"founderPct": 24.9}, "founder_share"),
        ({"publicCompany": True}, "not_public"),
        ({"status": "licensed", "establishedOn": "2001-01-01"}, "age"),
    ],
)
def test_designation_conditions(
    kuri: tuple[TestClient, str], changes: dict[str, Any], failing: str
) -> None:
    view = designation(*kuri, **changes)
    assert view["result"] == "cannot_tell"
    assert [c["id"] for c in view["criteria"] if c["passes"] is False] == [failing]


def test_licensed_without_a_date_stays_unanswered(kuri: tuple[TestClient, str]) -> None:
    view = designation(*kuri, status="licensed")
    assert [c["id"] for c in view["criteria"] if c["status"] == "needs_answer"] == ["age"]


def test_milestones(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri

    def mark(kind: str, on: str) -> Any:
        return client.post(f"{base}/milestones", json={"kind": kind, "date": on})

    assert error(mark("designation_decided", "2026-01-05")) == (409, "milestone_order")
    future = (date.today() + timedelta(days=9)).isoformat()
    assert error(mark("registered", future)) == (422, "invalid_date")
    # Applying does not require registering first (Article 7(2)).
    view = mark("designation_applied", "2026-01-05").json()
    assert view["designation"]["answerExpectedBy"] == "2026-02-23"
    assert error(mark("designation_decided", "2026-01-04")) == (409, "milestone_order")
    assert (
        mark("designation_decided", "2026-02-01").json()["designation"]["answerExpectedBy"] is None
    )


def test_working_days_skip_weekends() -> None:
    assert add_working_days(date(2026, 1, 2), 1) == date(2026, 1, 5)


def test_pack_neutralises_markup(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri
    client.put(f"{base}/idea", json={"idea": "# Big\n\n<script>x</script> [a](javascript:1)"})
    text = client.get(f"{base}/designation/pack").text
    assert "<script>" not in text and "\n# Big" not in text
    assert "Not legal advice" in text


def test_readiness_counts_only_written_evidence(kuri: tuple[TestClient, str]) -> None:
    client, base = kuri
    confirm(client, base)
    log(client, base, True, 300)
    before = client.get(f"{base}/setup").json()["designation"]["readiness"]
    assert (before["atMost"], before["passMark"]) == (0, 70)
    assert before["recorded"] == {"interviews": 1, "withProblem": 1, "rounds": 1}
    body = {"problem": "Interviews in Adama", "prototype": "A *working* menu", "team": " "}
    saved = client.put(f"{base}/designation/readiness", json=body).json()["designation"]
    assert saved["readiness"]["atMost"] == 45
    assert not saved["readiness"]["enough"]
    assert "team" in saved["readiness"]["missing"]
    pack = client.get(f"{base}/designation/pack").text
    assert "at most 45 of 100 points" in pack
    assert "A \\*working\\* menu" in pack
    assert "A sworn statement" in pack
    too_long = client.put(f"{base}/designation/readiness", json={"team": "x" * 501})
    assert too_long.status_code == 422
