"""Accounts, sessions, workspaces and members."""

from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Response
from pydantic import EmailStr, Field

from bizzagent import mail
from bizzagent.config import settings
from bizzagent.routes.v1.deps import COOKIE, Body, Token, UserId
from bizzagent.services import accounts, confirmations

router = APIRouter(tags=["accounts"])

Lang = Literal["en", "am", "om"]
Kind = Literal["explorer", "team"]


class SignUp(Body):
    email: EmailStr
    password: str = Field(min_length=10, max_length=200)
    name: str = Field(min_length=1, max_length=80)
    language: Lang = "en"
    workspace: str = Field(min_length=1, max_length=80)
    kind: Kind = "explorer"
    idea: str = Field(default="", max_length=1000)


class SignIn(Body):
    email: EmailStr
    password: str = Field(max_length=200)


class Email(Body):
    email: EmailStr


class Reset(Body):
    code: str = Field(min_length=20, max_length=100)
    password: str = Field(min_length=10, max_length=200)


class EmailChange(Body):
    email: EmailStr
    password: str = Field(max_length=200)


class PasswordChange(Body):
    current: str = Field(max_length=200)
    password: str = Field(min_length=10, max_length=200)


class Language(Body):
    language: Lang


class Password(Body):
    password: str = Field(max_length=200)


class Runway(Body):
    savings: float = Field(ge=0, le=1e12)
    monthly_spend: float = Field(gt=0, le=1e12)


class NewWorkspace(Body):
    name: str = Field(min_length=1, max_length=80)
    kind: Kind = "explorer"
    idea: str = Field(default="", max_length=1000)


class Invite(Body):
    role: Literal["co_founder", "member", "viewer"]


class Code(Body):
    code: str = Field(min_length=20, max_length=100)


def _set_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        COOKIE,
        token,
        max_age=accounts.SESSION_DAYS * 86400,
        httponly=True,
        secure=settings.secure_cookies,
        samesite="lax",
        path="/",
    )


@router.post("/auth/signup", status_code=201)
def sign_up(body: SignUp, response: Response, background: BackgroundTasks) -> dict[str, bool]:
    token = accounts.sign_up(**body.model_dump())
    _set_cookie(response, token)
    user = accounts.user_for(token)
    if user and settings.can_send_mail:
        background.add_task(confirmations.send_first, user)
    return {"ok": True}


@router.post("/auth/login")
def sign_in(body: SignIn, response: Response) -> dict[str, bool]:
    _set_cookie(response, accounts.sign_in(body.email, body.password))
    return {"ok": True}


@router.post("/auth/logout", status_code=204)
def sign_out(token: Token, response: Response) -> None:
    if token:
        accounts.sign_out(token)
    response.delete_cookie(COOKIE, path="/")


@router.post("/auth/forgot")
def forgot(body: Email, background: BackgroundTasks) -> dict[str, bool]:
    """The same answer, at the same speed, whether or not the address has an account."""
    if settings.can_send_mail:
        background.add_task(accounts.forgot_password, body.email)
    return {"mail": settings.can_send_mail}


@router.post("/auth/reset")
def reset(body: Reset, response: Response) -> dict[str, bool]:
    _set_cookie(response, accounts.reset_password(body.code, body.password))
    return {"ok": True}


@router.post("/me/password")
def change_password(body: PasswordChange, user: UserId, response: Response) -> dict[str, bool]:
    _set_cookie(response, accounts.change_password(user, body.current, body.password))
    return {"ok": True}


@router.post("/auth/confirm")
def confirm_email(body: Code, background: BackgroundTasks) -> dict[str, bool]:
    """Needs no session, because mail is often read on another device. It does not sign in."""
    moved = confirmations.confirm(body.code)
    if moved:
        background.add_task(mail.send, moved[0], "moved", moved[1])
    return {"ok": True}


@router.post("/me/email/resend", status_code=204)
def resend(user: UserId) -> None:
    confirmations.send(user)


@router.post("/me/email", status_code=204)
def change_email(body: EmailChange, user: UserId) -> None:
    accounts.change_email(user, body.password, body.email)


@router.get("/me")
def me(user: UserId) -> dict[str, Any]:
    return accounts.me(user)


@router.patch("/me", status_code=204)
def set_language(body: Language, user: UserId) -> None:
    accounts.set_language(user, body.language)


@router.post("/me/delete", status_code=204)
def delete_me(body: Password, user: UserId, response: Response) -> None:
    accounts.delete_account(user, body.password)
    response.delete_cookie(COOKIE, path="/")


@router.get("/me/export")
def export(user: UserId) -> dict[str, Any]:
    return accounts.export_data(user)


@router.get("/me/runway")
def get_runway(user: UserId) -> dict[str, Any] | None:
    return accounts.get_runway(user)


@router.put("/me/runway")
def set_runway(body: Runway, user: UserId) -> dict[str, Any] | None:
    accounts.set_runway(user, body.savings, body.monthly_spend)
    return accounts.get_runway(user)


@router.post("/workspaces", status_code=201)
def add_workspace(body: NewWorkspace, user: UserId) -> dict[str, str]:
    return {"id": accounts.add_workspace(user, body.name, body.kind, body.idea)}


@router.get("/workspaces/{ws}/members")
def members(ws: str, user: UserId) -> list[dict[str, Any]]:
    return accounts.members(user, ws)


@router.delete("/workspaces/{ws}/members/{member}", status_code=204)
def remove_member(ws: str, member: str, user: UserId) -> None:
    accounts.remove_member(user, ws, member)


@router.post("/workspaces/{ws}/invitations", status_code=201)
def invite(ws: str, body: Invite, user: UserId) -> dict[str, Any]:
    return accounts.invite(user, ws, body.role)


@router.post("/invitations/accept")
def accept(body: Code, user: UserId) -> dict[str, str]:
    return {"id": accounts.accept_invite(user, body.code)}
