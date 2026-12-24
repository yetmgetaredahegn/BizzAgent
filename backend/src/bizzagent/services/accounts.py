"""Accounts, sign-in sessions, workspaces and invitations."""

from datetime import timedelta
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from bizzagent import calc, mail
from bizzagent.config import settings
from bizzagent.db import models as m
from bizzagent.db.session import read_session, write_session
from bizzagent.errors import DomainError, not_found
from bizzagent.security.limits import login_attempts, reset_requests
from bizzagent.security.passwords import hash_password, verify_password
from bizzagent.security.tokens import new_token, token_hash
from bizzagent.services import confirmations
from bizzagent.services.scope import record, scope_for

SESSION_DAYS = 30
INVITE_DAYS = 7
RESET_MINUTES = 60


def _open_session(session: Session, user_id: str) -> str:
    token = new_token()
    session.execute(delete(m.AuthSession).where(m.AuthSession.expires_at < m.now()))
    session.add(
        m.AuthSession(
            token_hash=token_hash(token),
            user_id=user_id,
            expires_at=m.now() + timedelta(days=SESSION_DAYS),
        )
    )
    return token


def _add_workspace(session: Session, user_id: str, name: str, kind: str, idea: str) -> m.Workspace:
    workspace = m.Workspace(name=name, type=kind, idea=idea)
    session.add(workspace)
    session.flush()
    session.add(m.Membership(workspace_id=workspace.id, user_id=user_id, role="owner"))
    session.add(m.Round(workspace_id=workspace.id, n=1))
    return workspace


def sign_up(
    *, email: str, password: str, name: str, language: str, workspace: str, kind: str, idea: str
) -> str:
    """Create a user with their first workspace and return a session token."""
    hashed = hash_password(password)
    try:
        with write_session() as session:
            user = m.User(email=email.lower(), password_hash=hashed, name=name, language=language)
            session.add(user)
            session.flush()
            _add_workspace(session, user.id, workspace, kind, idea)
            return _open_session(session, user.id)
    except IntegrityError as error:
        raise DomainError("email_taken", 409) from error


def sign_in(email: str, password: str) -> str:
    key = email.lower()
    if not login_attempts.allow(key):
        raise DomainError("rate_limited", 429)
    with read_session() as session:
        user = session.scalar(select(m.User).where(m.User.email == key))
    if not verify_password(user.password_hash if user else None, password) or user is None:
        raise DomainError("bad_credentials", 401)
    login_attempts.clear(key)
    with write_session() as session:
        return _open_session(session, user.id)


def reset_link(email: str) -> tuple[str, str] | None:
    """A new one-time password link and the person's language, or None without an account.

    The code travels after "#", so it never reaches a server log.
    """
    code = new_token()
    with write_session() as session:
        user = session.scalar(select(m.User).where(m.User.email == email.lower()))
        if user is None:
            return None
        session.merge(
            m.PasswordReset(
                user_id=user.id,
                token_hash=token_hash(code),
                expires_at=m.now() + timedelta(minutes=RESET_MINUTES),
            )
        )
        return f"{settings.origins[0]}/reset#{code}", user.language


def forgot_password(email: str) -> None:
    """Mail a link if the address has an account. The caller never learns whether it does."""
    if not reset_requests.allow(email.lower()):
        return
    found = reset_link(email)
    if found:
        link, language = found
        mail.send(email, "reset", language, link=link, minutes=RESET_MINUTES)


def _replace_password(session: Session, user: m.User, hashed: str) -> str:
    """Set the password, end every session, link and connected agent, and sign this browser in."""
    user.password_hash = hashed
    session.execute(delete(m.AuthSession).where(m.AuthSession.user_id == user.id))
    session.execute(delete(m.PasswordReset).where(m.PasswordReset.user_id == user.id))
    # Otherwise whoever had the account before could still move it to their own address.
    session.execute(delete(m.EmailConfirmation).where(m.EmailConfirmation.user_id == user.id))
    session.execute(delete(m.ConnectorToken).where(m.ConnectorToken.user_id == user.id))
    login_attempts.clear(user.email)
    return _open_session(session, user.id)


