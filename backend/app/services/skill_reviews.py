from sqlalchemy import select

from app.extraction_schemas import ALIASES, normalized_name
from app.models import Project, SkillReview


def canonical_name(value):
    normalized = normalized_name(value)
    return ALIASES.get(normalized, " ".join(value.split()))


def skill_key(value):
    return normalized_name(canonical_name(value))


def eligible_claims(db, owner_id, project_id=None):
    """Current, active, self-confirmed facts; optionally restrict to one owned project."""
    return db.scalars(
        select(SkillReview)
        .join(Project, Project.id == SkillReview.project_id)
        .where(
            Project.owner_user_id == owner_id,
            *([Project.id == project_id] if project_id is not None else []),
            SkillReview.owner_user_id == owner_id,
            SkillReview.decision == "confirmed",
            SkillReview.source_version == Project.version,
        )
        .order_by(SkillReview.reviewed_at, SkillReview.id)
    ).all()
