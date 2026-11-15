import hashlib
import secrets
from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import LoginSession, User, timestamp

COOKIE = "autopeer_session"
SESSION_SECONDS = 7 * 24 * 60 * 60
password_hash = PasswordHash.recommended()
# Keep unknown-account password verification on the same hashing path.
DUMMY_HASH = password_hash.hash(secrets.token_urlsafe(32))
Database = Annotated[Session, Depends(get_db)]


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db: Session, user: User) -> str:
    token = secrets.token_urlsafe(32)
    db.add(
        LoginSession(
            token_digest=digest(token), user_id=user.id, expires_at=timestamp() + SESSION_SECONDS
        )
    )
    return token


def set_cookie(response: Response, token: str, request: Request):
    response.set_cookie(
        COOKIE,
        token,
        max_age=SESSION_SECONDS,
        httponly=True,
        secure=request.app.state.settings.session_cookie_secure,
        samesite="lax",
        path="/api",
    )


def current_session(request: Request, db: Database) -> LoginSession:
    token = request.cookies.get(COOKIE, "")
    session = db.scalar(
        select(LoginSession).where(
            LoginSession.token_digest == digest(token), LoginSession.expires_at > timestamp()
        )
    )
    if not session:
        raise HTTPException(401, detail="unauthenticated")
    return session


def current_user(db: Database, session: Annotated[LoginSession, Depends(current_session)]) -> User:
    user = db.get(User, session.user_id)
    if not user:
        raise HTTPException(401, detail="unauthenticated")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def expected_user(request: Request, user: CurrentUser) -> User:
    # This is a consistency check, never an authentication or ownership source.
    expected_id = request.headers.get("X-Expected-User-ID")
    if not expected_id:
        raise HTTPException(400, detail="expected_user_required")
    if expected_id != user.id:
        raise HTTPException(409, detail="account_changed")
    return user


ExpectedUser = Annotated[User, Depends(expected_user)]