def reset_password(code: str, password: str) -> str:
    hashed = hash_password(password)
    with write_session() as session:
        found = session.scalar(
            select(m.PasswordReset).where(m.PasswordReset.token_hash == token_hash(code))
        )
        user = session.get(m.User, found.user_id) if found else None
        if found is None or user is None or found.expires_at < m.now():
            raise DomainError("reset_invalid", 404)
        return _replace_password(session, user, hashed)


def _check_password(user_id: str, password: str) -> None:
    """Ask again before something that cannot be undone. Ten wrong answers, then a pause."""
    key = f"password:{user_id}"
    with read_session() as session:
        user = session.get(m.User, user_id)
    if user is None:
        raise not_found()
    if not login_attempts.allow(key):
        raise DomainError("rate_limited", 429)
    if not verify_password(user.password_hash, password):
        raise DomainError("bad_credentials", 401)
    login_attempts.clear(key)


def change_email(user_id: str, password: str, email: str) -> None:
    """Send a link to the new address. The account moves there when the link is used."""
    _check_password(user_id, password)
    with read_session() as session:
        other = session.scalar(select(m.User.id).where(m.User.email == email.lower()))
    if other not in (None, user_id):
        raise DomainError("email_taken", 409)
    confirmations.send(user_id, email)


def change_password(user_id: str, current: str, password: str) -> str:
    _check_password(user_id, current)
    hashed = hash_password(password)
    with write_session() as session:
        user = session.get(m.User, user_id)
        if user is None:
            raise not_found()
        return _replace_password(session, user, hashed)


def sign_out(token: str) -> None:
    with write_session() as session:
        session.execute(delete(m.AuthSession).where(m.AuthSession.token_hash == token_hash(token)))


def user_for(token: str) -> str | None:
    with read_session() as session:
        found = session.get(m.AuthSession, token_hash(token))
        return found.user_id if found and found.expires_at > m.now() else None


def workspaces_of(session: Session, user_id: str) -> list[dict[str, Any]]:
    rows = session.execute(
        select(m.Workspace, m.Membership.role)
        .join(m.Membership, m.Membership.workspace_id == m.Workspace.id)
        .where(m.Membership.user_id == user_id)
        .order_by(m.Workspace.created_at)
    )
    return [
        {"id": w.id, "name": w.name, "type": w.type, "role": role, "signatory": role == "owner"}
        for w, role in rows
    ]


def me(user_id: str) -> dict[str, Any]:
    with read_session() as session:
        user = session.get(m.User, user_id)
        if user is None:
            raise not_found()
        return {
            "name": user.name,
            "email": user.email,
            "canSendMail": settings.can_send_mail,
            "unconfirmedEmail": confirmations.waiting_for(session, user),
            "language": user.language,
            "workspaces": workspaces_of(session, user_id),
        }


def set_language(user_id: str, language: str) -> None:
    with write_session() as session:
        user = session.get(m.User, user_id)
        if user is None:
            raise not_found()
        user.language = language


def delete_account(user_id: str, password: str) -> None:
    """Delete the user, their personal numbers, and every workspace they alone own."""
    _check_password(user_id, password)
    with write_session() as session:
        owned = session.scalars(
            select(m.Membership.workspace_id).where(
                m.Membership.user_id == user_id, m.Membership.role == "owner"
            )
        ).all()
        for workspace_id in owned:
            others = session.scalars(
                select(m.Membership).where(
                    m.Membership.workspace_id == workspace_id, m.Membership.user_id != user_id
                )
            ).all()
            heir = next((o for o in others if o.role == "co_founder"), None)
            if heir is not None:
                heir.role = "owner"
            else:
                session.execute(delete(m.Workspace).where(m.Workspace.id == workspace_id))
        session.execute(delete(m.User).where(m.User.id == user_id))


