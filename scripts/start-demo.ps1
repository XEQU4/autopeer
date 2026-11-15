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
        throw 'Missing .env. Complete the README initial setup and select an AI provider.'
    }
    docker info --format '{{.ServerVersion}}'
    if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop is not ready. Start its Linux engine, then retry.' }
    docker compose version
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose is unavailable. Enable it in Docker Desktop.' }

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

    # Read only the effective provider from the API container; never print the key.
    $providerResult = docker compose exec -T api /app/.venv/bin/python -c "from app.core.config import Settings; print(Settings().llm_provider)" | Select-Object -Last 1
    if ($LASTEXITCODE -ne 0 -or -not $providerResult) {
        throw 'Could not read the configured AI provider. Inspect the API configuration.'
    }
    $provider = $providerResult.Trim()
    if ($provider -notin @('ollama', 'gemini', 'fixture')) { throw 'Unsupported AI provider.' }
    if ($provider -eq 'ollama') {
        # Reuse the dedicated Windows listener; never install or download a model.
        powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'start-existing-ollama.ps1')
        if ($LASTEXITCODE -ne 0) {
            Write-Warning 'Ollama is unavailable. The site is running; configure the local service before requesting suggestions.'
        } else {
            docker compose exec -T api /app/.venv/bin/python -c "import httpx2; from app.core.config import Settings; s=Settings(); r=httpx2.get(str(s.ollama_base_url).rstrip('/')+'/api/tags', timeout=5, trust_env=False); r.raise_for_status(); assert s.ollama_model in [m['name'] for m in r.json()['models']], 'Configured Ollama model is not installed'; print('Configured Ollama model is available.')"
            if ($LASTEXITCODE -ne 0) { Write-Warning 'The API cannot reach its configured Ollama model. See docs/LLM_CONFIGURATION.md.' }
        }
    } elseif ($provider -eq 'gemini') {
        $providerIssue = docker compose exec -T api /app/.venv/bin/python -c "from app.core.config import Settings; from app.services.llm import provider_config_error; print(provider_config_error(Settings()) or 'ready')" | Select-Object -Last 1
        if ($LASTEXITCODE -ne 0 -or -not $providerIssue -or $providerIssue.Trim() -ne 'ready') {
            Write-Warning 'Gemini configuration is incomplete. The site is running; see docs/LLM_CONFIGURATION.md.'
        } else {
            Write-Output 'Gemini is configured. No remote request was made at startup.'
        }
    } else {
        Write-Output 'Explicit fixture mode is selected.'
    }
    docker compose exec -T api /app/.venv/bin/python -m app.catalog seed
    if ($LASTEXITCODE -ne 0) { throw 'Demo catalog seeding failed. Inspect the error above; existing data was not reset.' }
    $webHealth = Invoke-RestMethod 'http://127.0.0.1:5173/api/health' -TimeoutSec 5
    if ($webHealth.status -ne 'ok') { throw 'The web proxy is not ready. Inspect: docker compose logs --tail 50 web' }
    Write-Output "AutoPeer is ready: http://localhost:5173/ (provider: $provider; seed contains 50 fictional demo vacancies; existing records preserved)."
    if (-not $NoBrowser) { Start-Process 'http://localhost:5173/' }
} finally {
    Pop-Location
}
