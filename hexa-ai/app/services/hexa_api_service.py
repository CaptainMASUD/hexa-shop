import json
import logging
import time
from typing import Any

import httpx

from app.config import Settings

logger = logging.getLogger(__name__)

_SENSITIVE_KEYS = {
    "password",
    "passwordhash",
    "passwordresettoken",
    "pin",
    "profilepin",
    "screencode",
    "credentials",
    "credential",
    "deliverycredentials",
    "encryptedpayload",
    "licensekey",
    "activationcode",
    "apikey",
    "accesstoken",
    "refreshtoken",
    "resettoken",
    "verificationtoken",
    "emailverificationtoken",
    "secret",
    "secretkey",
    "accountnumber",
    "accountname",
    "branchname",
    "routingnumber",
    "iban",
    "swiftcode",
    "qrcode",
    "instructions",
    "publicconfig",
    "webhooksecret",
    "clientsecret",
    "merchantid",
    "merchantkey",
    "phone",
    "phonenumber",
}

_PUBLIC_PAYMENT_FIELDS = ("name", "slug", "gatewayType", "accountType", "chargeNote")
_PUBLIC_CATEGORY_FIELDS = ("name", "slug", "url")
_STORE_CONTEXT_TTL_SECONDS = 60.0


def sanitize_payment_method(method: dict[str, Any]) -> dict[str, Any] | None:
    """Allow only non-sensitive public payment method summary fields through the AI barrier."""
    if method.get("active") is False:
        return None
    name = str(method.get("name") or "").strip()
    if not name:
        return None
    cleaned: dict[str, Any] = {"name": name}
    for key in _PUBLIC_PAYMENT_FIELDS:
        if key == "name":
            continue
        val = method.get(key)
        if val is not None and str(val).strip():
            cleaned[key] = str(val).strip()
    return cleaned


def _normalize_key(key: str) -> str:
    return "".join(ch for ch in key.lower() if ch.isalnum())


def sanitize_context(value: Any) -> Any:
    """Recursively remove fields that should never be exposed to Gemini."""
    if isinstance(value, dict):
        cleaned: dict[str, Any] = {}
        for key, item in value.items():
            if _normalize_key(str(key)) in _SENSITIVE_KEYS:
                continue
            cleaned[str(key)] = sanitize_context(item)
        return cleaned

    if isinstance(value, list):
        return [sanitize_context(item) for item in value]

    if isinstance(value, (str, int, float, bool)) or value is None:
        return value

    return str(value)


