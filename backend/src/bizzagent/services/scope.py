"""Who is asking, and for which workspace.

A workspace the caller is not a member of looks exactly like one that does not
exist (404, NFR-TEN-001).
"""

from dataclasses import dataclass

from sqlalchemy.orm import Session

from bizzagent.db.models import ActivityRow, Membership, User, Workspace
from bizzagent.errors import forbidden, not_found

MANAGERS = frozenset({"owner", "co_founder"})
LOGGERS = MANAGERS | {"manager", "member"}
ROLES = LOGGERS | {"viewer"}


@dataclass(frozen=True)
class Scope:
    user: User
    workspace: Workspace
    role: str

    @property
    def can_manage(self) -> bool:
        return self.role in MANAGERS

    @property
    def can_log(self) -> bool:
        return self.role in LOGGERS

    def require_manage(self) -> None:
        if not self.can_manage:
            raise forbidden()

    def require_log(self) -> None:
        if not self.can_log:
            raise forbidden()


def scope_for(session: Session, user_id: str, workspace_id: str) -> Scope:
    membership = session.get(Membership, (workspace_id, user_id))
    user = session.get(User, user_id)
    workspace = session.get(Workspace, workspace_id)
    if membership is None or user is None or workspace is None:
        raise not_found()
    return Scope(user, workspace, membership.role)


def record(session: Session, scope: Scope, action: str, **details: object) -> None:
    """Append to the workspace's activity log. Never pass secrets or personal numbers."""
    session.add(
        ActivityRow(
            workspace_id=scope.workspace.id,
            actor=scope.user.name,
            action=action,
            details=details,
        )
    )
