import asyncio
import json
import logging
import re
import time
from dataclasses import dataclass
from typing import Any
from urllib.parse import parse_qs, urlparse

from app.schemas.chat import BehaviorRequest, BehaviorResponse, RecommendedProduct

logger = logging.getLogger(__name__)

_NUDGE_CACHE_TTL_SECONDS = 90.0
_GEMINI_BEHAVIOR_TIMEOUT_SECONDS = 4.5

_BEHAVIOR_SYSTEM_PROMPT = """
You are a live shopping & support specialist agent at HEXA Shop.
Write ONE short, warm, natural floating speech bubble (1-2 concise sentences, max 155 characters)
responding directly to the user's current browsing behavior and real HEXA catalog/payment data.

Rules:
- Talk like a helpful human specialist ("Looks like you're comparing...", "Want me to break down the 3-month plan?").
- NO emojis, NO markdown links, NO exclamation spam, NO robotic boilerplate.
- Never invent prices, discounts, stock, or merchant numbers.
- NEVER ask the user to send, paste, or drop a Transaction ID (TrxID), OTP, PIN, or password in chat (customers submit TrxID only in the Checkout/Wallet form itself).
- Return plain conversational text only.
""".strip()


@dataclass
class BehaviorSignal:
    intent: str
    action: str
    badge: str
    default_message: str
    suggested_prompt: str
    search_hint: str | None = None
    category_hint: str | None = None


def _clean_slug_label(slug: str) -> str:
    parts = [p for p in slug.replace("_", "-").split("-") if p]
    return " ".join(part.capitalize() for part in parts)


