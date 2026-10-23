# Owner scope and decisions, 2026-10-18

This overlay supersedes the earlier Express bootstrap. Original PRDs remain unchanged.

Accepted: design B; React/Vite/TypeScript/Tailwind/shadcn; FastAPI/Python/uv; SQLite/SQLAlchemy/Alembic; real accounts; local demo; Windows 11/VS Code; existing local Ollama; Docker Compose for the app. One developer (Mukhtar with Codex); teammates handle reports/testing.

Language proposal chosen for implementation: English and Russian UI with a switcher; English default. The owner requested a joint language decision and i18n from step one; this default is explicitly reversible. No automatic translation of personal content.

P0: landing, accounts, minimal profile/onboarding, personal project CRUD/drafts, AI skill extraction, human review, small Kazakhstan catalog, deterministic explanations, saved jobs/basic settings, minimal recommendation feedback. CV draft P1 only after explicit scheduling. Scope is FLOW-01, not the full PRD.

Simplifications: no rate limiting/audit/compliance infrastructure, no admin dashboard. Catalog editing through reviewed seed files later; do not erase user data when reseeding. Retain password hashing, server ownership checks, server-only secrets and honest AI states.

Assignment 5: PDF report with all members; deadline November 1, 2026 (time appears as 23:50am, confirm in Moodle). Step 0-9 and testing/survey of 10-15 potential users are weighted 70%; prototype 30%. No invented research results.

Research caveat: Assignment 4 includes CV tailoring in its first version; the owner deliberately puts CV at P1. Kazakhstan is selected despite PRD D-03 being open. Employer-confirmed listings/partnerships and willingness to pay are unvalidated. PRD v0.01 design reference does not imply existing code.

LLM: Ollama primary; qwen3:4b is a starting candidate, not a measured hardware guarantee. Gemini 2.5 Flash-Lite is an optional free-tier candidate checked on 2026-10-18, subject to account access, quotas and terms. No automatic provider fallback. Fixture mode is explicit and sample-only.

GitHub: owner requested source-control connection. Prepare local Git now. Use a private autopeer repository when account/remote are established; do not guess a remote or overwrite another repository. Product GitHub integration remains excluded.
