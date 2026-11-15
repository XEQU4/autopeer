# Himalayas vacancy source: read-only client

`backend/app/services/himalayas.py` reads one page from the public HTTPS search
API with `country=KZ`. The source also includes worldwide remote jobs; this is
not a Kazakhstan-only local vacancy feed. The client accepts pages 1–5, returns
validated source fields, and makes no database changes. It has no API route or
catalog integration. It does not extract requirements, compare skills, or send
vacancy text to an LLM.

`backend/app/services/himalayas_mapping.py` converts a source record into an
intermediate `UnverifiedVacancy`, not a catalog record. It retains the original
untrusted HTML and a plain-text rendering without truncation; consumers must
render the latter as text, never inject the original HTML. The Himalayas source
URL and original application URL remain separate and unchanged. Location and
timezone restrictions are retained without interpretation; `pubDate` is kept as
an update timestamp. Requirements are marked `unparsed`, status is
`unverified`, and `publishable` is false even if the recorded expiry date is in
the future. This transformation does not check whether the listing is open and
does not connect it to the catalog or matching.

A live request during development returned one page of 20 records. This checks
connectivity and the current response shape only; it does not guarantee future
availability, eligibility, completeness, or current vacancy status. The live
response used strings in `locationRestrictions` and numeric values in
`timezoneRestrictions`; the published schema also describes location objects
and string offsets. The client preserves these forms without inferring timezone
units or a candidate's right to work. Descriptions are untrusted HTML and must
not be rendered as HTML.

The [API documentation](https://himalayas.app/docs/remote-jobs-api) says
`pubDate` is the last update time, not necessarily the publication date, and
`expiryDate` is an upper bound: jobs can close earlier. The feed is refreshed
within 24 hours. `check_job_status` makes a separate read-only request for a
canonical Himalayas job URL. HTTP 200 is accepted as `open` only for a valid
response with the same GUID and a future expiry; HTTP 410 returns `closed` and
HTTP 404 `not_found`. Rate limits, timeouts, invalid responses and other errors
do not confirm that a vacancy is open. The provider may cache the single-job
response for up to ten minutes, so `open` does not guarantee immediate currency.
The check is not wired into the catalog, UI, or database. An API key is not
required for a quick test; unauthenticated calls share a lower rate limit. No
key is configured here.

Before displaying or storing these jobs, implement source attribution and
freshness handling, preserve `applicationLink` unchanged for every Apply action,
remove expired jobs, and comply with the remaining [API terms](https://himalayas.app/terms).
Those terms permit display in an operator's own app with attribution, but
prohibit onward syndication to other job boards and aggregators. The
[API guide](https://himalayas.app/api) describes pagination and a status endpoint.
Do not assume a source listing grants work authorization or that requirements
can be classified automatically; check both separately in the original posting.
