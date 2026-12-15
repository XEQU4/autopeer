"""Read one public Himalayas search page; no catalog or user data is changed.

The country filter includes worldwide jobs. It is not a guarantee of eligibility,
employment authorization, or a current opening. Source HTML is untrusted and must
not be rendered as HTML. See https://himalayas.app/api before displaying results.
"""

import re
from datetime import UTC, datetime
from typing import Annotated, Literal

import httpx2
from pydantic import AnyHttpUrl, BaseModel, ConfigDict, Field, ValidationError, field_validator

SEARCH_URL = "https://himalayas.app/jobs/api/search"
MAX_RESPONSE_BYTES = 2_000_000
MAX_PAGE = 5
TIMEOUT_SECONDS = 10
_GUID_PATTERN = re.compile(
    r"https://himalayas\.app/companies/([a-z0-9]+(?:-[a-z0-9]+)*)"
    r"/jobs/([a-z0-9]+(?:-[a-z0-9]+)*)\Z"
)


class HimalayasError(Exception):
    """A safe error code, without upstream response bodies or request diagnostics."""

    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


class Location(BaseModel):
    model_config = ConfigDict(strict=True, extra="ignore")
    alpha2: str
    name: str
    slug: str


class SourceJob(BaseModel):
    """Source fields only: no assertion that requirements or dates were verified."""

    model_config = ConfigDict(strict=True, extra="ignore")
    title: Annotated[str, Field(min_length=1)]
    companyName: Annotated[str, Field(min_length=1)]
    guid: Annotated[str, Field(min_length=1)]
    applicationLink: Annotated[str, Field(min_length=1)]
    description: str = Field(repr=False)
    # The public response currently also uses strings and numeric UTC offsets,
    # while its OpenAPI schema describes location objects and string offsets.
    # Preserve both forms without interpreting eligibility or timezone units.
    locationRestrictions: list[Location | str]
    timezoneRestrictions: list[str | int | float]
    pubDate: int  # Source's last update timestamp, not a publication date.
    expiryDate: int  # Upper bound; listings can close earlier.

    @field_validator("applicationLink")
    @classmethod
    def safe_application_link(cls, value: str) -> str:
        url = AnyHttpUrl(value)
        if url.username or url.password:
            raise ValueError("invalid application link")
        return value  # Do not rewrite the source's application link.


class SearchPage(BaseModel):
    model_config = ConfigDict(strict=True, extra="ignore")
    jobs: Annotated[list[SourceJob], Field(max_length=20)]
    totalCount: Annotated[int, Field(ge=0)]  # Estimated; do not use as a pagination boundary.


class _SingleJob(BaseModel):
    model_config = ConfigDict(strict=True, extra="ignore")
    job: SourceJob


async def check_job_status(guid: str) -> Literal["open", "closed", "not_found"]:
    """Ask the source about one canonical posting; no persistence or retries.

    An open response reflects the provider's answer, which may be cached for up
    to ten minutes; it does not establish eligibility or permission to work.
    Failures do not represent a checked or open posting.
    """
    if not isinstance(guid, str) or len(guid) > 2048:
        raise ValueError("invalid_guid")
    match = _GUID_PATTERN.fullmatch(guid)
    if not match:
        raise ValueError("invalid_guid")
    company, slug = match.groups()
    url = f"https://himalayas.app/jobs/api/companies/{company}/jobs/{slug}"
    try:
        async with httpx2.AsyncClient(
            timeout=TIMEOUT_SECONDS, trust_env=False, follow_redirects=False
        ) as client:
            async with client.stream(
                "GET", url, headers={"Accept": "application/json"}
            ) as response:
                if response.status_code == 410:
                    return "closed"
                if response.status_code == 404:
                    return "not_found"
                if response.status_code == 429:
                    raise HimalayasError("rate_limited")
                if response.status_code != 200:
                    raise HimalayasError("provider_unavailable")
                body = bytearray()
                async for chunk in response.aiter_bytes():
                    body.extend(chunk)
                    if len(body) > MAX_RESPONSE_BYTES:
                        raise HimalayasError("response_too_large")
        try:
            job = _SingleJob.model_validate_json(bytes(body)).job
            expiry = datetime.fromtimestamp(job.expiryDate, UTC)
        except (ValidationError, ValueError, OverflowError, OSError):
            raise HimalayasError("invalid_response") from None
        if job.guid != guid or expiry <= datetime.now(UTC):
            raise HimalayasError("invalid_response")
        return "open"
    except httpx2.TimeoutException:
        raise HimalayasError("timeout") from None
    except httpx2.RequestError:
        raise HimalayasError("provider_unavailable") from None


async def search_kazakhstan(page: int = 1) -> SearchPage:
    """Fetch one bounded page, without retries, persistence, or provider fallback."""
    if type(page) is not int or not 1 <= page <= MAX_PAGE:
        raise ValueError("page must be an integer between 1 and 5")
    try:
        async with httpx2.AsyncClient(
            timeout=TIMEOUT_SECONDS, trust_env=False, follow_redirects=False
        ) as client:
            async with client.stream(
                "GET", SEARCH_URL, params={"country": "KZ", "page": page},
                headers={"Accept": "application/json"},
            ) as response:
                if response.status_code == 429:
                    raise HimalayasError("rate_limited")
                if response.status_code != 200:
                    raise HimalayasError("provider_unavailable")
                body = bytearray()
                async for chunk in response.aiter_bytes():
                    body.extend(chunk)
                    if len(body) > MAX_RESPONSE_BYTES:
                        raise HimalayasError("response_too_large")
        try:
            return SearchPage.model_validate_json(bytes(body))
        except ValidationError:
            raise HimalayasError("invalid_response") from None
    except httpx2.TimeoutException:
        raise HimalayasError("timeout") from None
    except httpx2.RequestError:
        raise HimalayasError("provider_unavailable") from None
