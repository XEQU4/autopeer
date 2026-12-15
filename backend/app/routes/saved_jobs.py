from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import delete, select, update
from sqlalchemy.dialects.sqlite import insert

from app.job_schemas import JobCard, SavedItem, SavedPage, SavedState
from app.models import Job, SavedJob, timestamp
from app.services.auth import Database, ExpectedUser
from app.services.matching import compare, job_result, owner_evidence

router = APIRouter(prefix="/api/me/saved-jobs", tags=["saved-jobs"])


@router.get("", response_model=SavedPage)
def saved_jobs(user: ExpectedUser, db: Database):
    evidence = owner_evidence(db, user.id)
    rows = db.execute(
        select(SavedJob, Job)
        .join(Job, Job.id == SavedJob.job_id)
        .where(SavedJob.owner_user_id == user.id)
        .order_by(SavedJob.saved_at.desc(), SavedJob.job_id)
    ).all()
    items = []
    for bookmark, row in rows:
        card = None
        if row.status != "removed":
            job = job_result(row)
            comparison = compare(job, evidence)
            card = JobCard(
                job=job,
                saved=True,
                required_coverage=comparison.required_coverage,
                preferred_coverage=comparison.preferred_coverage,
            )
        items.append(
            SavedItem(job_id=row.id, saved_at=bookmark.saved_at, is_demo=row.is_demo, vacancy=card)
        )
    return SavedPage(items=items, eligible_skill_count=len(evidence))


@router.put("/{job_id}", response_model=SavedState)
def save_job(job_id: str, user: ExpectedUser, db: Database):
    owner_id = user.id
    db.rollback()
    # Take the write lock before reading status, as in the existing review commands.
    # A no-op update preserves every posting field while serializing local status changes.
    db.execute(update(Job).where(Job.id == job_id).values(status=Job.status))
    row = db.get(Job, job_id)
    if row is None or row.status == "removed":
        raise HTTPException(404, detail="job_unavailable")
    existing = db.get(SavedJob, (owner_id, job_id))
    if existing is None:
        if job_result(row).effective_status == "expired":
            raise HTTPException(409, detail="job_expired")
        db.execute(
            insert(SavedJob)
            .values(owner_user_id=owner_id, job_id=job_id, saved_at=timestamp())
            .on_conflict_do_nothing(index_elements=[SavedJob.owner_user_id, SavedJob.job_id])
        )
    bookmark = db.get(SavedJob, (owner_id, job_id))
    result = SavedState(job_id=job_id, saved_at=bookmark.saved_at)
    db.commit()
    return result


@router.delete("/{job_id}", status_code=204)
def unsave_job(job_id: str, user: ExpectedUser, db: Database):
    owner_id = user.id
    db.rollback()
    db.execute(
        delete(SavedJob).where(SavedJob.owner_user_id == owner_id, SavedJob.job_id == job_id)
    )
    db.commit()
    return Response(status_code=204)
