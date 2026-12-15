"""Same-origin production app serving the built frontend and the API."""

from pathlib import Path, PurePosixPath

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

from app.main import create_app


class SPAFiles(StaticFiles):
    """Serve client routes without hiding API errors or missing static assets."""

    async def get_response(self, path: str, scope):
        # StaticFiles normalizes separators with the host OS (Windows in tests).
        route = path.replace("\\", "/")
        if route == "api" or route.startswith("api/"):
            raise HTTPException(status_code=404)
        try:
            return await super().get_response(path, scope)
        except HTTPException as error:
            if (
                error.status_code != 404
                or scope["method"] not in {"GET", "HEAD"}
                or PurePosixPath(route).suffix
                or route == "assets"
                or route.startswith("assets/")
            ):
                raise
            return await super().get_response("index.html", scope)


def mount_frontend(application: FastAPI, directory: Path) -> None:
    # Mount last: declared API routes and API health are handled first.
    application.mount("/", SPAFiles(directory=directory, html=True, check_dir=False), name="spa")


# Keep the local-development singleton in app.main untouched when this module is
# imported by tests or tools; production has its own application instance.
app = create_app()
mount_frontend(app, Path("/app/frontend"))
