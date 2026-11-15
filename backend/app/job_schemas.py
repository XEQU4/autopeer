from datetime import date
from typing import Annotated, Literal

from pydantic import AnyHttpUrl, BaseModel, ConfigDict, Field, field_validator, model_validator

TextVariants = Annotated[
    dict[Literal["en", "ru"], Annotated[str, Field(min_length=1, max_length=4000)]],
    Field(min_length=1),
]
JobRole = Literal[
    "backend",
    "frontend",
    "qa",
    "data_analysis",
    "soc",
    "security",
    "devops",
    "general_it",
    "unknown",
]
JobStatus = Literal["active", "stale", "expired", "removed"]


class CatalogModel(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)


class Requirement(CatalogModel):
    text: TextVariants
    kind: Literal["tool", "unknown"]
    skill: str | None = Field(default=None, min_length=1, max_length=120)

    @model_validator(mode="after")
    def comparable_tool(self):
        if self.kind == "tool" and (not self.skill or not self.skill.strip()):
            raise ValueError("explicit_tool_required")
        if self.kind == "unknown" and self.skill is not None:
            raise ValueError("unknown_requirement_has_no_tool")
        return self


class JobValues(CatalogModel):
    id: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{0,79}$")
    title: TextVariants
    employer: TextVariants
    description: TextVariants
    role: JobRole
    level: Literal["intern", "junior", "unknown"]
    location: TextVariants
    arrangement: Literal["on_site", "hybrid", "remote", "unknown"]
    employment_type: Literal["internship", "part_time", "full_time", "unknown"]
    required: list[Requirement] = Field(max_length=40)
    preferred: list[Requirement] = Field(max_length=40)
    nontechnical: list[TextVariants] = Field(max_length=20)
    is_demo: bool
    source_name: TextVariants
    source_url: str | None = Field(default=None, max_length=2048)
    prepared_at: date | None = None
    published_at: date | None = None
    last_checked_at: date | None = None
    expires_at: date | None = None
    status: JobStatus = "active"

    @field_validator("source_url")
    @classmethod
    def safe_link(cls, value):
        if value is not None:
            url = AnyHttpUrl(value)
            if url.username or url.password:
                raise ValueError("source_url_credentials")
        return value

    @model_validator(mode="after")
    def truthful_source(self):
        if self.is_demo:
            if self.source_url or self.published_at or self.last_checked_at or not self.prepared_at:
                raise ValueError("demo_source_metadata")
            texts = [
                self.title,
                self.employer,
                self.description,
                self.location,
                self.source_name,
                *self.nontechnical,
                *[r.text for r in self.required + self.preferred],
            ]
            if any(set(text) != {"en", "ru"} for text in texts):
                raise ValueError("bilingual_demo_required")
        elif not self.source_url:
            raise ValueError("real_source_url_required")
        return self


class JobOut(JobValues):
    effective_status: JobStatus
    freshness_reason: Literal[
        "demo", "checked", "not_checked", "check_outdated", "operator", "expired_date"
    ]


class Evidence(CatalogModel):
    claim_id: str
    project_id: str
    project_title: str
    source_version: int
    usage_context: str
    source_text: str
    source_kind: Literal["manual", "corrected", "ai"]
    evidence_level: Literal["self_reported"] = "self_reported"
    fixture: bool


class RequirementMatch(Requirement):
    state: Literal["matched", "not_found", "unknown", "partially_related"]
    sources: list[Evidence]


class Coverage(CatalogModel):
    matched: int
    listed_tools: int
    unknown: int


class Comparison(CatalogModel):
    required: list[RequirementMatch]
    preferred: list[RequirementMatch]
    required_coverage: Coverage
    preferred_coverage: Coverage


class JobCard(CatalogModel):
    job: JobOut
    saved: bool = False
    required_coverage: Coverage
    preferred_coverage: Coverage


class CatalogPage(CatalogModel):
    items: list[JobCard]
    total_available: int
    eligible_skill_count: int


class JobDetail(CatalogModel):
    job: JobOut
    saved: bool = False
    comparison: Comparison
    eligible_skill_count: int


class SavedState(CatalogModel):
    job_id: str
    saved_at: int
    saved: Literal[True] = True


class SavedItem(CatalogModel):
    job_id: str
    saved_at: int
    is_demo: bool
    # Removed postings disclose only a stable identifier, demo flag and saved date.
    vacancy: JobCard | None


class SavedPage(CatalogModel):
    items: list[SavedItem]
    eligible_skill_count: int
