import hashlib

from fastapi import APIRouter, HTTPException
from sqlalchemy import select, update

from app.extraction_schemas import InputSnapshot, SuggestionOut
from app.models import (
    ExtractionRun,
    Project,
    SkillIdentity,
    SkillReview,
    SkillReviewRequest,
    SkillSuggestion,
    timestamp,
)
from app.review_schemas import ReviewCommand, ReviewOut, ReviewPage
from app.routes.extractions import run_result
from app.routes.projects import owned_project
from app.services.auth import Database, ExpectedUser
from app.services.skill_reviews import canonical_name, eligible_claims, skill_key

router = APIRouter(prefix="/api/me/projects/{project_id}", tags=["skill reviews"])


def owned_review(db, owner_id, project_id, review_id):
    review = db.scalar(
        select(SkillReview).where(
            SkillReview.id == str(review_id),
            SkillReview.project_id == project_id,
            SkillReview.owner_user_id == owner_id,
        )
    )
    if review is None:
        raise HTTPException(404, detail="review_not_found")
    return review


def review_result(db, review, project):
    suggestion = db.get(SkillSuggestion, review.suggestion_id) if review.suggestion_id else None
    run = db.get(ExtractionRun, suggestion.run_id) if suggestion else None
    return ReviewOut(
        **{
            key: getattr(review, key)
            for key in (
                "id",
                "project_id",
                "origin",
                "canonical_skill",
                "category",
                "usage_context",
                "personal_use",
                "decision",
                "source_version",
                "source_snapshot",
                "previous_sources",
                "revision",
                "reviewed_at",
            )
        },
        needs_source_review=review.source_version != project.version,
        original_suggestion=SuggestionOut.model_validate(suggestion) if suggestion else None,
        original_run=run_result(db, run, project.version) if run else None,
    )


@router.get("/skill-reviews", response_model=ReviewPage)
def list_reviews(project_id: str, user: ExpectedUser, db: Database):
    project = owned_project(db, user.id, project_id)
    reviews = db.scalars(
        select(SkillReview)
        .where(
            SkillReview.project_id == project_id,
            SkillReview.owner_user_id == user.id,
        )
        .order_by(SkillReview.reviewed_at, SkillReview.id)
    ).all()
    identities = dict(
        db.execute(
            select(SkillIdentity.normalized_skill, SkillIdentity.review_id).where(
                SkillIdentity.project_id == project_id
            )
        ).all()
    )
    suggestions = db.scalars(
        select(SkillSuggestion)
        .join(ExtractionRun)
        .where(
            ExtractionRun.project_id == project_id,
            ExtractionRun.owner_user_id == user.id,
        )
    ).all()
    return {
        "items": [review_result(db, item, project) for item in reviews],
        "suggestion_reviews": {
            item.id: identities[skill_key(item.canonical_skill)]
            for item in suggestions
            if skill_key(item.canonical_skill) in identities
        },
    }


@router.get("/skill-reviews/{review_id}", response_model=ReviewOut)
def get_review(project_id: str, review_id: str, user: ExpectedUser, db: Database):
    project = owned_project(db, user.id, project_id)
    return review_result(db, owned_review(db, user.id, project_id, review_id), project)


@router.get("/confirmed-skills", response_model=list[ReviewOut])
def confirmed_skills(project_id: str, user: ExpectedUser, db: Database):
    project = owned_project(db, user.id, project_id)
    return [review_result(db, item, project) for item in eligible_claims(db, user.id, project_id)]


