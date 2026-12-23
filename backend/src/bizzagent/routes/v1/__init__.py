"""API v1 (docs/engineering/api.md). Routes validate, call a service and return its result."""

from fastapi import APIRouter

from bizzagent.routes.v1 import accounts, builder

router = APIRouter(prefix="/v1")
router.include_router(accounts.router)
router.include_router(builder.router)
