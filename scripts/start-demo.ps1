[CmdletBinding()]
param(
    [switch]$NoBrowser,
    [ValidateRange(10, 300)][int]$HealthTimeoutSeconds = 60
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location $projectRoot
try {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        throw 'Install Docker Desktop and start its Linux engine, then retry.'
    }
    if (-not (Test-Path -LiteralPath '.env' -PathType Leaf)) {
        throw 'Missing .env. Complete the README initial setup and configure your dedicated AutoPeer Ollama first.'
    }
    docker info --format '{{.ServerVersion}}'
    if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop is not ready. Start its Linux engine, then retry.' }
    docker compose version
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose is unavailable. Enable it in Docker Desktop.' }

    # The existing helper reuses the dedicated listener and never downloads a model.
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'start-existing-ollama.ps1')
    if ($LASTEXITCODE -ne 0) { throw 'Dedicated AutoPeer Ollama startup failed. Check its existing executable/model cache; no fixture fallback was selected.' }

    docker compose -f compose.yaml up -d --build web api
    if ($LASTEXITCODE -ne 0) { throw 'Compose startup failed. Inspect: docker compose logs --tail 50 api web' }
    $deadline = [DateTime]::UtcNow.AddSeconds($HealthTimeoutSeconds)
    $ready = $false
    do {
        try {
            $health = Invoke-RestMethod 'http://127.0.0.1:8000/api/health' -TimeoutSec 2
            $ready = $health.status -eq 'ok'
        } catch { $ready = $false }
        if (-not $ready) { Start-Sleep -Milliseconds 500 }
    } while (-not $ready -and [DateTime]::UtcNow -lt $deadline)
    if (-not $ready) { throw "API health did not become ready within $HealthTimeoutSeconds seconds. Inspect: docker compose logs --tail 50 api" }

    # Validate the effective server configuration and installed model, without inference.
    docker compose exec -T api /app/.venv/bin/python -c "import httpx2; from app.core.config import Settings; s=Settings(); assert s.llm_provider == 'ollama', 'Live demo requires LLM_PROVIDER=ollama; no fallback was selected'; r=httpx2.get(str(s.ollama_base_url).rstrip('/')+'/api/tags', timeout=5, trust_env=False); r.raise_for_status(); assert s.ollama_model in [m['name'] for m in r.json()['models']], 'Configured OLLAMA_MODEL is not installed; see docs/LLM_CONFIGURATION.md'; print('Live provider and installed model ready:', s.llm_provider, s.ollama_model)"
    if ($LASTEXITCODE -ne 0) { throw 'Live provider readiness failed. Check docs/LLM_CONFIGURATION.md. No model download or fixture fallback occurred.' }
    docker compose exec -T api /app/.venv/bin/python -m app.catalog seed
    if ($LASTEXITCODE -ne 0) { throw 'Demo catalog seeding failed. Inspect the error above; existing data was not reset.' }
    $webHealth = Invoke-RestMethod 'http://127.0.0.1:5173/api/health' -TimeoutSec 5
    if ($webHealth.status -ne 'ok') { throw 'The web proxy is not ready. Inspect: docker compose logs --tail 50 web' }
    Write-Output 'AutoPeer is ready: http://localhost:5173/ (live Ollama; eight fictional demo vacancies).'
    if (-not $NoBrowser) { Start-Process 'http://localhost:5173/' }
} finally {
    Pop-Location
}
