"""Tokens for the user's own AI agent (ADR-0028). One token opens one workspace."""

from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select

from bizzagent.db import models as m
from bizzagent.db.session import read_session, write_session
from bizzagent.errors import DomainError, not_found
from bizzagent.security.tokens import new_token, token_hash
from bizzagent.services.confirmations import require_confirmed
from bizzagent.services.scope import record, scope_for

DAYS = 90
MAX_PER_USER = 10
#: Lets secret scanners and people recognise a leaked token.
PREFIX = "bizz_"


@dataclass(frozen=True)
class Caller:
    token_id: str
    user_id: str
    workspace_id: str
    can_write: bool


def _view(row: m.ConnectorToken) -> dict[str, Any]:
    return {
        "id": row.id,
        "workspace": row.workspace_id,
        "name": row.name,
        "canWrite": row.can_write,
        "createdAt": row.created_at,
        "expiresAt": row.expires_at,
        "lastUsedAt": row.last_used_at,
    }


def listing(user_id: str) -> list[dict[str, Any]]:
    with read_session() as session:
        rows = session.scalars(
            select(m.ConnectorToken)
            .where(m.ConnectorToken.user_id == user_id, m.ConnectorToken.expires_at > m.now())
            .order_by(m.ConnectorToken.created_at)
        )
        return [_view(r) for r in rows]


def create(user_id: str, workspace_id: str, name: str, can_write: bool) -> dict[str, Any]:
    """The token is in this answer only; afterwards just its hash is kept."""
    token = PREFIX + new_token()
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        if can_write:
            scope.require_log()
        require_confirmed(session, user_id)
        count = session.scalar(
            select(func.count())
            .select_from(m.ConnectorToken)
            .where(m.ConnectorToken.user_id == user_id, m.ConnectorToken.expires_at > m.now())
        )
        if (count or 0) >= MAX_PER_USER:
            raise DomainError("too_many_connectors", 409)
        row = m.ConnectorToken(
            token_hash=token_hash(token),
            user_id=user_id,
            workspace_id=workspace_id,
            name=name,
            can_write=can_write,
            expires_at=m.now() + timedelta(days=DAYS),
        )
        session.add(row)
        session.flush()
        record(session, scope, "agent_connected", name=name, canWrite=can_write)
        return {**_view(row), "token": token}


def remove(user_id: str, connector_id: str) -> None:
    with write_session() as session:
        row = session.get(m.ConnectorToken, connector_id)
        if row is None or row.user_id != user_id:
            raise not_found()
        record(
            session, scope_for(session, user_id, row.workspace_id), "agent_removed", name=row.name
        )
        session.delete(row)


def caller_for(token: str) -> Caller | None:
    """Who this token speaks for. Their role is checked again by each service it reaches."""
    with read_session() as session:
        row = session.scalar(
            select(m.ConnectorToken).where(m.ConnectorToken.token_hash == token_hash(token))
        )
    if row is None or row.expires_at <= m.now():
        return None
    if row.last_used_at is None or m.now() - row.last_used_at > timedelta(minutes=5):
        with write_session() as session:
            fresh = session.get(m.ConnectorToken, row.id)
            if fresh is None:
                return None
            fresh.last_used_at = m.now()
    return Caller(row.id, row.user_id, row.workspace_id, row.can_write)
