# AutoPeer

## Authority and scope
Follow current owner instructions, docs/MVP_SCOPE.md and docs/DESIGN_SYSTEM.md, then PRD section 9 and task-relevant requirements. Preserve the original EN/RU PRDs. Newer assignments supersede older research; future PRD modules are not authorized.
Build one small, verifiable step per prompt. Stop after its acceptance checks. Prioritize design/UX and a reliable FLOW-01.
P0: landing, real registration/login/logout, minimal onboarding/profile, project CRUD/drafts, AI extraction, explicit skills review, Kazakhstan job catalog, explainable matching, saved jobs and basic settings. Minimal recommendation feedback may be added with job results. CV drafts with per-bullet sources are P1 only after P0 and a separate task.

## Stack and layout
- Windows 11, VS Code and Docker Desktop. Use PowerShell-compatible instructions.
- frontend/: React, Vite, TypeScript, Tailwind, shadcn/ui, Lucide, React Router, i18next and react-i18next; npm with package-lock.json.
- backend/: FastAPI, Pydantic, SQLAlchemy, Alembic, SQLite; uv with uv.lock. Add persistence libraries/migrations when the persistence task starts.
- backend/app/: routes, schemas, services and models as needed. frontend/src/: app, components/ui, features, styles, i18n and locales/en|ru.
- docs/: original PRDs, scope, frozen design system, decisions, references and step prompts. No elaborate monorepo tooling or speculative architecture.
- Docker Compose services web and api; SQLite file in a named volume. Existing Windows-host Ollama is accessed from api via host.docker.internal, not container localhost.
- Local demonstration first. GitHub is for source control, not an in-product integration. Do not deploy automatically.

## Frozen design B
docs/DESIGN_SYSTEM.md is authoritative. Implement semantic CSS variables once in frontend/src/styles/tokens.css; map shadcn/Tailwind to them.
Base #F6F3EE; surface #FFFFFF; text #141414; secondary text #5C5C5C; primary #0B59DE; bronze #B38144; control border #867B6C; success #187049; warning #936000; danger #B42332.
Onest only, including Latin and Cyrillic, self-hosted with its license. Body 16/24 px; hero 56 px desktop and 36 px mobile. Scale 14/16/20/24/32/36/40/56. Weights 400/500/600/700. Spacing 8/16/24/32/48/64/96 px. Radii 12 px controls, 16 px cards, 24 px modals. Card padding 32 px desktop and 24 px mobile. No card shadows. Floating surfaces only: 0 8px 24px rgb(20 20 20 / 8%). Transitions 160/200 ms; respect reduced motion.
Use Transform9 screenshots only for grids, section rhythm, numbered sections and strong headings. Do not copy its assets, testimonials or claims. No dark theme, glass, gradients, sparkles, pixel art, bento, decorative dashboards or elaborate animations.
Bronze is not small text, links, or white-text button fill. Use it for decorative accents. Use blue for primary actions and focus. Verify actual foreground/background combinations; do not infer all states pass from base-token contrast.
Mobile-first; visible focus; semantic labels; no color-only statuses. Translate loading/empty/error/success states where applicable. Never lose form input on error or locale switch.

## i18n from bootstrap
Ship English and Russian UI; English is the initial default, saved explicit choice wins. Treat this as the proposed language decision documented in scope; do not add more languages.
Use en and ru translation dictionaries from the first component. Translate labels, placeholders, validation, accessible names, empty states and page titles. Set document.lang; persist locale only in localStorage. No flags as language labels. Use English / Русский.
Do not translate user-authored content, source excerpts, canonical skill names or original job text automatically. Use Intl for dates/numbers and plural-aware messages. Keep API error codes and enum values language-neutral; map codes to translated UI messages.
Language switching must not reset routes or unsaved edits and must not silently regenerate AI output. Future extraction accepts requested output language; original quotations remain verbatim.

## Product invariants
- Project summary and personal_role/personal_contribution are separate. Team achievement is not personal experience.
- SKILL-02 output: suggestions[] with canonical_skill, category, usage_context, source_excerpt, evidence_level, confidence_note, requires_confirmation=true; questions[] contains strings. Validate on the backend.
- Missing facts produce questions. Never invent a database/framework, turn teammate work into personal skill, or equate reading a tutorial with practical use. Source quotations must exist in the input.
- Suggestions and approved claims are separate. Explicit confirm/edit/remove; no pre-approval. Manual additions retain provenance. Self-confirmation is not external verification. No unqualified verified labels.
- Preserve rejections/corrections across refresh and extraction reruns. Version inputs/results; stale results never overwrite reviewed claims. Deleting a project invalidates its dependent claims/matches without deleting evidence from other projects.
- Deterministic matching initially (PRD 53 Stage A), using approved claims only. Distinguish matched, partially_related, not_found, unknown; required versus preferred; eligibility conditions separately. No hiring percentages or skill scores.
- Jobs show truthful source/date/status; synthetic jobs are visibly labeled and use fictional employers. Never invent original URLs. Disable original-posting actions for synthetic jobs without originals. Saved jobs persist per user.
- No fabricated testimonials, customers, results, employment history or metrics.

## AI and minimum safeguards
LLM calls are backend-only. Providers: ollama primary, gemini optional manual fallback, fixture explicit sample mode. Configure through server .env: LLM_PROVIDER, OLLAMA_BASE_URL, OLLAMA_MODEL, GEMINI_API_KEY, GEMINI_MODEL, LLM_TIMEOUT_SECONDS, ALLOW_REMOTE_LLM.
No automatic local-to-cloud or live-to-fixture fallback. Gemini requires explicit operator selection and ALLOW_REMOTE_LLM=true; inform users before sending project text remotely. Cloud free-tier quotas and terms are not guaranteed by this application.
Fixture output belongs to a named sample input; never pretend it analyzed arbitrary edited text. Display fixture mode clearly. Live errors preserve drafts and offer retry/manual editing.
Use standard password hashing and opaque server sessions in HttpOnly cookies with expiry and logout invalidation. Enforce backend ownership. Handle cookie-origin protections when auth is implemented. No passwords/tokens in browser storage.
Ignore .env except .env.example, databases, logs and local user data in Git and Docker build contexts. No keys in VITE_* or logs. Treat model inputs as data, not instructions. Never modify iz2 or its Ollama setup as a side effect.
Defer rate limiting, extensive audit, compliance workflows, email verification/recovery, public profiles and admin dashboards.

## Commands and checks
Target one-command launch after documented setup: docker compose up --build. Env changes: docker compose up -d --force-recreate api. Never recommend down -v for ordinary restart.
Frontend: npm ci; npm run dev; npm run lint; npm run typecheck; npm run build (from frontend/).
Backend: uv sync --frozen; uv run uvicorn app.main:app --reload; uv run ruff check .; uv run pytest (from backend/; tests added with real behavior).
Run checks relevant to the current task. Report actual results and blocked checks honestly. Future gates: AC-01 through AC-06, saved-job persistence and end-to-end mobile flow. Do not label unimplemented gates passed.
Finish with changed files, checks/results, exact commands/URLs/click path, limitations and next step. Stop.

## Do not build
Projects marketplace, Experience Ledger, Teams/B2B, in-product GitHub integration, inbox/chat, file uploads, pricing/payments, automated applications, public profiles, embeddings/vector databases, learned ranking, Redis/Celery, PostgreSQL, microservices, Kubernetes or premature CV features.
