"""Go / pivot / stop verdicts against pass marks the builder set first (FR-BLD-002).

Web copy: ``web/src/lib/validation.ts``; shared cases: ``contracts/golden/validation.json``.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

Signal = Literal["problem", "pay"]
CriterionStatus = Literal["met", "failed", "open"]
Verdict = Literal["go", "pivot", "stop", "not_enough_evidence"]
CriteriaCheck = Literal["ok", "none", "rounds", "duplicate", "of", "count", "birr"]

MAX_INTERVIEWS = 50
MAX_ROUNDS = 3


@dataclass(frozen=True)
class Criterion:
    id: str
    signal: Signal
    min_count: int
    of: int
    min_birr: float | None = None


@dataclass(frozen=True)
class Evidence:
    problem: bool
    pay_birr: float | None


@dataclass(frozen=True)
class CriterionResult:
    id: str
    status: CriterionStatus
    yes: int
    logged: int
    needed: int
    of: int


@dataclass(frozen=True)
class VerdictResult:
    verdict: Verdict
    criteria: list[CriterionResult]


def validate_criteria(criteria: Sequence[Criterion], max_rounds: int) -> CriteriaCheck:
    if not criteria:
        return "none"
    if not 1 <= max_rounds <= MAX_ROUNDS:
        return "rounds"
    seen: set[str] = set()
    for c in criteria:
        if c.id in seen:
            return "duplicate"
        seen.add(c.id)
        if not 1 <= c.of <= MAX_INTERVIEWS:
            return "of"
        if not 1 <= c.min_count <= c.of:
            return "count"
        if c.signal == "pay" and (
            c.min_birr is None or not math.isfinite(c.min_birr) or c.min_birr < 1
        ):
            return "birr"
    return "ok"


def _shows(criterion: Criterion, item: Evidence) -> bool:
    if criterion.signal == "problem":
        return item.problem
    return item.pay_birr is not None and item.pay_birr >= (criterion.min_birr or 0)


def judge_criterion(criterion: Criterion, evidence: Sequence[Evidence]) -> CriterionResult:
    """Only the first ``of`` interviews count, so late answers cannot rescue a round."""
    counted = evidence[: criterion.of]
    yes = sum(_shows(criterion, item) for item in counted)
    remaining = criterion.of - len(counted)
    status: CriterionStatus = "open"
    if yes >= criterion.min_count:
        status = "met"
    elif yes + remaining < criterion.min_count:
        status = "failed"
    return CriterionResult(
        criterion.id, status, yes, len(counted), criterion.min_count, criterion.of
    )


def verdict(
    criteria: Sequence[Criterion], evidence: Sequence[Evidence], round_n: int, max_rounds: int
) -> VerdictResult:
    results = [judge_criterion(c, evidence) for c in criteria]
    if results and all(r.status == "met" for r in results):
        return VerdictResult("go", results)
    if any(r.status == "failed" for r in results):
        return VerdictResult("stop" if round_n >= max_rounds else "pivot", results)
    return VerdictResult("not_enough_evidence", results)
