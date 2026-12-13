import pytest

from app.config import Settings
from app.schemas.chat import HistoryMessage
from app.services.gemini_service import (
    GeminiConfigurationError,
    GeminiProviderError,
    GeminiService,
)


class FakeResponse:
    def __init__(self, text):
        self.text = text


class FakeModels:
    def __init__(self, response=None, error=None):
        self.response = response
        self.error = error
        self.calls = []

    def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        return self.response


class FakeClient:
    def __init__(self, response=None, error=None):
        self.models = FakeModels(response=response, error=error)


def make_settings(**overrides):
    values = {
        "GEMINI_API_KEY": "test-key",
        "GEMINI_MODEL": "gemini-test",
        "CLIENT_URL": "http://localhost:5173",
        "HEXA_API_URL": "http://localhost:4000",
    }
    values.update(overrides)
    return Settings(**values)


@pytest.mark.asyncio
async def test_generate_reply_returns_provider_text_and_maps_history_roles():
    client = FakeClient(response=FakeResponse("Open Wallet Credits."))
    service = GeminiService(make_settings(), client=client)

    result = await service.generate_reply(
        message="How do I buy credits?",
        history=[
            HistoryMessage(role="user", content="Hi"),
            HistoryMessage(role="assistant", content="Hello!"),
        ],
        runtime_context="Current page: /account/wallet/credits",
    )

    assert result == "Open Wallet Credits."
    call = client.models.calls[0]
    assert call["model"] == "gemini-test"
    assert [item["role"] for item in call["contents"]] == ["user", "model", "user"]
    assert "Current page: /account/wallet/credits" in call["contents"][-1]["parts"][0]["text"]


@pytest.mark.asyncio
async def test_missing_api_key_raises_configuration_error_without_calling_provider():
    service = GeminiService(make_settings(GEMINI_API_KEY=""), client=FakeClient())

    with pytest.raises(GeminiConfigurationError):
        await service.generate_reply("Hello", [], None)


@pytest.mark.asyncio
async def test_blank_provider_text_raises_provider_error():
    service = GeminiService(make_settings(), client=FakeClient(response=FakeResponse("   ")))

    with pytest.raises(GeminiProviderError):
        await service.generate_reply("Hello", [], None)


@pytest.mark.asyncio
async def test_provider_exception_is_wrapped():
    service = GeminiService(make_settings(), client=FakeClient(error=RuntimeError("boom")))

    with pytest.raises(GeminiProviderError):
        await service.generate_reply("Hello", [], None)


@pytest.mark.asyncio
async def test_generate_reply_with_meta_reports_fallback_model():
    class FallbackModels:
        def __init__(self):
            self.calls = []

        def generate_content(self, **kwargs):
            self.calls.append(kwargs["model"])
            if kwargs["model"] == "primary-bad":
                raise RuntimeError("unavailable")
            return FakeResponse("Recovered answer")

    class FallbackClient:
        def __init__(self):
            self.models = FallbackModels()

    service = GeminiService(make_settings(GEMINI_MODEL="primary-bad"), client=FallbackClient())
    text, used_model = await service.generate_reply_with_meta("Hello", [], None)
    assert text == "Recovered answer"
    assert used_model == "gemini-3.5-flash-lite"


@pytest.mark.asyncio
async def test_generate_reply_deprioritizes_slow_or_failing_primary_after_failure():
    class FlakyModels:
        def __init__(self):
            self.calls = []

        def generate_content(self, **kwargs):
            self.calls.append(kwargs["model"])
            if kwargs["model"] == "slow-bad":
                raise TimeoutError("timed out")
            return FakeResponse("Fast answer")

    class FlakyClient:
        def __init__(self):
            self.models = FlakyModels()

    service = GeminiService(make_settings(GEMINI_MODEL="slow-bad"), client=FlakyClient())
    text1, model1 = await service.generate_reply_with_meta("First", [], None)
    assert text1 == "Fast answer"
    assert model1 == "gemini-3.5-flash-lite"

    # Second call should skip slow-bad during cooldown and hit gemini-3.5-flash-lite immediately
    text2, model2 = await service.generate_reply_with_meta("Second", [], None)
    assert text2 == "Fast answer"
    assert model2 == "gemini-3.5-flash-lite"
    assert service._client.models.calls == ["slow-bad", "gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]


@pytest.mark.asyncio
async def test_process_support_ticket_never_leaks_broken_json():
    from app.schemas.support_agent import TicketAgentRequest, TicketMessage

    broken_json = '{"can_handle": false, "reply_to_user": "Truncated output'
    service = GeminiService(
        make_settings(),
        client=FakeClient(response=FakeResponse(broken_json)),
    )

    req = TicketAgentRequest(
        ticket_id="t1",
        ticket_number="HX-2001",
        subject="Broken order",
        messages=[TicketMessage(message="Please help")],
    )
    res = await service.process_support_ticket(req)
    assert res.can_handle is False
    assert "{" not in res.reply_to_user
    assert "can_handle" not in res.reply_to_user
    assert res.admin_report is not None
    assert res.admin_report.needs_admin_action is True


@pytest.mark.asyncio
async def test_process_support_ticket_normalizes_enums_and_consecutive_roles():
    from app.schemas.support_agent import TicketAgentRequest, TicketMessage

    raw_json = """{
      "can_handle": false,
      "reply_to_user": "We escalated your issue.",
      "suggested_status": "escalated",
      "suggested_priority": "critical",
      "admin_report": {
        "needs_admin_action": true,
        "issue_summary": "Login fails",
        "recommended_action": "Reset credentials",
        "escalation_reason": "Requires admin DB",
        "sentiment": "angry",
        "urgency": "medium"
      }
    }"""
    fake_client = FakeClient(response=FakeResponse(raw_json))
    service = GeminiService(make_settings(), client=fake_client)

    req = TicketAgentRequest(
        ticket_id="t2",
        ticket_number="HX-2002",
        subject="Login issue",
        messages=[
            TicketMessage(message="First message", isAdmin=False),
            TicketMessage(message="Follow up message", isAdmin=False),
            TicketMessage(message="Admin checked", isAdmin=True),
        ],
        order_info={"orderNumber": "HX-99", "password": "secret"},
    )
    res = await service.process_support_ticket(req)
    assert res.suggested_status == "open"
    assert res.suggested_priority == "urgent"
    assert res.admin_report is not None
    assert res.admin_report.sentiment == "frustrated"
    assert res.admin_report.urgency == "normal"

    prompt_sent = fake_client.models.calls[0]["contents"][0]["parts"][0]["text"]
    assert "secret" not in prompt_sent
    assert fake_client.models.calls[0]["contents"][-1]["role"] == "user"

