# Phase 05B clarification grounding — 2026-10-21

Evidence portability note (Phase 09): only the five selected Phase 08 PNGs in
`docs/demo-evidence/` are included in this repository. Paths marked local-only
refer to ignored artifacts on the original workstation, unavailable after cloning.

**Partial improvement, not a full semantic acceptance pass.** Active prompt:
`personal-evidence-v8`. The two originally reported clarification defects were
absent in the final live run. The alternate tutorial case still fails grounding,
and the clear FastAPI case regressed to unnecessary reconfirmation instead of a
suggestion. Do not interpret successful HTTP/schema validation as semantic success.

## Focused change

The prompt now defaults to questions=[] for clear contribution/attribution, treats
unmentioned stack components as insufficient reason to ask questions, permits an
empty tutorial-only result, and requests direct address with informal singular Russian.
Unconditional instructions to ask about missing technologies were replaced. No
post-generation question filtering, example-specific replacements, extra LLM call,
schema change, model/configuration change, or UI change was introduced.

Intermediate v5–v7 revisions produced worse attribution/canonical-name regressions.
The earlier conservative v4 text was restored under a new version, v8, rather than
reusing a prompt version or rewriting any stored result. All intermediate outputs
remain in the QA account's history. No claim is made that the current model follows
every prompt instruction reliably.

## Final actual application results

All seven cases ran through the existing authenticated application API and actual
Ollama adapter on the dedicated AutoPeer instance: ollama / qwen3:4b, 90s timeout,
think=false, endpoint host.docker.internal:11435. No fixtures/mocks in this table.
Times measure POST extraction duration, including warm/cold cache effects; they are
observations, not performance guarantees. Every final run records prompt v8.

| Case | Language | Time | Actual suggestions / questions | Assessment |
| --- | --- | --- | --- | --- |
| Personal Python | EN | 5.546s | Python; questions=[] | Evidence retained; no needless question |
| Python + teammate Docker | EN | 2.332s | Python only; questions=[] | No teammate attribution or unrelated database/deployment question |
| Explicit Docker non-use | EN | 0.828s | Both arrays empty | No implication of personal Docker use |
| Original tutorial-only Docker | RU | 0.584s | Both arrays empty | Original “besides Docker” defect absent |
| Vague Fullstack contribution | RU | 2.949s | No skills; one combined question about personally implemented components and tools | Useful neutral clarification; informal singular; no invented stack |
| Explicit FastAPI | RU | 1.200s | No suggestions; asks “Ты лично реализовал HTTP-эндпоинт проверки состояния с помощью FastAPI?” | **FAIL:** repeats an already stated fact and misses supported FastAPI |
| Differently worded tutorial/non-use, Nginx | RU | 1.699s | No suggestions; asks what was personally implemented/configured with Nginx | **FAIL:** presupposes practical use despite explicit non-use |

The actual vague-case question is:

> Ты лично реализовал какие конкретные компоненты или функциональные модули веб-сайта? Какие инструменты (языки, фреймворки, библиотеки) использовались в твоих кодовых изменениях?

The alternate tutorial question is:

> Ты прочитал руководство по Nginx и разобрал чужой учебный пример — что именно ты лично реализовал или настроил с помощью Nginx в этом проекте?

New Russian questions in the final pass use informal singular, but English confidence
notes still use “The author” rather than direct address. This style requirement is
only partially met. Original source quotations remain verbatim. Clear Python work
demonstrates successful questions=[]; FastAPI shows the behavior is not consistent.
Seven smoke cases do not establish broad accuracy. Further automatic tuning stopped
after the conservative restoration; remaining failures are visible, not hidden.

## Regression and preservation checks

- Ruff passed. Focused tests: **42 passed in 21.23s** across test_extractions.py and
  test_llm_adapter.py. Two added parameterized cases cover successful questions=[]
  with/without suggestions, old/new prompt versions, and preservation of both prior
  results and the saved project after a mocked provider failure.
- Existing focused tests retain strict schema/quotation checks, pending status,
  ownership isolation, timeout/error recovery, idempotency and explicit fixture behavior.
  Mock results establish API contracts, not live semantic grounding.
- Each live call compared the saved project and every earlier run before/after;
  all comparisons passed. The 19 pre-05B runs and intermediate 05B runs are unchanged.
  Newly created suggestions still require confirmation; no approved claims exist.
- Refresh of the three captured views preserved the exact latest run ID, provider,
  model and output. No extraction was triggered for screenshots.
- API image rebuilt. Hashes unchanged for .env, llm.py, extraction_schemas.py,
  extraction_fixture.py, compose.yaml and the dedicated-runtime startup script.
  No iz2, Ollama runtime/model, timeout, schema, frontend or dependency changes.
- Frontend checks were not repeated because no frontend source changed.

## Files and evidence

