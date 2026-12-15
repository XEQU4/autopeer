import hashlib
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import delete, select, update

from app.models import Project, ProjectCreationRequest, timestamp
from app.schemas import ProjectCreate, ProjectOut, ProjectPage, ProjectPatch, ProjectValues
from app.services.auth import Database, ExpectedUser

router = APIRouter(prefix="/api/me/projects", tags=["projects"])


def owned_project(db, owner_id, project_id):
    project = db.scalar(
        select(Project).where(Project.id == project_id, Project.owner_user_id == owner_id)
    )
    if not project:
        raise HTTPException(404, detail="project_not_found")
    return project


@router.get("", response_model=ProjectPage)
def list_projects(
    user: ExpectedUser,
    db: Database,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0, le=1_000_000)] = 0,
):
    rows = list(
        db.scalars(
            select(Project)
            .where(Project.owner_user_id == user.id)
            .order_by(Project.updated_at.desc(), Project.id.desc())
            .offset(offset)
            .limit(limit + 1)
        )
    )
    return {"items": rows[:limit], "next_offset": offset + limit if len(rows) > limit else None}


@router.post("", response_model=ProjectOut, status_code=201)
def create_project(data: ProjectCreate, user: ExpectedUser, db: Database, response: Response):
    owner_id = user.id
    # End the authentication read transaction before taking SQLite's write lock.
    db.rollback()
    values = data.model_dump(exclude={"request_id"})
    if data.request_id is None:
        project = Project(owner_user_id=owner_id, **values)
        db.add(project)
        db.commit()
        return project

    request_id = str(data.request_id)
    digest = hashlib.sha256(data.model_dump_json(exclude={"request_id"}).encode()).hexdigest()
    # As in review/extraction writes, acquire SQLite's write lock before reading.
    # This no-op also locks when there is no receipt yet; uniqueness is enforced below.
    db.execute(
        update(ProjectCreationRequest)
        .where(
            ProjectCreationRequest.owner_user_id == owner_id,
            ProjectCreationRequest.request_id == request_id,
        )
        .values(request_id=ProjectCreationRequest.request_id)
    )
    previous = db.scalar(
        select(ProjectCreationRequest).where(
            ProjectCreationRequest.owner_user_id == owner_id,
            ProjectCreationRequest.request_id == request_id,
        )
    )
    if previous is not None:
        if previous.payload_digest != digest:
            raise HTTPException(409, detail="project_creation_conflict")
        if previous.project_id is None:
            raise HTTPException(410, detail="project_creation_deleted")
        # Return current values, never reapply the original snapshot over later edits.
        result = ProjectOut.model_validate(owned_project(db, owner_id, previous.project_id))
        db.rollback()
        response.status_code = 200
        return result

    project = Project(owner_user_id=owner_id, **values)
    db.add(project)
    db.flush()
    db.add(
        ProjectCreationRequest(
            owner_user_id=owner_id,
            request_id=request_id,
            payload_digest=digest,
            project_id=project.id,
        )
    )
    db.commit()
    return project


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(project_id: str, user: ExpectedUser, db: Database):
    return owned_project(db, user.id, project_id)


@router.patch("/{project_id}", response_model=ProjectOut)
def patch_project(project_id: str, data: ProjectPatch, user: ExpectedUser, db: Database):
    owner_id = user.id
    project = owned_project(db, owner_id, project_id)
    values = {key: getattr(project, key) for key in ProjectValues.model_fields}
    values.update(data.model_dump(exclude_unset=True, exclude={"version"}))
    try:
        validated = ProjectValues.model_validate(values)
    except ValidationError as error:
        raise RequestValidationError(error.errors()) from None
    db.rollback()
    # The version predicate and increment are one SQL statement, not a read-then-write check.
    saved = db.scalar(
        update(Project)
        .where(
            Project.id == project_id,
            Project.owner_user_id == owner_id,
            Project.version == data.version,
        )
        .values(**validated.model_dump(), version=Project.version + 1, updated_at=timestamp())
        .returning(Project)
    )
    if saved is None:
        owned_project(db, owner_id, project_id)
        raise HTTPException(409, detail="project_conflict")
    db.commit()
    return saved


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: str, user: ExpectedUser, db: Database):
    owner_id = user.id
    db.rollback()
    result = db.execute(
        delete(Project).where(Project.id == project_id, Project.owner_user_id == owner_id)
    )
    if result.rowcount == 0:
        raise HTTPException(404, detail="project_not_found")
    db.commit()
    return Response(status_code=204)
