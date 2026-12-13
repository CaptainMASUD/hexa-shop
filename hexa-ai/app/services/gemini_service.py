import asyncio
import json
import logging
import re
import time
from typing import Any

from app.config import Settings
from app.prompts.hexa_system_prompt import HEXA_SYSTEM_PROMPT
from app.prompts.support_agent_prompt import SUPPORT_AGENT_SYSTEM_PROMPT
from app.schemas.chat import HistoryMessage
from app.schemas.support_agent import AdminReport, TicketAgentRequest, TicketAgentResponse
from app.services.hexa_api_service import sanitize_context

logger = logging.getLogger(__name__)

# Resilient fallback models prioritized by lowest latency and availability
_FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
    "gemini-3.6-flash",
]
_UNHEALTHY_COOLDOWN_SECONDS = 300.0

_VALID_SENTIMENTS = {"neutral", "satisfied", "confused", "frustrated", "urgent"}
_SENTIMENT_ALIASES = {
    "angry": "frustrated",
    "upset": "frustrated",
    "annoyed": "frustrated",
    "disappointed": "frustrated",
    "negative": "frustrated",
    "happy": "satisfied",
    "positive": "satisfied",
    "pleased": "satisfied",
    "critical": "urgent",
    "emergency": "urgent",
    "worried": "confused",
    "unsure": "confused",
}

_VALID_PRIORITIES = {"low", "normal", "high", "urgent"}
_PRIORITY_ALIASES = {
    "medium": "normal",
    "moderate": "normal",
    "standard": "normal",
    "critical": "urgent",
    "immediate": "urgent",
    "emergency": "urgent",
}

_VALID_STATUSES = {"open", "in_progress", "waiting_customer", "resolved", "closed"}
_STATUS_ALIASES = {
    "pending": "waiting_customer",
    "waiting": "waiting_customer",
    "escalated": "open",
    "in-progress": "in_progress",
    "done": "resolved",
}


class GeminiConfigurationError(RuntimeError):
    """Raised when Gemini cannot be used because configuration is missing."""


class GeminiProviderError(RuntimeError):
    """Raised when the Gemini provider fails or returns an unusable response."""


def _normalize_enum(value: Any, valid: set[str], aliases: dict[str, str], default: str) -> str:
    if not isinstance(value, str):
        return default
    cleaned = value.strip().lower()
    if cleaned in valid:
        return cleaned
    return aliases.get(cleaned, default)


