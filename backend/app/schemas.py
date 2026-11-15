import re
from typing import Annotated, Literal
from uuid import UUID

from email_validator import EmailNotValidError, validate_email
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Role = Literal[
    "backend_intern",
    "frontend_intern",
    "qa_intern",
    "data_analyst_intern",
    "soc_analyst_intern",
    "junior_security_analyst",
    "fullstack_intern",
    "mobile_developer_intern",
    "devops_intern",
    "data_engineer_intern",
    "ui_ux_designer_intern",
    "business_analyst_intern",
]
City = Literal["astana", "almaty", "shymkent", "karaganda", "aktobe", "other"]
WorkPreference = Literal["remote", "hybrid", "on_site", "flexible"]


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(max_length=320)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        try:
            return validate_email(value.strip(), check_deliverability=False).normalized.casefold()
        except EmailNotValidError as error:
            raise ValueError("invalid_email") from error

    @field_validator("password")
    @classmethod
    def password_has_no_whitespace(cls, value: str) -> str:
        if any(char.isspace() or char in {"\ufeff", "\u200b"} for char in value):
            raise ValueError("password_whitespace")
        return value


class ProfileValues(BaseModel):
    model_config = ConfigDict(extra="forbid")
    display_name: str = Field(min_length=1, max_length=80)
    target_roles: list[Role] = Field(min_length=1, max_length=3)
    city: City | None = None
    work_preference: WorkPreference | None = None

    @field_validator("display_name", mode="before")
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("target_roles")
    @classmethod
    def unique_roles(cls, value):
        if len(value) != len(set(value)):
            raise ValueError("duplicate_roles")
        return value


class ProfilePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    display_name: str | None = None
    target_roles: list[Role] | None = None
    city: City | None = None
    work_preference: WorkPreference | None = None


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    display_name: str
    target_roles: list[Role]
    city: City | None
    work_preference: WorkPreference | None
    onboarding_completed: bool


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: str
    profile: ProfileOut


ProjectKind = Literal["academic", "personal", "open_source", "team", "commercial", "other"]
Month = Annotated[str, Field(pattern=re.compile(r"^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])\Z"))]


class ProjectValues(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    title: str = Field(min_length=1, max_length=160)
    kind: ProjectKind | None = None
    summary: str = Field(default="", max_length=10_000)
    personal_role: str = Field(default="", max_length=200)
    personal_contribution: str = Field(default="", max_length=10_000)
    start_month: Month | None = None
    end_month: Month | None = None
    ongoing: bool = False

    @field_validator("title")
    @classmethod
    def nonblank_title(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("blank_title")
        return value

    @model_validator(mode="after")
    def valid_dates(self):
        if self.ongoing and self.end_month:
            raise ValueError("ongoing_end_date")
        if self.start_month and self.end_month and self.end_month < self.start_month:
            raise ValueError("reversed_dates")
        return self


class ProjectCreate(ProjectValues):
    # Existing API clients may create unkeyed drafts. The UI always supplies a key.
    request_id: UUID | None = Field(default=None, strict=False)


class ProjectPatch(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    version: int = Field(gt=0)
    title: str | None = None
    kind: ProjectKind | None = None
    summary: str | None = None
    personal_role: str | None = None
    personal_contribution: str | None = None
    start_month: Month | None = None
    end_month: Month | None = None
    ongoing: bool | None = None


class ProjectOut(ProjectValues):
    model_config = ConfigDict(from_attributes=True)
    id: str
    state: Literal["draft"]
    version: int
    created_at: int
    updated_at: int


class ProjectPage(BaseModel):
    items: list[ProjectOut]
    next_offset: int | None
