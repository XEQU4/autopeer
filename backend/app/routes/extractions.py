import asyncio
from typing import Annotated, Literal

from anyio import CancelScope
from fastapi import APIRouter, HTTPException, Query, Request, Response
from sqlalchemy import inspect, select, update
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.extraction_schemas import (
    ExtractionStart,
    InputSnapshot,
    RunOut,
    RunPage,
    SuggestionOut,
    normalized_name,
)
from app.models import ExtractionRun, ExtractionRunOrder, Project, SkillSuggestion, timestamp
from app.routes.projects import owned_project
from app.services import llm
from app.services.auth import CurrentUser, Database, ExpectedUser
from app.services.extraction_fixture import FIXTURE_MODEL, SAMPLE
from app.services.extraction_prompt import PROMPT_VERSION

router = APIRouter(prefix="/api/me", tags=["extractions"])


def recover_interrupted(engine):
    # The local deployment runs one API process. A restart cannot resume its old requests.
    if not inspect(engine).has_table("extraction_runs"):
        return
    with Session(engine) as db:
        db.execute(
            update(ExtractionRun)
            .where(ExtractionRun.status == "processing")
            .values(
                status="failed",
                error_code="extraction_interrupted",
                finished_at=timestamp(),
            )
        )
        db.commit()


def expire_runs(db, owner_id):
    db.rollback()
    db.execute(
        update(ExtractionRun)
        .where(
            ExtractionRun.owner_user_id == owner_id,
            ExtractionRun.status == "processing",
            ExtractionRun.deadline_at < timestamp(),
        )
        .values(status="failed", error_code="extraction_interrupted", finished_at=timestamp())
    )
    db.commit()


def run_result(db, run, project_version):
    suggestions = db.scalars(
        select(SkillSuggestion)
        .where(
            SkillSuggestion.run_id == run.id,
        )
        .order_by(SkillSuggestion.position)
    ).all()
    values = {
        key: getattr(run, key) for key in RunOut.model_fields if key not in {"suggestions", "stale"}
    }
    return RunOut(
        **values,
        stale=run.project_version != project_version,
        suggestions=[SuggestionOut.model_validate(item) for item in suggestions],
    )


def owned_run(db, owner_id, run_id):
    row = db.execute(
        select(ExtractionRun, Project.version)
        .join(
            Project,
            ExtractionRun.project_id == Project.id,
        )
        .where(
            ExtractionRun.id == run_id,
            ExtractionRun.owner_user_id == owner_id,
            Project.owner_user_id == owner_id,
        )
    ).first()
    if row is None:
        raise HTTPException(404, detail="extraction_not_found")
    return row


@router.get("/extraction-config")
def extraction_config(request: Request, user: CurrentUser):
    settings = request.app.state.settings
    return {
        "provider": settings.llm_provider,
        "supported": llm.provider_config_error(settings) is None,
        "configuration_error": llm.provider_config_error(settings),
        "timeout_seconds": llm.processing_timeout(settings),
        "demo_project": SAMPLE if settings.llm_provider == "fixture" else None,
    }


@router.get("/projects/{project_id}/extractions", response_model=RunPage)
def list_extractions(
    project_id: str,
    user: ExpectedUser,
    db: Database,
    limit: Annotated[int, Query(ge=1, le=20)] = 10,
    offset: Annotated[int, Query(ge=0, le=1_000_000)] = 0,
    status: Literal["processing", "succeeded", "failed"] | None = None,
):
    owner_id = user.id
    owned_project(db, owner_id, project_id)
    expire_runs(db, owner_id)
    project = owned_project(db, owner_id, project_id)
    runs = db.scalars(
        select(ExtractionRun)
        .join(ExtractionRunOrder)
        .where(
            ExtractionRun.project_id == project_id,
            ExtractionRun.owner_user_id == owner_id,
            *([ExtractionRun.status == status] if status else []),
        )
        .order_by(ExtractionRunOrder.creation_order.desc())
        .offset(offset)
        .limit(limit + 1)
    ).all()
    return {
        "items": [run_result(db, run, project.version) for run in runs[:limit]],
        "next_offset": offset + limit if len(runs) > limit else None,
    }


@router.get("/extractions/{run_id}", response_model=RunOut)
def get_extraction(run_id: str, user: ExpectedUser, db: Database):
    owner_id = user.id
    owned_run(db, owner_id, run_id)
    expire_runs(db, owner_id)
    return run_result(db, *owned_run(db, owner_id, run_id))


