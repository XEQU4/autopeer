# AutoPeer

**Your projects. Your skills.** AutoPeer helps IT students in Kazakhstan turn what they
actually built into a reviewed list of skills, then compare those skills with job
requirements, with every claim traceable to the student's own words.

![Landing](docs/screenshots/landing.png)

## How it works

1. **Describe a project.** What the project or team built, and separately, what *you*
   personally did. Teamwork is not counted as personal experience.
2. **Get skill suggestions.** An LLM reads the text and proposes skills. Each suggestion
   quotes the exact sentence that supports it, and missing facts become questions
   rather than guesses.
3. **Review explicitly.** Nothing is approved for you. Confirm, edit, remove or add
   skills manually. Decisions survive refreshes, re-analysis and project edits.
4. **Compare with jobs.** Deterministic, explainable matching against a catalog of
   Kazakhstan vacancies: *matched*, *not found*, required vs. preferred, and
   non-technical conditions listed separately. No scores and no hiring percentages.

| Skill review with source quotes | Explainable job comparison |
| --- | --- |
| ![Skill review](docs/screenshots/skill-review.png) | ![Job comparison](docs/screenshots/job-comparison.png) |

| Dark theme | Mobile, Russian |
| --- | --- |
| ![Dark theme](docs/screenshots/job-comparison-dark.png) | ![Mobile](docs/screenshots/mobile-jobs-ru.png) |

## Features

- Registration, login and logout with server-side sessions
- Onboarding profile: target roles, city and work format
- Project drafts with optimistic versioning and conflict detection
- AI skill extraction with verbatim source excerpts and clarification questions
- Explicit review: confirm, edit, reject, remove, restore, or add a skill manually with provenance
- Job catalog with filters, explainable comparison and saved jobs
- English and Russian UI, light and dark themes, semantic markup with full keyboard
  support, reduced-motion aware

## Stack

| Layer | Tech |
| --- | --- |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4, shadcn/ui, Lucide, React Router, i18next |
| Backend | FastAPI, Pydantic, SQLAlchemy, Alembic, SQLite (WAL) |
| AI | Ollama (local, default), Gemini (opt-in), fixture (prerecorded demo) |
| Runtime | Docker Compose (`web` + `api`), uv, npm |

## Quick start (Docker)

Requires Docker Desktop. From the repository root (PowerShell):

```powershell
Copy-Item .env.example .env        # once; edit LLM settings if needed
docker compose up --build
```

In a second terminal, load the demo job catalog (idempotent):

```powershell
docker compose exec api /app/.venv/bin/python -m app.catalog seed
```

Open http://localhost:5173. The API runs at http://localhost:8000 (docs at `/docs`).
Data is stored in the named volume `api-data` and survives restarts.

### Try it without a model

Fixture mode returns a prerecorded result for one named sample project:

```powershell
docker compose -f compose.yaml -f compose.fixture.yaml up -d --force-recreate api
```

Open any project and choose **Create demo project**, then **Suggest skills**. The result is
clearly labelled as a demo; edited or arbitrary text is never matched to the fixture.

### Live extraction

- **Ollama (default):** run Ollama on the host and set `OLLAMA_BASE_URL`
  (`http://host.docker.internal:11435` from Docker) and `OLLAMA_MODEL`.
- **Gemini (opt-in):** `LLM_PROVIDER=gemini`, `ALLOW_REMOTE_LLM=true`, `GEMINI_API_KEY`.
  Users are asked for consent before project text is sent to the remote service.

The app never switches providers on its own. See [LLM configuration](docs/LLM_CONFIGURATION.md).
After changing `.env`: `docker compose up -d --force-recreate api`.

## Native development

```powershell
# backend (Python 3.12, uv)
cd backend
uv sync --frozen
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --no-access-log

# frontend (Node 24), second terminal
cd frontend
npm ci
npm run dev
```

