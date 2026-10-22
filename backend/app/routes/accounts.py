from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app.models import LoginSession, Profile, User
from app.schemas import Credentials, ProfileOut, ProfilePatch, ProfileValues, UserOut
from app.services.auth import (
    COOKIE,
    DUMMY_HASH,
    CurrentUser,
    Database,
    create_session,
    current_session,
    digest,
    password_hash,
    set_cookie,
)

router = APIRouter(prefix="/api")


@router.post("/auth/register", response_model=UserOut, status_code=201)
def register(data: Credentials, request: Request, response: Response, db: Database):
    user = User(email=data.email, password_hash=password_hash.hash(data.password))
    try:
        db.add(user)
        db.flush()
        user.profile = Profile(user_id=user.id)
        token = create_session(db, user)
        db.commit()
    except IntegrityError:
        db.rollback()
        if db.scalar(select(User.id).where(User.email == data.email)):
            raise HTTPException(409, detail="email_in_use") from None
        raise
    set_cookie(response, token, request)
    return user


@router.post("/auth/login", response_model=UserOut)
def login(data: Credentials, request: Request, response: Response, db: Database):
    user = db.scalar(select(User).where(User.email == data.email))
    valid = password_hash.verify(data.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid:
        raise HTTPException(401, detail="invalid_credentials")
    # Replacing an existing cookie also revokes the session it represented.
    old_token = request.cookies.get(COOKIE)
    if old_token:
        db.execute(delete(LoginSession).where(LoginSession.token_digest == digest(old_token)))
    token = create_session(db, user)
    db.commit()
    set_cookie(response, token, request)
    return user


@router.post("/auth/logout", status_code=204)
def logout(
    request: Request, db: Database, session: Annotated[LoginSession, Depends(current_session)]
):
    db.delete(session)
    db.commit()
    response = Response(status_code=204)
    response.delete_cookie(
        COOKIE,
        path="/api",
        httponly=True,
        samesite="lax",
        secure=request.app.state.settings.session_cookie_secure,
    )
    return response


@router.get("/auth/me", response_model=UserOut)
def me(user: CurrentUser):
    return user


@router.get("/me/profile", response_model=ProfileOut)
def get_profile(user: CurrentUser):
    return user.profile


@router.patch("/me/profile", response_model=ProfileOut)
def update_profile(data: ProfilePatch, user: CurrentUser, db: Database):
    profile = user.profile
    values = {field: getattr(profile, field) for field in ProfileValues.model_fields}
    values.update(data.model_dump(exclude_unset=True))
    try:
        validated = ProfileValues.model_validate(values)
    except ValidationError as error:
        raise RequestValidationError(error.errors()) from None
    for key, value in validated.model_dump().items():
        setattr(profile, key, value)
    profile.onboarding_completed = True
    db.commit()
    return profile
