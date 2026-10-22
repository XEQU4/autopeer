Implement AutoPeer STEP 01 only: a runnable, bilingual application shell using frozen design B and a minimal FastAPI health endpoint.

READ FIRST
AGENTS.md, docs/MVP_SCOPE.md, docs/DESIGN_SYSTEM.md, docs/LLM_CONFIGURATION.md.
PRD: docs/AutoPeer_Master_PRD_v0.1_EN.md sections 9-10, 42-49, 56, 67-69 and 79.1. RU is the reference translation. Inspect docs/references/autopeerscreeshots.pdf visually if supported; its final instructions and DESIGN_SYSTEM take precedence over reference colors/features. This historical PDF is local-only and not included in the source checkpoint. If PDF viewing is unavailable, use the supplied written design specification and report the limitation. Do not fetch every video or block on extra screenshots.

GOAL
From this documentation-only folder, produce a reproducible frontend + API with working EN/RU switching and a polished shell. Do not build the landing or core product features in this step.

STACK / FILES
frontend/: React, Vite, TypeScript, Tailwind, shadcn/ui, Lucide, React Router, i18next/react-i18next; npm lockfile.
backend/: FastAPI, Pydantic settings, uv/uv.lock. Later SQLAlchemy/Alembic/SQLite; no domain tables yet.
Expected: frontend/src/app/AppShell.tsx and router.tsx; frontend/src/styles/tokens.css; frontend/src/i18n/index.ts; frontend/src/locales/en/common.json and ru/common.json; minimal placeholder/404 pages; backend/app/main.py and core/config.py; minimal API test; Dockerfiles, compose.yaml, .env.example, .gitignore, .dockerignore, README and docs/decisions/ADR-001.md.
Use Python 3.12 and a supported Node LTS compatible with selected dependencies. Verify current official setup instructions; pin compatible dependencies and document tested runtime versions. Do not substitute Express/Next.js or add workspace frameworks.

IMPLEMENT
1. Inspect the folder, preserve original PRDs/references, and replace no unrelated files. Set up frontend and backend in their own directories.
2. Implement GET /api/health returning {"status":"ok"}. Backend startup and health must not require Ollama, an API key or a database. Parse/document the LLM settings in docs/LLM_CONFIGURATION.md, but make no LLM calls and add no provider SDK yet. Do not imply providers work at this stage.
3. Create a public / shell and /app shell preview, labeled as development placeholders, plus a useful 404. Use a text AutoPeer wordmark; no invented final logo. /app is explicitly an unauthenticated preview containing no user data, not a completed auth implementation. Include a skip link, semantic header/nav/main and responsive navigation between implemented routes only.
4. Implement frozen design B in tokens.css and map Tailwind/shadcn to it. Warm #F6F3EE base, white surfaces, #0B59DE primary, #B38144 decorative secondary, #141414 text. Use every size/radius/spacing/status token from DESIGN_SYSTEM. Locally bundle Onest Latin/Cyrillic with license; no Google Fonts network dependency at runtime. No gradients, glass, bento, dark theme, fake statistics or decorative product dashboards.
5. Set up English/Russian dictionaries from the first component. English is the initial default; explicit persisted selection wins. Use English / Русский, not flag icons. Translate all visible shell copy, ARIA labels, 404 and titles. Update document.lang/title. Switching locale keeps the current route. Keep user text and canonical skill names outside translation catalogs. Use i18next fallbackLng=en and plural-ready messages; document API error-code localization for later tasks.
6. Provide Compose services web and api. Bind published ports to 127.0.0.1 for this local demo. Serve web at http://localhost:5173, API at http://localhost:8000. Configure Vite /api proxy to the Compose api service; native development proxy targets localhost:8000. API binds 0.0.0.0 inside its container. Mount a named api-data volume at /app/data for later SQLite. Do not start PostgreSQL/Redis or install/reconfigure the host Ollama used by iz2. Reserve OLLAMA_BASE_URL=http://host.docker.internal:11434 in .env.example for the Docker backend.
7. Load root .env only into api using Compose env_file; never pass server settings/keys to the frontend. Commit only .env.example. Ignore env secrets, databases/WAL/SHM, logs, venvs, node_modules and build output in Git and appropriate Docker contexts. Allow frontend to access only its own build context; do not COPY the entire repository including references or secrets into images.
8. README: PowerShell Copy-Item .env.example .env; docker compose up --build; exact URLs; stop/restart without deleting volumes; native frontend/backend commands; env changes require docker compose up -d --force-recreate api. Explain app launch is one command after prerequisites and initial build, while Ollama is a separate existing host service. LLM is not needed for bootstrap.
9. Initialize local Git only if this project is not already in a repository; use main for a new repository. If inside an unrelated parent repo, report it instead of staging parent files. Inspect remotes and gh auth status if gh exists, but do not expose tokens. Owner wants private GitHub source control: report connection status and exact next command for the verified account. Do not create/push a remote in this bootstrap or guess its URL. Do not run destructive Git operations or auto-commit.

COMMANDS
frontend: npm ci, npm run dev, npm run lint, npm run typecheck, npm run build.
backend: uv sync --frozen, uv run uvicorn app.main:app --reload, uv run ruff check ., uv run pytest.
Compose: docker compose config --quiet, docker compose up --build. No fake no-op quality scripts.

ACCEPTANCE CHECKLIST (Given / When / Then)
- [ ] Given documented prerequisites and .env copied from the example, when Compose starts, then both services work without an LLM/database connection.
- [ ] Given / or /app, when I switch English / Русский, then shell copy, accessible names, title and document.lang update without changing route.
- [ ] Given Russian selected, when I reload /app, then Russian remains selected and the deep link renders.
- [ ] Given keyboard navigation at 375px and 1440px, when I navigate controls, then focus is visible, labels are readable and there is no horizontal overflow.
- [ ] Given frozen B tokens, when I inspect the shell, then colors/type/radii match the specification; bronze is not small text or white-text button fill.
- [ ] Given /api/health through the web proxy or API directly, when requested, then JSON {"status":"ok"} is returned; unknown /api routes return API 404, not SPA HTML.
- [ ] Given the API is stopped, when I open the static shell, then it remains usable; no startup dependency on AI exists.
- [ ] Frontend lint/typecheck/build and backend lint/health test pass. Include a meaningful locale persistence/navigation browser check if browser tooling is available; otherwise provide manual steps and mark it unverified.
- [ ] Git status contains no .env, database, credentials or local user data.

PRD AC-01 (rejected skill), AC-02 (matching), AC-03 (ownership), AC-04 (re-extraction), AC-05 (AI failure) and AC-06 (stale job) remain NOT IMPLEMENTED. Do not claim them passed or implement their features now.

DON'T DO
No full landing, auth screens/logic, onboarding, project CRUD, extraction adapters, skills review, jobs/matching/saved jobs, CV, database schema, cloud calls, model downloads, deployment, CI platform or new design choices. No future modules, extra screenshots requests, benchmark claims or misleading placeholders.

STOP AND REPORT
List changed files, actual checks/results, blockers and Git status. Give PowerShell setup/start commands, URLs and exact clicks to verify language switching, refresh, keyboard focus and 404. If Docker/browser tools are unavailable, say what was not run; do not fabricate success. Stop after STEP 01. Next step is the landing using the same frozen tokens.