def get_runway(user_id: str) -> dict[str, Any] | None:
    """The caller's own numbers and runway. No other user can read these."""
    with read_session() as session:
        row = session.get(m.PersonalNumbers, user_id)
    if row is None:
        return None
    return {
        "savings": row.savings,
        "monthlySpend": row.monthly_spend,
        "result": calc.runway(row.savings, row.monthly_spend),
    }


def set_runway(user_id: str, savings: float, monthly_spend: float) -> None:
    with write_session() as session:
        session.merge(
            m.PersonalNumbers(user_id=user_id, savings=savings, monthly_spend=monthly_spend)
        )


def add_workspace(user_id: str, name: str, kind: str, idea: str) -> str:
    with write_session() as session:
        return _add_workspace(session, user_id, name, kind, idea).id


def invite(user_id: str, workspace_id: str, role: str) -> dict[str, Any]:
    """A one-time code. The builder shares it themselves; BizzAgent sends nothing."""
    code = new_token()
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        confirmations.require_confirmed(session, user_id)
        expires = m.now() + timedelta(days=INVITE_DAYS)
        session.add(
            m.Invitation(
                token_hash=token_hash(code),
                workspace_id=workspace_id,
                role=role,
                expires_at=expires,
            )
        )
        record(session, scope, "member_invited", role=role)
    return {"code": code, "role": role, "expiresAt": expires}


def accept_invite(user_id: str, code: str) -> str:
    with write_session() as session:
        invitation = session.get(m.Invitation, token_hash(code))
        if invitation is None or invitation.expires_at < m.now():
            raise DomainError("invite_invalid", 404)
        confirmations.require_confirmed(session, user_id)
        workspace_id = invitation.workspace_id
        if session.get(m.Membership, (workspace_id, user_id)) is None:
            session.add(
                m.Membership(workspace_id=workspace_id, user_id=user_id, role=invitation.role)
            )
            session.flush()
            record(session, scope_for(session, user_id, workspace_id), "member_joined")
        session.delete(invitation)
        return workspace_id


def members(user_id: str, workspace_id: str) -> list[dict[str, Any]]:
    with read_session() as session:
        scope_for(session, user_id, workspace_id)
        rows = session.execute(
            select(m.User.id, m.User.name, m.Membership.role)
            .join(m.Membership, m.Membership.user_id == m.User.id)
            .where(m.Membership.workspace_id == workspace_id)
            .order_by(m.User.name)
        )
        return [{"id": i, "name": n, "role": r} for i, n, r in rows]


def remove_member(user_id: str, workspace_id: str, member_id: str) -> None:
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        if member_id != user_id:
            scope.require_manage()
        target = session.get(m.Membership, (workspace_id, member_id))
        if target is None:
            raise not_found()
        if target.role == "owner":
            raise DomainError("owner_stays", 409)
        session.delete(target)
        session.execute(
            delete(m.ConnectorToken).where(
                m.ConnectorToken.workspace_id == workspace_id, m.ConnectorToken.user_id == member_id
            )
        )
        record(session, scope, "member_removed")


def export_data(user_id: str) -> dict[str, Any]:
    """Everything the user can see, for the free data export."""
    from bizzagent.services import ai, builder, customers

    profile = me(user_id)
    return {
        **profile,
        "runway": get_runway(user_id),
        "workspaces": [
            {
                **w,
                "validation": builder.validation(user_id, w["id"]),
                "setup": builder.setup(user_id, w["id"]),
                "ai": ai.settings_view(user_id, w["id"]),
                "guide": ai.guide(user_id, w["id"]),
                "customers": customers.board(user_id, w["id"]),
                "activity": builder.activity(user_id, w["id"], limit=None),
            }
            for w in profile["workspaces"]
        ],
    }
