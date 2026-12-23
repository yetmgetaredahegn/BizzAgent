"""The Builder slice (docs/engineering/api.md §16). Shapes match ``web/src/api/contract.ts``."""

from datetime import date
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Response
from pydantic import Field

from bizzagent.routes.v1.deps import Body, UserId
from bizzagent.services import builder

router = APIRouter(prefix="/workspaces/{ws}", tags=["builder"])


class Idea(Body):
    idea: str = Field(min_length=1, max_length=builder.MAX_IDEA)


class CriterionIn(Body):
    id: str = Field(default="", max_length=20)
    signal: Literal["problem", "pay"]
    min_count: int
    of: int
    min_birr: float | None = None


class ThresholdsIn(Body):
    criteria: list[CriterionIn] = Field(max_length=6)
    max_rounds: int | None = None
    #: Who this round talks to. Left as it was when missing.
    segment: str | None = Field(default=None, max_length=120)


class EvidenceIn(Body):
    who: str = Field(min_length=1, max_length=80)
    problem: bool
    pay_birr: float | None = Field(default=None, ge=0, le=1e9)
    note: str = Field(default="", max_length=400)


class RoundIn(Body):
    segment: str = Field(min_length=1, max_length=120)


class FounderIn(Body):
    name: str = Field(min_length=1, max_length=80)
    pct: float = Field(ge=0, le=100)


class EquityIn(Body):
    founders: list[FounderIn] = Field(min_length=1, max_length=6)
    vest_months: int = Field(ge=1, le=120)
    cliff_months: int = Field(ge=0, le=120)
    started_at: date


class MilestoneIn(Body):
    kind: Literal["registered", "designation_applied", "designation_decided"]
    date: date


Evidence = Annotated[str, Field(max_length=500)]


class ReadinessIn(Body):
    """What the founder can show for each Early-Stage criterion."""

    problem: Evidence = ""
    solution: Evidence = ""
    team: Evidence = ""
    prototype: Evidence = ""
    market: Evidence = ""
    pivot: Evidence = ""
    funding: Evidence = ""


class DesignationAnswers(Body):
    fits_definition: bool | None = None
    owns_product: bool | None = None
    founder_pct: float | None = Field(default=None, ge=0, le=100)
    public_company: bool | None = None
    status: Literal["unregistered", "licensed"] | None = None
    established_on: date | None = None


@router.get("/journey")
def journey(ws: str, user: UserId) -> dict[str, Any]:
    return builder.journey(user, ws)


@router.get("/activity")
def activity(ws: str, user: UserId) -> list[dict[str, Any]]:
    return builder.activity(user, ws)


@router.put("/idea")
def set_idea(ws: str, body: Idea, user: UserId) -> dict[str, Any]:
    return builder.set_idea(user, ws, body.idea)


@router.get("/validation")
def validation(ws: str, user: UserId) -> dict[str, Any]:
    return builder.validation(user, ws)


@router.put("/validation/thresholds")
def set_thresholds(ws: str, body: ThresholdsIn, user: UserId) -> dict[str, Any]:
    criteria = [c.model_dump(by_alias=True) for c in body.criteria]
    return builder.set_thresholds(user, ws, criteria, body.max_rounds, body.segment)


@router.post("/validation/confirm")
def confirm_thresholds(ws: str, user: UserId) -> dict[str, Any]:
    return builder.confirm_thresholds(user, ws)


@router.post("/validation/evidence", status_code=201)
def log_evidence(ws: str, body: EvidenceIn, user: UserId) -> dict[str, Any]:
    return builder.log_evidence(user, ws, **body.model_dump())


@router.post("/validation/rounds", status_code=201)
def start_round(ws: str, body: RoundIn, user: UserId) -> dict[str, Any]:
    return builder.start_round(user, ws, body.segment)


@router.get("/setup")
def setup(ws: str, user: UserId) -> dict[str, Any]:
    return builder.setup(user, ws)


@router.put("/equity")
def set_equity(ws: str, body: EquityIn, user: UserId) -> dict[str, Any]:
    return builder.set_equity(user, ws, body.model_dump(mode="json", by_alias=True))


@router.put("/designation/answers")
def set_answers(ws: str, body: DesignationAnswers, user: UserId) -> dict[str, Any]:
    return builder.set_designation_answers(user, ws, body.model_dump(mode="json", by_alias=True))


@router.put("/designation/readiness")
def set_readiness(ws: str, body: ReadinessIn, user: UserId) -> dict[str, Any]:
    return builder.set_readiness(user, ws, body.model_dump())


@router.get("/designation/pack")
def designation_pack(ws: str, user: UserId) -> Response:
    return Response(
        builder.designation_pack(user, ws),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="designation-pack.md"'},
    )


@router.post("/milestones")
def record_milestone(ws: str, body: MilestoneIn, user: UserId) -> dict[str, Any]:
    return builder.record_milestone(user, ws, body.kind, body.date)
