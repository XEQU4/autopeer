import asyncio
import json

import httpx2
import pytest
from test_himalayas import mock_transport, source_job

from app.services import himalayas

GUID = "https://himalayas.app/companies/example-company/jobs/python-developer"
DETAIL_URL = "https://himalayas.app/jobs/api/companies/example-company/jobs/python-developer"


def detail_job(**changes):
    return source_job() | {"guid": GUID, "expiryDate": 4102444800} | changes


def check(guid=GUID):
    return asyncio.run(himalayas.check_job_status(guid))


def test_status_200_requires_matching_valid_job(monkeypatch):
    requests = []

    def handler(request):
        requests.append(request)
        return httpx2.Response(200, json={"job": detail_job()})

    configs = mock_transport(monkeypatch, handler)
    assert check() == "open"
    assert len(requests) == 1
    assert requests[0].method == "GET"
    assert str(requests[0].url) == DETAIL_URL
    assert configs == [{"timeout": 10, "trust_env": False, "follow_redirects": False}]


@pytest.mark.parametrize("code,expected", [(410, "closed"), (404, "not_found")])
def test_closed_and_not_found_are_distinct(monkeypatch, code, expected):
    mock_transport(monkeypatch, lambda _: httpx2.Response(code, text="untrusted"))
    assert check() == expected


@pytest.mark.parametrize("status,code", [
    (429, "rate_limited"), (302, "provider_unavailable"),
    (401, "provider_unavailable"), (503, "provider_unavailable"),
])
def test_other_responses_are_errors_without_body(monkeypatch, status, code):
    mock_transport(monkeypatch, lambda _: httpx2.Response(status, text="sensitive body"))
    with pytest.raises(himalayas.HimalayasError) as exc:
        check()
    assert str(exc.value) == code


@pytest.mark.parametrize("value", [
    "http://himalayas.app/companies/a/jobs/b",
    "https://himalayas.app.evil.test/companies/a/jobs/b",
    "https://user:pass@himalayas.app/companies/a/jobs/b",
    "https://himalayas.app:444/companies/a/jobs/b",
    "https://himalayas.app/companies/a/jobs/b?next=x",
    "https://himalayas.app/companies/a/jobs/b#fragment",
    "https://himalayas.app/companies/a/jobs/../b",
    "https://himalayas.app/companies/a/jobs/%2e%2e",
    "https://himalayas.app/companies/a/jobs/b%2fc",
    "https://himalayas.app/companies/a/jobs/b\\other",
    "https://himalayas.app/companies//jobs/b",
    "https://himalayas.app/companies/a/jobs/b/extra",
    "https://himalayas.app/companies/a/jobs/b/",
    "https://himalayas.app/companies/a/jobs/b\n",
    "https://himalayas.app/companies/a/jobs/" + "x" * 2050,
    None,
])
def test_noncanonical_guid_never_reaches_network(monkeypatch, value):
    requests = []
    mock_transport(monkeypatch, lambda request: requests.append(request))
    with pytest.raises(ValueError, match="^invalid_guid$"):
        check(value)
    assert not requests


@pytest.mark.parametrize("payload", [
    {},
    {"job": {}},
    {"job": detail_job(guid="https://himalayas.app/companies/other/jobs/python-developer")},
    {"job": detail_job(expiryDate=1)},
    {"job": detail_job(expiryDate=10**30)},
    {"job": detail_job(expiryDate="4102444800")},
])
def test_200_with_mismatched_incomplete_or_expired_job_is_not_open(monkeypatch, payload):
    mock_transport(monkeypatch, lambda _: httpx2.Response(200, json=payload))
    with pytest.raises(himalayas.HimalayasError, match="^invalid_response$"):
        check()


def test_malformed_and_oversize_responses_are_not_open(monkeypatch):
    mock_transport(monkeypatch, lambda _: httpx2.Response(200, content=b"{bad"))
    with pytest.raises(himalayas.HimalayasError, match="^invalid_response$"):
        check()


def test_oversize_response_is_rejected(monkeypatch):
    content = json.dumps({"job": detail_job(description="x" * 2000)}).encode()
    monkeypatch.setattr(himalayas, "MAX_RESPONSE_BYTES", 1000)
    mock_transport(monkeypatch, lambda _: httpx2.Response(200, content=content))
    with pytest.raises(himalayas.HimalayasError, match="^response_too_large$"):
        check()


def test_timeout_is_not_open_and_does_not_leak_diagnostics(monkeypatch):
    def handler(request):
        raise httpx2.ReadTimeout("sensitive body", request=request)

    mock_transport(monkeypatch, handler)
    with pytest.raises(himalayas.HimalayasError, match="^timeout$"):
        check()
