"""First customers (docs/engineering/api.md §16)."""

from typing import Any

from fastapi import APIRouter
from pydantic import Field

from bizzagent.routes.v1.ai import DraftIn
from bizzagent.routes.v1.deps import Body, UserId
from bizzagent.rules.outreach import LeadStatus
from bizzagent.services import customers

router = APIRouter(prefix="/workspaces/{ws}/customers", tags=["customers"])


class LeadIn(Body):
    who: str = Field(min_length=1, max_length=80)
    place: str = Field(default="", max_length=80)
    why: str = Field(default="", max_length=300)


class StatusIn(Body):
    status: LeadStatus


class SentIn(Body):
    message: str = Field(min_length=1, max_length=2000)


@router.get("")
def board(ws: str, user: UserId) -> dict[str, Any]:
    return customers.board(user, ws)


@router.post("", status_code=201)
def add(ws: str, body: LeadIn, user: UserId) -> dict[str, Any]:
    return customers.add(user, ws, body.who, body.place, body.why)


@router.patch("/{lead}")
def set_status(ws: str, lead: str, body: StatusIn, user: UserId) -> dict[str, Any]:
    return customers.set_status(user, ws, lead, body.status)


@router.delete("/{lead}")
def remove(ws: str, lead: str, user: UserId) -> dict[str, Any]:
    return customers.remove(user, ws, lead)


@router.post("/{lead}/draft")
def draft(ws: str, lead: str, body: DraftIn, user: UserId) -> dict[str, str]:
    return customers.draft(user, ws, lead, body.language)


@router.post("/{lead}/sent")
def sent(ws: str, lead: str, body: SentIn, user: UserId) -> dict[str, Any]:
    return customers.mark_sent(user, ws, lead, body.message)
