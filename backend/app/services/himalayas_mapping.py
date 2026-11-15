"""Prepare unverified Himalayas data without publishing or persisting it.

This intermediate object is deliberately not a JobValues: search results alone
do not establish that a vacancy remains open or classify its requirements.
"""

from datetime import UTC, datetime
from hashlib import sha256
from html.parser import HTMLParser
from typing import Literal
from urllib.parse import urlsplit

from pydantic import AnyHttpUrl, BaseModel, ConfigDict, Field, ValidationError

from app.services.himalayas import Location, SourceJob


class MappingError(ValueError):
    """A safe mapping error that does not expose the upstream content."""


class UnverifiedVacancy(BaseModel):
    """An intermediate result that must not be presented as a live vacancy."""

    model_config = ConfigDict(extra="forbid")

    id: str
    title: str
    employer: str
    source_url: str
    application_url: str
    description_text: str = Field(repr=False)
    # Keep the original intact for provenance; never inject it into HTML.
    description_html_untrusted: str = Field(repr=False)
    location_restrictions: list[Location | str]
    timezone_restrictions: list[str | int | float]
    updated_at: datetime
    expires_at: datetime
    requirements_state: Literal["unparsed"] = "unparsed"
    status: Literal["unverified"] = "unverified"
    publishable: Literal[False] = False


class _PlainText(HTMLParser):
    _block_tags = frozenset({
        "address", "article", "blockquote", "br", "dd", "div", "dl", "dt", "h1", "h2",
        "h3", "h4", "h5", "h6", "header", "hr", "li", "main", "ol", "p", "pre",
        "section", "table", "td", "th", "tr", "ul",
    })
    _hidden_tags = frozenset({"script", "style", "template"})

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.hidden: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in self._hidden_tags:
            self.hidden.append(tag)
        elif not self.hidden and tag in self._block_tags:
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if self.hidden:
            if tag == self.hidden[-1]:
                self.hidden.pop()
        elif tag in self._block_tags:
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        if not self.hidden:
            self.parts.append(data)

    def text(self) -> str:
        # Do not interpret HTML as code; consumers must still render as text.
        return "\n".join(line.strip() for line in "".join(self.parts).splitlines()).strip()


def _safe_http_link(value: str) -> None:
    try:
        parsed = AnyHttpUrl(value)
    except ValidationError:
        raise MappingError("invalid_link") from None
    if parsed.username or parsed.password:
        raise MappingError("invalid_link")


def prepare_vacancy(job: SourceJob) -> UnverifiedVacancy:
    """Preserve source facts while leaving eligibility and publication unverified."""
    if not job.title.strip() or not job.companyName.strip():
        raise MappingError("missing_title_or_employer")
    _safe_http_link(job.guid)
    _safe_http_link(job.applicationLink)
    source = urlsplit(job.guid)
    if (
        source.scheme != "https"
        or source.hostname != "himalayas.app"
        or source.port not in (None, 443)
    ):
        raise MappingError("invalid_source_link")

    try:
        updated = datetime.fromtimestamp(job.pubDate, UTC)
        expires = datetime.fromtimestamp(job.expiryDate, UTC)
    except (ValueError, OverflowError, OSError):
        raise MappingError("invalid_source_timestamp") from None

    parser = _PlainText()
    try:
        parser.feed(job.description)
        parser.close()
    except (ValueError, AssertionError):
        raise MappingError("invalid_description") from None
    description_text = parser.text()
    if not description_text:
        raise MappingError("empty_description")

    return UnverifiedVacancy(
        id="himalayas-" + sha256(job.guid.encode("utf-8")).hexdigest(),
        title=job.title,
        employer=job.companyName,
        source_url=job.guid,
        application_url=job.applicationLink,
        description_text=description_text,
        description_html_untrusted=job.description,
        location_restrictions=job.locationRestrictions,
        timezone_restrictions=job.timezoneRestrictions,
        updated_at=updated,
        expires_at=expires,
    )
