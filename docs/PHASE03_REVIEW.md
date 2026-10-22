# Phase 03 review — 2026-10-21

Evidence portability note (Phase 09): only the five selected Phase 08 PNGs in
`docs/demo-evidence/` are included in this repository. Paths marked local-only
refer to ignored artifacts on the original workstation, unavailable after cloning.

Implemented accounts, persistent sessions, minimal onboarding and a private
workspace/profile editor. This is the stopping point for Phase 03; project entry
is not implemented. Visual owner approval has not been claimed.

## Working flow

`/` → Get started / Начать → `/register` → `/app/onboarding` → `/app` →
Edit profile → `/app/profile` → Save changes → Log out → `/login`.

Guest access to protected routes leads to login. Incomplete accounts return to
onboarding, including after refresh. Completed accounts opening login/register
or onboarding return to their workspace. Initialization checks the session before
showing private content. Service failures offer retry instead of silently logging out.

The workspace shows the account's saved name, target roles, city/work preference,
and an honest projects empty state. No unavailable project action is enabled.

## Files changed

- Backend: `app/main.py`, `app/core/config.py`; new `app/db.py`, `app/models.py`,
  `app/schemas.py`, `app/services/auth.py`, `app/routes/accounts.py`.
- Persistence/checks: `alembic.ini`, `alembic/env.py`, `alembic/script.py.mako`,
  `alembic/versions/0001_accounts.py`, `tests/test_accounts.py`,
  `pyproject.toml`, `uv.lock`, backend `Dockerfile` and `.dockerignore`.
- Frontend application: `app/AuthProvider.tsx`, `app/auth-context.ts`,
  `app/AccountGuard.tsx`, `app/router.tsx`, `app/AppShell.tsx`, `lib/api.ts`;
  `features/auth/AuthPage.tsx`, `features/profile/{ProfilePage.tsx,types.ts}`,
  `features/workspace/WorkspacePage.tsx`, `styles/account.css`.
- Localization/entry points: `i18n/index.ts`, EN/RU `account.json`, `common.json`
  (obsolete 404 preview wording), `landing.json` (entry copy),
  `features/landing/LandingPage.tsx` (CTA destinations only).
- Documentation/configuration: `.env.example`, `README.md`,
  `docs/decisions/ADR-002.md`, this review.

Compose already had the required named volume and proxy, so it needed no changes.
No new frontend dependencies. No global token or shared Button changes. Original
PRDs, base styles, frozen tokens, Button and `.env` matched their preserved hashes.
Landing illustrations, motion code and visual composition were not redesigned.

## Checks actually performed

| Check | Result |
| --- | --- |
| Frontend lint, typecheck, production build | Passed on final sources |
| Backend frozen dependency sync and Ruff | Passed |
| Backend pytest | 13 passed; isolated temporary databases migrated by Alembic |
| Clean migration | Tables created through `0001_accounts`; FK enforcement verified |
| Registration transaction | User/profile/session created together; duplicate and injected session failure leave no partial account |
| Password handling | Argon2id hash; spaces preserved; invalid lengths rejected; unknown email/wrong password share neutral login error |
| Session security | HttpOnly/Lax/path/max-age checked; secure configuration tested; digest storage, expiry and revoked-token replay tested |
| Profile isolation | Separate browser contexts for Alice/Bob; reads/updates isolated; supplied owner fields rejected with 422 |
| Browser flow | Registration → onboarding → workspace → edit/save → refresh → logout → login passed |
| Account switching | Alice logout → Bob login; DOM mutation observation found no Alice profile appearing after the switch |
| Persistence | Edited Alice profile and session survived Docker rebuild/container replacement; Bob profile survived API stop/start |
| Real session expiry | Expired only Bob QA sessions in SQLite; reload redirected to login with no Bob profile displayed |
| Real API outage | Stopped only AutoPeer api; login input retained; reload showed retry; public landing remained usable; API restarted and retry/login passed |
| Profile network failure | Aborted PATCH; unsaved text survived error and locale switch; persisted profile remained unchanged |
| Translated failures | Duplicate registration, wrong password, short password, missing name/roles checked; editable values retained |
| Origin/JSON protection | Trusted-origin requirement tested for register/login/logout/profile; missing/null/untrusted origins rejected; non-JSON registration rejected |
| Browser storage | Only `autopeer.locale` appeared in localStorage; session cookie HttpOnly, SameSite=Lax, `/api` |
| EN/RU layouts | Registration, login, onboarding, profile and workspace captured at 375 and 1440px; no horizontal overflow |
| Keyboard/reduced motion | Tab/Space/Enter for password visibility, login and role selection; visible blue focus at both widths/locales; reduced-motion input transitions were 0s |
| Actual Chrome zoom | 200% at physical 1440/375px (720/187 CSS px), both languages, auth/onboarding/workspace: no horizontal overflow; CDP screenshots inspected |
| Existing behavior | Localized 404/title, locale persistence and both landing registration CTA destinations checked |
| Docker | Both images rebuilt and services started; `alembic current` reports `0001_accounts (head)` |

