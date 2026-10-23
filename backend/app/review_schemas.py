from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.extraction_schemas import Category, InputSnapshot, RunOut, StrictModel, SuggestionOut


class ReviewCommand(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: UUID
    project_version: int = Field(gt=0, strict=True)
    expected_revision: int = Field(ge=0, strict=True)
    action: Literal["confirm", "edit", "reject", "restore", "remove", "manual", "revalidate"]
    review_id: UUID | None = None
    suggestion_id: UUID | None = None
    canonical_skill: str | None = Field(default=None, min_length=1, max_length=120)
    category: Category | None = None
    usage_context: str | None = Field(default=None, min_length=1, max_length=600)
    personal_use: str | None = Field(default=None, min_length=1, max_length=2000)

    @field_validator("canonical_skill", "usage_context", "personal_use")
    @classmethod
    def nonblank(cls, value):
        if value is not None and not value.strip():
            raise ValueError("blank_value")
        return value.strip() if value is not None else None


class ReviewOut(StrictModel):
    id: str
    project_id: str
    origin: Literal["ai", "manual"]
    canonical_skill: str
    category: Category
    usage_context: str
    personal_use: str | None
    decision: Literal["pending", "confirmed", "rejected", "removed"]
    source_version: int
    source_snapshot: InputSnapshot
    previous_sources: list[dict]
    revision: int
    reviewed_at: int
    needs_source_review: bool
    evidence_level: Literal["self_reported"] = "self_reported"
    original_suggestion: SuggestionOut | None
    original_run: RunOut | None


class ReviewPage(StrictModel):
    items: list[ReviewOut]
    suggestion_reviews: dict[str, str]
