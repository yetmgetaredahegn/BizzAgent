"""The workspace's own AI key and what it drafts (docs/engineering/api.md §16)."""

from typing import Any, Literal

from fastapi import APIRouter
from pydantic import Field, SecretStr

from bizzagent.llm.client import Provider
from bizzagent.routes.v1.deps import Body, UserId
from bizzagent.services import ai

router = APIRouter(prefix="/workspaces/{ws}", tags=["ai"])

Language = Literal["en", "am", "om"]


class KeyIn(Body):
    provider: Provider
    api_key: SecretStr = Field(min_length=8, max_length=500)
    base_url: str | None = Field(default=None, max_length=300)

    @property
    def key(self) -> str:
        return self.api_key.get_secret_value().strip()


class CredentialIn(KeyIn):
    model: str = Field(min_length=1, max_length=200)


class DraftIn(Body):
    language: Language


class NotesIn(DraftIn):
    notes: str = Field(min_length=20, max_length=20_000)


@router.get("/ai")
def settings(ws: str, user: UserId) -> dict[str, Any]:
    return ai.settings_view(user, ws)


@router.post("/ai/models")
def models(ws: str, body: KeyIn, user: UserId) -> dict[str, Any]:
    return ai.models(user, ws, body.provider, body.key, body.base_url)


@router.put("/ai/credential")
def save(ws: str, body: CredentialIn, user: UserId) -> dict[str, Any]:
    return ai.save(user, ws, body.provider, body.key, body.base_url, body.model)


@router.delete("/ai/credential")
def remove(ws: str, user: UserId) -> dict[str, Any]:
    return ai.remove(user, ws)


@router.get("/guide")
def guide(ws: str, user: UserId) -> dict[str, Any]:
    return ai.guide(user, ws)


@router.post("/guide")
def write_guide(ws: str, body: DraftIn, user: UserId) -> dict[str, Any]:
    return ai.write_guide(user, ws, body.language)


@router.post("/validation/read-notes")
def read_notes(ws: str, body: NotesIn, user: UserId) -> dict[str, Any]:
    return ai.read_interview(user, ws, body.notes, body.language)
