import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.routing import Route

from bizzagent.config import settings
from bizzagent.connector.http import connector
from bizzagent.db.session import ping
from bizzagent.errors import DomainError
from bizzagent.legacy.interview.routes import router as legacy_interview_router
from bizzagent.routes.applications import router as applications_router
from bizzagent.routes.v1 import router as v1_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    async with connector.running():
        yield


app = FastAPI(
    title="BizzAgent API",
    version="0.2.0",
    lifespan=lifespan,
)

# The Next.js web app (web/) calls the API from the browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["content-type", "authorization"],
)


def _error(code: str, status: int, details: object = None) -> JSONResponse:
    """The API error shape. ``message`` is the code: the client translates it."""
    error: dict[str, object] = {"code": code, "message": code}
    if details is not None:
        error["details"] = details
    return JSONResponse({"error": error}, status_code=status)


@app.middleware("http")
async def refuse_foreign_origins(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Session cookies must not be usable from another site (CSRF)."""
    origin = request.headers.get("origin")
    if (
        request.method not in ("GET", "HEAD", "OPTIONS")
        and origin is not None
        and origin not in settings.origins
    ):
        return _error("origin_refused", 403)
    response = await call_next(request)
    if request.url.path.startswith("/v1"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(DomainError)
def on_domain_error(_request: Request, error: DomainError) -> JSONResponse:
    return _error(error.code, error.status)


@app.exception_handler(RequestValidationError)
def on_invalid(_request: Request, error: RequestValidationError) -> JSONResponse:
    # Field names and reasons only. The rejected values could be a password or a key.
    fields = [
        {"field": ".".join(map(str, e["loc"][1:])), "reason": e["type"]} for e in error.errors()
    ]
    return _error("validation_error", 422, {"fields": fields})


@app.get("/health")
def health_check() -> dict[str, str]:
    ping()
    return {"status": "ok"}


app.include_router(v1_router)
app.router.routes.append(Route("/mcp", endpoint=connector, include_in_schema=False))
if settings.env != "prod":
    # Hackathon-era endpoints: no sign-in, heavy local models. Never on a public server.
    app.include_router(applications_router)
    app.include_router(legacy_interview_router)