class HexaApiService:
    """Optional bridge to sanitized endpoints on the MERN API."""

    MAX_CONTEXT_BYTES = 8192

    def __init__(self, settings: Settings, client: httpx.AsyncClient | None = None) -> None:
        self.settings = settings
        self._client = client
        self._store_context_cache: dict[str, Any] | None = None
        self._store_context_expires_at: float = 0.0

    async def _get(
        self,
        url: str,
        *,
        headers: dict[str, str] | None = None,
        params: dict[str, str] | None = None,
    ) -> httpx.Response:
        if self._client is not None:
            return await self._client.get(url, headers=headers, params=params)

        async with httpx.AsyncClient(
            timeout=self.settings.hexa_api_timeout_seconds,
            follow_redirects=False,
        ) as client:
            return await client.get(url, headers=headers, params=params)

    async def fetch_account_context(self, authorization: str | None) -> dict[str, Any] | None:
        path = self.settings.hexa_account_context_path.strip()
        if not path or not authorization or not authorization.lower().startswith("bearer "):
            return None
        if "://" in path:
            logger.warning("HEXA_ACCOUNT_CONTEXT_PATH must be a relative API path")
            return None

        url = f"{self.settings.hexa_api_url.rstrip('/')}/{path.lstrip('/')}"
        headers = {"Authorization": authorization}

        try:
            response = await self._get(url, headers=headers)
            if response.status_code in {401, 403}:
                return None
            response.raise_for_status()
            payload = response.json()
        except (httpx.HTTPError, ValueError, TypeError) as exc:
            logger.warning("Unable to retrieve HEXA account context: %s", type(exc).__name__)
            return None

        cleaned = sanitize_context(payload)
        if not isinstance(cleaned, dict):
            return None

        encoded = json.dumps(cleaned, ensure_ascii=False, default=str).encode("utf-8")
        if len(encoded) > self.MAX_CONTEXT_BYTES:
            logger.warning("HEXA account context exceeded safe prompt size and was omitted")
            return {"notice": "Authenticated account context is available but too large to include safely."}

        return cleaned

    async def fetch_recommendations(
        self,
        authorization: str | None = None,
        category: str | None = None,
        current_product_id: str | None = None,
        search: str | None = None,
        cart_product_ids: list[str] | None = None,
        guest_view_product_ids: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        url = f"{self.settings.hexa_api_url.rstrip('/')}/api/v1/engagement/recommendations"
        headers: dict[str, str] = {}
        if authorization and authorization.lower().startswith("bearer "):
            headers["Authorization"] = authorization

        params: dict[str, str] = {"limit": "5"}
        if category:
            params["category"] = category
        if current_product_id:
            params["currentProductId"] = current_product_id
        if search:
            params["search"] = search[:200]
        if cart_product_ids:
            params["cartProductIds"] = ",".join(cart_product_ids)
        if guest_view_product_ids:
            params["guestViewProductIds"] = ",".join(guest_view_product_ids)

        try:
            response = await self._get(url, headers=headers, params=params)
            if response.status_code == 200:
                payload = response.json()
                data = payload.get("data")
                if isinstance(data, list):
                    return [sanitize_context(item) for item in data if isinstance(item, dict)]
        except Exception as exc:
            logger.warning("Unable to fetch recommendations from MERN: %s", type(exc).__name__)

        return []

    async def fetch_store_context(self) -> dict[str, Any] | None:
        """
        Fetch public, strictly allowlisted payment methods and active categories from the DB.
        Applies an explicit field allowlist barrier so merchant account numbers, recipient numbers,
        QR codes, bank branch details, and raw instructions never enter the AI prompt.
        """
        now = time.monotonic()
        if self._store_context_cache is not None and now < self._store_context_expires_at:
            return self._store_context_cache

        base_url = self.settings.hexa_api_url.rstrip("/")
        store_url = f"{base_url}/api/v1/engagement/store-context"
        payment_methods: list[dict[str, Any]] = []
        categories: list[dict[str, Any]] = []
        wallet_supported = True

        try:
            response = await self._get(store_url)
            if response.status_code == 200:
                payload = response.json()
                data = payload.get("data") if isinstance(payload, dict) else None
                if isinstance(data, dict):
                    raw_methods = data.get("paymentMethods") or []
                    for item in raw_methods:
                        if isinstance(item, dict):
                            safe_method = sanitize_payment_method(item)
                            if safe_method:
                                payment_methods.append(safe_method)
                    for cat in data.get("categories") or []:
                        if isinstance(cat, dict) and cat.get("name"):
                            categories.append(
                                {
                                    k: str(cat[k]).strip()
                                    for k in _PUBLIC_CATEGORY_FIELDS
                                    if cat.get(k) is not None and str(cat[k]).strip()
                                }
                            )
                    if "walletCreditsSupported" in data:
                        wallet_supported = bool(data["walletCreditsSupported"])
            elif response.status_code == 404:
                # Backward-compatible fallback to public /payment-methods wrapped in strict field allowlist.
                pm_resp = await self._get(f"{base_url}/api/v1/payment-methods")
                if pm_resp.status_code == 200:
                    pm_payload = pm_resp.json()
                    raw_list = pm_payload.get("data") if isinstance(pm_payload, dict) else None
                    if isinstance(raw_list, list):
                        for item in raw_list:
                            if isinstance(item, dict):
                                safe_method = sanitize_payment_method(item)
                                if safe_method:
                                    payment_methods.append(safe_method)
        except (httpx.HTTPError, ValueError, TypeError) as exc:
            logger.warning("Unable to fetch public storefront context from MERN: %s", type(exc).__name__)
            return None

        if not payment_methods and not categories:
            return None

        result = sanitize_context(
            {
                "paymentMethods": payment_methods,
                "walletCreditsSupported": wallet_supported,
                "categories": categories,
            }
        )
        encoded = json.dumps(result, ensure_ascii=False, default=str).encode("utf-8")
        if len(encoded) > self.MAX_CONTEXT_BYTES:
            logger.warning("Public storefront context exceeded safe prompt size and was omitted")
            return None

        self._store_context_cache = result
        self._store_context_expires_at = time.monotonic() + _STORE_CONTEXT_TTL_SECONDS
        return result
