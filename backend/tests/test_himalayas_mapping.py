from datetime import UTC, datetime

import pytest

from app.services.himalayas import SourceJob
from app.services.himalayas_mapping import MappingError, prepare_vacancy


def source_job(**changes):
    # Fictional values exercise mapping without publishing a fictional listing.
    values = {
        "title": "Backend role",
        "companyName": "Example employer",
        "guid": "https://himalayas.app/companies/example/jobs/backend",
        "applicationLink": "https://example.test/apply?source=example",
        "description": "<p>Python &amp; FastAPI</p><p>Details</p>",
        "locationRestrictions": ["KZ"],
        "timezoneRestrictions": [5, 5.5],
        "pubDate": 1700000000,
        "expiryDate": 1900000000,
    }
    return SourceJob.model_validate(values | changes)


def test_preserves_source_fields_without_classifying_or_approving():
    source = source_job()
    result = prepare_vacancy(source)
    assert result.id.startswith("himalayas-")
    assert len(result.id) == 74
    assert result.id == prepare_vacancy(source).id
    assert result.source_url == source.guid
    assert result.application_url == source.applicationLink
    assert result.source_url != result.application_url
    assert result.description_html_untrusted == source.description
    assert result.description_text == "Python & FastAPI\n\nDetails"
    assert result.updated_at == datetime.fromtimestamp(source.pubDate, UTC)
    assert result.expires_at == datetime.fromtimestamp(source.expiryDate, UTC)
    assert result.location_restrictions == ["KZ"]
    assert result.timezone_restrictions == [5, 5.5]
    assert result.requirements_state == "unparsed"
    assert result.status == "unverified"
    assert result.publishable is False
    assert "required" not in result.model_fields_set


def test_long_description_is_not_truncated_and_untrusted_code_is_not_visible():
    words = "A" * 10000
    html = f"<p>{words}</p><script>alert(1)</script><style>body{{color:red}}</style><p>End</p>"
    result = prepare_vacancy(source_job(description=html))
    assert result.description_html_untrusted == html
    assert result.description_text == words + "\n\nEnd"
    assert "alert" not in result.description_text
    assert "color" not in result.description_text
    assert html not in repr(result)


@pytest.mark.parametrize("guid", [
    "not-an-id", "javascript:alert(1)", "http://himalayas.app/a",
    "https://himalayas.app.evil.test/a", "https://user:pass@himalayas.app/a",
    "https://himalayas.app:444/a",
])
def test_invalid_source_link_is_rejected(guid):
    with pytest.raises(MappingError):
        prepare_vacancy(source_job(guid=guid))


def test_invalid_application_link_cannot_be_injected_by_constructed_source():
    source = source_job().model_copy(update={"applicationLink": "javascript:alert(1)"})
    with pytest.raises(MappingError, match="^invalid_link$"):
        prepare_vacancy(source)


def test_missing_source_id_is_rejected_even_for_constructed_source():
    source = source_job().model_copy(update={"guid": ""})
    with pytest.raises(MappingError, match="^invalid_link$"):
        prepare_vacancy(source)


@pytest.mark.parametrize("changes,code", [
    ({"title": "   "}, "missing_title_or_employer"),
    ({"companyName": "  "}, "missing_title_or_employer"),
    ({"description": "<script>alert(1)</script>"}, "empty_description"),
    ({"expiryDate": 10**30}, "invalid_source_timestamp"),
])
def test_incomplete_input_is_rejected_without_inventing_values(changes, code):
    with pytest.raises(MappingError, match=f"^{code}$"):
        prepare_vacancy(source_job(**changes))


def test_past_expiry_does_not_make_result_publishable():
    result = prepare_vacancy(source_job(expiryDate=1))
    assert result.status == "unverified"
    assert result.publishable is False