Vite proxies `/api` to `127.0.0.1:8000`. On Windows, use `npm.cmd` if PowerShell
blocks `npm.ps1`. Full first-time setup: [Windows setup](docs/WINDOWS_SETUP.md).

## Configuration

All settings are server-side in the root `.env` (see [`.env.example`](.env.example)).
Nothing secret ever goes into `VITE_*` variables.

| Variable | Default | Purpose |
| --- | --- | --- |
| `LLM_PROVIDER` | `ollama` | `ollama`, `gemini` or `fixture` |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | | Local model endpoint and model name |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOW_REMOTE_LLM` | `false` | Remote provider, off by default |
| `LLM_TIMEOUT_SECONDS` | `90` | Per-extraction timeout (capped at 300) |
| `DATABASE_URL` | `sqlite:///./data/autopeer.db` | SQLite file |
| `TRUSTED_ORIGINS` | localhost:5173 | Exact origins allowed to make changes |
| `SESSION_COOKIE_SECURE` | `false` | Set `true` behind HTTPS (also enables HSTS) |
| `LOGIN_FAILURES_PER_EMAIL` / `..._WINDOW_SECONDS` | `5` / `900` | Account lockout after failed logins |
| `AUTH_ATTEMPTS_PER_CLIENT` / `AUTH_CLIENT_WINDOW_SECONDS` | `30` / `300` | Register/login attempts per client |
| `FORWARDED_ALLOW_IPS` | `127.0.0.1` | Proxies whose `X-Forwarded-For` is trusted (uvicorn). Compose sets the private network; set your load balancer's range when deploying, or all users share one client limit |

## Security

- Passwords hashed with Argon2 (pwdlib). Unknown accounts go through the same hashing
  path, so response timing does not reveal whether an account exists.
- Opaque 256-bit session tokens in `HttpOnly`, `SameSite=Lax` cookies, stored only as
  SHA-256 digests. Sessions expire after 7 days and are revoked on logout.
- CSRF defence: every change requires an exact trusted `Origin` and a JSON body.
- Every query is scoped to the signed-in owner, with ownership tests for the private routes.
- Login and registration are rate limited (HTTP 429 with `Retry-After`).
- Security headers on every response: a strict CSP (`script-src 'self'`), `nosniff`,
  `frame-ancestors 'none'`, `Referrer-Policy` and `Permissions-Policy`.
- LLM calls are backend-only, size-capped and schema-validated. Model input is treated
  as data, and private text is never logged.

Details: [security baseline](docs/SECURITY_BASELINE.md) and [audit 2026-12](docs/audit/AUDIT_2026-12.md).

## Checks

```powershell
cd frontend; npm run lint; npm run typecheck; npm run build
cd backend;  uv run ruff check .; uv run pytest
```

## Project layout

```
backend/app/        routes, schemas, services (auth, llm, matching, rate_limit), models
backend/alembic/    migrations (applied automatically on API start)
backend/tests/      API, ownership, concurrency and security tests
frontend/src/       app shell, features (landing, auth, projects, jobs, profile), i18n
docs/               scope, design system, guides, audits; docs/archive = phase history
```

## Limitations

- The bundled job catalog contains **fictional demo vacancies** with fictional employers.
  It has no real postings or original links.
- Confirmed skills are the student's own statements, not external verification.
- Live extraction quality depends on the local model. Small models can miss skills, and
  the review step exists to correct that.
- Single-process deployment: the rate limiter lives in memory and resets on restart.
  Behind a proxy, it needs `FORWARDED_ALLOW_IPS` (see Configuration) to see real client addresses.
- Tested in Chromium. Other browsers and assistive technologies have not been formally tested.

## Docs

[MVP scope](docs/MVP_SCOPE.md) · [Design system](docs/DESIGN_SYSTEM.md) ·
[Demo guide](docs/DEMO_GUIDE.md) · [MVP acceptance](docs/MVP_ACCEPTANCE.md) ·
[Northflank deployment](docs/NORTHFLANK_DEPLOYMENT.md) · [Phase history](docs/archive/README.md)
