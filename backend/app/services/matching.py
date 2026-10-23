from datetime import UTC, date, datetime, timedelta

from app.job_schemas import Comparison, Coverage, Evidence, JobOut, JobValues, RequirementMatch
from app.models import ExtractionRun, Project, SkillSuggestion
from app.services.skill_reviews import canonical_name, eligible_claims, skill_key

FRESHNESS_DAYS = 30


def today():
    return datetime.now(UTC).date()


def job_result(job, as_of: date | None = None):
    value = JobValues.model_validate(job)
    now = as_of or today()
    status, reason = value.status, "operator"
    if status not in {"expired", "removed"}:
        if value.expires_at and value.expires_at <= now:
            status, reason = "expired", "expired_date"
        elif status == "active":
            if value.is_demo:
                reason = "demo"
            elif not value.last_checked_at:
                status, reason = "stale", "not_checked"
            elif not now - timedelta(days=FRESHNESS_DAYS) <= value.last_checked_at <= now:
                status, reason = "stale", "check_outdated"
            else:
                reason = "checked"
    return JobOut(**value.model_dump(), effective_status=status, freshness_reason=reason)


def owner_evidence(db, owner_id):
    """No role, preferences, raw text or pending suggestions participate in eligibility."""
    grouped: dict[str, list[Evidence]] = {}
    for claim in eligible_claims(db, owner_id):
        project = db.get(Project, claim.project_id)
        suggestion = db.get(SkillSuggestion, claim.suggestion_id) if claim.suggestion_id else None
        run = db.get(ExtractionRun, suggestion.run_id) if suggestion else None
        grouped.setdefault(skill_key(claim.canonical_skill), []).append(
            Evidence(
                claim_id=claim.id,
                project_id=project.id,
                project_title=project.title,
                source_version=claim.source_version,
                usage_context=claim.usage_context,
                source_text=claim.personal_use or (suggestion.source_excerpt if suggestion else ""),
                source_kind="manual"
                if claim.origin == "manual"
                else "corrected"
                if claim.personal_use
                else "ai",
                fixture=bool(run and run.provider == "fixture"),
            )
        )
    return grouped


def compare_group(requirements, evidence):
    results, seen = [], set()
    for requirement in requirements:
        key = (
            ("tool", skill_key(requirement.skill))
            if requirement.kind == "tool"
            else ("unknown", tuple(sorted(requirement.text.items())))
        )
        if key in seen:
            continue
        seen.add(key)
        sources = evidence.get(key[1], []) if requirement.kind == "tool" else []
        results.append(
            RequirementMatch(
                **requirement.model_dump(exclude={"skill"}),
                skill=canonical_name(requirement.skill) if requirement.skill else None,
                state="unknown"
                if requirement.kind == "unknown"
                else "matched"
                if sources
                else "not_found",
                sources=sources,
            )
        )
    return results, Coverage(
        matched=sum(item.state == "matched" for item in results),
        listed_tools=sum(item.kind == "tool" for item in results),
        unknown=sum(item.state == "unknown" for item in results),
    )


def compare(job, evidence):
    required, required_coverage = compare_group(job.required, evidence)
    preferred, preferred_coverage = compare_group(job.preferred, evidence)
    return Comparison(
        required=required,
        preferred=preferred,
        required_coverage=required_coverage,
        preferred_coverage=preferred_coverage,
    )
