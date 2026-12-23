"""One structured call to the model a workspace chose (ADR-0035).

Claude goes through Anthropic's SDK. The other providers speak the OpenAI
chat-completions format. Whatever the model returns is validated here again.
"""

import json
import time
from dataclasses import dataclass, field
from typing import Any, Literal

import httpx
from pydantic import BaseModel, ConfigDict, ValidationError

from bizzagent.errors import DomainError
from bizzagent.llm.endpoint import PinnedTransport

Provider = Literal["anthropic", "openai", "gemini", "openrouter", "compatible"]

BASE_URLS: dict[str, str] = {
    "anthropic": "https://api.anthropic.com",
    "openai": "https://api.openai.com/v1",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
    "openrouter": "https://openrouter.ai/api/v1",
}
#: What we suggest first. Other providers have no suggestion: the person picks from their list.
SUGGESTED = {"anthropic": "claude-opus-5-6"}
TIMEOUT_SECONDS = 90.0
MAX_RESPONSE_BYTES = 4_000_000
MAX_TOKENS = 16_000


@dataclass(frozen=True)
class ModelConfig:
    """Lives only for the length of a call. Never store it or put it in graph state."""

    provider: Provider
    model: str
    api_key: str = field(repr=False)
    base_url: str | None = None


class Output(BaseModel):
    """Base for model outputs. Every field is required; use ``| None`` for "not found"."""

    model_config = ConfigDict(extra="forbid")


def _failure(status: int) -> DomainError:
    if status in (401, 403):
        return DomainError("key_rejected", 409)
    if status in (402, 429):
        return DomainError("ai_quota", 429)
    if status == 404:
        return DomainError("model_not_found", 409)
    if status >= 500:
        return DomainError("ai_unreachable", 502)
    return DomainError("ai_request_refused", 502)


def complete[T: Output](config: ModelConfig, system: str, user: str, schema: type[T]) -> T:
    if config.provider == "anthropic":
        return _claude(config, system, user, schema)
    return _compatible(config, system, user, schema)


def list_models(config: ModelConfig) -> list[str]:
    if config.provider == "anthropic":
        return _claude_models(config)
    body = _request(config, "GET", "/models")
    rows = body.get("data") if isinstance(body, dict) else None
    ids = [str(r["id"]) for r in rows or [] if isinstance(r, dict) and r.get("id")]
    return sorted({i.removeprefix("models/") for i in ids})


# --- Claude -----------------------------------------------------------------


def _claude[T: Output](config: ModelConfig, system: str, user: str, schema: type[T]) -> T:
    import anthropic

    try:
        with anthropic.Anthropic(
            api_key=config.api_key,
            base_url=BASE_URLS["anthropic"],
            timeout=TIMEOUT_SECONDS,
            max_retries=1,
        ) as client:
            response = client.messages.parse(
                model=config.model,
                max_tokens=MAX_TOKENS,
                system=system,
                messages=[{"role": "user", "content": user}],
                output_format=schema,
            )
    except ValidationError:
        raise DomainError("ai_bad_output", 502) from None
    except anthropic.APIStatusError as error:
        raise _failure(error.status_code) from None
    except anthropic.APIConnectionError:
        raise DomainError("ai_unreachable", 502) from None
    if response.stop_reason == "refusal":
        raise DomainError("ai_declined", 502)
    if response.stop_reason != "end_turn" or response.parsed_output is None:
        raise DomainError("ai_bad_output", 502)
    return response.parsed_output


def _claude_models(config: ModelConfig) -> list[str]:
    import anthropic

    try:
        with anthropic.Anthropic(
            api_key=config.api_key, base_url=BASE_URLS["anthropic"], timeout=20, max_retries=1
        ) as client:
            return [model.id for model in client.models.list(limit=100)]
    except anthropic.APIStatusError as error:
        raise _failure(error.status_code) from None
    except anthropic.APIConnectionError:
        raise DomainError("ai_unreachable", 502) from None


# --- OpenAI format ----------------------------------------------------------


def _transport() -> httpx.BaseTransport:
    return PinnedTransport()


def _is_about_the_key(response: httpx.Response) -> bool:
    """Gemini answers 400, not 401, to a bad key and says so in the text."""
    start = b""
    for chunk in response.iter_bytes():
        start += chunk
        if len(start) > 4096:
            break
    return b"api key" in start[:4096].lower()


def _request(
    config: ModelConfig,
    method: str,
    path: str,
    body: dict[str, Any] | None = None,
) -> Any:
    base = config.base_url if config.provider == "compatible" else BASE_URLS[config.provider]
    if not base:
        raise DomainError("endpoint_refused")
    deadline = time.monotonic() + TIMEOUT_SECONDS
    try:
        # Redirects stay off: a redirect could lead to an address nobody checked.
        with (
            httpx.Client(transport=_transport(), timeout=TIMEOUT_SECONDS) as client,
            client.stream(
                method,
                base.rstrip("/") + path,
                json=body,
                headers={"Authorization": f"Bearer {config.api_key}"},
            ) as response,
        ):
            if response.status_code == 400 and _is_about_the_key(response):
                raise DomainError("key_rejected", 409)
            if response.status_code != 200:
                raise _failure(response.status_code)
            data = b""
            for chunk in response.iter_bytes():
                data += chunk
                if len(data) > MAX_RESPONSE_BYTES:
                    raise DomainError("ai_bad_output", 502)
                if time.monotonic() > deadline:
                    raise DomainError("ai_unreachable", 502)
    except (httpx.HTTPError, httpx.InvalidURL):
        raise DomainError("ai_unreachable", 502) from None
    try:
        return json.loads(data)
    except ValueError:
        raise DomainError("ai_bad_output", 502) from None


def _json_part(text: str) -> str:
    """Small models wrap JSON in prose or code fences."""
    start, end = text.find("{"), text.rfind("}")
    return text[start : end + 1] if 0 <= start < end else ""


def _compatible[T: Output](config: ModelConfig, system: str, user: str, schema: type[T]) -> T:
    shape = schema.model_json_schema()
    body: dict[str, Any] = {
        "model": config.model,
        "messages": [
            {
                "role": "system",
                "content": f"{system}\n\nAnswer with one JSON object that fits this JSON Schema, "
                f"and nothing else:\n{json.dumps(shape)}",
            },
            {"role": "user", "content": user},
        ],
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": schema.__name__, "strict": True, "schema": shape},
        },
    }
    try:
        reply = _request(config, "POST", "/chat/completions", body)
    except DomainError as error:
        if error.code != "ai_request_refused":
            raise
        # Not every model accepts a schema. The prompt carries it too, and we validate below.
        del body["response_format"]
        reply = _request(config, "POST", "/chat/completions", body)
    try:
        message = reply["choices"][0]["message"]
        if message.get("refusal"):
            raise DomainError("ai_declined", 502)
        return schema.model_validate_json(_json_part(message["content"] or ""))
    except (KeyError, IndexError, TypeError, AttributeError, ValidationError):
        raise DomainError("ai_bad_output", 502) from None
