"""Conservative catalog filtering by stated preferences, not evidence of skill."""

from app.extraction_schemas import normalized_name
from app.job_schemas import JobOut
from app.models import Profile

# Only categories that correspond directly to a profile choice. In particular,
# general IT is not assumed to be full-stack or mobile development.
ROLE_CATEGORIES = {
    "backend_intern": "backend",
    "frontend_intern": "frontend",
    "qa_intern": "qa",
    "data_analyst_intern": "data_analysis",
    "soc_analyst_intern": "soc",
    "junior_security_analyst": "security",
    "devops_intern": "devops",
}

CITY_LOCATIONS = {
    "astana": {"astana, kazakhstan", "астана, казахстан", "astana", "астана"},
    "almaty": {"almaty, kazakhstan", "алматы, казахстан", "almaty", "алматы"},
    "shymkent": {"shymkent, kazakhstan", "шымкент, казахстан", "shymkent", "шымкент"},
    "karaganda": {"karaganda, kazakhstan", "караганда, казахстан", "karaganda", "караганда"},
    "aktobe": {"aktobe, kazakhstan", "актобе, казахстан", "aktobe", "актобе"},
}
COUNTRY_LOCATIONS = {"kazakhstan", "казахстан"}


def matches_preferences(job: JobOut, profile: Profile) -> bool:
    """Match only facts the catalog can identify; unspecified preferences are ignored.

    'Other' does not identify a city, so only explicitly nationwide remote work
    satisfies it. Unknown categories and contradictory/unknown location text
    do not become matches. Flexible means that format is not restricted.
    """
    roles = profile.target_roles or []
    categories = {ROLE_CATEGORIES[role] for role in roles if role in ROLE_CATEGORIES}
    if roles and job.role not in categories:
        return False
    if profile.work_preference not in (None, "flexible"):
        if job.arrangement != profile.work_preference:
            return False
    if profile.city is not None:
        locations = {normalized_name(value) for value in job.location.values()}
        nationwide = job.arrangement == "remote" and locations.issubset(COUNTRY_LOCATIONS)
        exact_city = bool(locations) and locations.issubset(CITY_LOCATIONS.get(profile.city, set()))
        if not (nationwide or exact_city):
            return False
    return True
