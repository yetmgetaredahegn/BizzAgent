"""Points an Early-Stage startup could earn with the evidence it has (FR-BLD-011).

The committee scores each criterion; nobody else can. This adds up the most the
evidence could earn, so a low total is certain and a high one is not a promise.
The points and the pass mark come from the country pack, never from here.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal, get_args

CriterionId = Literal["problem", "solution", "team", "prototype", "market", "pivot", "funding"]
CRITERIA: tuple[CriterionId, ...] = get_args(CriterionId)


@dataclass(frozen=True)
class Readiness:
    at_most: int
    pass_mark: int
    #: Still without evidence, the most valuable first.
    missing: list[CriterionId]

    @property
    def enough(self) -> bool:
        return self.at_most >= self.pass_mark


def readiness(evidence: Mapping[str, str], points: Mapping[str, float]) -> Readiness:
    """``evidence`` is what the founder says they can show for each criterion."""
    have = {c for c in CRITERIA if evidence.get(c, "").strip()}
    return Readiness(
        at_most=int(sum(points[c] for c in have)),
        pass_mark=int(points["pass_mark"]),
        missing=sorted((c for c in CRITERIA if c not in have), key=lambda c: -points[c]),
    )
