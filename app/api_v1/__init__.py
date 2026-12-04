from __future__ import annotations

from fastapi import APIRouter

from . import auth, discovery, maintenance, settings, studio, widgets

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(auth.router)
api_v1_router.include_router(studio.router)
api_v1_router.include_router(widgets.router)
api_v1_router.include_router(settings.router)
api_v1_router.include_router(discovery.router)
api_v1_router.include_router(maintenance.router)
