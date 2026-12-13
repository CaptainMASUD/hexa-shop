import hmac
import logging

from fastapi import APIRouter, Header, HTTPException, Request

from app.middleware.rate_limit import build_rate_limit_key
from app.schemas.support_agent import TicketAgentRequest, TicketAgentResponse
from app.services.gemini_service import GeminiConfigurationError, GeminiProviderError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/support", tags=["support-agent"])


@router.post("/ticket-agent", response_model=TicketAgentResponse)
async def ticket_agent(
    payload: TicketAgentRequest,
    request: Request,
    x_internal_secret: str | None = Header(default=None, alias="X-Internal-Secret"),
) -> TicketAgentResponse:
    settings = request.app.state.settings
    expected_secret = settings.internal_api_secret.strip()

    if settings.is_production and not expected_secret:
        logger.error("INTERNAL_API_SECRET is missing in production environment.")
        raise HTTPException(
            status_code=503,
            detail="Support agent authentication is not configured.",
        )

    if expected_secret:
        provided = (x_internal_secret or "").strip()
        if not provided or not hmac.compare_digest(provided, expected_secret):
            raise HTTPException(
                status_code=403,
                detail="Forbidden: invalid or missing internal service credentials.",
            )

    support_limiter = getattr(request.app.state, "support_rate_limiter", request.app.state.rate_limiter)
    retry_after = support_limiter.check(
        build_rate_limit_key(
            request,
            trust_proxy_headers=settings.trust_proxy_headers,
        )
    )
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many support agent requests. Please try again shortly.",
            headers={"Retry-After": str(retry_after)},
        )

    gemini_service = request.app.state.gemini_service

    try:
        response = await gemini_service.process_support_ticket(payload)
        return response
    except GeminiConfigurationError:
        logger.warning("Gemini API key is not configured for support agent.")
        raise HTTPException(
            status_code=503,
            detail="AI support agent is not configured yet (GEMINI_API_KEY missing).",
        ) from None
    except GeminiProviderError as exc:
        logger.error("Gemini provider error in support agent: %s", exc)
        raise HTTPException(
            status_code=502,
            detail="AI support agent is temporarily unavailable. Please try again shortly.",
        ) from None
    except Exception as exc:
        logger.exception("Unexpected error in ticket support agent: %s", exc)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while processing support ticket.",
        ) from None