One corrective visual pass moved the privacy/interests note below the form,
reduced account-page top spacing using existing tokens, and put desktop role
choices/optional selects in two columns. On mobile, controls retain one column.
The display-name input moved from below the long intro to about 543px from the
top on Russian mobile onboarding. No typography exception was needed.

## Screenshots

Local review artifacts live in ignored `tmp/`; they are not account fixtures or
product assets. Alice/Bob are real QA accounts created during browser verification.
These test accounts were retained in the local volume; no volume was cleared.

| Screen | EN desktop | EN mobile | RU desktop | RU mobile |
| --- | --- | --- | --- | --- |
| Registration | PNG (local-only: `tmp/phase03-auth-en-desktop.png`) | PNG (local-only: `tmp/phase03-auth-en-mobile.png`) | PNG (local-only: `tmp/phase03-auth-ru-desktop.png`) | PNG (local-only: `tmp/phase03-auth-ru-mobile.png`) |
| Login | PNG (local-only: `tmp/phase03-login-en-desktop.png`) | PNG (local-only: `tmp/phase03-login-en-mobile.png`) | PNG (local-only: `tmp/phase03-login-ru-desktop.png`) | PNG (local-only: `tmp/phase03-login-ru-mobile.png`) |
| Onboarding | PNG (local-only: `tmp/phase03-onboarding-en-desktop.png`) | PNG (local-only: `tmp/phase03-onboarding-en-mobile.png`) | PNG (local-only: `tmp/phase03-onboarding-ru-desktop.png`) | PNG (local-only: `tmp/phase03-onboarding-ru-mobile.png`) |
| Workspace | PNG (local-only: `tmp/phase03-workspace-en-desktop.png`) | PNG (local-only: `tmp/phase03-workspace-en-mobile.png`) | PNG (local-only: `tmp/phase03-workspace-ru-desktop.png`) | PNG (local-only: `tmp/phase03-workspace-ru-mobile.png`) |
| Profile | PNG (local-only: `tmp/phase03-profile-en-desktop.png`) | PNG (local-only: `tmp/phase03-profile-en-mobile.png`) | PNG (local-only: `tmp/phase03-profile-ru-desktop.png`) | PNG (local-only: `tmp/phase03-profile-ru-mobile.png`) |

200% Chrome viewport captures: auth (local-only: `tmp/phase03-zoom-auth-ru.png`),
onboarding (local-only: `tmp/phase03-zoom-onboarding-ru.png`),
workspace (local-only: `tmp/phase03-zoom-workspace-ru.png`).

## Run and manually verify

From PowerShell:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
docker compose up -d --build web api
Start-Process 'http://localhost:5173/'
```

API health: `http://localhost:8000/api/health` (also proxied at
`http://localhost:5173/api/health`). Interactive API schemas:
`http://localhost:8000/docs`. Native startup/migration and environment settings
are documented in README. Do not delete volumes for ordinary restarts.

1. Open `/register` with a new email and password; choose English or Русский.
2. Save a display name, 1–3 roles and optional preferences in `/app/onboarding`.
3. Refresh `/app`; confirm your saved preferences appear.
4. Open `/app/profile`, change a value, save, then log out and log in again.
5. Run `docker compose restart api`, refresh, and confirm the change remains.
6. Try a second account in a private window, and check keyboard/mobile layouts.

## Limits

Chrome was used for browser checks; no Safari/Firefox or assistive-technology
screen-reader audit was performed. Zoom screenshots capture selected viewport
regions, not a full-page image at 200%. The named volume is local persistence,
not a backup or hosted database. No deployment or remote Git changes occurred.

Recovery, verification emails and production hardening remain outside this task.
Project entry is Phase 04 and has not started. Profile isolation is only a
foundation for PRD AC-03 (private projects); full PRD AC-01–AC-06 are not passed.
