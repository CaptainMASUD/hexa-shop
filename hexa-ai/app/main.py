from contextlib import asynccontextmanager
import logging

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings
from app.middleware.rate_limit import InMemoryRateLimiter
from app.routes.behavior import router as behavior_router
from app.routes.chat import router as chat_router
from app.routes.support import router as support_router
from app.services.behavior_service import BehaviorService
from app.services.gemini_service import GeminiService
from app.services.hexa_api_service import HexaApiService

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)


def create_app(
    settings: Settings | None = None,
    gemini_service=None,
    hexa_api_service=None,
    rate_limiter: InMemoryRateLimiter | None = None,
    support_rate_limiter: InMemoryRateLimiter | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    uses_managed_http_client = hexa_api_service is None

    @asynccontextmanager
    async def lifespan(app_instance: FastAPI):
        managed_client: httpx.AsyncClient | None = None
        if uses_managed_http_client:
            managed_client = httpx.AsyncClient(
                timeout=settings.hexa_api_timeout_seconds,
                follow_redirects=False,
                limits=httpx.Limits(max_connections=50, max_keepalive_connections=20),
            )
            app_instance.state.hexa_api_service = HexaApiService(settings, client=managed_client)
        try:
            yield
        finally:
            if managed_client is not None:
                await managed_client.aclose()

    app = FastAPI(
        title="HEXA AI Chatbot Backend",
        version="1.0.0",
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    app.state.settings = settings
    app.state.gemini_service = gemini_service or GeminiService(settings)
    app.state.hexa_api_service = hexa_api_service or HexaApiService(settings)
    app.state.behavior_service = BehaviorService()
    app.state.rate_limiter = rate_limiter or InMemoryRateLimiter(
        limit=settings.requests_per_minute,
        window_seconds=60,
    )
    app.state.behavior_rate_limiter = InMemoryRateLimiter(
        limit=settings.behavior_requests_per_minute,
        window_seconds=60,
    )
    app.state.support_rate_limiter = support_rate_limiter or InMemoryRateLimiter(
        limit=settings.support_requests_per_minute,
        window_seconds=60,
    )

    @app.get("/health", tags=["health"])
    async def health() -> dict[str, object]:
        return {
            "status": "ok",
            "service": "hexa-ai-backend",
            "gemini_configured": bool(settings.gemini_api_key.strip()),
        }

    app.include_router(chat_router)
    app.include_router(behavior_router)
    app.include_router(support_router)
    return app


app = create_app()