Source/documentation changes: backend/app/services/extraction_prompt.py,
backend/tests/test_extractions.py, docs/LLM_CONFIGURATION.md and this review.
The existing browser evaluation flow is saved as the ignored
tmp/phase05b-live-harness.js. It reuses the six saved QA projects and one added
synthetic alternate tutorial project, generates new request IDs, records durations,
and compares persistence/history. Running it explicitly creates new live runs.
Actual inputs/outputs/timings for every evaluated version are retained only in
tmp/phase05b-live-v{4,5,6,7,8}-results.json; the pre-change snapshot is
tmp/phase05b-history-before.json. No private inputs or credentials were added to source.

Actual v8 screenshots, inspected in Chrome at 100% zoom:
tutorial RU (local-only: `tmp/phase05b-live-tutorial-ru.png`),
teammate EN (local-only: `tmp/phase05b-live-teammate-en.png`),
clarification RU (local-only: `tmp/phase05b-live-clarification-ru.png`).
They frame the source contribution and latest result; historical runs remain below.
The tutorial view displays the existing generic empty-result guidance, not a generated
question. No layout or empty-state copy was altered in this task.

## Verify Phase 05B

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-existing-ollama.ps1
docker compose up -d --build api
docker compose up -d web
Start-Process 'http://localhost:5173/app/projects'
```

Log in → open a saved project → select English / Русский → Suggest skills again.
Inspect the newest result and questions, then refresh; older runs keep their original
text and versions. To reproduce the two original checks, use the personal Python /
teammate Docker text or the explicit Russian tutorial/non-use text. Also verify the
two documented failures; do not treat only the three screenshots as a full quality pass.
Stop after Phase 05B. No Phase 06, matching, CV, commit, push or deployment.

---

# Historical Phase 05 focused live fix — 2026-10-21

Live extraction now works with **ollama / qwen3:4b**, Ollama 0.40.0, on a separate
AutoPeer installation. No Phase 06 work or screen redesign was performed.

## Root causes and changes

1. The original endpoint had no running service. Windows had no Ollama process or
   11434 listener; host curl returned connection failure (HTTP 000). Docker DNS
   resolved host.docker.internal, IPv4 refused the connection (errno 111), and IPv6
   returned network unreachable (errno 101). The application's proxy-disabled httpx2
   client surfaced ConnectError. This was before HTTP/model/options/parsing, not
   evidence of insufficient hardware. Only base compose.yaml was active, not fixture.
2. The existing installation was portable, outside PATH, with a separate model cache.
   It was initially started under the brief's reuse authorization. The owner then
   requested an independent AutoPeer installation. Only the identity-checked process
   started by this task was stopped. Runtime (about 1.81 GiB) and existing models
   (about 2.33 GiB) were copied into AutoPeer `.tools/ollama` and `.tools/ollama-models`.
   They are independent files, not links; no model download and no iz2 file/config
   edits. AutoPeer now runs exclusively from its own paths on 127.0.0.1:11435.
3. After connectivity was restored, the first application run failed invalid_output
   after about 43.22 seconds. A controlled repetition through the actual adapter
   established HTTP 200, done_reason=length, eval_count=2048, empty message.content
   (46.33 seconds). Truncation was correctly rejected; the draft was preserved.
   This Qwen3's metadata advertises thinking.values=[true], yet explicit think=false
   succeeds with no thinking returned. That compatibility probe produced valid
   Python evidence in 8.08 seconds. A narrow Qwen3 boolean-metadata exception now
   disables thinking; other families/named levels are not overridden. Timeout and
   output limits were not raised; validation was not weakened.
4. Real semantic failures required two bounded prompt revisions, ending at
   personal-evidence-v3. No answers are hardcoded and no fixture fallback is used.

Final effective settings: LLM_PROVIDER=ollama, OLLAMA_MODEL=qwen3:4b,
OLLAMA_BASE_URL=http://host.docker.internal:11435/, LLM_TIMEOUT_SECONDS=90.
**Only OLLAMA_BASE_URL changed in .env (11434 → 11435).** Reversing that byte edit
reproduces the original .env SHA-256; all unrelated values are preserved.

## Actual live evaluation

A small structured request from the API container returned HTTP 200 / qwen3:4b /
done_reason=stop in 6.68 seconds before the independent copy was created. All final
application cases below ran through the authenticated API, real adapter and dedicated
AutoPeer copy, using one separate QA account and six synthetic projects. Timings
measure the extraction HTTP request, excluding project creation. They include warm
model/cache effects and are not a latency benchmark.

| Case | Language | Final time | Actual final result / assessment |
| --- | --- | --- | --- |
| Explicit personal Python | EN | 4.000 s | Python, exact personal-use quotation, pending review; targeted check passed |
| Personal Python; teammate Docker | EN | 3.227 s | Python only; no Docker; exact personal sentence; targeted check passed |
| Explicit negation | EN | 1.296 s | No suggestions; asks about other personal implementation; no Docker |
| Tutorial only | RU | 1.614 s | No suggestions; no Docker skill. **Partial:** one question says “кроме Docker” (“besides Docker”), misleadingly implying use |
| Vague website / Fullstack role | RU | 2.603 s | No suggestions or invented stack/research skill; asks personally used technologies/components |
| Explicit FastAPI; no database | RU | 3.870 s | FastAPI only, exact quote; no invented database; pending review |

All final runs persist provider=ollama, actual model=qwen3:4b, source version 1,
prompt version v3, EN/RU language and stable IDs. Saved projects are byte-equivalent
before/after extraction and remain draft. Every suggestion requires_confirmation=true.
Reloaded browser results retain their IDs and live-model label, with no fixture label.

Earlier failures are retained, not erased or counted as passes:

| Prompt | Case | Time | Observed issue |
| --- | --- | --- | --- |
| v1, thinking not disabled | Personal Python | 43.22 s UI | Truncated output; persisted invalid_output, no suggestions |
| v1, thinking disabled | Tutorial | 3.592 s | Incorrectly suggested Docker while its note admitted no practical use |
| v1, thinking disabled | Vague role | 3.219 s | Fullstack Development incorrectly categorized as programming_language |
| v2 | Team attribution | 2.093 s | Omitted explicit Python and asked a redundant language question |
| v2 | Vague role | 3.128 s | No skills, but a question incorrectly presupposed personal research |

The v3 tutorial wording defect remains. Some questions are broader than necessary
(for example, asking about optional database integration). Six cases and two prompt
corrections do not establish broad accuracy or reliability on arbitrary input. No
further prompt tuning was performed in this task. All suggestions remain unconfirmed.

## Verification

- Backend Ruff passed; final pytest: **77 passed in 21.14s**. Three new mocked
  metadata regressions cover Qwen3 [true], another family [true], and named levels.
- Existing tests still cover malformed/truncated output, fabricated quotes, provider
  failure/timeout without draft loss, ownership, fixture mismatch and stored labeling.
  These are deterministic mocks/fixtures, distinct from the live table above.
- API image rebuilt after adapter/prompt changes; only AutoPeer api recreated.
  SQLite volume, accounts/projects, shared frontend, fixture code and iz2 preserved.
- Startup script tested for actual launch and reuse without starting a second server.
  SHA-256 comparison matched all 92 runtime/model files against the source copies;
  the running executable path is inside AutoPeer, and local files are Git-ignored.
  Listener verified at 127.0.0.1:11435, not a LAN address. No global environment,
  firewall, WSL service configuration or machine execution-policy changes.
- No frontend changes, so unrelated frontend lint/build/visual audits were not repeated.
- Actual live screenshots reviewed in Chrome at 100% zoom; no fixture substitution.

Screenshots: personal use (local-only: `tmp/phase05-live-personal-use.png`),
teammate attribution (local-only: `tmp/phase05-live-teammate-attribution.png`),
Russian clarification (local-only: `tmp/phase05-live-clarification-ru.png`).
They show latest live results; older runs remain below in history. Detailed local
synthetic input/output evidence is ignored in tmp/phase05-live-results.json, not source control.
The separate private QA account and its six projects retain the live run history for review.

## Files changed

- backend/app/services/llm.py — narrow model compatibility correction.
- backend/app/services/extraction_prompt.py — versioned attribution/question rules.
- backend/tests/test_llm_adapter.py — metadata regressions.
- scripts/start-existing-ollama.ps1 — independent runtime launch/reuse, no downloads.
- .env — one local endpoint edit; .env.example — port and obsolete comment corrected.
- docs/LLM_CONFIGURATION.md, docs/PHASE05_REVIEW.md, README.md and this report.
- Ignored local files: independent runtime/model copies and tmp QA evidence/screenshots.

## Exact owner steps

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-existing-ollama.ps1
docker compose up -d --build api web
(Invoke-RestMethod 'http://127.0.0.1:11435/api/tags').models.name
Start-Process 'http://localhost:5173/app/projects'
```

Log in → open a saved project with description and personal contribution → Suggest
skills → inspect exact quotes and pending status → refresh. Russian UI switching
does not regenerate stored results. New extraction uses the currently selected language.

Check using the actual container/client:

```powershell
docker compose exec -T api .venv/bin/python -c "import httpx2; from app.core.config import Settings; s=Settings(); c=httpx2.Client(trust_env=False,timeout=5); r=c.get(str(s.ollama_base_url).rstrip('/')+'/api/tags'); print(r.status_code,[m['name'] for m in r.json()['models']])"
```

Fixture selection remains explicit and unchanged:
`docker compose -f compose.yaml -f compose.fixture.yaml up -d --force-recreate api`.
Restore the dedicated Ollama endpoint with
`docker compose -f compose.yaml up -d --force-recreate api`.
Do not remove volumes. Runtime/model copies are local and are not included in Git
or Docker builds; this startup command assumes they already exist on this machine.

Stop after the focused Phase 05 fix. No skill review, automatic approval, matching,
or Phase 06 implementation; no owner approval claim.