def analyze_user_behavior(payload: BehaviorRequest) -> BehaviorSignal:
    """
    Infer customer intent & behavioral state from current route, navigation history,
    dwell/revisit signals, cart state, and viewed items.
    """
    parsed = urlparse(payload.page or "/")
    path = (parsed.path or "/").lower()
    qs = parse_qs(parsed.query)
    recent = [urlparse(p).path.lower() for p in (payload.recentPages or [])]
    first_name = (payload.userName or "").strip().split(" ")[0]
    name_prefix = f"Hey {first_name} — " if first_name else ""

    visited_checkout_before = any("/checkout" in r or "/cart" in r for r in recent[:-1])
    visited_offers_before = any("/offers" in r for r in recent)
    product_views_in_trail = [r for r in recent if r.startswith("/product/")]
    distinct_products_viewed = len(set(product_views_in_trail)) + len(payload.guestViewProductIds)

    # 1. Checkout page or cart abandonment / hesitation pattern
    if path.startswith("/checkout"):
        if payload.visitCount >= 2 or payload.dwellSeconds >= 10:
            return BehaviorSignal(
                intent="checkout_hesitation",
                action="assist",
                badge="Checkout Help",
                default_message=(
                    f"{name_prefix}Need a quick hand finishing checkout? I can explain Wallet pay or TrxID verification."
                ),
                suggested_prompt="How does payment verification work at checkout?",
            )
        return BehaviorSignal(
            intent="checkout_active",
            action="assist",
            badge="Checkout Help",
            default_message=f"{name_prefix}At checkout? Ask me about active payment options or instant Wallet pay.",
            suggested_prompt="What payment methods are currently available?",
        )

    if path.startswith("/cart"):
        if payload.cartItemCount > 0:
            return BehaviorSignal(
                intent="cart_ready",
                action="assist",
                badge="Cart Ready",
                default_message=(
                    f"{name_prefix}Your cart has {payload.cartItemCount} "
                    f"{'item' if payload.cartItemCount == 1 else 'items'} ready. Want me to check payment or bundle savings?"
                ),
                suggested_prompt="Which payment method is fastest for my cart?",
            )
        return BehaviorSignal(
            intent="empty_cart_discovery",
            action="recommend",
            badge="Quick Pick",
            default_message="Cart is empty right now — tell me what subscription or tool you're hunting for.",
            suggested_prompt="What are the most popular subscriptions right now?",
        )

    # 2. Cart-in-hand hesitation while browsing away from cart/checkout
    if payload.cartItemCount > 0 and visited_checkout_before and not path.startswith("/account"):
        return BehaviorSignal(
            intent="checkout_hesitation",
            action="assist",
            badge="Still Deciding?",
            default_message=(
                f"{name_prefix}Still weighing your cart items? Ask me to compare plans or check Wallet top-up speed."
            ),
            suggested_prompt="Help me decide on the items in my cart",
        )

    # 3. Product detail page: detect repeat revisit vs active comparison vs deal hunt
    if path.startswith("/product/"):
        slug = path.replace("/product/", "").strip("/").split("/")[0]
        label = _clean_slug_label(slug) or "this product"
        if payload.visitCount >= 2:
            return BehaviorSignal(
                intent="repeat_product_interest",
                action="recommend",
                badge="Plan Compare",
                default_message=f"{name_prefix}Back looking at {label}? Want me to compare the 1-month vs longer-term value?",
                suggested_prompt=f"Compare available plans and value for {label}",
                search_hint=label,
            )
        if visited_offers_before:
            return BehaviorSignal(
                intent="deal_hunting",
                action="recommend",
                badge="Best Value",
                default_message=f"Checking {label} after viewing offers? I can check if any combo or longer tier saves more.",
                suggested_prompt=f"What is the best value option for {label}?",
                search_hint=label,
            )
        return BehaviorSignal(
            intent="product_evaluation",
            action="recommend",
            badge="Plan Guide",
            default_message=f"Viewing {label}? Ask me about plan durations, instant delivery, or device limits.",
            suggested_prompt=f"Tell me the plans and prices for {label}",
            search_hint=label,
        )

    # 4. Support / refund friction
    if path.startswith("/account"):
        tab = (qs.get("tab", [""])[0] or "").lower()
        if tab in {"support", "refunds"}:
            return BehaviorSignal(
                intent="support_friction",
                action="assist",
                badge="Instant Help",
                default_message=f"{name_prefix}Tell me what went wrong before opening a ticket — I can check it right away.",
                suggested_prompt="Help me troubleshoot an order or subscription issue",
            )
        if tab == "subscriptions":
            return BehaviorSignal(
                intent="subscription_management",
                action="assist",
                badge="Renewal Help",
                default_message="Managing active plans? Ask me about renewals, expiry dates, or upgrading tiers.",
                suggested_prompt="Check my subscription renewal options",
            )
        if tab == "orders":
            return BehaviorSignal(
                intent="order_tracking",
                action="assist",
                badge="Order Status",
                default_message="Checking on an order? Ask where delivered credentials appear or how verification works.",
                suggested_prompt="Where do my delivered order details appear?",
            )
        return BehaviorSignal(
            intent="account_management",
            action="nudge",
            badge="Account Help",
            default_message="Need a hand with orders, Wallet balance, or referrals? Ask me right here.",
            suggested_prompt="Summarize my account and active subscriptions",
        )

    # 5. Wallet top-up exploration
    if path.startswith("/wallet"):
        return BehaviorSignal(
            intent="wallet_topup_intent",
            action="assist",
            badge="Wallet Guide",
            default_message="Topping up HEXA Wallet? Ask which active payment methods work or how fast credits post.",
            suggested_prompt="How do I buy Wallet credits and how long does approval take?",
        )

    # 6. Offers / bundles
    if path.startswith("/offers"):
        return BehaviorSignal(
            intent="deal_hunting",
            action="recommend",
            badge="Bundle Deals",
            default_message="Checking combo deals? Tell me which apps you use and I will match the best bundle.",
            suggested_prompt="Which bundle offers give the best savings right now?",
        )

    # 7. Catalog / category / search comparison
    if path.startswith("/products"):
        category = (qs.get("category", [""])[0] or "").strip().lower()
        search_q = (qs.get("search", [""])[0] or "").strip()
        if search_q:
            return BehaviorSignal(
                intent="active_search",
                action="recommend",
                badge="Search Assist",
                default_message=f'Searching for "{search_q}"? I can point you right to the best matching plan.',
                suggested_prompt=f"Find the best {search_q} plans available",
                search_hint=search_q,
                category_hint=category or None,
            )
        if distinct_products_viewed >= 2:
            return BehaviorSignal(
                intent="comparison_shopping",
                action="recommend",
                badge="Comparison",
                default_message="Comparing a few products? Tell me your budget or top priority and I will narrow it down.",
                suggested_prompt="Compare the products I was just looking at",
                category_hint=category or None,
            )
        if category:
            cat_label = _clean_slug_label(category)
            return BehaviorSignal(
                intent="browsing_category",
                action="recommend",
                badge=cat_label,
                default_message=f"Browsing {cat_label}? Ask me for pricing tiers or top picks in this category.",
                suggested_prompt=f"What are the top {cat_label} plans right now?",
                category_hint=category,
            )
        return BehaviorSignal(
            intent="catalog_browsing",
            action="recommend",
            badge="Catalog Guide",
            default_message="Looking around the catalog? Tell me what app or game you need and I will shortlist options.",
            suggested_prompt="Recommend popular subscriptions based on what I've viewed",
        )

    # 8. Home landing / returning shopper
    if distinct_products_viewed > 0 or payload.cartItemCount > 0:
        return BehaviorSignal(
            intent="returning_interest",
            action="recommend",
            badge="Picked For You",
            default_message=f"{name_prefix}Welcome back! Want to pick up where you left off on the plans you checked?",
            suggested_prompt="What do you recommend based on what I recently viewed?",
        )

    return BehaviorSignal(
        intent="first_visit",
        action="nudge",
        badge="HEXA Concierge",
        default_message=f"{name_prefix}Looking for a subscription, software key, or game top-up? Ask me anything.",
        suggested_prompt="What services and subscriptions can I buy here?",
    )


