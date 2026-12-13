from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


class FakeGeminiService:
    async def generate_reply(self, message, history, runtime_context):
        return "ok"


class FakeContextService:
    async def fetch_account_context(self, authorization):
        return None

    async def fetch_recommendations(self, **kwargs):
        return []


def test_chat_rate_limit_returns_429_after_limit():
    settings = Settings(
        GEMINI_API_KEY="test-key",
        GEMINI_MODEL="gemini-test",
        CLIENT_URL="http://localhost:5173",
        REQUESTS_PER_MINUTE=2,
    )
    app = create_app(
        settings=settings,
        gemini_service=FakeGeminiService(),
        hexa_api_service=FakeContextService(),
    )
    client = TestClient(app)

    assert client.post("/api/chat", json={"message": "one"}).status_code == 200
    assert client.post("/api/chat", json={"message": "two"}).status_code == 200
    response = client.post("/api/chat", json={"message": "three"})

    assert response.status_code == 429
    assert response.json()["detail"] == "Too many requests. Please try again shortly."
    assert int(response.headers["retry-after"]) >= 1


def test_chat_rate_limit_ignores_spoofed_xff_and_fake_bearer_when_proxy_untrusted():
    settings = Settings(
        GEMINI_API_KEY="test-key",
        GEMINI_MODEL="gemini-test",
        CLIENT_URL="http://localhost:5173",
        REQUESTS_PER_MINUTE=2,
        TRUST_PROXY_HEADERS=False,
    )
    app = create_app(
        settings=settings,
        gemini_service=FakeGeminiService(),
        hexa_api_service=FakeContextService(),
    )
    client = TestClient(app)

    assert client.post(
        "/api/chat",
        json={"message": "one"},
        headers={"X-Forwarded-For": "10.0.0.1", "Authorization": "Bearer fake-1"},
    ).status_code == 200
    assert client.post(
        "/api/chat",
        json={"message": "two"},
        headers={"X-Forwarded-For": "10.0.0.2", "Authorization": "Bearer fake-2"},
    ).status_code == 200
    blocked = client.post(
        "/api/chat",
        json={"message": "three"},
        headers={"X-Forwarded-For": "10.0.0.3", "Authorization": "Bearer fake-3"},
    )
    assert blocked.status_code == 429


def test_rate_limiter_evicts_expired_keys():
    from app.middleware.rate_limit import InMemoryRateLimiter

    now = [0.0]
    limiter = InMemoryRateLimiter(limit=5, window_seconds=10, clock=lambda: now[0], cleanup_interval=2)

    assert limiter.check("ip:1.1.1.1") is None
    now[0] = 20.0  # past window
    assert limiter.check("ip:2.2.2.2") is None
    assert "ip:1.1.1.1" not in limiter._events

