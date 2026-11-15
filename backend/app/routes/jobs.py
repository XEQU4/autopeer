from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import select

from app.extraction_schemas import normalized_name
from app.job_schemas import CatalogPage, JobCard, JobDetail, JobRole
from app.models import Job, SavedJob
from app.services.auth import Database, ExpectedUser
from app.services.job_preferences import matches_preferences
from app.services.matching import compare, job_result, owner_evidence

router = APIRouter(prefix="/api/me/jobs", tags=["jobs"])


@router.get("", response_model=CatalogPage)
def catalog(
    user: ExpectedUser,
    db: Database,
    q: Annotated[str, Query(max_length=120)] = "",
    role: JobRole | None = None,
    fit_preferences: bool = False,
    has_matching_skill: bool = False,
):
    evidence = owner_evidence(db, user.id)
    saved_ids = set(db.scalars(select(SavedJob.job_id).where(SavedJob.owner_user_id == user.id)))
    available = [job_result(row) for row in db.scalars(select(Job)).all()]
    available = [job for job in available if job.effective_status not in {"expired", "removed"}]
    query = normalized_name(q)
    filtered = [
        job
        for job in available
        if (role is None or job.role == role)
        and any(query in normalized_name(title) for title in job.title.values())
        and (not fit_preferences or matches_preferences(job, user.profile))
    ]
    # Fixed English title + ID order across locales/users; deliberately not a personal ranking.
    filtered.sort(
        key=lambda job: (
            normalized_name(job.title.get("en", next(iter(job.title.values())))),
            job.id,
        )
    )
    items = []
    for job in filtered:
        result = compare(job, evidence)
        if has_matching_skill and not (
            result.required_coverage.matched or result.preferred_coverage.matched
        ):
            continue
        items.append(
            JobCard(
                job=job,
                saved=job.id in saved_ids,
                required_coverage=result.required_coverage,
                preferred_coverage=result.preferred_coverage,
            )
        )
    return CatalogPage(
        items=items, total_available=len(available), eligible_skill_count=len(evidence)
    )


@router.get("/{job_id}", response_model=JobDetail)
def detail(job_id: str, user: ExpectedUser, db: Database):
    row = db.get(Job, job_id)
    if row is None or row.status == "removed":
        raise HTTPException(404, detail="job_unavailable")
    job = job_result(row)
    evidence = owner_evidence(db, user.id)
    return JobDetail(
        job=job,
        saved=db.get(SavedJob, (user.id, job_id)) is not None,
        comparison=compare(job, evidence),
        eligible_skill_count=len(evidence),
    )
