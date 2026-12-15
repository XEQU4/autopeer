from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app.models import LoginSession, Profile, User
from app.schemas import (
    Credentials,
    ProfileOut,
    ProfilePatch,
    ProfileValues,
    UserOut,
)
from app.services.auth import (
    COOKIE,
    DUMMY_HASH,
    CurrentUser,
    Database,
    ExpectedUser,
    create_session,
    current_session,
    digest,
    password_hash,
    set_cookie,
    throttle,
    throttle_client,
)

router = APIRouter(prefix="/api")


@router.post("/auth/register", response_model=UserOut, status_code=201)
def register(data: Credentials, request: Request, response: Response, db: Database):
    throttle_client(request)
    user = User(email=data.email, password_hash=password_hash.hash(data.password))
    try:
        db.add(user)
        db.flush()
        user.profile = Profile(user_id=user.id)
        # A successful registration replaces the current browser's session.
        old_token = request.cookies.get(COOKIE)
        if old_token:
            db.execute(delete(LoginSession).where(LoginSession.token_digest == digest(old_token)))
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
    throttle_client(request)
    failures = request.app.state.login_failure_limiter
    # Per-account lockout stops distributed guessing; it is checked before hashing.
    throttle(failures, data.email)
    user = db.scalar(select(User).where(User.email == data.email))
    valid = password_hash.verify(data.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid:
        failures.hit(data.email)
        raise HTTPException(401, detail="invalid_credentials")
    failures.reset(data.email)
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
    db: Database, _user: ExpectedUser, session: Annotated[LoginSession, Depends(current_session)]
):
    db.delete(session)
    db.commit()
    # A late response must not overwrite a newer account's cookie. The revoked
    # opaque token may stay in the browser, but no longer authenticates.
    return Response(status_code=204)


@router.get("/auth/me", response_model=UserOut)
def me(user: CurrentUser):
    return user


@router.get("/me/profile", response_model=ProfileOut)
def get_profile(user: ExpectedUser):
    return user.profile


@router.patch("/me/profile", response_model=ProfileOut)
def update_profile(data: ProfilePatch, user: ExpectedUser, db: Database):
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
