# Phase 05 review — 2026-10-21

Evidence portability note (Phase 09): only the five selected Phase 08 PNGs in
`docs/demo-evidence/` are included in this repository. Paths marked local-only
refer to ignored artifacts on the original workstation, unavailable after cloning.

Historical initial implementation review. The later [focused Phase 05 fix](PHASE05_FIX_REVIEW.md)
resolved connectivity and records actual live results, prompt revisions and remaining
quality limits. Its separate AutoPeer installation supersedes the shared-runtime setup below.

Saved projects now support explicit skill extraction with persisted, unconfirmed
suggestions and questions. Ollama and a named fixture have separate implementations;
neither silently falls back to the other. No approved claims, review controls,
matching, cloud adapter or Phase 06 functionality was added.

## What works

The project detail page loads safe processing settings and owned run history.
Suggest skills analyzes only the saved version; missing summary/contribution links
back to editing. The UI keeps the saved project readable during processing, displays
structured cards with exact excerpts and pending-review labels, and preserves earlier
results on errors. Questions have a working Edit project action. EN/RU switching does
not regenerate or translate stored results. The original analyzed text is expandable.

Runs commit before inference, with no SQLite transaction held across the request.
Snapshots, input/prompt versions, actual model identifiers, language, safe failures,
timestamps and stable suggestion IDs persist. Request UUIDs deduplicate retries;
explicit reruns create new runs. A lost response can be reconciled through Check
saved status before rerunning. Startup recovers interrupted requests. Project edits
mark older results stale; deletion cascades to runs and suggestions without recreating
a project if an outstanding request finishes later. Projects remain draft.

## Checks and evidence

| Check | Result |
| --- | --- |
| Frontend lint/typecheck/build | Passed; Vite reports a non-blocking ~516 kB main-chunk warning (~158 kB gzip) |
| Backend Ruff/pytest | Passed: 74 tests total, including existing accounts/project coverage |
| Migrations | Fresh databases and upgrade from 0002_projects; existing project/account/session preserved; migration 0003 applied in Docker |
| Provider HTTP mocks | Schema-based payload, stream=false, bounded output, thinking compatibility, valid/empty/questions-only responses, malformed schema/JSON, missing content, truncation, fabricated quotes, alias handling and safe errors |
| Ownership / AC-03 | Existing tests preserved; every extraction endpoint rejects unauthenticated users and hides other-owner project/run IDs with the same 404 as unknown IDs |
| Saved input only | Forged snapshots, provider/owner fields, invalid versions/languages/request IDs rejected |
| Concurrency/lifecycle | Pending duplicate returns the same run without another inference; concurrent project edit keeps old snapshot; concurrent deletion removes run; restart marks unfinished runs interrupted |
| Fixture integration | Exact four-field sample required; mismatch fails; Python only; original English quote unchanged; EN/RU explanation variants; provider label survives configuration changes |
| Browser fixture flow | Create separate demo → Suggest → pending review → reload, stable IDs; double click one request; locale switch no regeneration; explicit language-specific rerun new run |
| Browser error recovery | Real unreachable-provider response persists; session recovery retains prior results; intentionally dropped response reconciles without duplicate work; next explicit rerun creates a new run |
| Browser versioning | Edited sample shows stale version-1 evidence; new version-2 attempt does not overwrite either earlier run |
| Questions UI | Mocked GET presentation shows questions prominently and Edit project opens the editor; this is not a semantic inference test |
| EN/RU responsive review | Chrome at 375/1440 px, verified 100% zoom; 16px body text, no horizontal overflow; all four result screenshots visually inspected |
| Keyboard/reduced motion | Accessible action focus and keyboard-expandable source snapshot; no running animations under reduced motion |
| Preservation | Hashes unchanged for .env, tokens.css, shared Button, landing TSX/CSS and migrations 0001/0002 |
| Docker | Rebuilt web/api, applied migration, switched fixture/timeout configurations explicitly without editing .env; final configuration restored to original Ollama settings |
| Final recovery / cleanup | Rebuilt browser sign-in recovery clears the expired-session alert and keeps all three prior results without rerunning; deleted only the three Phase 05 QA projects, then confirmed their runs return 404 |

### AC-05: actual timeout scenario

A deterministic backend test waits beyond a one-second overall deadline and verifies
the exact saved project remains unchanged, the run fails with extraction_timeout,
and no suggestions/claims are fabricated. The browser additionally exercised a
real HTTP timeout against a dedicated local QA stub (not Ollama): one-second backend
deadline, four-second delayed response, about **2.84 seconds** from the browser's
click initiation to the failed result. It showed the translated error, enabled Retry,
and retained the draft and failed run after refresh. **AC-05 passes for this scenario.**