@router.post("/skill-reviews", response_model=ReviewOut)
def decide(project_id: str, data: ReviewCommand, user: ExpectedUser, db: Database):
    owner_id = user.id
    db.rollback()
    # Serialize project edits, duplicate clicks and identity reservations before reading.
    locked = db.execute(
        update(Project)
        .where(
            Project.id == project_id,
            Project.owner_user_id == owner_id,
        )
        .values(version=Project.version)
    )
    if not locked.rowcount:
        raise HTTPException(404, detail="project_not_found")
    project = owned_project(db, owner_id, project_id)
    digest = hashlib.sha256(data.model_dump_json().encode()).hexdigest()
    previous = db.scalar(
        select(SkillReviewRequest).where(
            SkillReviewRequest.owner_user_id == owner_id,
            SkillReviewRequest.request_id == str(data.request_id),
        )
    )
    if previous:
        if previous.project_id != project_id or previous.payload_digest != digest:
            raise HTTPException(409, detail="idempotency_conflict")
        # A delayed retry must never replay an old decision over a newer edit.
        return review_result(
            db, owned_review(db, owner_id, project_id, previous.review_id), project
        )
    if project.version != data.project_version:
        raise HTTPException(409, detail="project_conflict")
    if data.review_id and data.suggestion_id:
        raise HTTPException(422, detail="invalid_review_action")
    review = owned_review(db, owner_id, project_id, data.review_id) if data.review_id else None
    suggestion, run = None, None
    if data.suggestion_id:
        row = db.execute(
            select(SkillSuggestion, ExtractionRun)
            .join(ExtractionRun)
            .where(
                SkillSuggestion.id == str(data.suggestion_id),
                ExtractionRun.project_id == project_id,
                ExtractionRun.owner_user_id == owner_id,
                ExtractionRun.status == "succeeded",
            )
        ).first()
        if row is None:
            raise HTTPException(404, detail="suggestion_not_found")
        suggestion, run = row
        identity = db.scalar(
            select(SkillIdentity).where(
                SkillIdentity.project_id == project_id,
                SkillIdentity.normalized_skill == skill_key(suggestion.canonical_skill),
            )
        )
        review = owned_review(db, owner_id, project_id, identity.review_id) if identity else None
    if data.expected_revision != (review.revision if review else 0):
        raise HTTPException(409, detail="review_conflict")
    if data.action == "manual":
        if review or suggestion:
            raise HTTPException(422, detail="invalid_review_action")
    elif not review and not suggestion:
        raise HTTPException(404, detail="review_not_found")
    decision = review.decision if review else "pending"
    allowed = {
        "confirm": {"pending"},
        "edit": {"pending", "confirmed"},
        "reject": {"pending"},
        "remove": {"confirmed"},
        "restore": {"rejected", "removed"},
        "revalidate": {"confirmed", "pending"},
        "manual": {"pending"},
    }
    if decision not in allowed[data.action]:
        raise HTTPException(409, detail="review_conflict")
    source_version = (
        review.source_version if review else run.project_version if run else project.version
    )
    if data.action in {"confirm", "edit"} and source_version != project.version:
        raise HTTPException(409, detail="stale_suggestion")
    if data.action in {"manual", "edit", "revalidate"}:
        if not all((data.canonical_skill, data.category, data.usage_context, data.personal_use)):
            raise HTTPException(422, detail="personal_use_required")
    creating = review is None
    if not review:
        review = SkillReview(
            owner_user_id=owner_id,
            project_id=project_id,
            suggestion_id=suggestion.id if suggestion else None,
            origin="ai" if suggestion else "manual",
            canonical_skill=suggestion.canonical_skill if suggestion else data.canonical_skill,
            category=suggestion.category if suggestion else data.category,
            usage_context=suggestion.usage_context if suggestion else data.usage_context,
            source_version=source_version,
            source_snapshot=run.input_snapshot
            if run
            else {key: getattr(project, key) for key in InputSnapshot.model_fields},
            previous_sources=[],
            decision="pending",
            revision=1,
        )
        db.add(review)
        db.flush()
    names = [review.canonical_skill]
    if data.action in {"manual", "edit", "revalidate"}:
        if data.action == "revalidate":
            review.previous_sources = [
                *review.previous_sources,
                {
                    "source_version": review.source_version,
                    "source_snapshot": review.source_snapshot,
                    "personal_use": review.personal_use,
                    "canonical_skill": review.canonical_skill,
                    "category": review.category,
                    "usage_context": review.usage_context,
                    "reviewed_at": review.reviewed_at,
                },
            ]
            review.source_version = project.version
            review.source_snapshot = {
                key: getattr(project, key) for key in InputSnapshot.model_fields
            }
        review.canonical_skill = canonical_name(data.canonical_skill)
        review.category = data.category
        review.usage_context = data.usage_context
        review.personal_use = data.personal_use
        names.append(review.canonical_skill)
    # Keep every original/renamed identity: reprocessing cannot recreate a corrected name.
    for name in names:
        key = skill_key(name)
        identity = db.scalar(
            select(SkillIdentity).where(
                SkillIdentity.project_id == project_id,
                SkillIdentity.normalized_skill == key,
            )
        )
        if identity and identity.review_id != review.id:
            raise HTTPException(409, detail="duplicate_skill")
        if not identity:
            db.add(SkillIdentity(project_id=project_id, review_id=review.id, normalized_skill=key))
            db.flush()
    review.decision = {"reject": "rejected", "remove": "removed", "restore": "pending"}.get(
        data.action, "confirmed"
    )
    if not creating:
        review.revision += 1
    review.reviewed_at = timestamp()
    db.add(
        SkillReviewRequest(
            owner_user_id=owner_id,
            project_id=project_id,
            review_id=review.id,
            request_id=str(data.request_id),
            payload_digest=digest,
        )
    )
    db.commit()
    return review_result(db, review, project)
