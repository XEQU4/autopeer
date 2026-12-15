import asyncio
import json

import httpx2
import pytest

from app.services import himalayas


def source_job():
    # Fully fictional data, never used as a live catalog record.
    return {
        "title": "Synthetic role",
        "companyName": "Synthetic employer",
        "guid": "synthetic-id",
        "applicationLink": "https://example.test/apply?x=1",
        "description": "<p>Synthetic source HTML</p>",
        "locationRestrictions": [{"alpha2": "KZ", "name": "Kazakhstan", "slug": "kazakhstan"}],
        "timezoneRestrictions": ["UTC+5"],
        "pubDate": 1700000000,
        "expiryDate": 1900000000,
    }


def mock_transport(monkeypatch, handler):
    original = httpx2.AsyncClient
    configurations = []

    def client(**kwargs):
        configurations.append(kwargs)
        return original(**kwargs, transport=httpx2.MockTransport(handler))

    monkeypatch.setattr(himalayas.httpx2, "AsyncClient", client)
    return configurations


def test_search_requests_only_one_country_filtered_page(monkeypatch):
    requests = []

    def handler(request):
        requests.append(request)
        return httpx2.Response(200, json={"jobs": [source_job()], "totalCount": 25})

    configs = mock_transport(monkeypatch, handler)
    result = asyncio.run(himalayas.search_kazakhstan(page=2))

    assert len(requests) == 1
    assert str(requests[0].url) == f"{himalayas.SEARCH_URL}?country=KZ&page=2"
    assert configs == [{"timeout": 10, "trust_env": False, "follow_redirects": False}]
    assert result.totalCount == 25
    assert result.jobs[0].pubDate == 1700000000
    assert result.jobs[0].applicationLink == source_job()["applicationLink"]
    assert result.jobs[0].description == source_job()["description"]
    assert source_job()["description"] not in repr(result)


def test_observed_source_restriction_shapes_are_preserved(monkeypatch):
    observed = {**source_job(), "locationRestrictions": ["KZ"],
                "timezoneRestrictions": [5, 5.5]}
    mock_transport(monkeypatch, lambda _: httpx2.Response(
        200, json={"jobs": [observed], "totalCount": 1}
    ))
    job = asyncio.run(himalayas.search_kazakhstan()).jobs[0]
    assert job.locationRestrictions == ["KZ"]
    assert job.timezoneRestrictions == [5, 5.5]


@pytest.mark.parametrize("page", [0, -1, 6, 1.5, True, "1"])
def test_rejects_unbounded_or_invalid_page_without_request(monkeypatch, page):
    requests = []
    mock_transport(monkeypatch, lambda request: requests.append(request))
    with pytest.raises(ValueError):
        asyncio.run(himalayas.search_kazakhstan(page))
    assert not requests


@pytest.mark.parametrize("status,code", [(429, "rate_limited"), (403, "provider_unavailable"),
                                         (302, "provider_unavailable"),
                                         (500, "provider_unavailable")])
def test_upstream_failure_is_explicit_and_does_not_echo_body(monkeypatch, status, code):
    mock_transport(monkeypatch, lambda _: httpx2.Response(status, text="private diagnostic"))
    with pytest.raises(himalayas.HimalayasError) as exc:
        asyncio.run(himalayas.search_kazakhstan())
    assert str(exc.value) == code


@pytest.mark.parametrize("payload", [
    {}, {"jobs": "bad", "totalCount": 0}, {"jobs": [], "totalCount": "1"},
    {"jobs": [{**source_job(), "pubDate": "1700000000"}], "totalCount": 1},
    {"jobs": [{**source_job(), "applicationLink": "javascript:alert(1)"}], "totalCount": 1},
    {"jobs": [{**source_job(), "applicationLink": "https://user:pass@example.test/"}],
     "totalCount": 1},
    {"jobs": [source_job()] * 21, "totalCount": 21},
])
def test_invalid_provider_response_is_rejected_without_echoing_it(monkeypatch, payload):
    mock_transport(monkeypatch, lambda _: httpx2.Response(200, json=payload))
    with pytest.raises(himalayas.HimalayasError, match="^invalid_response$"):
        asyncio.run(himalayas.search_kazakhstan())


def test_malformed_json_and_oversized_response(monkeypatch):
    mock_transport(monkeypatch, lambda _: httpx2.Response(200, content=b"{not json"))
    with pytest.raises(himalayas.HimalayasError, match="^invalid_response$"):
        asyncio.run(himalayas.search_kazakhstan())


def test_oversized_response(monkeypatch):
    content = json.dumps({"jobs": [], "totalCount": 0, "extra": "x" * 2000}).encode()
    monkeypatch.setattr(himalayas, "MAX_RESPONSE_BYTES", 1000)
    mock_transport(monkeypatch, lambda _: httpx2.Response(200, content=content))
    with pytest.raises(himalayas.HimalayasError, match="^response_too_large$"):
        asyncio.run(himalayas.search_kazakhstan())


def test_timeout_has_safe_error(monkeypatch):
    def handler(request):
        raise httpx2.ReadTimeout("private diagnostic", request=request)

    mock_transport(monkeypatch, handler)
    with pytest.raises(himalayas.HimalayasError, match="^timeout$"):
        asyncio.run(himalayas.search_kazakhstan())