The stub initially could not be reached through Docker's host gateway, so it ran
inside the QA API container on loopback. This was explicitly a timeout test endpoint,
not an attempt to reach Windows Ollama through container localhost. The temporary
configuration and process were removed by recreating api afterwards.

### Real Ollama evaluation: blocked

Configured provider/model: **ollama / qwen3:4b**, timeout 90s, Docker URL
http://host.docker.internal:11434. Both host and container availability probes failed.
A browser request returned provider_unavailable in about **1.96 seconds**, persisted
as failed with actual model=null. **No model completed real inference.** Installed
alternatives could not be enumerated, so none was selected or downloaded.

All six requested live semantic cases remain untested: explicit personal Python,
teammate-only Docker, negated Docker, tutorial-only exposure, the vague Russian
website/Fullstack example, and explicit FastAPI with no named database. They must
be evaluated in EN/RU when the existing host service becomes reachable. Mock and
fixture successes do not establish semantic precision or safe attribution on live
inputs. No live-quality pass or failure is inferred from unavailable infrastructure.

## Changed files

- Backend: `app/models.py`, `app/main.py`, `app/core/config.py`,
  `app/extraction_schemas.py`, `app/routes/extractions.py`,
  `app/services/llm.py`, `extraction_prompt.py`, `extraction_fixture.py`,
  `alembic/versions/0003_extractions.py`.
- Tests: `tests/test_extractions.py`, `tests/test_llm_adapter.py`, plus expected-table
  sets in `test_accounts.py` and `test_projects.py`.
- Runtime dependencies: `backend/pyproject.toml`, `backend/uv.lock` promote the
  already-locked httpx2 client from test-only to runtime; no new AI framework.
- Frontend: `features/projects/ExtractionSection.tsx`, `ExtractionResult.tsx`,
  `extraction-types.ts`, `extraction.css`, `ProjectDetail.tsx`, `SessionRecovery.tsx`,
  `lib/api.ts`, `i18n/index.ts`, EN/RU `locales/*/extraction.json`.
- Configuration/docs: `compose.fixture.yaml`, `README.md`,
  `docs/LLM_CONFIGURATION.md`, this review. QA scripts/screenshots are ignored in tmp.

## Screenshots

EN desktop (local-only: `tmp/phase05-result-en-1440.png`) ·
RU desktop (local-only: `tmp/phase05-result-ru-1440.png`) ·
EN mobile (local-only: `tmp/phase05-result-en-375.png`) ·
RU mobile (local-only: `tmp/phase05-result-ru-375.png`).
These show the explicitly labeled fixture, not live Ollama output.

## Manual verification

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build web api
Start-Process 'http://localhost:5173/app/projects'
```

Log in, open a saved project, add/save both description and personal contribution,
then Suggest skills. Refresh, switch EN/RU, and inspect the preserved excerpt/version.
Edit and save; check that prior results are stale before explicitly rerunning.

Explicit fixture mode:

```powershell
docker compose -f compose.yaml -f compose.fixture.yaml up -d --force-recreate api
```

Reload a saved project → Create demo project → Suggest skills. Only Python is
suggested; Docker remains a teammate's tool. Edit the sample and verify that the
fixture will not analyze arbitrary changed text. Restore the original Ollama mode:

```powershell
docker compose -f compose.yaml up -d --force-recreate api
```

The [configuration guide](../LLM_CONFIGURATION.md) includes exact sample fields,
installed-model diagnostics and the precise OLLAMA_MODEL configuration change.
No .env replacement, model download, host restart or volume removal is required.

## Limits and stop point

Mechanical schema/quotation validation is not semantic verification. Live attribution
quality is blocked, not passed. Large prompts may exceed the conservative 14,000-byte
budget and require a shorter saved description. Output is limited to 20 suggestions,
8 questions and 2048 generated tokens; truncated responses fail instead of becoming
empty successes. The backend deadline is capped at 300s; frontend timeout is 350s.
One API process is supported; no distributed worker/job platform was introduced.

Chrome was checked for the new UI; Firefox/Safari/assistive technologies were not
retested in this phase. AC-04 is only immutable-version groundwork; approved-claim
preservation is deferred. AC-01, AC-02 and AC-06 remain incomplete. Stop after Phase 05.
