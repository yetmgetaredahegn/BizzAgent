"""Startup designation check over country-pack entries (FR-BLD-004).

A criterion with no verified entry is never counted as met, so the result is
never "eligible" on unverified ground. Web copy: ``web/src/lib/designation.ts``.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

CriterionStatus = Literal["met", "not_met", "unverified", "no_source", "needs_answer"]
DesignationResult = Literal["eligible", "likely_eligible", "cannot_tell", "not_eligible"]


@dataclass(frozen=True)
class PackedCriterion:
    id: str
    entry_id: str | None = None
    verified: bool = False
    #: None when the builder has not given the fact the rule needs.
    passes: bool | None = None


@dataclass(frozen=True)
class CriterionOutcome:
    id: str
    status: CriterionStatus
    entry_id: str | None
    passes: bool | None


@dataclass(frozen=True)
class DesignationCheck:
    result: DesignationResult
    criteria: list[CriterionOutcome]
    unsourced: int


def status_of(c: PackedCriterion) -> CriterionStatus:
    if c.entry_id is None:
        return "no_source"
    if c.passes is None:
        return "needs_answer"
    if not c.verified:
        return "unverified"
    return "met" if c.passes else "not_met"


def check_designation(criteria: Sequence[PackedCriterion]) -> DesignationCheck:
    outcomes = [CriterionOutcome(c.id, status_of(c), c.entry_id, c.passes) for c in criteria]
    statuses = [o.status for o in outcomes]
    result: DesignationResult = "cannot_tell"
    if "not_met" in statuses:
        result = "not_eligible"
    elif statuses and all(s == "met" for s in statuses):
        result = "eligible"
    elif statuses and all(
        o.status == "met" or (o.status == "unverified" and o.passes) for o in outcomes
    ):
        result = "likely_eligible"
    unsourced = sum(s in ("no_source", "unverified") for s in statuses)
    return DesignationCheck(result, outcomes, unsourced)
