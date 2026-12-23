"""Serves the tools at /mcp (streamable HTTP, no sessions) behind a connector token."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from starlette.concurrency import run_in_threadpool
from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from bizzagent.connector.tools import caller, server
from bizzagent.security.limits import connector_calls
from bizzagent.services.connectors import caller_for


class Connector:
    """Checks the token before the MCP library sees the request."""

    def __init__(self) -> None:
        self._mcp: ASGIApp | None = None

    @asynccontextmanager
    async def running(self) -> AsyncIterator[None]:
        from mcp.server.transport_security import TransportSecuritySettings

        # Built per start, because a session manager runs only once. The Host check guards servers
        # without sign-in against DNS rebinding; here every request needs a token, and ``main``
        # refuses foreign origins.
        self._mcp = server.streamable_http_app(
            streamable_http_path="/mcp",
            stateless_http=True,
            json_response=True,
            max_request_body_size=64 * 1024,
            transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
        )
        try:
            async with server.session_manager.run():
                yield
        finally:
            self._mcp = None

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        kind, _, token = Headers(scope=scope).get("authorization", "").partition(" ")
        who = None
        if kind.lower() == "bearer" and token.strip():
            who = await run_in_threadpool(caller_for, token.strip())
        if who is None:
            refusal = JSONResponse(
                {"error": {"code": "connector_refused", "message": "connector_refused"}},
                status_code=401,
                headers={"WWW-Authenticate": "Bearer"},
            )
            return await refusal(scope, receive, send)
        if not connector_calls.allow(who.token_id):
            busy = JSONResponse(
                {"error": {"code": "rate_limited", "message": "rate_limited"}}, status_code=429
            )
            return await busy(scope, receive, send)
        assert self._mcp is not None
        reset = caller.set(who)
        try:
            await self._mcp(scope, receive, send)
        finally:
            caller.reset(reset)


connector = Connector()