def format_behavior_context_for_chat(page: str | None, recent_pages: list[str]) -> str | None:
    """Summarize recent browsing path so /api/chat understands user journey behavior."""
    if not recent_pages and not page:
        return None
    req = BehaviorRequest(page=page or "/", recentPages=recent_pages[-10:])
    sig = analyze_user_behavior(req)
    trail = " -> ".join(recent_pages[-6:]) if recent_pages else (page or "/")
    return (
        "Observed Customer Browsing Behavior (Python Behavior Engine):\n"
        f"- Inferred intent: {sig.intent} (badge: {sig.badge})\n"
        f"- Recent navigation trail: {trail}\n"
        "- Act naturally on this journey context (e.g., compare plans if browsing repeatedly, guide payment/verification cleanly if on checkout/wallet, troubleshoot warmly if on support)."
    )


class BehaviorService:
    """Combines deterministic Python behavioral analytics with live DB context and fast cached Gemini phrasing."""

    def __init__(self) -> None:
        self._cache: dict[str, tuple[float, BehaviorResponse]] = {}

    async def build_nudge(
        self,
        payload: BehaviorRequest,
        *,
        authorization: str | None,
        hexa_api_service: Any,
        gemini_service: Any,
    ) -> BehaviorResponse:
        signal = analyze_user_behavior(payload)

        cache_key = "|".join([
            signal.intent,
            payload.page[:120],
            str(min(payload.visitCount, 3)),
            str(payload.cartItemCount > 0),
            ",".join(payload.cartProductIds[:3]),
            ",".join(payload.guestViewProductIds[:3]),
            "auth" if authorization else "guest",
        ])
        now = time.monotonic()
        cached = self._cache.get(cache_key)
        if cached and now < cached[0]:
            return cached[1]

        # Fetch live catalog / payment context concurrently only when helpful for the intent.
        recs: list[dict[str, Any]] = []
        store_ctx: dict[str, Any] | None = None
        tasks = []
        fetch_recs = signal.action == "recommend" or bool(payload.cartProductIds or payload.guestViewProductIds or signal.search_hint)
        if fetch_recs and hasattr(hexa_api_service, "fetch_recommendations"):
            tasks.append(
                hexa_api_service.fetch_recommendations(
                    authorization=authorization,
                    category=signal.category_hint,
                    search=signal.search_hint,
                    cart_product_ids=payload.cartProductIds,
                    guest_view_product_ids=payload.guestViewProductIds,
                )
            )
        else:
            tasks.append(asyncio.sleep(0, result=[]))

        if signal.intent in {"checkout_hesitation", "checkout_active", "wallet_topup_intent", "cart_ready"} and hasattr(hexa_api_service, "fetch_store_context"):
            tasks.append(hexa_api_service.fetch_store_context())
        else:
            tasks.append(asyncio.sleep(0, result=None))

        try:
            recs, store_ctx = await asyncio.gather(*tasks)
        except Exception as exc:
            logger.debug("Behavior DB context lookup skipped: %s", type(exc).__name__)
            recs, store_ctx = [], None

        products: list[RecommendedProduct] = []
        for prod in (recs or [])[:2]:
            try:
                products.append(
                    RecommendedProduct(
                        id=str(prod.get("id") or prod.get("_id") or ""),
                        name=str(prod.get("name") or "Product"),
                        slug=str(prod.get("slug") or ""),
                        price=float(prod.get("price") or 0),
                        regularPrice=float(prod.get("regularPrice")) if prod.get("regularPrice") is not None else None,
                        salePrice=float(prod.get("salePrice")) if prod.get("salePrice") is not None else None,
                        image=str(prod.get("image") or ""),
                        category=str(prod.get("category") or "Digital Products"),
                        url=str(prod.get("url") or f"/product/{prod.get('slug', '')}"),
                        reason=str(prod.get("reason") or "Matched to your browsing"),
                        availablePlans=prod.get("availablePlans") or [],
                    )
                )
            except Exception:
                continue

        message = signal.default_message
        source = "behavior-engine"

        # Let Gemini craft natural contextual phrasing when configured and API key is present
        settings = getattr(gemini_service, "settings", None)
        has_api_key = bool(settings and str(getattr(settings, "gemini_api_key", "")).strip())
        if has_api_key and signal.intent != "first_visit":
            ai_prompt = (
                f"Detected behavior intent: {signal.intent}\n"
                f"Current page: {payload.page}\n"
                f"Recent pages: {payload.recentPages[-5:]}\n"
                f"Visit count on page: {payload.visitCount}, cart items: {payload.cartItemCount}\n"
                f"Customer first name: {(payload.userName or '').split(' ')[0] or 'Guest'}\n"
            )
            if products:
                compact_prods = [{"name": p.name, "price": p.price, "plans": p.availablePlans[:3]} for p in products]
                ai_prompt += f"Relevant real catalog products: {json.dumps(compact_prods, ensure_ascii=False)}\n"
            if store_ctx and store_ctx.get("paymentMethods"):
                pm_names = [pm.get("name") for pm in store_ctx["paymentMethods"] if pm.get("name")]
                ai_prompt += f"Active payment methods: {pm_names}\n"
            ai_prompt += f"Goal: Write 1 natural short agent speech bubble (max 155 chars) helping them with '{signal.suggested_prompt}'."

            try:
                generated = await self._generate_short_nudge(gemini_service, ai_prompt)
                if generated:
                    message = generated
                    source = "gemini"
            except Exception as exc:
                logger.debug("Using deterministic behavior nudge fallback: %s", type(exc).__name__)

        result = BehaviorResponse(
            success=True,
            intent=signal.intent,
            action=signal.action,  # type: ignore[arg-type]
            badge=signal.badge,
            message=message,
            suggestedPrompt=signal.suggested_prompt,
            products=products,
            source=source,
        )

        # Keep cache bounded so long-running processes stay lean
        if len(self._cache) > 200:
            self._cache.clear()
        self._cache[cache_key] = (time.monotonic() + _NUDGE_CACHE_TTL_SECONDS, result)
        return result

    async def _generate_short_nudge(self, gemini_service: Any, prompt: str) -> str | None:
        if not hasattr(gemini_service, "_get_client") or not hasattr(gemini_service, "_model_candidates"):
            return None

        client = gemini_service._get_client()
        types_mod = getattr(gemini_service, "_types", None)
        if types_mod is not None:
            config: Any = types_mod.GenerateContentConfig(
                system_instruction=_BEHAVIOR_SYSTEM_PROMPT,
                temperature=0.4,
                max_output_tokens=90,
                automatic_function_calling=types_mod.AutomaticFunctionCallingConfig(disable=True),
            )
        else:
            config = {
                "system_instruction": _BEHAVIOR_SYSTEM_PROMPT,
                "temperature": 0.4,
                "max_output_tokens": 90,
            }
        model_name = gemini_service._model_candidates()[0]
        response = await asyncio.wait_for(
            asyncio.to_thread(
                client.models.generate_content,
                model=model_name,
                contents=[{"role": "user", "parts": [{"text": prompt}]}],
                config=config,
            ),
            timeout=_GEMINI_BEHAVIOR_TIMEOUT_SECONDS,
        )
        text = getattr(response, "text", None)
        if not isinstance(text, str) or not text.strip():
            return None
        cleaned = re.sub(r"\s+", " ", text).strip().strip('"').strip("'")
        # Strip any markdown link wrappers or accidental emojis for clean floating bubble copy
        cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", cleaned)
        return cleaned[:200]
