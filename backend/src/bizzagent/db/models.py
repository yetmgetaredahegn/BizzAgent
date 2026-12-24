"""Tables for accounts and the Builder slice (docs/engineering/data-model.md).

Every workspace-owned table has ``workspace_id NOT NULL`` and is read only
through ``services.scope.Scope``. Personal numbers are keyed by user.
"""

from datetime import UTC, date, datetime
from typing import Any
from uuid import uuid4

from sqlalchemy import JSON, Boolean, Date, Float, ForeignKey, Integer, String, Text
from sqlalchemy import UniqueConstraint as Unique
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def new_id() -> str:
    return uuid4().hex


def now() -> datetime:
    """UTC without tzinfo: SQLite drops the zone, so every stored time is naive UTC."""
    return datetime.now(UTC).replace(tzinfo=None)


class Base(DeclarativeBase):
    type_annotation_map = {dict[str, Any]: JSON, list[Any]: JSON}


def _ws() -> Mapped[str]:
    return mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(80))
    language: Mapped[str] = mapped_column(String(2))
    #: Set once the person has opened a link sent to ``email``.
    email_verified_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(default=now)


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime]


class PasswordReset(Base):
    """A one-time link to choose a new password. At most one per user."""

    __tablename__ = "password_resets"
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime]


class EmailConfirmation(Base):
    """A one-time link that proves an address. It may be a new one. At most one per user."""

    __tablename__ = "email_confirmations"
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    email: Mapped[str] = mapped_column(String(254))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime]


class ConnectorToken(Base):
    """Lets the user's own AI agent into one workspace. Not a session: it opens /mcp only."""

    __tablename__ = "connector_tokens"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    workspace_id: Mapped[str] = _ws()
    name: Mapped[str] = mapped_column(String(60))
    can_write: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[datetime] = mapped_column(default=now)
    expires_at: Mapped[datetime]
    last_used_at: Mapped[datetime | None]


class PersonalNumbers(Base):
    """Private to the user. Never joined to a workspace query."""

    __tablename__ = "personal_numbers"
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    savings: Mapped[float] = mapped_column(Float)
    monthly_spend: Mapped[float] = mapped_column(Float)


class Workspace(Base):
    __tablename__ = "workspaces"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(80))
    type: Mapped[str] = mapped_column(String(16))
    idea: Mapped[str] = mapped_column(Text, default="")
    max_rounds: Mapped[int] = mapped_column(Integer, default=2)
    #: Facts the builder gave for the designation check: {criterion id: answer}.
    designation_answers: Mapped[dict[str, Any]] = mapped_column(default=dict)
    equity: Mapped[dict[str, Any]] = mapped_column(default=dict)
    #: What the builder can show for each designation criterion: {criterion id: text}.
    readiness: Mapped[dict[str, Any]] = mapped_column(default=dict, server_default="{}")
    created_at: Mapped[datetime] = mapped_column(default=now)


class Membership(Base):
    __tablename__ = "memberships"
    workspace_id: Mapped[str] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    role: Mapped[str] = mapped_column(String(16))


class Invitation(Base):
    __tablename__ = "invitations"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    workspace_id: Mapped[str] = _ws()
    role: Mapped[str] = mapped_column(String(16))
    expires_at: Mapped[datetime]


class Round(Base):
    __tablename__ = "validation_rounds"
    __table_args__ = (Unique("workspace_id", "n"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = _ws()
    n: Mapped[int]
    segment: Mapped[str] = mapped_column(String(120), default="")
    criteria: Mapped[list[Any]] = mapped_column(default=list)
    confirmed_at: Mapped[datetime | None]


class EvidenceRow(Base):
    __tablename__ = "evidence"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = _ws()
    round_id: Mapped[str] = mapped_column(
        ForeignKey("validation_rounds.id", ondelete="CASCADE"), index=True
    )
    #: Order within the round. Only the first `of` interviews count.
    seq: Mapped[int]
    at: Mapped[datetime] = mapped_column(default=now)
    who: Mapped[str] = mapped_column(String(80))
    problem: Mapped[bool] = mapped_column(Boolean)
    pay_birr: Mapped[float | None] = mapped_column(Float)
    note: Mapped[str] = mapped_column(String(400), default="")
    logged_by: Mapped[str] = mapped_column(String(80))


class MilestoneRow(Base):
    __tablename__ = "milestones"
    workspace_id: Mapped[str] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True
    )
    kind: Mapped[str] = mapped_column(String(32), primary_key=True)
    date: Mapped[date] = mapped_column(Date)
    by: Mapped[str] = mapped_column(String(80))


class ActivityRow(Base):
    __tablename__ = "activity"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = _ws()
    at: Mapped[datetime] = mapped_column(default=now)
    actor: Mapped[str] = mapped_column(String(80))
    action: Mapped[str] = mapped_column(String(64))
    details: Mapped[dict[str, Any]] = mapped_column(default=dict)


class ModelCredential(Base):
    """The model a workspace runs on with its own key. The key is only ever stored sealed."""

    __tablename__ = "model_credentials"
    workspace_id: Mapped[str] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True
    )
    provider: Mapped[str] = mapped_column(String(16))
    base_url: Mapped[str | None] = mapped_column(String(300))
    model: Mapped[str] = mapped_column(String(200))
    sealed_key: Mapped[str] = mapped_column(Text)
    last4: Mapped[str] = mapped_column(String(4))
    status: Mapped[str] = mapped_column(String(16), default="active")
    check: Mapped[dict[str, Any]] = mapped_column(default=dict)
    saved_at: Mapped[datetime] = mapped_column(default=now)


class GuideRow(Base):
    """The latest interview guide drafted by the model, with the idea it was written for."""

    __tablename__ = "interview_guides"
    workspace_id: Mapped[str] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True
    )
    idea: Mapped[str] = mapped_column(Text)
    content: Mapped[dict[str, Any]] = mapped_column(default=dict)
    model: Mapped[str] = mapped_column(String(200))
    at: Mapped[datetime] = mapped_column(default=now)


class LeadRow(Base):
    """Someone the builder wants to talk or sell to. The builder contacts them, never BizzAgent."""

    __tablename__ = "leads"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = _ws()
    who: Mapped[str] = mapped_column(String(80))
    place: Mapped[str] = mapped_column(String(80), default="")
    why: Mapped[str] = mapped_column(String(300), default="")
    status: Mapped[str] = mapped_column(String(16), default="new")
    message: Mapped[str] = mapped_column(Text, default="")
    sent_count: Mapped[int] = mapped_column(Integer, default=0)
    last_sent_on: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(default=now)
