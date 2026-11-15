from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import Settings
from app.db import make_engine
from app.routes.accounts import router
from app.routes.extractions import recover_interrupted
from app.routes.extractions import router as extractions_router
from app.routes.jobs import router as jobs_router
from app.routes.projects import router as projects_router
from app.routes.saved_jobs import router as saved_jobs_router
from app.routes.skill_reviews import router as skill_reviews_router


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"


def health() -> HealthResponse:
    """Process health only: no database, AI or external connectivity check."""
    return HealthResponse()


def create_app(settings: Settings | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(application):
        if not getattr(application.state, "extractions_recovered", False):
            recover_interrupted(application.state.engine)
            application.state.extractions_recovered = True
        yield
        application.state.engine.dispose()

    application = FastAPI(title="AutoPeer API", version="0.2.0", lifespan=lifespan)
    application.state.settings = settings or Settings()
    application.state.engine = make_engine(application.state.settings.database_url)

    @application.middleware("http")
    async def request_boundary(request: Request, call_next):
        if request.url.path.startswith("/api/"):
            if request.method in {"POST", "PATCH", "PUT", "DELETE"}:
                origin = request.headers.get("origin")
                if (
                    not origin
                    or origin == "null"
                    or origin not in (application.state.settings.trusted_origins)
                ):
                    return JSONResponse({"code": "untrusted_origin"}, status_code=403)
                if request.url.path in {
                    "/api/auth/register",
                    "/api/auth/login",
                    "/api/me/profile",
                } or (
                    request.method in {"POST", "PATCH"}
                    and request.url.path.startswith("/api/me/projects")
                ):
                    if request.headers.get("content-type", "").split(";")[0].strip() != (
                        "application/json"
                    ):
                        return JSONResponse({"code": "json_required"}, status_code=415)
        response = await call_next(request)
        if request.url.path.startswith(("/api/auth/", "/api/me/")):
            response.headers["Cache-Control"] = "no-store"
        return response

    @application.exception_handler(HTTPException)
    async def http_error(_request, error):
        return JSONResponse({"code": error.detail}, status_code=error.status_code)

    @application.exception_handler(RequestValidationError)
    async def validation_error(_request, error):
        fields = {}
        for issue in error.errors():
            if str(issue.get("ctx", {}).get("error", "")) == "password_whitespace":
                fields["password"] = "password_whitespace"
                continue
            if str(issue.get("ctx", {}).get("error", "")) in {"ongoing_end_date", "reversed_dates"}:
                fields["end_month"] = str(issue["ctx"]["error"])
                continue
            location = [str(part) for part in issue["loc"] if part not in {"body", "query"}]
            field = location[0] if location else "form"
            fields[field] = (
                "unexpected_field"
                if issue["type"] == "extra_forbidden"
                else (
                    f"invalid_{field}"
                    if field
                    in {
                        "email",
                        "password",
                        "display_name",
                        "target_roles",
                        "city",
                        "work_preference",
                        "title",
                        "summary",
                        "personal_role",
                        "personal_contribution",
                        "kind",
                        "start_month",
                        "end_month",
                        "ongoing",
                        "version",
                    }
                    else "invalid_value"
                )
            )
        # Never echo validation inputs: they may contain a password.
        return JSONResponse({"code": "validation_error", "fields": fields}, status_code=422)

    @application.exception_handler(SQLAlchemyError)
    async def database_error(_request, _error):
        return JSONResponse({"code": "service_unavailable"}, status_code=503)

    application.add_api_route("/api/health", health, response_model=HealthResponse)
    application.include_router(router)
    application.include_router(projects_router)
    application.include_router(extractions_router)
    application.include_router(skill_reviews_router)
    application.include_router(jobs_router)
    application.include_router(saved_jobs_router)
    return application


app = create_app()