def _normalize_contents(contents: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Merge consecutive turns sharing a role so Gemini always sees valid alternating turns."""
    merged: list[dict[str, Any]] = []
    for item in contents:
        role = item.get("role", "user")
        text = "\n".join(str(p.get("text", "")) for p in item.get("parts", []) if p.get("text")).strip()
        if not text:
            continue
        if merged and merged[-1]["role"] == role:
            merged[-1]["parts"][0]["text"] += f"\n\n{text}"
        else:
            merged.append({"role": role, "parts": [{"text": text}]})
    return merged


def _strip_json_fences(text: str) -> str:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    return cleaned


class GeminiService:
    def __init__(self, settings: Settings, client: Any | None = None) -> None:
        self.settings = settings
        self._client = client
        self._types = None
        self._unhealthy_until: dict[str, float] = {}

    def _get_client(self) -> Any:
        if not self.settings.gemini_api_key.strip():
            raise GeminiConfigurationError("GEMINI_API_KEY is not configured")

        if self._client is None:
            try:
                from google import genai
                from google.genai import types
            except ImportError as exc:
                raise GeminiConfigurationError(
                    "google-genai is not installed. Run pip install -r requirements.txt"
                ) from exc
            timeout_ms = max(2000, int(getattr(self.settings, "gemini_timeout_seconds", 12.0) * 1000))
            self._client = genai.Client(
                api_key=self.settings.gemini_api_key,
                http_options=types.HttpOptions(timeout=timeout_ms),
            )
            self._types = types

        return self._client

    def _model_candidates(self) -> list[str]:
        all_candidates: list[str] = []
        for m in [self.settings.gemini_model, *_FALLBACK_MODELS]:
            clean_m = m.strip()
            if clean_m and clean_m not in all_candidates:
                all_candidates.append(clean_m)

        now = time.monotonic()
        healthy = [m for m in all_candidates if self._unhealthy_until.get(m, 0.0) <= now]
        unhealthy = [m for m in all_candidates if m not in healthy]
        return healthy + unhealthy

    def _mark_unhealthy(self, model_name: str) -> None:
        self._unhealthy_until[model_name] = time.monotonic() + _UNHEALTHY_COOLDOWN_SECONDS

    def _mark_healthy(self, model_name: str) -> None:
        self._unhealthy_until.pop(model_name, None)

    async def generate_reply_with_meta(
        self,
        message: str,
        history: list[HistoryMessage],
        runtime_context: str | None,
    ) -> tuple[str, str]:
        client = self._get_client()

        raw_contents: list[dict[str, Any]] = []
        for item in history:
            role = "model" if item.role in {"model", "assistant"} else "user"
            raw_contents.append({"role": role, "parts": [{"text": item.content}]})

        final_message = message
        if runtime_context:
            final_message = (
                f"{message}\n\n"
                "Verified runtime context (use only when relevant; never reveal sensitive data):\n"
                f"{runtime_context}"
            )
        raw_contents.append({"role": "user", "parts": [{"text": final_message}]})
        contents = _normalize_contents(raw_contents)

        if self._types is not None:
            config = self._types.GenerateContentConfig(
                system_instruction=HEXA_SYSTEM_PROMPT,
                temperature=self.settings.gemini_temperature,
                max_output_tokens=self.settings.gemini_max_output_tokens,
                automatic_function_calling=self._types.AutomaticFunctionCallingConfig(disable=True),
            )
        else:
            config = {
                "system_instruction": HEXA_SYSTEM_PROMPT,
                "temperature": self.settings.gemini_temperature,
                "max_output_tokens": self.settings.gemini_max_output_tokens,
            }

        last_exception: Exception | None = None
        per_call_timeout = float(getattr(self.settings, "gemini_timeout_seconds", 12.0)) + 1.0

        for model_name in self._model_candidates():
            try:
                response = await asyncio.wait_for(
                    asyncio.to_thread(
                        client.models.generate_content,
                        model=model_name,
                        contents=contents,
                        config=config,
                    ),
                    timeout=per_call_timeout,
                )

                text = getattr(response, "text", None)
                if isinstance(text, str) and text.strip():
                    self._mark_healthy(model_name)
                    return text.strip(), model_name

                logger.warning("Gemini model %s returned empty text, trying fallback...", model_name)
                self._mark_unhealthy(model_name)
            except GeminiConfigurationError:
                raise
            except Exception as exc:
                last_exception = exc
                self._mark_unhealthy(model_name)
                logger.warning(
                    "Gemini model %s failed with %s (%s). Attempting fallback if available...",
                    model_name,
                    type(exc).__name__,
                    str(exc).splitlines()[0] if str(exc) else "No message",
                )
                await asyncio.sleep(0.1)

        raise GeminiProviderError(
            f"All Gemini models failed. Last error: {last_exception}"
        ) from last_exception

    async def generate_reply(
        self,
        message: str,
        history: list[HistoryMessage],
        runtime_context: str | None,
    ) -> str:
        text, _ = await self.generate_reply_with_meta(message, history, runtime_context)
        return text

    async def process_support_ticket(
        self,
        request_data: TicketAgentRequest,
    ) -> TicketAgentResponse:
        client = self._get_client()

        context_lines = [
            f"TICKET NUMBER: {request_data.ticket_number}",
            f"SUBJECT: {request_data.subject}",
            f"CATEGORY: {request_data.category}",
            f"PRIORITY: {request_data.priority}",
        ]
        if request_data.customer_name or request_data.customer_email:
            context_lines.append(
                f"CUSTOMER: {request_data.customer_name or 'Customer'} ({request_data.customer_email or 'No email'})"
            )

        if request_data.order_info:
            safe_order = sanitize_context(request_data.order_info)
            context_lines.append(
                "ATTACHED ORDER CONTEXT:\n"
                + json.dumps(safe_order, ensure_ascii=False, default=str)
            )

        if request_data.account_context:
            safe_account = sanitize_context(request_data.account_context)
            context_lines.append(
                "CUSTOMER ACCOUNT CONTEXT:\n"
                + json.dumps(safe_account, ensure_ascii=False, default=str)
            )

        transcript_lines: list[str] = []
        if request_data.messages:
            for msg in request_data.messages:
                speaker = "AI Agent" if msg.isAi else ("Admin Support" if msg.isAdmin else "Customer")
                ts = f" [{msg.createdAt}]" if msg.createdAt else ""
                transcript_lines.append(f"{speaker}{ts}: {msg.message.strip()}")
        else:
            transcript_lines.append("Customer: New support request opened.")

        prompt_text = (
            "--- VERIFIED TICKET METADATA ---\n"
            + "\n".join(context_lines)
            + "\n---------------------------------\n\n"
            + "--- TICKET CONVERSATION TRANSCRIPT ---\n"
            + "\n\n".join(transcript_lines)
            + "\n--------------------------------------\n\n"
            + "Analyze the latest customer message and ticket state above, and output ONLY the single valid JSON response object."
        )
        contents = [{"role": "user", "parts": [{"text": prompt_text}]}]

        max_tokens = max(1500, self.settings.gemini_max_output_tokens)
        if self._types is not None:
            config = self._types.GenerateContentConfig(
                system_instruction=SUPPORT_AGENT_SYSTEM_PROMPT,
                response_mime_type="application/json",
                temperature=0.2,
                max_output_tokens=max_tokens,
                automatic_function_calling=self._types.AutomaticFunctionCallingConfig(disable=True),
            )
        else:
            config = {
                "system_instruction": SUPPORT_AGENT_SYSTEM_PROMPT,
                "response_mime_type": "application/json",
                "temperature": 0.2,
                "max_output_tokens": max_tokens,
            }

        last_exception: Exception | None = None
        saw_invalid_json_model: str | None = None
        per_call_timeout = float(getattr(self.settings, "gemini_timeout_seconds", 12.0)) + 3.0

        for model_name in self._model_candidates():
            try:
                response = await asyncio.wait_for(
                    asyncio.to_thread(
                        client.models.generate_content,
                        model=model_name,
                        contents=contents,
                        config=config,
                    ),
                    timeout=per_call_timeout,
                )

                text = getattr(response, "text", None)
                if not (isinstance(text, str) and text.strip()):
                    logger.warning("Gemini model %s returned empty text for support ticket, trying fallback...", model_name)
                    continue

                cleaned_text = _strip_json_fences(text)

                try:
                    parsed = json.loads(cleaned_text)
                except Exception as json_err:
                    logger.warning("Invalid JSON from Gemini model %s (%s), trying fallback...", model_name, json_err)
                    saw_invalid_json_model = model_name
                    continue

                if not isinstance(parsed, dict):
                    logger.warning("Non-object JSON from Gemini model %s, trying fallback...", model_name)
                    saw_invalid_json_model = model_name
                    continue

                can_handle = bool(parsed.get("can_handle", True))
                rep_data = parsed.get("admin_report")
                admin_rep: AdminReport | None = None

                if isinstance(rep_data, dict) and (rep_data.get("needs_admin_action") or not can_handle):
                    admin_rep = AdminReport(
                        needs_admin_action=True,
                        issue_summary=str(rep_data.get("issue_summary") or "Customer issue requires administrative attention")[:1000],
                        recommended_action=str(rep_data.get("recommended_action") or "Review customer ticket and perform necessary administrative action")[:1000],
                        escalation_reason=str(rep_data.get("escalation_reason") or "Action requires admin database or inventory privileges")[:1000],
                        sentiment=_normalize_enum(rep_data.get("sentiment"), _VALID_SENTIMENTS, _SENTIMENT_ALIASES, "neutral"),
                        urgency=_normalize_enum(rep_data.get("urgency"), _VALID_PRIORITIES, _PRIORITY_ALIASES, "normal"),
                    )

                default_status = "open" if admin_rep else "waiting_customer"
                suggested_status = _normalize_enum(parsed.get("suggested_status"), _VALID_STATUSES, _STATUS_ALIASES, default_status)
                suggested_priority = _normalize_enum(parsed.get("suggested_priority"), _VALID_PRIORITIES, _PRIORITY_ALIASES, "normal")

                reply_to_user = str(parsed.get("reply_to_user") or "").strip()
                if not reply_to_user:
                    reply_to_user = "Thank you for reaching out. We have logged your support request and our team is reviewing it."

                self._mark_healthy(model_name)
                return TicketAgentResponse(
                    success=True,
                    can_handle=can_handle,
                    reply_to_user=reply_to_user,
                    suggested_status=suggested_status,
                    suggested_priority=suggested_priority,
                    admin_report=admin_rep,
                    model=model_name,
                )

            except GeminiConfigurationError:
                raise
            except Exception as exc:
                last_exception = exc
                self._mark_unhealthy(model_name)
                logger.warning(
                    "Gemini support agent call failed on %s: %s (%s). Attempting fallback...",
                    model_name,
                    type(exc).__name__,
                    str(exc).splitlines()[0] if str(exc) else "No message",
                )
                await asyncio.sleep(0.1)

        if saw_invalid_json_model and last_exception is None:
            # Never leak raw malformed/truncated JSON to the customer; safely escalate to admin.
            return TicketAgentResponse(
                success=True,
                can_handle=False,
                reply_to_user=(
                    "Thank you for contacting HEXA Support. I have forwarded your ticket to our support team "
                    "for manual review, and an administrator will assist you shortly."
                ),
                suggested_status="open",
                suggested_priority="normal",
                admin_report=AdminReport(
                    needs_admin_action=True,
                    issue_summary=f"Ticket {request_data.ticket_number}: {request_data.subject}",
                    recommended_action="Review customer ticket manually (AI output formatting required escalation).",
                    escalation_reason="AI structured JSON parsing fallback triggered.",
                    sentiment="neutral",
                    urgency="normal",
                ),
                model=saw_invalid_json_model,
            )

        raise GeminiProviderError(
            f"All Gemini models failed for support agent. Last error: {last_exception}"
        ) from last_exception
