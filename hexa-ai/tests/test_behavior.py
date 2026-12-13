from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.schemas.chat import BehaviorRequest
from app.services.behavior_service import analyze_user_behavior


class FakeBehaviorContextService:
    async def fetch_account_context(self, authorization):
        return None

    async def fetch_recommendations(self, **kwargs):
        return [
            {
                "id": "p1",
                "name": "Netflix Premium",
                "slug": "netflix-premium",
                "price": 320,
                "category": "Streaming",
                "url": "/product/netflix-premium",
                "reason": "Popular in Streaming",
                "availablePlans": [{"name": "1 Month", "price": 320}],
            }
        ]

    async def fetch_store_context(self):
        return {
            "paymentMethods": [{"name": "bKash", "slug": "bkash", "gatewayType": "manual"}],
            "walletCreditsSupported": True,
            "categories": [],
        }


class StubGeminiWithKey:
    def __init__(self, text="Want a quick breakdown of the 1-month vs 3-month Netflix plan?"):
        self.settings = SimpleNamespace(gemini_api_key="test-key")
        self._text = text
        self.models = SimpleNamespace(generate_content=self._generate)

    def _get_client(self):
        return self

    def _model_candidates(self):
        return ["gemini-3.5-flash-lite"]

    def _generate(self, model, contents, config):
        return SimpleNamespace(text=self._text)


def make_settings(**overrides):
    values = {
        "GEMINI_API_KEY": "",
        "CLIENT_URL": "http://localhost:5173",
        "HEXA_API_URL": "http://localhost:4000",
    }
    values.update(overrides)
    return Settings(**values)


def test_behavior_analyzer_detects_checkout_hesitation():
    sig = analyze_user_behavior(
        BehaviorRequest(
            page="/checkout",
            recentPages=["/product/netflix-premium", "/cart", "/checkout"],
            visitCount=2,
            dwellSeconds=12,
            cartItemCount=1,
            cartProductIds=["p1"],
        )
    )
    assert sig.intent == "checkout_hesitation"
    assert sig.badge == "Checkout Help"


def test_behavior_analyzer_detects_repeat_product_interest():
    sig = analyze_user_behavior(
        BehaviorRequest(
            page="/product/canva-pro",
            recentPages=["/", "/product/canva-pro", "/products", "/product/canva-pro"],
            visitCount=2,
            guestViewProductIds=["p2"],
        )
    )
    assert sig.intent == "repeat_product_interest"
    assert "Canva Pro" in sig.default_message
    assert sig.search_hint == "Canva Pro"


def test_behavior_analyzer_detects_support_friction():
    sig = analyze_user_behavior(
        BehaviorRequest(
            page="/account?tab=support",
            recentPages=["/account?tab=orders", "/account?tab=support"],
            dwellSeconds=5,
        )
    )
    assert sig.intent == "support_friction"
    assert sig.action == "assist"


def test_behavior_analyzer_stays_silent_on_casual_page_visits():
    assert analyze_user_behavior(BehaviorRequest(page="/products?category=streaming", dwellSeconds=0)).action == "silent"
    assert analyze_user_behavior(BehaviorRequest(page="/checkout", visitCount=1, dwellSeconds=0)).action == "silent"
    assert analyze_user_behavior(BehaviorRequest(page="/product/netflix-premium", visitCount=1, dwellSeconds=0)).action == "silent"


def test_behavior_route_returns_gemini_nudge_with_product_context():
    app = create_app(
        settings=make_settings(),
        gemini_service=StubGeminiWithKey(),
        hexa_api_service=FakeBehaviorContextService(),
    )
    client = TestClient(app)

    response = client.post(
        "/api/behavior",
        json={
            "page": "/product/netflix-premium",
            "recentPages": ["/", "/product/netflix-premium"],
            "visitCount": 2,
            "dwellSeconds": 12,
            "cartItemCount": 0,
            "guestViewProductIds": ["p1"],
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["intent"] == "repeat_product_interest"
    assert body["source"] == "gemini"
    assert body["products"][0]["slug"] == "netflix-premium"


def test_behavior_route_falls_back_gracefully_without_gemini_key():
    app = create_app(
        settings=make_settings(GEMINI_API_KEY=""),
        hexa_api_service=FakeBehaviorContextService(),
    )
    client = TestClient(app)

    response = client.post(
        "/api/behavior",
        json={
            "page": "/cart",
            "recentPages": ["/checkout", "/cart"],
            "dwellSeconds": 12,
            "cartItemCount": 2,
            "cartProductIds": ["p1"],
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["intent"] == "cart_hesitation"
    assert body["action"] == "assist"
    assert body["source"] == "behavior-engine"
    assert "cart items" in body["message"]


def test_behavior_route_respects_shown_intents_and_cooldown():
    app = create_app(
        settings=make_settings(GEMINI_API_KEY=""),
        hexa_api_service=FakeBehaviorContextService(),
    )
    client = TestClient(app)

    repeated = client.post(
        "/api/behavior",
        json={
            "page": "/checkout",
            "recentPages": ["/cart", "/checkout"],
            "visitCount": 2,
            "dwellSeconds": 15,
            "shownIntents": ["checkout_hesitation"],
        },
    )
    assert repeated.status_code == 200
    assert repeated.json()["action"] == "silent"

    cooled = client.post(
        "/api/behavior",
        json={
            "page": "/checkout",
            "recentPages": ["/cart", "/checkout"],
            "visitCount": 2,
            "dwellSeconds": 15,
            "lastNudgeSecondsAgo": 45,
        },
    )
    assert cooled.status_code == 200
    assert cooled.json()["action"] == "silent"


def test_chat_route_forwards_behavior_journey_into_runtime_context():
    captured = []

    class CaptureGemini:
        async def generate_reply_with_meta(self, message, history, runtime_context):
            captured.append(runtime_context)
            return "Here is the comparison.", "gemini-3.5-flash-lite"

    app = create_app(
        settings=make_settings(),
        gemini_service=CaptureGemini(),
        hexa_api_service=FakeBehaviorContextService(),
    )
    client = TestClient(app)

    res = client.post(
        "/api/chat",
        json={
            "message": "Compare plans please",
            "page": "/products?category=streaming",
            "recentPages": ["/product/netflix-premium", "/checkout", "/products?category=streaming"],
        },
    )

    assert res.status_code == 200
    assert "Observed Customer Browsing Behavior" in captured[0]
    assert "/checkout" in captured[0]
