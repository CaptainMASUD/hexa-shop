from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class HistoryMessage(BaseModel):
    role: Literal["user", "assistant", "model"]
    content: str = Field(min_length=1, max_length=12000)

    @field_validator("content")
    @classmethod
    def trim_content(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("content cannot be blank")
        return value


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=12000)
    history: list[HistoryMessage] = Field(default_factory=list, max_length=30)
    page: str | None = Field(default=None, max_length=300)
    recentPages: list[str] = Field(default_factory=list, max_length=20)
    cartProductIds: list[str] = Field(default_factory=list, max_length=20)
    guestViewProductIds: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("message")
    @classmethod
    def trim_message(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("message cannot be blank")
        return value

    @field_validator("page")
    @classmethod
    def trim_page(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class RecommendedProduct(BaseModel):
    id: str
    name: str
    slug: str
    price: float
    regularPrice: float | None = None
    salePrice: float | None = None
    image: str = ""
    category: str = ""
    url: str
    reason: str = ""
    availablePlans: list[dict[str, Any]] = Field(default_factory=list)


class ChatResponse(BaseModel):
    success: bool = True
    message: str
    model: str
    products: list[RecommendedProduct] = Field(default_factory=list)


class BehaviorRequest(BaseModel):
    page: str = Field(default="/", min_length=1, max_length=300)
    recentPages: list[str] = Field(default_factory=list, max_length=20)
    visitCount: int = Field(default=1, ge=1, le=500)
    dwellSeconds: int = Field(default=0, ge=0, le=3600)
    cartItemCount: int = Field(default=0, ge=0, le=100)
    cartProductIds: list[str] = Field(default_factory=list, max_length=20)
    guestViewProductIds: list[str] = Field(default_factory=list, max_length=20)
    shownIntents: list[str] = Field(default_factory=list, max_length=20)
    lastNudgeSecondsAgo: int | None = Field(default=None, ge=0, le=86400)
    userName: str | None = Field(default=None, max_length=80)

    @field_validator("page")
    @classmethod
    def clean_page(cls, value: str) -> str:
        cleaned = value.strip()
        return cleaned or "/"


class BehaviorResponse(BaseModel):
    success: bool = True
    intent: str
    action: Literal["nudge", "recommend", "assist", "silent"] = "nudge"
    badge: str = "Page Guide"
    message: str
    suggestedPrompt: str = ""
    products: list[RecommendedProduct] = Field(default_factory=list)
    source: str = "behavior-engine"
