# AutoPeer

Phase 09 preserves this local-demo checkpoint in the private
[XEQU4/autopeer repository](https://github.com/XEQU4/autopeer).
The [five inspected screenshots](docs/demo-evidence/README.md) are included in
source control. Other `tmp/` artifacts, raw QA responses and the 12-second
fixture-revisit video remain local-only; they are not available after cloning.
The historical design-reference PDF under `docs/references/` is also local-only.
Phase 08 results remain historical. The current checkpoint adds the Phase 10 audit
and Phase 11A–11E reliability fixes; their reports record the checks actually run.
See [Phase 11F checkpoint review](docs/PHASE11F_REVIEW.md).

Integrated demo baseline: **Phase 08 — integrated local demo verification**, in English
and Russian. **Ready with stated limitations:** the fresh-account journey reached
a persistent saved vacancy, but the first live result omitted Python and required
manual recovery. The catalog's 50 seed vacancies are fictional; self-confirmed skills are not
external verification. The model/prompt are unchanged and known extraction defects remain.

On this configured checkout, with Docker Desktop running:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-demo.ps1
```

This rebuilds the app, waits for health, seeds idempotently and opens
http://localhost:5173/. It starts the dedicated Ollama only if that provider is
selected. Gemini requires separate server configuration and user consent. It preserves
`.env` and existing data, and never downloads models or silently switches providers.

- [3–5 minute demo guide, sample inputs and explicit fixture option](docs/DEMO_GUIDE.md)
- [Actual integrated results, AC-01–06, screenshots and limitations](docs/MVP_ACCEPTANCE.md)

- [Phase 07B saved jobs, verification and screenshots](docs/PHASE07B_REVIEW.md)
- [Phase 07A implementation, commands, verification and screenshots](docs/PHASE07A_REVIEW.md)
- [Phase 06 implementation, verification and screenshots](docs/PHASE06_REVIEW.md)
- [Phase 05 results, limitations and changed files](docs/PHASE05_REVIEW.md)
- [Phase 05 live fix, six-case outcomes and dedicated-runtime launch](docs/PHASE05_FIX_REVIEW.md)
- [Local model configuration and explicit fixture selection](docs/LLM_CONFIGURATION.md)
- [Phase 04 files, checks, screenshots and manual checklist](docs/PHASE04_REVIEW.md)
- [Phase 03 verification, screenshots and manual checklist](docs/PHASE03_REVIEW.md)
- [Account/session decisions and limitations](docs/decisions/ADR-002.md)

## Landing design and motion

The hero uses landing-specific Onest display type (about 88px at 1440px) and an
original project → suggested Python → opportunity diagram. A coordinated 900ms
entrance assembles the headline and graphic; the registration CTA is always available.
The shared brand palette, application tokens and Button styles remain unchanged.

Three ordinary, directly linkable narrative stages explain personal contribution,
pending skill evidence, and a later fictional comparison AFTER user confirmation.
The same source excerpt stays visible, Docker remains the teammate's contribution,
and missing SQL evidence is not described as a lack of skill. The vacancy is
fictional, has no invented source link, and retains its fixed sample creation
date of `2026-10-20`.

On sufficiently wide/tall desktop viewports, a bounded sticky blue illustration
connects a source sheet, Python tile and requirement frame as the user scrolls.
Native scrolling, history and keyboard focus remain intact. Mobile, short windows
and reduced motion use the full static narrative; they do not pin a desktop scene.
The closing returns to the same ribbon/arrow language beside “AI suggests. You
decide.” Primary actions open `/register`, `/app/onboarding`, or `/app` according
to the shared account state.

The landing illustrations remain authored examples, with no extraction or approval
actions. The shared account shell checks the session, but an unavailable API does
not block the public landing. Motion setup failure leaves explanations readable.

- [Reference audit: all 20 unique PDF links](docs/design/REFERENCE_AUDIT.md)
- [Implementation storyboard](docs/design/LANDING_STORYBOARD.md)
- [Landing-only token exceptions](docs/DESIGN_SYSTEM.md)
- [Current checks, screenshots, recording and review guide](docs/design/LANDING_REVIEW.md)


## Start with Docker Desktop

For a new Windows checkout, follow the complete [first-time setup](docs/WINDOWS_SETUP.md),
including dedicated runtime/model acquisition or the independent fixture-only path.
**Instructions completed; clean-machine execution not yet validated.** The commands
below are app startup for an already prepared checkout.

Prerequisites: Windows 11, Git, and Docker Desktop running with Linux containers.
The first build needs internet access to download images and locked dependencies.
No host Node or Python installation is needed for Docker.

In PowerShell, from this project folder:

```powershell
if (-not (Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.example -Destination .env
}
docker compose up --build
```

Once API health is ready, populate the authored demo catalog in another PowerShell
terminal from this folder:

```powershell
docker compose exec api /app/.venv/bin/python -m app.catalog seed
```

The seed file contains 50 fictional vacancies. This explicit, insert-only command
adds any missing records; repeating it adds no duplicates and preserves existing
records, local validity decisions and all user data.

The setup command preserves any existing `.env`. For live extraction, configure
Ollama or Gemini as described in [LLM configuration](docs/LLM_CONFIGURATION.md).
Then use the single command
`powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-demo.ps1`.
It consolidates Compose build/start, a finite API health wait, provider-specific
readiness, idempotent seeding and opening the browser. The site can start even when
the AI provider is unavailable; it never switches providers automatically.
Use `-NoBrowser` to keep an existing browser. The manual Compose commands above
remain available for app-only operation without inference.

- Landing: http://localhost:5173/
- Register: http://localhost:5173/register
- Log in: http://localhost:5173/login
- Onboarding: http://localhost:5173/app/onboarding
- Private workspace: http://localhost:5173/app
- Private projects: http://localhost:5173/app/projects
- Job catalog: http://localhost:5173/app/jobs
- Private saved jobs: http://localhost:5173/app/saved-jobs
- Python comparison: http://localhost:5173/app/jobs/demo-python-backend
- Add project: http://localhost:5173/app/projects/new
- Edit profile: http://localhost:5173/app/profile
- API health: http://localhost:8000/api/health
- Health through web proxy: http://localhost:5173/api/health
- API documentation: http://localhost:8000/docs

Published ports bind only to `127.0.0.1`. The API binds `0.0.0.0` inside its
container. The web service uses Vite for this local demo. It can start and render
without the API. The named `api-data` volume mounts at `/app/data` and stores
`autopeer.db`. Accounts, sessions and profiles survive container replacement.
The API applies Alembic migrations before starting; migration failure stops startup.

Stop with Ctrl+C, then run `docker compose up` to start again. For detached use:

```powershell
docker compose up -d
docker compose stop
docker compose start
```

For an existing stack, rebuild the affected services after source changes:

```powershell
docker compose up -d --build web api
```

The web Dockerfile copies source into its image; Compose has no source bind
mount. A restart alone does not pick up edited frontend files.

`docker compose down` removes the containers/network but retains the named volume.
Do not delete volumes for an ordinary restart.

After changing server environment settings:

```powershell
docker compose up -d --force-recreate api
```

The root `.env` is loaded only into `api`. Never put keys in `VITE_*`.
AutoPeer can use its separate Windows-host Ollama or explicitly configured Gemini for
live extraction. The catalog, matching and manual skill review work with Ollama stopped. See
[local model configuration](docs/LLM_CONFIGURATION.md) for extraction setup.
Do not modify iz2 or its Ollama setup.

To change a catalog record's local validity decision:

```powershell
docker compose exec api /app/.venv/bin/python -m app.catalog status demo-python-backend stale
# Restore the demo's normal catalog state:
docker compose exec api /app/.venv/bin/python -m app.catalog status demo-python-backend active
```

Valid states: `active`, `stale`, `expired`, `removed`. Expired and removed records
are absent from the default catalog; stale records show currency unconfirmed.
Real records become stale when their last check is absent, in the future, or more
than 30 days old (evaluated on each read, UTC date). Setting `active` does not change
dates or override this rule. Demo preparation dates are never external check dates.
The seeded catalog contains no real openings or original-posting URLs.

Saved jobs are private to the signed-in account. Active and stale jobs can be
saved; expired jobs cannot be newly saved. Existing bookmarks retain stale/expired
warnings. A soft-removed posting becomes a minimal unavailable entry that can
still be unsaved, without exposing its posting content or a dead detail link.
Unsave removes only your bookmark. It never deletes the vacancy or another user's
bookmark. No extra seed is needed for saved jobs; migration `0006_saved_jobs`
runs automatically when the rebuilt API starts.

## Account configuration

Existing `.env` files need no changes for the default local demo. New settings
have safe local defaults; `.env.example` documents them without changing any
existing LLM settings:

- `DATABASE_URL=sqlite:///./data/autopeer.db`: native data is in `backend/data/`;
  Docker resolves it to `/app/data/autopeer.db` in the existing named volume.
- `TRUSTED_ORIGINS=["http://localhost:5173","http://127.0.0.1:5173"]`: exact browser
  origins allowed to register, log in, log out, edit profiles and change projects. For a different
  frontend port, explicitly add its origin to this server setting and recreate api.
- `SESSION_COOKIE_SECURE=false`: local HTTP only. Set true for HTTPS. Cookies
  are always HttpOnly, SameSite=Lax, `/api`, and expire after seven days.

Use one hostname consistently: localhost and 127.0.0.1 have separate cookies.
Native and Docker databases are separate unless explicitly configured otherwise.
Only the selected locale and theme are kept in localStorage. Passwords and session
tokens are never stored there. Auth/profile/project responses are not cacheable.

The API accepts JSON and a trusted Origin for mutations, including command-line
clients. See `/docs` for schemas. Stable error responses are `{code, fields?}`;
validation errors do not echo input/passwords. Existing health behavior is unchanged.

## Native development

Tested runtimes: Node **24.21.0** (24 LTS), npm **11.19.0**, Python **3.12.15**,
uv **0.13.3** on Windows. Use Node 24 and Python 3.12. Install uv using its
[official instructions](https://docs.astral.sh/uv/getting-started/installation/).
Exact frontend/backend dependencies and transitive resolutions are in
`package-lock.json` and `uv.lock`.

First PowerShell terminal:

```powershell
cd frontend
npm ci
npm run dev
```

If PowerShell blocks `npm.ps1`, use `npm.cmd ci` and `npm.cmd run dev` (likewise
for every npm command below). No execution-policy change is needed.

Second PowerShell terminal, starting from the repository root:

```powershell
cd backend
uv python install 3.12
uv sync --frozen
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --no-access-log
```

The same URLs above apply. Native Vite proxies `/api` to `127.0.0.1:8000`;
Compose sets server-only `API_PROXY_TARGET=http://api:8000`. Unknown API paths
return JSON 404 responses, not the SPA. Avoid running Docker and native servers
on these ports simultaneously.

The supplied Docker and native commands disable Uvicorn access logs because URLs
can contain user-entered search text. Startup and error logs remain enabled. A
different Uvicorn command needs the same `--no-access-log` option to match this.

Native settings read the root `.env`. For later native extraction use
`OLLAMA_BASE_URL=http://127.0.0.1:11435`; the example's `host.docker.internal`
address is for the Docker backend. Neither address is contacted by the account/profile flow.

The implementation session used ignored workspace-local tooling under `.tools/`
because uv and Python 3.12 were not initially installed. To reuse it in this
checkout, from the root, before running the backend commands:

```powershell
$env:PATH = "$PWD\.tools\uv;$env:PATH"
$env:UV_CACHE_DIR = "$PWD\.tools\uv-cache"
$env:UV_PYTHON_INSTALL_DIR = "$PWD\.tools\python"
```

This tooling is not part of the source distribution.

## Checks

From `frontend/`:

```powershell
npm ci
npm run lint
npm run typecheck
npm run build
```

From `backend/`:

```powershell
uv sync --frozen
uv run ruff check .
uv run pytest
```

From the root, after the initial `.env` setup above:

```powershell
docker compose config --quiet
docker compose up --build
```

Historical Phase 02C validation (superseded layout), 2026-10-20:

| Check | Result |
| --- | --- |
| Frontend lint, typecheck and production build | Passed |
| Docker web rebuild/start | Passed after starting Docker Desktop; source was rebuilt, not merely restarted |
| Live motion | Sampled intermediate/final transforms and opacity; hero 480ms, line 600ms, process delays 0/60/120ms; entrances do not replay on locale changes or scroll-back |
| CTA and process feedback | Both arrows reach 4px; press content reaches scale 0.98 with unchanged hit areas; icon animations run once and keep the default cursor |
| Tabs | Mouse, touch, arrows, Home/End, keyboard panel access and locale preservation pass; one accessible panel, inactive panel inert |
| Responsive and zoom | Both panels checked in EN/RU at 375/768/1440/1920px and actual Chrome 100%/200% zoom: 32 cases, stable panel heights, no horizontal overflow or overflowing process headings |
| Keyboard and contrast | Visible focus throughout, including white closing focus; inspected resting text minimum 5.37:1, pending-status text at entrance opacity 4.77:1 |
| Reduced motion | Tested on initial load and during hero/panel animations and smooth anchor scrolling; final readable states, visible anchor focus, immediate panels, no idle animation |
| Progressive enhancement | Simulated a throwing IntersectionObserver and missing Element.animate; content and tabs remained available |
| Anchors | Smooth positions sampled over multiple frames; target focus, URL hashes, direct reload and reduced-motion navigation pass |
| Backend independence | Rebuilt Docker page tested with API stopped: tabs, locale/reload, both `/app` links, EN/RU 404 recovery; no API/external requests or page errors |
| Preservation | Original PRDs, scope, global styles/tokens, shared Button, router/i18n, dependencies, Compose and `.env` checksums unchanged |

The desktop recording is `tmp/phase02c-motion-desktop.webm` (1440×900, about
10 seconds), showing load, scroll, CTA feedback, process icons and mouse/keyboard
tab changes. Its playback was checked. Resting layout captures use
`tmp/phase02c-{en,ru}-{375,768,1440,1920}-zoom{100,200}.png`.
These are ignored local review artifacts. Screenshots are not used as proof of
animation smoothness; live interactions and sampled animation frames were checked.

Zoom was set through Chrome's actual zoom setting in a separate disposable
profile and restored afterwards; 200% produced half-width CSS viewports and
devicePixelRatio 2. Chromium/Chrome were tested, not Firefox, Safari or screen
readers. Visual quality remains subject to owner review.

Historical Phase 02B validation on 2026-10-20:

| Check | Result |
| --- | --- |
| Frontend lint, typecheck and production build | Passed |
| Docker web rebuild/start | Passed, including the final tablet adjustment |
| EN/RU at 375px, 768px, 1440px and 1920px, 100% browser zoom | Screenshots visually inspected; no horizontal overflow or clipped content |
| Visual comparison with Phase 02 and reference | Broad hero, ruled support row, adjoining process cells, section rails, wide comparison and blue closing region are visibly different; owner approval pending |
| Keyboard, anchors and direct hash reload at 375px/1440px | Eight real controls have visible focus and at least 48px height; section focus and anchor positions pass |
| Closing action | Local white button with blue text; white focus outline against blue; shared Button unchanged |
| Locale, route and title behavior | EN/RU persists through refresh and both `/app` actions; translated 404 recovery passes; a fresh Russian-language browser defaults to English |
| Reduced motion | Zero-duration control transitions, no running animations, no smooth scrolling |
| Rendered contrast | All inspected text pairs pass AA; minimum 5.37:1. Blue-cell text/icons/divider and inverse action are white/blue at 6.00:1 |
| API-offline landing | Passed locale/reload, anchors, `/app` and 404 recovery with the AutoPeer API stopped; no API or external requests |
| Preservation | Protected-file checksums match: global tokens/styles, shared Button, router/i18n, original docs, backend, dependencies, Compose, Dockerfile and `.env` |

Final screenshots are local, ignored artifacts under `tmp/`:
`phase02b-landing-{en,ru}-{375,768,1440,1920}.png`.
Separate first-viewport captures are `phase02b-hero-{en,ru}-{375,1440}.png`.
Checks used Playwright Chromium; other browser engines and screen readers were
not tested. Existing examples remain static; no real extraction, review,
matching or persistence was implemented. Visual design awaits owner review.

Historical Phase 02 validation on 2026-10-20:

| Check | Result |
| --- | --- |
| Frontend lint, typecheck and production build | Passed |
| Docker web image rebuild/start | Passed |
| EN/RU landing at 375px, 768px, 1440px and 1920px, 100% browser zoom | Screenshots visually reviewed; no horizontal overflow |
| Content width and controls | Maximum content width 1200px; controls at least 48px high |
| Keyboard, section links and direct hash reload at 375px/1440px | Passed: visible focus, section focus and restored anchor position |
| Language selection, reload, `/app` and translated 404 recovery | Passed; fresh Russian-language browser still defaults to English |
| Reduced motion | Passed: instant anchor navigation, zero-duration control transitions |
| Rendered text contrast | All inspected foreground/background pairs exceed 4.5:1; lowest is warning text on white at 5.37:1 |
| Docker landing with API stopped | Passed navigation, language/reload, anchors and preview/404 checks; no backend, model or cloud requests |
| API after restoration | Direct/proxied health returns 200; unknown API paths return JSON 404 |
| Preserved files | Checksums match for tokens, original PRDs/reference, backend source/tests, frontend dependency files, Compose/web Dockerfile and `.env` |

Checks used Playwright Chromium against native preview and the rebuilt Docker web
service. The API was restarted after the offline check; existing host Ollama was
not touched. Both Compose services are running. The temporary native preview was
stopped. Chromium checks are not a cross-browser or assistive-technology certification.
Final full-page EN/RU screenshots are saved locally under ignored `tmp/` as
`phase02-landing-en-1440.png`, `phase02-landing-en-375.png`,
`phase02-landing-ru-1440.png` and `phase02-landing-ru-375.png`.

Historical STEP 01 validation on 2026-10-20:

| Check | Result |
| --- | --- |
| Clean `npm ci`; frontend lint, typecheck, build | Passed |
| `uv sync --frozen`; Ruff | Passed |
| Backend tests | 3 passed: health without external connections, JSON 404, settings parsing without a key |
| Native frontend/backend start | Passed |
| Direct and proxied health / unknown API route | Passed: 200 `{"status":"ok"}` / JSON 404 |
| Chromium, `/`, `/app`, `/missing`, EN/RU, 375px and 1440px | Passed: translated content/names/titles, route retained, no horizontal overflow |
| Russian persists on `/app` reload; navigation focus | Passed |
| Keyboard skip link and controls at both widths | Passed; blue focus token is 2px with 2px offset |
| Local Latin/Cyrillic font loading and visual review | Passed |
| Primary button normal/hover/active contrast | Passed: white on blue, 6.00:1 in each state |
| Reduced motion; shell with API stopped | Passed: zero-duration transitions; navigation, language switch and reload work |
| Compose configuration | Passed |
| Compose build/start | Blocked during STEP 01: Docker Desktop Linux engine pipe unavailable; Phase 02 web rebuild/start now passes |
| Git ignore audit | Passed: `.env`, databases/WAL, dependencies, build output and local tooling excluded |

Browser checks used the available Playwright Chromium tool against native servers.
Screenshots were visually reviewed at desktop and mobile sizes. This is not a
cross-browser or assistive-technology certification.

## Verify project drafts manually

1. Register or log in at http://localhost:5173/ and finish onboarding. In the
   workspace, choose **Add project**. Save with only a title; optional fields stay empty.
2. Edit the draft. Enter different project/team context and personal contribution,
   including paragraphs. Save, refresh, log out and log back in. Reopen the draft.
3. Change unsaved text and switch English / Русский. Cancel navigation to keep
   editing; try leaving again and explicitly discard. A failed save retains text.
4. Open the same saved draft in two tabs. Save one, then try the other: the second
   receives a conflict. Loading the saved version requires explicit confirmation.
5. Try Delete, then Cancel. Delete again and confirm; the draft disappears from
   detail, list and workspace. A second account cannot access its known ID.

The form saves manually. Unsaved text is held in memory, not localStorage. If a
session ends during saving, sign back in from the editor and explicitly save again.
Closing/reloading after accepting the discard warning loses unsaved changes.
Deletion permanently removes a draft, its extraction runs/suggestions and skill decisions.
Saving or analyzing a draft never creates approved skills or verified claims.

Rebuild copied source and view the updated app from PowerShell:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build web api
Start-Process 'http://localhost:5173/app'
```

Migrations run automatically when api starts. The accounts migration remains
unchanged; `0002_projects` adds projects without resetting existing data.

## Try skill suggestions

Open a saved project with nonblank description and personal contribution, then
choose **Suggest skills / Предложить навыки**. Review the original quotations and
clarification questions; new suggestions await individual review. Confirm, edit,
remove or add a skill manually in the review areas below. Refresh loads the stored
result and decisions. Changing language translates controls without regenerating output.
Edit and save the project to see earlier results marked as older versions, then
explicitly request a new analysis. Provider failures keep the saved project and history.

For a working prerecorded example, explicitly select fixture mode without changing
the existing `.env`:

```powershell
docker compose -f compose.yaml -f compose.fixture.yaml up -d --force-recreate api
```

Reload a saved project, click **Create demo project**, then **Suggest skills**.
This creates a separate private sample. Its result suggests Python, while Docker
remains the teammate's work. Modified or arbitrary text cannot receive this fixture.
The demo label stays on stored fixture runs even after switching back.

Restore the original configured Ollama mode:

```powershell
docker compose -f compose.yaml up -d --force-recreate api
```

Ollama must already be reachable and the configured model installed. No model is
downloaded or selected automatically. See the configuration guide for container
connectivity checks, exact sample text, timeout limits and operator settings.

## Verify the landing manually

1. Open http://localhost:5173/ at 100% zoom. Watch the hero assemble, then scroll
   slowly through the three numbered story stages and back. The source sheet
   remains recognizable as the Python tile connects with the requirement frame.
2. Use the three stage links with mouse, Tab/Enter, or touch. Reload
   `/#suggestion` and `/#example-match`; the correct readable target receives focus.
3. Check the exact Python excerpt, teammate-only Docker, pending-review label,
   and explicit later-state disclosure before the fictional vacancy comparison.
4. Switch English / Русский and refresh. Confirm language, title and route persist.
   Review at 375, 768, 1440 and 1920px, then at true 200% browser zoom.
5. Enable reduced motion before load and during an entrance. The illustration
   stops pinning; all three explanations remain in a normal readable sequence.
6. Hover, focus and press the hero and closing CTAs. Both navigate immediately
   to registration, onboarding or the workspace for the current account state.
   `/missing` still shows the translated 404.
7. The API health remains at http://localhost:8000/api/health and
   http://localhost:5173/api/health. The shared shell checks the session; a failed
   session check leaves the landing readable with a retry action.


## Files and boundaries

- `frontend/src/app/`: semantic shell, navigation, route focus and router.
- `frontend/src/features/landing/LandingPage.tsx`: landing composition and actions.
- `frontend/src/features/landing/components/ContributionExample.tsx`,
  `ProcessSteps.tsx`, `ExampleMatch.tsx`: static project, process and job examples.
- `frontend/src/features/landing/landing.css`, `sample.ts`: responsive landing
  layout and fixed illustrative data.
- `frontend/src/features/landing/useLandingMotion.ts`: optional one-time motion,
  observer cleanup, focus handling and live reduced-motion cancellation.
- `frontend/src/locales/en/landing.json`, `frontend/src/locales/ru/landing.json`:
  complete landing translations.
- `frontend/src/features/shell/`: application preview and 404.
- `frontend/src/components/ui/button.tsx`, `lib/utils.ts`, `components.json`:
  local shadcn conventions and Button.
- `frontend/src/styles/`: frozen B tokens and Tailwind/shadcn mapping.
- `frontend/src/i18n/`, `locales/en/`, `locales/ru/`: language initialization/copy.
- `frontend/public/fonts/Onest-OFL.txt`: license for bundled Onest.
- `frontend/`: Vite/TypeScript/ESLint configuration, npm manifest/lock and Dockerfile.
- `frontend/src/features/projects/`: shared draft form, list/detail, dialogs and recovery.
- `backend/app/`: accounts, profiles, owned project API and server-only settings.
- `backend/alembic/versions/`: accounts and projects migrations; `backend/tests/`: isolated API checks.
- `backend/`: Python manifest/lock, runtime selection and Dockerfile.
- Root Compose, `.env.example`, Git/Docker ignore files and this README.
- `docs/decisions/ADR-001.md`: decisions and official setup references.
- `docs/LLM_CONFIGURATION.md`: implemented local adapters, fixture, limits and configuration.

Original PRDs, shared tokens, scope and reference PDF are unchanged.
The design specification documents the owner-authorized landing exceptions.
Locale is the only app value persisted in localStorage. Accounts, profiles,
sessions, private drafts and extraction snapshots/results are stored in SQLite.
Immutable suggestions remain separate from persisted user-confirmed skill claims.

## Source control and current limitations

The existing private repository is [XEQU4/autopeer](https://github.com/XEQU4/autopeer),
with branch `main` and `origin` pointing there. Phase 09 committed the original
demo checkpoint; Phase 11F checkpoints the Phase 10 audit and Phase 11A–11E fixes.
Do not create a replacement repository. Verify the current checkout with:

```powershell
git status
git log -1
git remote -v
```

For this original sandbox-owned checkout only, if Git reports dubious ownership,
use a per-command exception for its known path, for example:
`git -c safe.directory=D:/MyProjects/MyOwnProjects/autopeer status`.
A normal new clone does not need this exception.

Skill review, deterministic matching and saved jobs are implemented. Integrated
verification was performed in Phase 08; it is not a future feature gate. Historical
phase sections above describe their own earlier state, not the current app.
Original PRDs and their broader future modules remain unchanged.

Known limits remain: live Python/FastAPI omissions and misleading tutorial
questions; manual recovery does not repair model accuracy; the seed vacancies
are fictional and fixture results are explicitly prerecorded. Unsaved recovery
state is memory-only and can be lost on reload, leaving the form or account change.
**The Phase 11D concurrency-related 503 observation remains unresolved**, not
classified as merely a harness issue. See [Phase 11D](docs/PHASE11D_REVIEW.md) and
the [current audit resolution references](docs/audit/PHASE10_AUDIT.md).
Fresh-machine execution and broader accessibility/device testing remain unvalidated.
