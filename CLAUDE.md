# CLAUDE.md

Project rules live in `AGENTS.md` — read it first; it is authoritative and this file
does not repeat it. Priority: current owner instructions > `docs/MVP_SCOPE.md` and
`docs/DESIGN_SYSTEM.md` > `AGENTS.md` defaults > PRDs. Never edit the original
EN/RU PRDs.

## Known overrides of AGENTS.md (newer owner decisions)
- Dark theme exists by owner request (DESIGN_SYSTEM.md, 2026-11-11) despite
  "no dark theme" in AGENTS.md. Keep both themes working; check contrast in both.
- Landing motion exceptions are documented in DESIGN_SYSTEM.md. App motion stays
  restrained: 160/200 ms, transform/opacity only, no animation libraries, no loops,
  content visible by default, everything off under `prefers-reduced-motion`.
- 2026-12-15 audit pass: owner asked for "adequate" security, so minimal login/register
  throttling and security headers are in scope even though AGENTS.md defers rate limiting.

## Environment quirks (Windows)
- Git reports dubious ownership for this checkout. Use a per-command exception,
  never change global config without asking:
  `git -c safe.directory=D:/MyProjects/MyOwnProjects/autopeer <cmd>`
- Use `npm.cmd` from PowerShell if `npm.ps1` is blocked. Node 24, Python 3.12, uv on PATH.
- Remotes: `origin` = XEQU4/autopeer (ours). `teammate` = viralla-cup/AutoPeer —
  never push there. Ask before pushing anywhere; prefer a branch + PR over pushing main.
- `tmp/`, `.tools/`, `.playwright-mcp/`, `.idea/`, `.env`, `*.db` are local-only (gitignored).

## Checks (run what the change touches)
- Frontend (`frontend/`): `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build`
- Backend (`backend/`): `uv run ruff check .`, `uv run pytest -q` (~336 tests, ~90 s)
- Stack: `docker compose config --quiet`, `docker compose up --build`
- UI changes: verify in a real browser at 375 px and 1440 px, EN and RU, light and
  dark, keyboard focus and reduced motion. Don't claim visual checks you didn't run.

## Layout cheat sheet
- `backend/app/main.py` — app factory, origin/JSON middleware, error envelope `{code, fields?}`
- `backend/app/production.py` — single-service build (API + built SPA)
- `backend/app/services/auth.py` — pwdlib hashing, opaque sessions (sha256 digest in DB), cookie
- `backend/app/routes/*` — accounts, projects, extractions, skill_reviews, jobs, saved_jobs
- `frontend/src/styles/tokens.css` — the only place for design tokens
- `frontend/src/features/*` — landing, auth, profile, projects, jobs, workspace
- `frontend/src/locales/{en,ru}/*.json` — every user-facing string goes in both

## Working style
- One verifiable step at a time; run checks; report real results, including failures.
- No new dependencies without a reason stated to the owner.
- Phase review docs (`docs/PHASE*_REVIEW.md`) are history; don't extend them.
