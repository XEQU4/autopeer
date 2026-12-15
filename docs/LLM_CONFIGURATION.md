# Local extraction configuration

AutoPeer supports **ollama** (local inference), **gemini** (Google's remote API) and
**fixture** (prerecorded, sample-bound output). Gemini must be explicitly selected and
enabled, and the person using the application must consent before each remote analysis.
No automatic provider/model switch, model download, or fixture fallback occurs. Startup
and page/locale changes do not invoke a model. Gemini is covered by simulated API tests.
On 2026-11-15, one live synthetic extraction using `gemini-3.5-flash-lite` succeeded
through the backend and an isolated database. This single run does not establish
model quality, future availability or compatibility for every input.

## Existing server settings

`backend/app/core/config.py` reads the root `.env` for native development.
Compose supplies it only to api; process environment overrides it. Never place a
key or provider configuration in `VITE_*`. Do not replace an existing `.env`.

```dotenv
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://host.docker.internal:11435
OLLAMA_MODEL=qwen3:4b
LLM_TIMEOUT_SECONDS=90
ALLOW_REMOTE_LLM=false
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash-lite
```

The Docker URL reaches AutoPeer's dedicated Windows-host Ollama on port 11435. Container localhost is
not the Windows host. Native uvicorn on Windows instead uses
`OLLAMA_BASE_URL=http://127.0.0.1:11435`. The adapter accepts loopback/private IPs,
localhost and host.docker.internal; redirects and environment HTTP proxies are disabled.
Remote Ollama model metadata is rejected. Gemini uses a fixed Google API endpoint,
independent of the Ollama address.

To select Gemini, edit only the existing server `.env` settings: set
`LLM_PROVIDER=gemini`, `ALLOW_REMOTE_LLM=true`, `GEMINI_MODEL` to the desired supported
model, and `GEMINI_API_KEY` to the operator's own key. Keep the key private and never put
it in frontend variables. Recreate `api` after changing the environment. The app tells
the user that the saved project title, description, role and contribution will be sent to
Google, and requires a checked confirmation for each new analysis. Google account access,
regional availability, free-tier quotas and terms are not guaranteed by AutoPeer.
Google now restricts access to `gemini-2.5-flash-lite` for new users; for a new
account, `gemini-3.5-flash-lite` is a candidate to test. Verify current model access
and quotas in Google AI Studio. The setting in an existing `.env` is never changed
automatically.

## Launch and provider selection

For a new checkout use [first-time Windows setup](WINDOWS_SETUP.md), including
explicit runtime/model provisioning and a fixture-only path independent of Ollama.
Routine commands below assume provisioning is complete.

From PowerShell, with Docker Desktop running:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-demo.ps1
```

The script starts web and api first and checks the effective API provider. It starts the
dedicated Windows Ollama only when `ollama` is selected; Gemini and fixture mode do not
require Ollama. A provider configuration error is reported while the site remains usable.
It does not call Gemini during startup. Use `-NoBrowser` to skip opening the browser.

Explicitly select fixture mode without editing `.env`:

```powershell
docker compose -f compose.yaml -f compose.fixture.yaml up -d --force-recreate api
```

Restore the original `.env` provider (Ollama in the supplied configuration):

```powershell
docker compose -f compose.yaml up -d --force-recreate api
```

Reload the saved project page after changing operator configuration. The optional
fixture file is not named `compose.override.yaml` and is never loaded implicitly.
Changing a server environment value requires recreating api, not a plain restart.
No volume removal is needed.

The owner selected a separate AutoPeer installation. Its runtime is in
`.tools/ollama` and its independent model cache in `.tools/ollama-models` (both ignored).
Historically these were copies of already-installed files, not links; no model was
downloaded in that phase. New installations require the explicit provisioning above.
There is no runtime dependency on iz2. The startup script binds only to
127.0.0.1:11435, uses process-local settings, reuses an answering instance and never
stops another process. Logs and the startup PID record stay in AutoPeer's ignored tmp.
ExecutionPolicy Bypass applies only to the script process, not the machine policy.
The helper accepts existing paths via -Executable and -Models, but start-demo.ps1
uses the default dedicated paths above. The scripts never install or download.

## Inspect Ollama without modifying it

On Windows, without requiring the Ollama CLI on PATH:

```powershell
(Invoke-RestMethod 'http://127.0.0.1:11435/api/tags').models.name
```

Check from the API container as well:

```powershell
docker compose exec -T api .venv/bin/python -c "import httpx2; from app.core.config import Settings; s=Settings(); c=httpx2.Client(trust_env=False,timeout=5); r=c.get(str(s.ollama_base_url).rstrip('/')+'/api/tags'); print(r.status_code,[m['name'] for m in r.json()['models']])"
```

If the configured model is missing, select an **actually listed** model by changing
only `OLLAMA_MODEL=<exact installed name>` in the existing server configuration,
then run `docker compose up -d --force-recreate api`. No alternative is chosen
automatically. Model acquisition is a deliberate first-time provisioning step, never an automatic
startup action. Do not modify iz2.

The initial Phase 05 blockage was a stopped portable Ollama installation. The focused
fix restored live inference using the separate AutoPeer copy of Ollama 0.40.0 and
the installed qwen3:4b. See [live results and remaining quality limits](archive/PHASE05_FIX_REVIEW.md).

## Request and validation contract

The Ollama adapter follows the official [chat API](https://docs.ollama.com/api/chat) and
[structured output guidance](https://docs.ollama.com/capabilities/structured-outputs):
POST /api/chat, stream=false, Pydantic JSON Schema in format, temperature 0,
num_predict 2048, and num_ctx 16384. It reads only message.content. Reasoning
traces, raw invalid responses and provider exceptions are not persisted or logged.
The Gemini adapter uses Google's [generateContent API](https://ai.google.dev/api/generate-content)
with structured JSON output, a fixed Google host, a server-only key in the request header,
bounded output and the same strict backend result and evidence-reference validation. A
blocked, truncated, malformed or invalid response fails explicitly; it is not replaced by
fixture or Ollama output. Gemini may omit or misattribute skills and needs user review.
The request schema omits `maxItems`: the live Gemini 3.5 endpoint rejected the schema
when that keyword was present. Pydantic still enforces both array limits locally.

If Gemini returns HTTP 503, the adapter makes at most three attempts total: the initial
request and up to two retries after 1 and 2 seconds, within the overall processing
deadline. It retries the same selected Gemini model and provider only. HTTP 429 and
timeouts are not retried. If all attempts return 503, the attempt fails visibly; the
saved project and extraction history remain available. Google describes 503 as a
possible temporary service overload or outage, not proof of a particular cause:
[Gemini Generate Content API errors](https://ai.google.dev/gemini-api/docs/generate-content/api-errors).

[Thinking controls vary by model](https://docs.ollama.com/capabilities/thinking).
On an explicit request, /api/show discovers supported values. The adapter sets
think=false when metadata permits it; older metadata has a narrow Qwen3/Qwen3-MoE
compatibility path. The installed Qwen3 reports values=[true] but live testing proved
think=false is accepted and returns no thinking. A Qwen3-only exception covers this
boolean metadata case. Named-level controls and other families are not overridden.

The configured timeout is a positive integer, capped at 300 seconds for this
request-based MVP. One overall deadline covers capability lookup and inference.
The frontend waits up to 350 seconds, beyond the backend cap and database overhead.
The serialized prompt has a conservative 14,000 UTF-8-byte budget so saved text is
never silently truncated; larger inputs receive an actionable error while the draft
remains saved. Results have bounded arrays/strings and must finish with done=true,
done_reason=stop. Truncated or malformed responses fail explicitly.

Only saved title, summary, personal_role and personal_contribution are sent.
Summary and personal_contribution must be nonblank. Questions should resolve actual
ambiguity in stated personal work; an unmentioned stack component is not a reason to
ask about it, and questions=[] is valid. Prompt version `personal-evidence-refs-v1` separates
system instructions from JSON-encoded untrusted project data and forbids inferred stacks,
teammate attribution, negation/tutorial inflation and fabricated achievements. Earlier runs
retain their original prompt version and saved output.

Suggestions require self_reported evidence and boolean requires_confirmation=true.
The server separates saved fields into paragraph fragments and assigns each a reference ID.
The model selects an ID; the server rejects unknown IDs and attaches the exact saved fragment
as `source_excerpt`, without rewriting the quotation. A fragment may be up to 10,000
characters, matching the maximum project text field, and retains surrounding team and negation
context. The existing total prompt byte limit still applies. A small normalization map deduplicates
case/alias variants while keeping SQL/PostgreSQL, Java/JavaScript and React/React Native
separate. Mechanical quotation validation is **not** proof of personal use or skill.
The [Phase 05B live evaluation](archive/PHASE05_FIX_REVIEW.md) records improvements and remaining
reconfirmation/non-use failures. Mechanical validation does not establish semantic quality.
The [focused reference-based live check](AI_EXTRACTION_REFERENCE_CHECK.md) records a later
synthetic API evaluation and its limitations.

## Exact fixture input

Fixture model identifier: `authentication-log-example-v1`.
The explicit Create demo project action creates a separate private project through
the existing project API; it never replaces an existing project.

| Field | Exact saved value |
| --- | --- |
| title | Authentication-log analysis (demo) |
| summary | Our team built a tool for examining authentication logs. |
| personal_role | Python developer |
| personal_contribution | I wrote Python scripts to parse authentication logs and identify repeated failed sign-ins. My teammate configured Docker. |

All four analyzed fields must match exactly, including punctuation/whitespace.
Changed or arbitrary inputs return fixture_mismatch. The prerecorded output suggests
Python only, with its exact personal-use sentence as evidence. Explanations are
available in EN/RU; canonical names and source quotations remain unchanged.

Every fixture run retains provider=fixture and its model identifier, so reopening
it always says “Demo example — prerecorded output, not a live AI analysis,” even
after the active configuration changes back to Ollama.

## Persistence and recovery

GET /api/me/extraction-config exposes only safe mode/timeout/demo-input metadata.
POST /api/me/projects/{id}/extractions accepts request_id (UUID), project_version,
output_language (en/ru), and `remote_consent` (boolean; true required for a new Gemini run).
It accepts neither unsaved text nor a client-selected
provider. GET /api/me/projects/{id}/extractions is paginated; GET
/api/me/extractions/{run_id} reads one owned result. Other-owner IDs behave like unknown IDs.

Each run commits its immutable snapshot before inference, with no SQLite transaction
held during the model request. The same owner/request ID returns the original run;
changing version/language under that ID conflicts. An explicit rerun uses a new ID.
A terminal POST returns a run whose status may be succeeded or failed; clients must
read status/error_code rather than interpret HTTP 200 alone as extraction success.
Repeated pending starts return 202. Completed suggestions keep stable IDs.

The project remains draft. Runs retain provider/model, prompt version, language,
input version, questions, timestamps and safe error codes. Older-version results are
marked stale without replacing evidence. Project deletion cascades to runs and
suggestions, including when inference is still in progress.

The local deployment supports one API process. Startup marks leftover processing runs
failed/interrupted; read endpoints also expire runs beyond their stored deadline.
Refresh loads persisted status instead of starting inference. Explicit confirm/edit/remove
and manual skill entry are implemented; self-confirmed claims remain separate from AI
suggestions. Deterministic job matching uses eligible reviewed claims, and saved jobs
persist per owner. See [current demo guide](DEMO_GUIDE.md).

Live omissions and misleading clarification questions remain known limitations.
Recovery of unsaved edits is memory-only across same-account reauthentication; it
does not survive every reload/navigation/account change. The Phase 11D concurrency-
related 503 observation remains unresolved; it is not dismissed as a harness issue.
See [the ordering review](archive/PHASE11D_REVIEW.md).
