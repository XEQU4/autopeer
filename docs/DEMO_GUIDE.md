# AutoPeer local demo — 3–5 minutes

Use a fresh synthetic demo account. Do not use an owner’s personal account or
present synthetic credentials as a shared login. The 50 demo vacancies are fictional.
AI proposes; only explicit user review makes a self-reported skill eligible for matching.

For a new installation, follow [first-time Windows setup](WINDOWS_SETUP.md).
Instructions completed; clean-machine execution not yet validated.

Known operating limits: unsaved recovery state is memory-only; reload/navigation
or account changes can discard it. The lock-related 503 observed during
[Phase 11D](archive/PHASE11D_REVIEW.md) was reproduced with an independent SQLite reader:
the async extraction route blocked its event loop while waiting for a database
transaction. Its database phases now run in workers, with regression coverage
for concurrent requests and cancellation. This does not guarantee success under
arbitrary contention: SQLite's lock timeout and the finite worker pool still apply.

## Start from your configured Windows checkout

Docker Desktop must be running with Linux containers. Keep the existing `.env`,
dedicated `.tools/ollama` runtime and `.tools/ollama-models` cache. For a new checkout,
complete the [README setup](../README.md#start-with-docker-desktop) and
[local model configuration](LLM_CONFIGURATION.md) first; the script installs nothing.

```powershell
# Run from the root of your autopeer checkout.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-demo.ps1
```

This rebuilds/starts web and api, waits up to 60 seconds for API health, checks the
selected provider, and starts or reuses AutoPeer Ollama on port 11435 only when selected.
It does not make a Gemini request at startup. It
seeds missing demo vacancies idempotently, checks the web proxy, and opens
http://localhost:5173/. It does not download a model, reset data, replace `.env`,
touch iz2 or select fixture mode. Use `-NoBrowser` when a browser is already open.
The script’s health checks use IPv4 loopback; use **localhost consistently** in the browser.

If startup fails, read its error and inspect only this stack:

```powershell
docker compose logs --tail 50 api web
Invoke-RestMethod 'http://127.0.0.1:8000/api/health'
```

Do not delete volumes. Live-model readiness failure is not permission to pretend
fixture output is live. Matching/manual review/bookmarks work without inference.

## Walkthrough

1. **0:00–0:45 — Landing → Get started.** Register with a new synthetic account.
   Enter a display name, select Backend Intern, and open the workspace.
2. **0:45–1:30 — Add project.** Save these separate fields:

   | Field | Value |
   | --- | --- |
   | Project title | Authentication log API — demo |
   | What did you build? | Our team built an API for inspecting authentication logs. |
   | Your role | Backend developer |
   | What did you personally do? | I wrote Python scripts to parse authentication logs and implemented HTTP endpoints with FastAPI. My teammate configured Docker. |

3. **1:30–2:30 — Suggest skills.** Wait for the actual result. Show its supporting
   excerpts and Analysis details (provider/model/input version). Confirm supported
   personal work, edit incorrect descriptions with an authored explanation, and
   remove unsupported suggestions. Do not confirm the teammate’s Docker work.
   If Python or FastAPI is omitted, choose **Add a skill manually**, select
   Programming language or Framework / library respectively, and enter a
   truthful personal-use explanation, for example “I wrote Python scripts to parse
   authentication logs.” for Python. **Add and confirm** is explicit;
   the manual origin remains visible. Do not rerun until an impressive answer appears.
4. **2:30–3:30 — Compare job requirements → Python Backend Intern.** Explain the
   fictional employer, Astana location and sample preparation date. With current
   reviewed Python/FastAPI, expect **2 of 3** required tools: Python/FastAPI matched,
   Docker not found. Open evidence; distinguish required from preferred tools and
   English/office conditions. “Not found” means missing support, not lack of ability.
5. **3:30–4:30 — Save job → Saved jobs → refresh.** Log out/in and return to Saved
   jobs. The bookmark remains. **Remove from saved** removes only the bookmark.
   Click the logo: authenticated landing actions open the workspace. Switch to
   Русский and use **Меню → Сохранённые** on mobile. In job detail, try
   **Перейти к сравнению**; original project text stays unchanged.

The [final local readiness pass](FINAL_DEMO_READINESS.md) exercised the sample
above on the normal stack with one live extraction: FastAPI only, no questions;
Python was manually added. The bookmark survived refresh and logout/login.
This is separate from the historical Phase 08 input/result below.

The first Phase 08 live run actually returned **FastAPI only, no questions**.
Python was added manually. That is a demonstrated recovery path, not an accuracy
claim. Other inputs can omit FastAPI or produce misleading clarification questions.

If inference fails, the saved draft and earlier results remain. Show the explicit
error, use manual entry if appropriate, or restore the local service before an
explicit **Retry extraction**. There is no automatic cloud or fixture fallback.
If a project is edited after confirmation, its decisions remain but need source
review; **Review current source → Save and confirm** restores eligibility one skill
at a time. A failed save must retain its input/state; retry explicitly.

## Explicit prerecorded fixture option

For a fresh checkout without Ollama, use the complete
[fixture-only startup](WINDOWS_SETUP.md#fixture-only-startup); do not run start-demo.ps1.
The command below switches an already running stack.

Choose this mode openly before demonstrating it. Use a separate fresh demo account
so earlier confirmed skills do not inflate the owner-wide comparison.

```powershell
docker compose -f compose.yaml -f compose.fixture.yaml up -d --force-recreate api
```

Wait for `Invoke-RestMethod 'http://127.0.0.1:8000/api/health'` to return `status: ok`,
then reload the app. Create a title-only draft and open it; **Create demo project**
creates the exact supported sample separately. Alternatively, enter these exact fields:

| Field | Unchanged supported sample |
| --- | --- |
| Project title | Authentication-log analysis (demo) |
| Summary | Our team built a tool for examining authentication logs. |
| Personal role | Python developer |
| Personal contribution | I wrote Python scripts to parse authentication logs and identify repeated failed sign-ins. My teammate configured Docker. |

Choose Suggest skills and point out **Demo example — prerecorded output, not a live
AI analysis**. Confirm Python, compare and save: **1 of 3** required tools is the
honest expected result for this account. Do not add nonexistent FastAPI/Docker to
improve the count. The downstream evidence retains its sample-result label.

Restore the normal live provider afterward, without editing `.env`:

```powershell
docker compose -f compose.yaml up -d --force-recreate api
```

Wait for health and reload. Previously recorded fixture results remain labeled
as samples even when new requests use Ollama.

## Before presenting

- Use a fresh synthetic account; keep passwords and session data out of slides/docs.
- Check the visible provider disclosure and distinguish live from prerecorded output.
- Confirm only authored personal evidence; show manual provenance if recovery is needed.
- Show demo status/date, exact-tool evidence, separate conditions and bookmark persistence.
- Never call the tool count an offer probability, self-confirmation external verification,
  or a demo vacancy a real opening. No genuine original postings exist in this catalog.
- Review [actual acceptance results and open defects](MVP_ACCEPTANCE.md). The existing
  Phase 08 QA project retains an intentional provider-error attempt; do not confuse
  it with the captured first live outcome or hide it by changing historical output.

The [five selected screenshots](demo-evidence/README.md) are included in the repository.
The 12-second **fixture-only** revisit video remains local-only at
`tmp/phase08-fixture-walkthrough.webm`; it is not a full live-demo recording and is
not available after cloning. See the acceptance report for historical results and
other explicitly local-only evidence. Phase 09 checkpoints the source and selected
screenshots without changing application behavior or rerunning Phase 08 tests.
