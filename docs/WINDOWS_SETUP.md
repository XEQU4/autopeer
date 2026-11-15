# First-time Windows setup

2026-10-22: **Instructions completed; clean-machine execution not yet validated.**
This is deliberate provisioning for a new checkout. Routine startup never downloads
Ollama or models. Existing installations must keep their runtime, cache and `.env`.

## Checkout and prerequisites

Use Windows 11 x64, PowerShell, [Git for Windows](https://git-scm.com/install/windows)
and [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/)
with its Linux engine running. Follow Docker's virtualization/WSL requirements.
Internet access is needed for images, locked dependencies and initial model/runtime
downloads. Host Node/Python are unnecessary for Docker operation.

From a parent directory of your choice:

```powershell
git clone https://github.com/XEQU4/autopeer.git
if ($LASTEXITCODE -ne 0) { throw 'Clone failed; sign into GitHub with repository access.' }
Set-Location autopeer
if (-not (Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.example -Destination .env
}
docker info --format '{{.ServerVersion}}'
docker compose version
```

This repository is private. Complete Git Credential Manager's browser sign-in if
prompted; do not put a token in a URL or documentation. Use the checkout root for
all commands below. For a demo without Ollama, skip directly to Fixture-only startup.

## Dedicated live runtime and model (one-time)

The previously tested runtime was **Ollama 0.40.0**, with `qwen3:4b` from the
existing local cache. A newly obtained runtime or model has not been tested here.
The model tag is mutable and does not guarantee identical weights. Record the
version and full model digest shown by the readiness commands when provisioning.

1. Open the official [0.40.0 release](https://github.com/ollama/ollama/releases/tag/v0.40.0)
   and download `ollama-windows-amd64.zip` from its Assets. The
   [Windows standalone CLI documentation](https://docs.ollama.com/windows)
   describes the archive and GPU libraries. Keep the complete archive contents,
   including libraries; do not copy just the executable. Choosing a different
   official release requires separate validation; it is not the tested baseline.
2. Extract into the new checkout's `.tools/ollama/`, so the executable is exactly
   `.tools/ollama/ollama.exe`. Use an empty destination; do not overwrite an existing
   runtime. Do not run the installer or register a global service. AMD users must
   follow the release's matching library requirements; that hardware path is untested.
3. Create the dedicated cache, including the directory required by the existing
   startup helper even before the first model pull:

```powershell
New-Item -ItemType Directory -Path .tools/ollama-models/manifests -Force | Out-Null
if (-not (Test-Path -LiteralPath .tools/ollama/ollama.exe)) { throw 'Extract the standalone archive first.' }
Get-NetTCPConnection -LocalPort 11435 -State Listen -ErrorAction SilentlyContinue
```

On a fresh installation port 11435 should be free. If occupied, inspect the owning
process and executable before proceeding. The helper reuses any answering Ollama;
it does not prove that listener belongs to AutoPeer. Do not stop another project's
listener or pull into its cache. Leave iz2 and the default port 11434 alone.

Start the dedicated server, then explicitly target it when obtaining the model:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-existing-ollama.ps1
if ($LASTEXITCODE -ne 0) { throw 'Dedicated Ollama did not start.' }
$previousOllamaHost = $env:OLLAMA_HOST
try {
    $env:OLLAMA_HOST = 'http://127.0.0.1:11435'
    & .\.tools\ollama\ollama.exe pull qwen3:4b
    if ($LASTEXITCODE -ne 0) { throw 'Model pull failed.' }
    & .\.tools\ollama\ollama.exe ls
} finally {
    $env:OLLAMA_HOST = $previousOllamaHost
}
Invoke-RestMethod 'http://127.0.0.1:11435/api/version'
(Invoke-RestMethod 'http://127.0.0.1:11435/api/tags').models | Select-Object name,digest,size
```

The helper sets process-local `OLLAMA_MODELS` to the absolute
`.tools/ollama-models` path and binds `127.0.0.1:11435`; the server owns the cache.
Setting `OLLAMA_HOST` above directs the CLI to that server, not its default endpoint.
See the official [CLI reference](https://docs.ollama.com/cli),
[environment settings](https://docs.ollama.com/faq) and
[host/cache implementation](https://github.com/ollama/ollama/blob/main/envconfig/config.go).
The requested model is listed in the official [Qwen3 catalog](https://ollama.com/library/qwen3:4b).
This step downloads model data; no such download was performed in Phase 11F.

## Containers and readiness

The supplied `.env.example` selects `ollama`, `qwen3:4b`, and
`OLLAMA_BASE_URL=http://host.docker.internal:11435`. Retain those settings for
Docker live inference. Host checks use `127.0.0.1`; container localhost is not the
Windows host. Use `localhost` consistently in the browser to retain its cookies.

```powershell
docker compose -f compose.yaml up -d --build web api
if ($LASTEXITCODE -ne 0) { throw 'Container startup failed.' }
docker compose exec -T api /app/.venv/bin/alembic current
Invoke-RestMethod 'http://127.0.0.1:8000/api/health'
docker compose exec -T api /app/.venv/bin/python -c "import httpx2; from app.core.config import Settings; s=Settings(); print(s.llm_provider,str(s.ollama_base_url),s.ollama_model); assert s.llm_provider == 'ollama'; r=httpx2.get(str(s.ollama_base_url).rstrip('/')+'/api/tags',timeout=5,trust_env=False); r.raise_for_status(); assert s.ollama_model in [m['name'] for m in r.json()['models']]; print('Configured model reachable')"
docker compose exec -T api /app/.venv/bin/python -m app.catalog seed
Invoke-RestMethod 'http://127.0.0.1:5173/api/health'
Start-Process 'http://localhost:5173/'
```

The API image runs `alembic upgrade head` before serving; current head is
`0008_extraction_run_order`. Wait for `status: ok` before seeding or browsing.
On failure inspect `docker compose logs --tail 50 api web`; do not reset the volume.
The seed contains 50 fictional jobs. Seeding inserts missing jobs only and
preserves existing records and local validity decisions. Confirm the container-side
provider check exits successfully: host reachability alone is insufficient.
No command above generates AI output. Once provisioned, routine live startup is:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-demo.ps1
```

It checks readiness with a bounded wait and never downloads or selects a fallback.

## Fixture-only startup

After cloning and creating `.env` only if absent, this path requires Docker but
no Ollama executable, model cache or listener. Do not run `start-demo.ps1` first.

```powershell
docker compose -f compose.yaml -f compose.fixture.yaml up -d --build --force-recreate api web
Invoke-RestMethod 'http://127.0.0.1:8000/api/health'
docker compose exec -T api /app/.venv/bin/alembic current
docker compose exec -T api /app/.venv/bin/python -c "from app.core.config import Settings; assert Settings().llm_provider == 'fixture'; print('Explicit fixture mode')"
docker compose exec -T api /app/.venv/bin/python -m app.catalog seed
Invoke-RestMethod 'http://127.0.0.1:5173/api/health'
Start-Process 'http://localhost:5173/'
```

Wait for health as above. The override sets only `LLM_PROVIDER=fixture`; base
Compose still requires `.env`, builds both services and retains the same database.
Use a synthetic account and the exact sample in the
[demo guide](DEMO_GUIDE.md#explicit-prerecorded-fixture-option). Output is
prerecorded, not live analysis; edited arbitrary inputs are rejected. The fixture
label persists on saved evidence after restoration.

Restore the provider specified in `.env` without changing that file:

```powershell
docker compose -f compose.yaml up -d --force-recreate api
Invoke-RestMethod 'http://127.0.0.1:8000/api/health'
```

Reload the project page. Live extraction requires completing live provisioning
and readiness above; restoring configuration alone does not install a model.
Do not remove volumes. These commands neither stop Ollama nor alter another project.
