import re
import unicodedata
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

Category = Literal[
    "programming_language",
    "framework",
    "database",
    "cloud_infrastructure",
    "devops",
    "security_tool",
    "design_tool",
    "testing",
    "analytics",
    "collaboration",
    "methodology",
    "domain_knowledge",
]
Language = Literal["en", "ru"]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, from_attributes=True)


class SkillSuggestion(StrictModel):
    canonical_skill: str = Field(min_length=1, max_length=120)
    category: Category
    usage_context: str = Field(min_length=1, max_length=600)
    # A reference may resolve to an entire saved paragraph, up to the project field limit.
    source_excerpt: str = Field(min_length=1, max_length=10_000)
    evidence_level: Literal["self_reported"]
    confidence_note: str = Field(min_length=1, max_length=600)
    requires_confirmation: Literal[True]

    @field_validator("requires_confirmation", mode="before")
    @classmethod
    def confirmation_is_boolean(cls, value):
        if value is not True:
            raise ValueError("confirmation_required")
        return value

    @field_validator("canonical_skill", "usage_context", "source_excerpt", "confidence_note")
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError("blank_value")
        return value


class ExtractionOutput(StrictModel):
    suggestions: list[SkillSuggestion] = Field(max_length=20)
    questions: list[Annotated[str, Field(min_length=1, max_length=600)]] = Field(max_length=8)

    @field_validator("questions")
    @classmethod
    def nonblank_questions(cls, value):
        if any(not item.strip() for item in value):
            raise ValueError("blank_question")
        return value


class EvidenceReference(StrictModel):
    canonical_skill: str = Field(min_length=1, max_length=120)
    category: Category
    usage_context: str = Field(min_length=1, max_length=600)
    evidence_fragment_id: str = Field(min_length=1, max_length=120)
    evidence_level: Literal["self_reported"]
    confidence_note: str = Field(min_length=1, max_length=600)
    requires_confirmation: Literal[True]

    @field_validator("requires_confirmation", mode="before")
    @classmethod
    def confirmation_is_boolean(cls, value):
        if value is not True:
            raise ValueError("confirmation_required")
        return value

    @field_validator("canonical_skill", "usage_context", "evidence_fragment_id", "confidence_note")
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError("blank_value")
        return value


class ModelExtractionOutput(StrictModel):
    suggestions: list[EvidenceReference] = Field(max_length=20)
    questions: list[Annotated[str, Field(min_length=1, max_length=600)]] = Field(max_length=8)

    @field_validator("questions")
    @classmethod
    def nonblank_questions(cls, value):
        if any(not item.strip() for item in value):
            raise ValueError("blank_question")
        return value


class ExtractionStart(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: UUID
    project_version: int = Field(gt=0, strict=True)
    output_language: Language
    remote_consent: bool = Field(default=False, strict=True)


class InputSnapshot(StrictModel):
    title: str
    summary: str
    personal_role: str
    personal_contribution: str


class SuggestionOut(SkillSuggestion):
    id: str


class RunOut(StrictModel):
    id: str
    creation_order: int
    request_id: str
    project_id: str
    project_version: int
    input_snapshot: InputSnapshot
    provider: Literal["ollama", "fixture", "gemini"]
    model: str | None
    requested_model: str
    prompt_version: str
    output_language: Language
    status: Literal["processing", "succeeded", "failed"]
    error_code: str | None
    created_at: int
    deadline_at: int
    finished_at: int | None
    stale: bool
    suggestions: list[SuggestionOut]
    questions: list[str]


class RunPage(StrictModel):
    items: list[RunOut]
    next_offset: int | None


# Deliberately small aliases. Related tools remain distinct; this is not a skill ontology.
ALIASES = {
    "js": "JavaScript",
    "javascript": "JavaScript",
    "postgres": "PostgreSQL",
    "postgresql": "PostgreSQL",
    "python": "Python",
    "docker": "Docker",
    "react": "React",
    "react.js": "React",
    "reactjs": "React",
    "react native": "React Native",
    "java": "Java",
    "sql": "SQL",
    "fastapi": "FastAPI",
    "nodejs": "Node.js",
    "node.js": "Node.js",
    "ts": "TypeScript",
    "typescript": "TypeScript",
}


def normalized_name(name: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", name).split()).casefold()


def build_source_fragments(snapshot: dict) -> dict[str, dict[str, str]]:
    fragments = {}
    for field_index, field in enumerate(InputSnapshot.model_fields, start=1):
        value = snapshot.get(field, "")
        paragraphs = [part for part in re.split(r"\n\s*\n", value) if part.strip()]
        for index, text in enumerate(paragraphs, start=1):
            fragment_id = f"f{field_index:02d}-p{index:03d}"
            fragments[fragment_id] = {"source_field": field, "text": text}
    return fragments


def resolve_evidence(
    output: ModelExtractionOutput, fragments: dict[str, dict[str, str]]
) -> ExtractionOutput:
    seen = set()
    suggestions = []
    for item in output.suggestions:
        fragment = fragments.get(item.evidence_fragment_id)
        if fragment is None:
            raise ValueError("unknown_evidence_reference")
        key = normalized_name(item.canonical_skill)
        canonical = ALIASES.get(key, item.canonical_skill.strip())
        key = normalized_name(canonical)
        if key not in seen:
            suggestions.append(
                SkillSuggestion(
                    canonical_skill=canonical,
                    category=item.category,
                    usage_context=item.usage_context,
                    source_excerpt=fragment["text"],
                    evidence_level=item.evidence_level,
                    confidence_note=item.confidence_note,
                    requires_confirmation=item.requires_confirmation,
                )
            )
            seen.add(key)
    return ExtractionOutput(suggestions=suggestions, questions=output.questions)


def validate_evidence(output: ExtractionOutput, snapshot: dict) -> ExtractionOutput:
    """Compatibility validator for fixture and historical public-shaped data."""
    seen = set()
    suggestions = []
    for item in output.suggestions:
        if not any(item.source_excerpt in text for text in snapshot.values()):
            raise ValueError("fabricated_excerpt")
        key = normalized_name(item.canonical_skill)
        canonical = ALIASES.get(key, item.canonical_skill.strip())
        if normalized_name(canonical) not in seen:
            suggestions.append(item.model_copy(update={"canonical_skill": canonical}))
            seen.add(normalized_name(canonical))
    return output.model_copy(update={"suggestions": suggestions})
