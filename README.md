# AutoPeer

**Your projects. Your skills.** Turn what you actually built into reviewed skills, and
compare them with job requirements. Every claim is backed by a quote from your own words.

![AutoPeer demo](docs/screenshots/demo.gif)

## How it works

1. **Describe a project.** Keep what the team built separate from what you did yourself.
2. **Get suggestions.** An LLM proposes skills, each with a verbatim supporting quote.
3. **Review.** Nothing is approved for you: you confirm, edit, remove or add skills.
4. **Compare.** Explainable matching against vacancies in Kazakhstan, with no scores.

## Screenshots

| Light | Dark |
| --- | --- |
| ![Landing, light](docs/screenshots/landing-light.png) | ![Landing, dark](docs/screenshots/landing-dark.png) |
| ![Skill review, light](docs/screenshots/review-light.png) | ![Skill review, dark](docs/screenshots/review-dark.png) |
| ![Job comparison, light](docs/screenshots/comparison-light.png) | ![Job comparison, dark](docs/screenshots/comparison-dark.png) |

## Quick start

Requires Docker Desktop.

```powershell
Copy-Item .env.example .env
docker compose up --build
docker compose exec api /app/.venv/bin/python -m app.catalog seed   # demo jobs
```

Open http://localhost:5173. To try it without a local model, use the prerecorded demo:

```powershell
docker compose -f compose.yaml -f compose.fixture.yaml up -d --force-recreate api
```

Then open a project → **Create demo project** → **Suggest skills**.

For live extraction, point `OLLAMA_BASE_URL` / `OLLAMA_MODEL` in `.env` at a local
Ollama, or opt in to Gemini. See [LLM configuration](docs/LLM_CONFIGURATION.md).

## Stack

React 19 · TypeScript · Vite · Tailwind · shadcn/ui · i18next (EN/RU) ·
FastAPI · SQLAlchemy · Alembic · SQLite · Ollama / Gemini · Docker Compose

## Security

Argon2 passwords, opaque HttpOnly sessions, Origin-checked mutations, per-owner
queries, rate-limited login and a strict CSP.
Details: [security baseline](docs/SECURITY_BASELINE.md) · [audit](docs/audit/AUDIT_2026-12.md).

## Development

```powershell
cd backend;  uv sync --frozen; uv run alembic upgrade head; uv run uvicorn app.main:app --reload   # API :8000
cd frontend; npm ci; npm run dev                                      # UI  :5173
```

Checks: `npm run lint`, `npm run typecheck`, `npm run build` · `uv run ruff check .`,
`uv run pytest`. Every setting is listed in [`.env.example`](.env.example).

## Notes

- The job catalog is **fictional demo data**: fictional employers, no real postings.
- Confirmed skills are self-reported, not externally verified.
- When deployed behind a proxy, set `FORWARDED_ALLOW_IPS` so rate limits see real client IPs.

[Scope](docs/MVP_SCOPE.md) · [Design system](docs/DESIGN_SYSTEM.md) ·
[Demo guide](docs/DEMO_GUIDE.md) · [Windows setup](docs/WINDOWS_SETUP.md) ·
[Deployment](docs/NORTHFLANK_DEPLOYMENT.md)
