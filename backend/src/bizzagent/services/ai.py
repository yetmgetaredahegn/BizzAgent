"""The workspace's own model key, and the drafts made with it.

A model call can take a minute, so no database session stays open during one.
"""

from collections.abc import Callable
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from bizzagent.agents import drafts, model_check
from bizzagent.db import models as m
from bizzagent.db.session import read_session, write_session
from bizzagent.errors import DomainError
from bizzagent.llm.client import SUGGESTED, ModelConfig, Provider, list_models
from bizzagent.llm.endpoint import public_address
from bizzagent.security import vault
from bizzagent.security.limits import model_calls
from bizzagent.services.scope import Scope, record, scope_for


def _view(row: m.ModelCredential | None, scope: Scope) -> dict[str, Any]:
    return {
        "credential": row
        and {
            "provider": row.provider,
            "baseUrl": row.base_url,
            "model": row.model,
            "last4": row.last4,
            "status": row.status,
            "savedAt": row.saved_at,
            "understands": row.check,
        },
        "canManage": scope.can_manage,
    }


def ready(session: Session, workspace_id: str) -> bool:
    row = session.get(m.ModelCredential, workspace_id)
    return row is not None and row.status == "active"


def settings_view(user_id: str, workspace_id: str) -> dict[str, Any]:
    with read_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        return _view(session.get(m.ModelCredential, workspace_id), scope)


def _count(user_id: str) -> None:
    if not model_calls.allow(user_id):
        raise DomainError("rate_limited", 429)


def _config(provider: Provider, api_key: str, base_url: str | None, model: str) -> ModelConfig:
    if provider != "compatible":
        return ModelConfig(provider, model, api_key)
    if not base_url:
        raise DomainError("endpoint_refused")
    public_address(base_url)
    return ModelConfig(provider, model, api_key, base_url)


def _require_manager(user_id: str, workspace_id: str) -> None:
    with read_session() as session:
        scope_for(session, user_id, workspace_id).require_manage()


def models(
    user_id: str, workspace_id: str, provider: Provider, api_key: str, base_url: str | None
) -> dict[str, Any]:
    _require_manager(user_id, workspace_id)
    _count(user_id)
    found = list_models(_config(provider, api_key, base_url, ""))
    suggested = SUGGESTED.get(provider)
    return {"models": found, "suggested": suggested if suggested in found else None}


def save(
    user_id: str,
    workspace_id: str,
    provider: Provider,
    api_key: str,
    base_url: str | None,
    model: str,
) -> dict[str, Any]:
    """Keeps the key only when a real call with it worked."""
    _require_manager(user_id, workspace_id)
    _count(user_id)
    config = _config(provider, api_key, base_url, model)
    understands = model_check.check(config)
    sealed = vault.seal(api_key, workspace_id)
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        row = session.merge(
            m.ModelCredential(
                workspace_id=workspace_id,
                provider=provider,
                base_url=config.base_url,
                model=model,
                sealed_key=sealed,
                last4=api_key[-4:],
                status="active",
                check=understands,
                saved_at=m.now(),
            )
        )
        record(session, scope, "ai_connected", provider=provider, model=model)
        return _view(row, scope)


def remove(user_id: str, workspace_id: str) -> dict[str, Any]:
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        row = session.get(m.ModelCredential, workspace_id)
        if row is not None:
            session.delete(row)
            record(session, scope, "ai_removed")
        return _view(None, scope)


def run[T](user_id: str, workspace_id: str, call: Callable[[ModelConfig], T]) -> T:
    """Call the workspace's model. The caller has checked what the user may do."""
    with read_session() as session:
        scope_for(session, user_id, workspace_id)
        row = session.get(m.ModelCredential, workspace_id)
    if row is None or row.status != "active":
        raise DomainError("ai_not_set", 409)
    _count(user_id)
    key = vault.unseal(row.sealed_key, workspace_id)
    provider: Provider = row.provider  # type: ignore[assignment]
    try:
        return call(ModelConfig(provider, row.model, key, row.base_url))
    except DomainError as error:
        if error.code == "key_rejected":
            with write_session() as session:
                current = session.get(m.ModelCredential, workspace_id)
                # Someone may have saved a new key while this call was running.
                if current is not None and current.sealed_key == row.sealed_key:
                    current.status = "rejected"
        raise


# --- drafts -----------------------------------------------------------------


def _segment(session: Session, workspace_id: str) -> str:
    query = (
        select(m.Round.segment)
        .where(m.Round.workspace_id == workspace_id)
        .order_by(m.Round.n.desc())
        .limit(1)
    )
    return session.scalar(query) or ""


def _guide_view(session: Session, scope: Scope) -> dict[str, Any]:
    row = session.get(m.GuideRow, scope.workspace.id)
    return {
        "ready": ready(session, scope.workspace.id),
        "guide": row
        and {
            **row.content,
            "model": row.model,
            "at": row.at,
            "outdated": row.idea != scope.workspace.idea,
        },
    }


def guide(user_id: str, workspace_id: str) -> dict[str, Any]:
    with read_session() as session:
        return _guide_view(session, scope_for(session, user_id, workspace_id))


def write_guide(user_id: str, workspace_id: str, language: str) -> dict[str, Any]:
    with read_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        idea, segment = scope.workspace.idea, _segment(session, workspace_id)
    if not idea.strip():
        raise DomainError("idea_missing", 409)

    def call(config: ModelConfig) -> tuple[drafts.Guide, str]:
        return drafts.write_guide(config, idea, segment, language), config.model

    result, model = run(user_id, workspace_id, call)
    content = {
        "customer": result.customer,
        "problem": result.problem,
        "assumptions": [
            {"belief": a.belief, "wrongIf": a.sign_it_is_wrong} for a in result.assumptions[:3]
        ],
        "questions": result.questions[:8],
    }
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        session.merge(
            m.GuideRow(
                workspace_id=workspace_id, idea=idea, content=content, model=model, at=m.now()
            )
        )
        record(session, scope, "guide_drafted", model=model)
        session.flush()
        return _guide_view(session, scope)


def read_interview(user_id: str, workspace_id: str, notes: str, language: str) -> dict[str, Any]:
    """A suggestion for the interview form. Nothing is saved, including the notes."""
    with read_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_log()
        idea = scope.workspace.idea
    reading = run(user_id, workspace_id, lambda c: drafts.read_interview(c, idea, notes, language))
    return {
        "who": reading.who,
        "problem": reading.problem,
        "problemQuote": reading.problem_quote,
        "payBirr": reading.pay_birr,
        "payQuote": reading.pay_quote,
        "note": reading.summary,
    }
