import time
import uuid

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    event,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def timestamp() -> int:
    return int(time.time())


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email: Mapped[str] = mapped_column(String(320), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[int] = mapped_column(Integer, default=timestamp)
    updated_at: Mapped[int] = mapped_column(Integer, default=timestamp, onupdate=timestamp)
    profile: Mapped["Profile"] = relationship(back_populates="user", uselist=False)


class Profile(Base):
    __tablename__ = "profiles"
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    display_name: Mapped[str] = mapped_column(String(80), default="")
    target_roles: Mapped[list[str]] = mapped_column(JSON, default=list)
    city: Mapped[str | None] = mapped_column(String(40))
    work_preference: Mapped[str | None] = mapped_column(String(20))
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[int] = mapped_column(Integer, default=timestamp, onupdate=timestamp)
    user: Mapped[User] = relationship(back_populates="profile")


class LoginSession(Base):
    __tablename__ = "sessions"
    token_digest: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[int] = mapped_column(Integer, default=timestamp)
    expires_at: Mapped[int] = mapped_column(Integer, index=True)


class Project(Base):
    __tablename__ = "projects"
    __table_args__ = (
        CheckConstraint("state = 'draft'", name="ck_projects_draft"),
        CheckConstraint("version > 0", name="ck_projects_version"),
        Index("ix_projects_owner_updated_id", "owner_user_id", "updated_at", "id"),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(String(160))
    kind: Mapped[str | None] = mapped_column(String(20))
    summary: Mapped[str] = mapped_column(Text, default="")
    personal_role: Mapped[str] = mapped_column(String(200), default="")
    personal_contribution: Mapped[str] = mapped_column(Text, default="")
    start_month: Mapped[str | None] = mapped_column(String(7))
    end_month: Mapped[str | None] = mapped_column(String(7))
    ongoing: Mapped[bool] = mapped_column(Boolean, default=False)
    state: Mapped[str] = mapped_column(String(10), default="draft")
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[int] = mapped_column(Integer, default=timestamp)
    updated_at: Mapped[int] = mapped_column(Integer, default=timestamp)


class ProjectCreationRequest(Base):
    __tablename__ = "project_creation_requests"
    __table_args__ = (
        UniqueConstraint("owner_user_id", "request_id", name="uq_project_creation_request"),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    request_id: Mapped[str] = mapped_column(String(36))
    payload_digest: Mapped[str] = mapped_column(String(64))
    # Keep the receipt as a tombstone so a delayed retry cannot recreate a deleted draft.
    project_id: Mapped[str | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL")
    )


class ExtractionRun(Base):
    __tablename__ = "extraction_runs"
    __table_args__ = (
        UniqueConstraint("owner_user_id", "request_id", name="uq_run_owner_request"),
        CheckConstraint("status IN ('processing', 'succeeded', 'failed')", name="ck_run_status"),
        Index("ix_run_project_owner_status", "project_id", "owner_user_id", "status"),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    request_id: Mapped[str] = mapped_column(String(36))
    project_version: Mapped[int] = mapped_column(Integer)
    input_snapshot: Mapped[dict] = mapped_column(JSON)
    provider: Mapped[str] = mapped_column(String(20))
    requested_model: Mapped[str] = mapped_column(String(200))
    model: Mapped[str | None] = mapped_column(String(200))
    prompt_version: Mapped[str] = mapped_column(String(80))
    output_language: Mapped[str] = mapped_column(String(2))
    status: Mapped[str] = mapped_column(String(20), default="processing")
    error_code: Mapped[str | None] = mapped_column(String(80))
    questions: Mapped[list[str]] = mapped_column(JSON, default=list)
    created_at: Mapped[int] = mapped_column(Integer, default=timestamp)
    deadline_at: Mapped[int] = mapped_column(Integer)
    finished_at: Mapped[int | None] = mapped_column(Integer)
    ordering: Mapped["ExtractionRunOrder"] = relationship(lazy="joined", viewonly=True)

    @property
    def creation_order(self) -> int:
        return self.ordering.creation_order


class ExtractionRunOrder(Base):
    __tablename__ = "extraction_run_orders"
    __table_args__ = (
        UniqueConstraint("run_id", name="uq_extraction_run_order"),
        {"sqlite_autoincrement": True},
    )
    creation_order: Mapped[int] = mapped_column(Integer, primary_key=True)
    run_id: Mapped[str] = mapped_column(ForeignKey("extraction_runs.id", ondelete="CASCADE"))


@event.listens_for(ExtractionRun, "after_insert")
def allocate_extraction_order(_mapper, connection, run):
    # The same transaction persists both rows before inference. SQLite allocates a
    # unique, increasing integer even across concurrent writers and deleted runs.
    connection.execute(ExtractionRunOrder.__table__.insert().values(run_id=run.id))


class SkillSuggestion(Base):
    __tablename__ = "skill_suggestions"
    __table_args__ = (
        UniqueConstraint("run_id", "normalized_skill", name="uq_run_skill"),
        CheckConstraint("evidence_level = 'self_reported'", name="ck_suggestion_evidence"),
        CheckConstraint("requires_confirmation = 1", name="ck_suggestion_unconfirmed"),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    run_id: Mapped[str] = mapped_column(ForeignKey("extraction_runs.id", ondelete="CASCADE"))
    position: Mapped[int] = mapped_column(Integer)
    canonical_skill: Mapped[str] = mapped_column(String(120))
    normalized_skill: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(40))
    usage_context: Mapped[str] = mapped_column(Text)
    source_excerpt: Mapped[str] = mapped_column(Text)
    evidence_level: Mapped[str] = mapped_column(String(20))
    confidence_note: Mapped[str] = mapped_column(Text)
    requires_confirmation: Mapped[bool] = mapped_column(Boolean)


class SkillReview(Base):
    __tablename__ = "skill_reviews"
    __table_args__ = (
        CheckConstraint(
            "decision IN ('pending', 'confirmed', 'rejected', 'removed')", name="ck_review_decision"
        ),
        CheckConstraint("origin IN ('ai', 'manual')", name="ck_review_origin"),
        CheckConstraint("revision > 0", name="ck_review_revision"),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    project_id: Mapped[str] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    suggestion_id: Mapped[str | None] = mapped_column(
        ForeignKey("skill_suggestions.id", ondelete="CASCADE")
    )
    origin: Mapped[str] = mapped_column(String(10))
    canonical_skill: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(40))
    usage_context: Mapped[str] = mapped_column(Text)
    personal_use: Mapped[str | None] = mapped_column(Text)
    decision: Mapped[str] = mapped_column(String(20))
    source_version: Mapped[int] = mapped_column(Integer)
    source_snapshot: Mapped[dict] = mapped_column(JSON)
    # Only previous source confirmations, not a generic event log.
    previous_sources: Mapped[list[dict]] = mapped_column(JSON, default=list)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    reviewed_at: Mapped[int] = mapped_column(Integer, default=timestamp)


class SkillIdentity(Base):
    __tablename__ = "skill_identities"
    __table_args__ = (UniqueConstraint("project_id", "normalized_skill", name="uq_project_skill"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    review_id: Mapped[str] = mapped_column(ForeignKey("skill_reviews.id", ondelete="CASCADE"))
    normalized_skill: Mapped[str] = mapped_column(String(120))


class SkillReviewRequest(Base):
    __tablename__ = "skill_review_requests"
    __table_args__ = (UniqueConstraint("owner_user_id", "request_id", name="uq_review_request"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    review_id: Mapped[str] = mapped_column(ForeignKey("skill_reviews.id", ondelete="CASCADE"))
    request_id: Mapped[str] = mapped_column(String(36))
    payload_digest: Mapped[str] = mapped_column(String(64))


class SavedJob(Base):
    __tablename__ = "saved_jobs"
    owner_user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), primary_key=True)
    saved_at: Mapped[int] = mapped_column(Integer, default=timestamp)


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'stale', 'expired', 'removed')", name="ck_job_status"
        ),
        CheckConstraint(
            "NOT is_demo OR (source_url IS NULL AND published_at IS NULL "
            "AND last_checked_at IS NULL AND prepared_at IS NOT NULL)",
            name="ck_job_demo_source",
        ),
    )
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    title: Mapped[dict] = mapped_column(JSON)
    employer: Mapped[dict] = mapped_column(JSON)
    description: Mapped[dict] = mapped_column(JSON)
    role: Mapped[str] = mapped_column(String(30))
    level: Mapped[str] = mapped_column(String(20))
    location: Mapped[dict] = mapped_column(JSON)
    arrangement: Mapped[str] = mapped_column(String(20))
    employment_type: Mapped[str] = mapped_column(String(20))
    required: Mapped[list[dict]] = mapped_column(JSON)
    preferred: Mapped[list[dict]] = mapped_column(JSON)
    nontechnical: Mapped[list[dict]] = mapped_column(JSON)
    is_demo: Mapped[bool] = mapped_column(Boolean)
    source_name: Mapped[dict] = mapped_column(JSON)
    source_url: Mapped[str | None] = mapped_column(String(2048))
    prepared_at: Mapped[str | None] = mapped_column(String(10))
    published_at: Mapped[str | None] = mapped_column(String(10))
    last_checked_at: Mapped[str | None] = mapped_column(String(10))
    expires_at: Mapped[str | None] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(10), default="active")
