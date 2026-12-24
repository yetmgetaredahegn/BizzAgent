"""Does an email address belong to the person who typed it? (FR-ACC-010)

Whoever reads the mail of an address can replace the password of its account, so a mistyped address
hands the account to a stranger. Until the address is confirmed, the account cannot share: it cannot
invite, join a team or connect an agent. A server that sends no mail asks for none of this.
"""

from contextlib import suppress
from datetime import timedelta

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from bizzagent import mail
from bizzagent.config import settings
from bizzagent.db import models as m
from bizzagent.db.session import write_session
from bizzagent.errors import DomainError, not_found
from bizzagent.security.limits import confirmation_mails
from bizzagent.security.tokens import new_token, token_hash

HOURS = 24


def require_confirmed(session: Session, user_id: str) -> None:
    user = session.get(m.User, user_id)
    if settings.can_send_mail and (user is None or user.email_verified_at is None):
        raise DomainError("email_unconfirmed", 403)


def waiting_for(session: Session, user: m.User) -> str | None:
    """The address that still has to be confirmed, if any."""
    if not settings.can_send_mail:
        return None
    pending = session.get(m.EmailConfirmation, user.id)
    if pending is not None:
        return pending.email
    return None if user.email_verified_at else user.email


def send(user_id: str, email: str | None = None) -> None:
    """Mail a one-time link to ``email``, or to the address that is waiting.

    The account keeps its present address until the link is used. Asking for the present, confirmed
    address drops a change that was waiting.
    """
    if not settings.can_send_mail:
        raise DomainError("no_mail", 409)
    code = new_token()
    with write_session() as session:
        user = session.get(m.User, user_id)
        if user is None:
            raise not_found()
        to = (email or waiting_for(session, user) or user.email).lower()
        if to == user.email and user.email_verified_at:
            session.execute(
                delete(m.EmailConfirmation).where(m.EmailConfirmation.user_id == user_id)
            )
            return
        if not (confirmation_mails.allow(user_id) and confirmation_mails.allow(to)):
            raise DomainError("mail_limit", 429)
        session.merge(
            m.EmailConfirmation(
                user_id=user_id,
                email=to,
                token_hash=token_hash(code),
                expires_at=m.now() + timedelta(hours=HOURS),
            )
        )
        language = user.language
    # The code travels after "#", so it never reaches a server log.
    link = f"{settings.origins[0]}/verify#{code}"
    if not mail.send(to, "confirm", language, link=link, hours=HOURS):
        raise DomainError("mail_failed", 502)


def send_first(user_id: str) -> None:
    """After sign-up, in the background. If it fails, the person can ask again."""
    with suppress(DomainError):
        send(user_id)


def confirm(code: str) -> tuple[str, str] | None:
    """Returns the confirmed address that was replaced and the language to tell it in, if any."""
    try:
        with write_session() as session:
            found = session.scalar(
                select(m.EmailConfirmation).where(
                    m.EmailConfirmation.token_hash == token_hash(code)
                )
            )
            user = session.get(m.User, found.user_id) if found else None
            if found is None or user is None or found.expires_at < m.now():
                raise DomainError("confirm_invalid", 404)
            old = user.email
            moved = old != found.email
            tell = (old, user.language) if moved and user.email_verified_at else None
            user.email = found.email
            user.email_verified_at = m.now()
            session.delete(found)
            if moved:
                # A password link that went to the old address must not open the account any more.
                session.execute(delete(m.PasswordReset).where(m.PasswordReset.user_id == user.id))
            return tell
    except IntegrityError as error:
        raise DomainError("email_taken", 409) from error
