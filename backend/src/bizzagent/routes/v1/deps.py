"""Shared request pieces: the signed-in user and the strict camelCase base model."""

from typing import Annotated

from fastapi import Cookie, Depends, Header
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from bizzagent.errors import DomainError
from bizzagent.services import accounts

COOKIE = "bizzagent_session"


class Body(BaseModel):
    """Request bodies use the web contract's camelCase names. Unknown fields are refused."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="forbid",
        str_strip_whitespace=True,
        allow_inf_nan=False,
    )


def session_token(
    cookie: Annotated[str | None, Cookie(alias=COOKIE)] = None,
    authorization: Annotated[str | None, Header()] = None,
) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return cookie


Token = Annotated[str | None, Depends(session_token)]


def current_user(token: Token) -> str:
    user_id = accounts.user_for(token) if token else None
    if user_id is None:
        raise DomainError("signed_out", 401)
    return user_id


UserId = Annotated[str, Depends(current_user)]
