from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator


class TicketMessage(BaseModel):
    sender: str = "user"
    message: str = Field(min_length=1, max_length=12000)
    isAdmin: bool = False
    isAi: bool = False
    createdAt: str | None = None


class AdminReport(BaseModel):
    needs_admin_action: bool = False
    issue_summary: str = Field(default="", max_length=1000)
    recommended_action: str = Field(default="", max_length=1000)
    escalation_reason: str = Field(default="", max_length=1000)
    sentiment: Literal["neutral", "satisfied", "confused", "frustrated", "urgent"] = "neutral"
    urgency: Literal["low", "normal", "high", "urgent"] = "normal"


class TicketAgentRequest(BaseModel):
    ticket_id: str
    ticket_number: str
    subject: str = Field(max_length=500)
    category: str = Field(default="other", max_length=80)
    priority: str = Field(default="normal", max_length=30)
    customer_name: str | None = None
    customer_email: str | None = None
    order_info: dict[str, Any] | None = None
    messages: list[TicketMessage] = Field(default_factory=list)
    account_context: dict[str, Any] | None = None

    @field_validator("subject")
    @classmethod
    def trim_subject(cls, value: str) -> str:
        return value.strip() or "Support Request"


class TicketAgentResponse(BaseModel):
    success: bool = True
    can_handle: bool = True
    reply_to_user: str
    suggested_status: Literal["open", "in_progress", "waiting_customer", "resolved", "closed"] = "waiting_customer"
    suggested_priority: Literal["low", "normal", "high", "urgent"] = "normal"
    admin_report: AdminReport | None = None
    model: str = ""
