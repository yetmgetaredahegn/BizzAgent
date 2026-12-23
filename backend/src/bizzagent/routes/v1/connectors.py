"""The user's own agent: create, list and remove its tokens."""

from typing import Any

from fastapi import APIRouter
from pydantic import Field

from bizzagent.routes.v1.deps import Body, UserId
from bizzagent.services import connectors

router = APIRouter(prefix="/me/connectors", tags=["connectors"])


class ConnectorIn(Body):
    workspace: str = Field(min_length=1, max_length=32)
    name: str = Field(min_length=1, max_length=60)
    can_write: bool = False


@router.get("")
def listing(user: UserId) -> list[dict[str, Any]]:
    return connectors.listing(user)


@router.post("", status_code=201)
def create(body: ConnectorIn, user: UserId) -> dict[str, Any]:
    return connectors.create(user, body.workspace, body.name, body.can_write)


@router.delete("/{connector}", status_code=204)
def remove(connector: str, user: UserId) -> None:
    connectors.remove(user, connector)