def prepare_extraction(
    project_id: str,
    data: ExtractionStart,
    owner_id: str,
    db: Session,
    settings,
):
    db.rollback()
    # Take the SQLite write lock before reads; snapshot and idempotency insert are atomic
    # with respect to edits/deletion. This no-op does not change the project's version/date.
    found = db.execute(
        update(Project)
        .where(
            Project.id == project_id,
            Project.owner_user_id == owner_id,
        )
        .values(version=Project.version)
    )
    if found.rowcount == 0:
        raise HTTPException(404, detail="project_not_found")
    project = owned_project(db, owner_id, project_id)
    existing = db.scalar(
        select(ExtractionRun).where(
            ExtractionRun.owner_user_id == owner_id,
            ExtractionRun.request_id == str(data.request_id),
        )
    )
    if existing:
        if (existing.project_id, existing.project_version, existing.output_language) != (
            project_id,
            data.project_version,
            data.output_language,
        ):
            raise HTTPException(409, detail="idempotency_conflict")
        result = run_result(db, existing, project.version)
        db.rollback()
        return result
    if project.version != data.project_version:
        raise HTTPException(409, detail="project_conflict")
    if settings.llm_provider == "gemini" and not data.remote_consent:
        raise HTTPException(422, detail="remote_consent_required")
    if not project.summary.strip() or not project.personal_contribution.strip():
        raise HTTPException(422, detail="project_incomplete")
    snapshot = {key: getattr(project, key) for key in InputSnapshot.model_fields}
    run = ExtractionRun(
        owner_user_id=owner_id,
        project_id=project_id,
        request_id=str(data.request_id),
        project_version=project.version,
        input_snapshot=snapshot,
        provider=settings.llm_provider,
        requested_model=FIXTURE_MODEL
        if settings.llm_provider == "fixture"
        else settings.ollama_model
        if settings.llm_provider == "ollama"
        else settings.gemini_model,
        prompt_version=PROMPT_VERSION,
        output_language=data.output_language,
        deadline_at=timestamp() + llm.processing_timeout(settings) + 15,
    )
    db.add(run)
    db.flush()
    run_id = run.id
    db.commit()
    # Do not touch expired ORM objects here: that would open another read transaction.
    return run_id, snapshot


def interrupt_extraction(db: Session, run_id: str):
    db.execute(
        update(ExtractionRun)
        .where(
            ExtractionRun.id == run_id,
            ExtractionRun.status == "processing",
        )
        .values(status="failed", error_code="extraction_interrupted", finished_at=timestamp())
    )
    db.commit()


def interrupt_prepared_extraction(db: Session, prepared):
    if not isinstance(prepared, RunOut):
        interrupt_extraction(db, prepared[0])


async def wait_for_database_task(task):
    # Repeated cancellation must not close the request's Session while a worker uses it.
    while not task.done():
        try:
            await asyncio.shield(task)
        except asyncio.CancelledError:
            continue
        except Exception:
            break
    return task.result()


async def database_phase(function, *args, on_cancel=None):
    task = asyncio.create_task(run_in_threadpool(function, *args))
    try:
        return await asyncio.shield(task)
    except asyncio.CancelledError:
        with CancelScope(shield=True):
            try:
                result = await wait_for_database_task(task)
                if on_cancel is not None:
                    cleanup = asyncio.create_task(run_in_threadpool(on_cancel, result))
                    await wait_for_database_task(cleanup)
            except Exception:
                # Preserve cancellation; a process restart or expiry recovers unfinished runs.
                pass
        raise


def finish_extraction(db: Session, owner_id: str, run_id: str, output, actual_model, error_code):
    finished = db.scalar(
        update(ExtractionRun)
        .where(
            ExtractionRun.id == run_id,
            ExtractionRun.owner_user_id == owner_id,
            ExtractionRun.status == "processing",
        )
        .values(
            status="failed" if error_code else "succeeded",
            error_code=error_code,
            finished_at=timestamp(),
            model=actual_model,
            questions=output.questions if output is not None and not error_code else [],
        )
        .returning(ExtractionRun)
    )
    if finished is not None and output is not None and not error_code:
        for position, suggestion in enumerate(output.suggestions):
            db.add(
                SkillSuggestion(
                    run_id=run_id,
                    position=position,
                    normalized_skill=normalized_name(suggestion.canonical_skill),
                    **suggestion.model_dump(),
                )
            )
    db.commit()
    # FK cascade wins if deletion occurred during inference: no orphan or project recreation.
    return run_result(db, *owned_run(db, owner_id, run_id))


@router.post("/projects/{project_id}/extractions", response_model=RunOut)
async def start_extraction(
    project_id: str,
    data: ExtractionStart,
    user: ExpectedUser,
    db: Database,
    request: Request,
    response: Response,
):
    owner_id = user.id
    settings = request.app.state.settings
    # SQLite can wait for another transaction; never block the event loop while it does.
    prepared = await database_phase(
        prepare_extraction, project_id, data, owner_id, db, settings,
        on_cancel=lambda result: interrupt_prepared_extraction(db, result),
    )
    if isinstance(prepared, RunOut):
        response.status_code = 202 if prepared.status == "processing" else 200
        return prepared
    run_id, snapshot = prepared
    output, actual_model, error_code = None, None, None
    try:
        async with asyncio.timeout(llm.processing_timeout(settings)):
            output, actual_model = await llm.extract(settings, snapshot, data.output_language)
    except (TimeoutError, llm.httpx2.TimeoutException):
        error_code = "extraction_timeout"
    except llm.ExtractionFailure as error:
        error_code = error.code
    except asyncio.CancelledError:
        # A killed process is recovered on startup; orderly cancellation records failure now.
        await database_phase(interrupt_extraction, db, run_id)
        raise
    except Exception:
        # Do not log private input, model output, reasoning, or provider exception text.
        error_code = "provider_unavailable"
    return await database_phase(
        finish_extraction, db, owner_id, run_id, output, actual_model, error_code
    )
