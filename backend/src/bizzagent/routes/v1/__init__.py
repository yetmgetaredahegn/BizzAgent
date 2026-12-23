"""API v1 (docs/engineering/api.md). Routes validate, call a service and return its result."""

from fastapi import APIRouter

from bizzagent.routes.v1 import accounts, ai, builder, connectors, customers

router = APIRouter(prefix="/v1")
router.include_router(accounts.router)
router.include_router(builder.router)
router.include_router(ai.router)
router.include_router(customers.router)
router.include_router(connectors.router)
