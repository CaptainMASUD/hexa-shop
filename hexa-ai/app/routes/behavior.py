from fastapi import APIRouter, Header, HTTPException, Request

from app.middleware.rate_limit import build_rate_limit_key
from app.schemas.chat import BehaviorRequest, BehaviorResponse

router = APIRouter(tags=["behavior"])


@router.post("/api/behavior", response_model=BehaviorResponse)
async def analyze_behavior_nudge(
    payload: BehaviorRequest,
    request: Request,
    authorization: str | None = Header(default=None),
) -> BehaviorResponse:
    settings = request.app.state.settings
    limiter = getattr(request.app.state, "behavior_rate_limiter", request.app.state.rate_limiter)

    retry_after = limiter.check(
        build_rate_limit_key(
            request,
            authorization,
            trust_proxy_headers=settings.trust_proxy_headers,
        )
    )
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many behavior updates. Please slow down.",
            headers={"Retry-After": str(retry_after)},
        )

    behavior_service = request.app.state.behavior_service
    hexa_api = request.app.state.hexa_api_service
    gemini_service = request.app.state.gemini_service

    return await behavior_service.build_nudge(
        payload,
        authorization=authorization,
        hexa_api_service=hexa_api,
        gemini_service=gemini_service,
    )
