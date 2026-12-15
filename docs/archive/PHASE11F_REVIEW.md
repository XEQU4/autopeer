# Phase 11F — Setup documentation and audit-fix checkpoint

2026-10-22. **P10-06 resolved. P10-04 documentation gap corrected; fresh-machine
execution remains unvalidated. Instructions completed; clean-machine execution
not yet validated.** These are audit IDs, not additional PRD acceptance IDs.

## Documentation changes

- [README](../../README.md): current repository/feature state replaces obsolete
  no-commit/no-remote and future-integrated-verification claims. Historical phase
  checks retain their own dates and outcomes.
- [Windows setup](../WINDOWS_SETUP.md): Git/Docker prerequisites, private clone,
  absent-only `.env` creation, official standalone runtime acquisition, dedicated
  cache initialization, port 11435, explicitly targeted `qwen3:4b` pull, version/
  digest checks, backend URL, migrations, insert-only seed and readiness commands.
  It distinguishes previously tested Ollama 0.40.0 from untested new installations
  and mutable model weights. Fixture-only startup bypasses the live startup helper
  and documents restoration without changing `.env`.
- [LLM configuration](../LLM_CONFIGURATION.md): implemented review/matching replaces
  the obsolete Phase 06 deferral; provisioning is separate from ordinary startup.
- [Demo guide](../DEMO_GUIDE.md) and [acceptance record](../MVP_ACCEPTANCE.md): current
  setup links and limitation notes, with original Phase 08 results preserved.
- Dated references appended to [audit](../audit/PHASE10_AUDIT.md) and
  [backlog](../audit/FRONTEND_BACKLOG.md); original findings remain historical evidence.

## Included checkpoint phases

The checkpoint includes the Phase 10 audit/backlog; Phase 11A review read ordering
and recovery feedback; 11B profile-edit recovery; 11C persistent creation receipts
and original-snapshot retries; 11D extraction creation ordering; 11E collapsed-date
focus; and this documentation update. It includes their source, migrations 0007/
0008, tests, focused regression scripts and review reports. No new application
behavior, dependency, visual, model or prompt change was made in Phase 11F.

## Validation performed in this phase

- Inspected current status, accumulated changes and remote history. Starting HEAD
  was `9da4ef7efc58df9848eb6835f7ca4002f4e7919d`, branch `main`; the index was empty.
  Fetch found no additional remote commit. Existing origin is
  `https://github.com/XEQU4/autopeer.git`.
- Verified authenticated Git identity XEQU4, repository private visibility and
  push permission through GitHub's API using the existing Git credential helper.
  The connector identified XEQU4 but its repository lookup returned 404; local
  authenticated Git/API access succeeded. No credentials were printed or saved.
- Checked the official Git/Docker/Ollama documentation linked from Windows setup.
  Verified the 0.40.0 standalone asset name on the official
  [release asset listing](https://github.com/ollama/ollama/releases/expanded_assets/v0.40.0).
  An unauthenticated GitHub API metadata request hit a rate limit; the official
  release page provided the asset evidence. No archive or model was downloaded.
- Parsed 33 PowerShell blocks in operating docs without syntax errors. Both base
  and explicit-fixture Compose configurations passed `config --quiet`.
- Existing API reports migration `0008_extraction_run_order (head)`; direct and
  proxied health return `ok`. Effective configuration is Ollama, qwen3:4b and
  `http://host.docker.internal:11435/`. The container's model-list check failed
  with connection refused, and host loopback port 11435 was also unavailable.
  No listener was started/stopped to conceal this limit. Runtime/model readiness
  was therefore **not** newly established, and no inference was requested.
- Internal Markdown file targets, intended file inventory/sizes, secret patterns
  and Git whitespace were checked before committing. Runtime data, `.env`,
  `.tools/`, caches, databases, sessions, logs, dependencies, build output and
  ignored `tmp/` evidence are excluded. `.env.example` remains tracked unchanged.
- Starting-file hash comparison found only the six intended existing operating/
  audit documents changed, plus the two new documentation files. All prior source,
  scripts, original PRDs and Phase 11A–11E reports remain unchanged. `.env` and
  read-only business-data digests are unchanged; no user/QA records were added or
  deleted. Sessions and Alembic's version row are excluded from the data digest.

No clean machine was provisioned, container rebuild/restart performed, catalog
seed executed, or fixture mode switched in this phase. Startup scripts remain
non-downloading and unchanged. Syntax/config checks do not prove a new machine's
hardware, drivers, Docker host connectivity or model performance.

## Reused historical results, not rerun

See [11A](PHASE11A_REVIEW.md), [11B](PHASE11B_REVIEW.md),
[11C](PHASE11C_REVIEW.md), [11D](PHASE11D_REVIEW.md), and
[11E](PHASE11E_REVIEW.md). Their browser regressions recorded 14, 12, 9, 6 and 20
checks respectively (11E ran twice). Phase 11D recorded 160 backend tests; Phase
11E recorded passing frontend lint/typecheck/build, EN/RU at 375/1440px, focus
assertions and Phase 11C retry compatibility. Those checks were not rerun here.
The existing Vite chunk-size advisory remains. Original Phase 08 results and its
five portable screenshots remain unchanged; other captures and the 12-second
fixture-revisit video are local-only, not a full live-demo recording.

## Outstanding issues and owner verification

- Live Python/FastAPI omissions and misleading tutorial clarification questions
  remain. Manual entry repairs the reviewed record, not model accuracy.
- All eight vacancies are fictional; fixture output is prerecorded and explicitly
  disclosed. No real external vacancy journey or broad model accuracy is claimed.
- Unsaved recovery state remains memory-only; reload, leaving the form or account
  changes may discard it. Creation receipts persist, but the browser's unresolved
  attempt/newer draft does not survive every such boundary.
- **The Phase 11D concurrency-related 503 observation remains unresolved.** It is
  neither fixed here nor dismissed as merely a harness issue.
- Fresh-machine execution, a full accessibility/device matrix and unrelated UX
  backlog work remain open. The local Ollama endpoint was unavailable during this
  phase; use the existing startup path when preparing a later live demonstration.

The final response records the resulting commit SHA and actual push outcome, so
this report does not amend itself to embed its own hash. Verify from the root:

```powershell
git status
git log -1
git ls-remote origin refs/heads/main
```

Compare HEAD with `main` on the private
[repository page](https://github.com/XEQU4/autopeer). No deployment or further
application work is included. Stop after Phase 11F.
