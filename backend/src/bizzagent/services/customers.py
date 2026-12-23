"""First customers: who to contact, what to say, when to follow up (slice-builder B12).

BizzAgent never sends anything. The builder copies the message, sends it and
says so; the follow-up day comes from ``rules.outreach``.
"""

from datetime import date
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from bizzagent.agents import drafts
from bizzagent.db import models as m
from bizzagent.db.session import read_session, write_session
from bizzagent.errors import DomainError, not_found
from bizzagent.rules.outreach import follow_up_on
from bizzagent.services import ai, builder
from bizzagent.services.scope import Scope, record, scope_for

MAX_LEADS = 200


def _lead(row: m.LeadRow, today: date) -> dict[str, Any]:
    due = follow_up_on(row.status, row.sent_count, row.last_sent_on)  # type: ignore[arg-type]
    return {
        "id": row.id,
        "who": row.who,
        "place": row.place,
        "why": row.why,
        "status": row.status,
        "message": row.message,
        "sentCount": row.sent_count,
        "lastSentOn": row.last_sent_on,
        "followUpOn": due,
        "followUpDue": due is not None and due <= today,
    }


def _goal(user_id: str, workspace_id: str) -> str:
    """Learn until the builder's own pass marks say go; then sell."""
    verdict = builder.validation(user_id, workspace_id)["rounds"][-1]["verdict"]
    return "sell" if verdict == "go" else "learn"


def _board(session: Session, scope: Scope, goal: str) -> dict[str, Any]:
    today = m.now().date()
    rows = session.scalars(
        select(m.LeadRow)
        .where(m.LeadRow.workspace_id == scope.workspace.id)
        .order_by(m.LeadRow.created_at, m.LeadRow.id)
    )
    leads = [_lead(r, today) for r in rows]
    # Due reminders first, then the order they were added.
    leads.sort(key=lambda lead: not lead["followUpDue"])
    return {
        "leads": leads,
        "goal": goal,
        "aiReady": ai.ready(session, scope.workspace.id),
        "canEdit": scope.can_log,
    }


def board(user_id: str, workspace_id: str) -> dict[str, Any]:
    goal = _goal(user_id, workspace_id)
    with read_session() as session:
        return _board(session, scope_for(session, user_id, workspace_id), goal)


def _find(session: Session, scope: Scope, lead_id: str) -> m.LeadRow:
    row = session.get(m.LeadRow, lead_id)
    if row is None or row.workspace_id != scope.workspace.id:
        raise not_found()
    return row


def add(user_id: str, workspace_id: str, who: str, place: str, why: str) -> dict[str, Any]:
    goal = _goal(user_id, workspace_id)
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_log()
        count = session.scalar(
            select(func.count())
            .select_from(m.LeadRow)
            .where(m.LeadRow.workspace_id == workspace_id)
        )
        if (count or 0) >= MAX_LEADS:
            raise DomainError("too_many_leads", 409)
        session.add(m.LeadRow(workspace_id=workspace_id, who=who, place=place, why=why))
        session.flush()
        return _board(session, scope, goal)


def set_status(user_id: str, workspace_id: str, lead_id: str, status: str) -> dict[str, Any]:
    goal = _goal(user_id, workspace_id)
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_log()
        row = _find(session, scope, lead_id)
        if status == "customer" and row.status != "customer":
            record(session, scope, "customer_won")
        row.status = status
        session.flush()
        return _board(session, scope, goal)


def remove(user_id: str, workspace_id: str, lead_id: str) -> dict[str, Any]:
    goal = _goal(user_id, workspace_id)
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_log()
        session.delete(_find(session, scope, lead_id))
        session.flush()
        return _board(session, scope, goal)


def mark_sent(user_id: str, workspace_id: str, lead_id: str, message: str) -> dict[str, Any]:
    """The builder sent the message themselves and tells us."""
    goal = _goal(user_id, workspace_id)
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_log()
        row = _find(session, scope, lead_id)
        if row.status not in ("new", "contacted"):
            raise DomainError("lead_closed", 409)
        row.status = "contacted"
        row.message = message
        row.sent_count += 1
        row.last_sent_on = m.now().date()
        record(session, scope, "message_sent", n=row.sent_count)
        session.flush()
        return _board(session, scope, goal)


def draft(user_id: str, workspace_id: str, lead_id: str, language: str) -> dict[str, str]:
    """A message to edit. It is saved only when the builder says it was sent."""
    goal = _goal(user_id, workspace_id)
    with read_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_log()
        row = _find(session, scope, lead_id)
        idea, sender = scope.workspace.idea, scope.user.name
    if not idea.strip():
        raise DomainError("idea_missing", 409)
    text = ai.run(
        user_id,
        workspace_id,
        lambda config: drafts.write_message(
            config,
            goal="remind" if row.status == "contacted" else goal,
            idea=idea,
            sender=sender,
            who=row.who,
            place=row.place,
            why=row.why,
            language=language,
        ),
    )
    return {"message": text}
