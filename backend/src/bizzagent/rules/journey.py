"""The builder's path and at most three next actions, each with a reason (FR-JRN-002).

Pure and deterministic. Text is returned as message ids for the client.
"""

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Literal

from bizzagent.rules.validation import Verdict

StepId = Literal["idea", "validate", "setup", "designate"]
MAX_ACTIONS = 3


@dataclass(frozen=True)
class Msg:
    id: str
    vars: dict[str, str | int] = field(default_factory=dict)


@dataclass(frozen=True)
class Facts:
    has_idea: bool
    criteria_confirmed: bool
    verdict: Verdict
    round_n: int
    logged: int
    registered: bool
    designation_applied: bool
    designation_decided: bool
    runway_known: bool
    #: First customers (rules.outreach): anyone on the list, anyone won, reminders due today.
    has_leads: bool = False
    has_customer: bool = False
    follow_ups_due: int = 0


@dataclass(frozen=True)
class Step:
    id: StepId
    state: Literal["done", "now", "later"]
    detail: Msg
    path: str


@dataclass(frozen=True)
class Action:
    id: str
    title: Msg
    why: Msg
    path: str
    skill: str
    highlight: bool = False


def _validate_detail(f: Facts) -> Msg:
    if f.verdict == "go":
        return Msg("bld.j.val.go", {"n": f.round_n})
    if f.verdict == "pivot":
        return Msg("bld.j.val.pivot", {"n": f.round_n})
    if f.verdict == "stop":
        return Msg("bld.j.val.stop")
    if f.criteria_confirmed:
        return Msg("bld.j.val.open", {"n": f.logged, "round": f.round_n})
    return Msg("bld.j.val.set")


def steps(f: Facts) -> list[Step]:
    rows: list[tuple[StepId, bool, Msg, str]] = [
        (
            "idea",
            f.has_idea,
            Msg("bld.j.idea.saved" if f.has_idea else "bld.j.idea.todo"),
            "/validate",
        ),
        ("validate", f.verdict == "go", _validate_detail(f), "/validate"),
        (
            "setup",
            f.registered,
            Msg("bld.j.setup.done" if f.registered else "bld.j.setup.todo"),
            "/setup",
        ),
        (
            "designate",
            f.designation_decided,
            Msg(
                "bld.j.dz.done"
                if f.designation_decided
                else "bld.j.dz.wait"
                if f.designation_applied
                else "bld.j.dz.todo"
            ),
            "/setup#designation",
        ),
    ]
    current = next((step_id for step_id, done, _, _ in rows if not done), None)
    # Designation does not wait for registration: an unregistered person may apply.
    open_now = {current} | ({"designate"} if f.verdict == "go" else set())
    return [
        Step(i, "done" if done else "now" if i in open_now else "later", detail, path)
        for i, done, detail, path in rows
    ]


def _action(name: str, path: str, skill: str, highlight: bool = False) -> Action:
    return Action(name, Msg(f"act.{name}"), Msg(f"act.{name}.why"), path, skill, highlight)


#: In priority order: the first three that apply are shown.
_RULES: list[tuple[Callable[[Facts], bool], Action]] = [
    (lambda f: not f.has_idea, _action("writeIdea", "/validate", "idea", True)),
    (
        lambda f: f.has_idea and not f.criteria_confirmed and f.logged == 0,
        _action("thresholds", "/validate", "idea", True),
    ),
    (lambda f: f.follow_ups_due > 0, _action("followUp", "/customers", "customers", True)),
    (lambda f: f.verdict == "pivot", _action("pivot", "/validate", "idea", True)),
    (lambda f: f.verdict == "stop", _action("stop", "/validate", "idea")),
    (
        lambda f: f.criteria_confirmed and f.verdict == "not_enough_evidence" and not f.has_leads,
        _action("findPeople", "/customers", "customers", True),
    ),
    (
        lambda f: f.verdict == "go" and not f.has_customer,
        _action("firstCustomer", "/customers", "customers", True),
    ),
    (
        lambda f: f.criteria_confirmed and f.verdict == "not_enough_evidence",
        _action("interviews", "/validate", "idea"),
    ),
    (lambda f: not f.runway_known, _action("runway", "/journey#runway", "numbers")),
    (
        lambda f: f.verdict == "go" and not f.designation_applied,
        _action("designationOpen", "/setup#designation", "setup"),
    ),
    (
        lambda f: f.verdict == "go" and not f.registered,
        _action("legalForm", "/setup", "setup"),
    ),
]


def next_actions(f: Facts) -> list[Action]:
    return [action for applies, action in _RULES if applies(f)][:MAX_ACTIONS]
