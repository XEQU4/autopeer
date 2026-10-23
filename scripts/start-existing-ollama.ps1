[CmdletBinding()]
param(
    [string]$Executable,
    [string]$Models,
    [ValidateRange(1024, 65535)][int]$Port = 11435
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not $Executable) { $Executable = Join-Path $projectRoot '.tools/ollama/ollama.exe' }
if (-not $Models) { $Models = Join-Path $projectRoot '.tools/ollama-models' }
$endpoint = "http://127.0.0.1:$Port"
# Reuse a healthy instance; never stop it or start a competing server.
try { $version = Invoke-RestMethod "$endpoint/api/version" -TimeoutSec 2 } catch { $version = $null }
if ($version.version) {
    Write-Output "Existing Ollama is running: $($version.version)."
    (Invoke-RestMethod "$endpoint/api/tags" -TimeoutSec 5).models | Select-Object name
    exit 0
}
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    throw "Port $Port is occupied but Ollama did not answer. No process was started or stopped."
}
$binary = (Resolve-Path -LiteralPath $Executable).Path
$cache = (Resolve-Path -LiteralPath $Models).Path
if (-not (Test-Path -LiteralPath $binary -PathType Leaf) -or
    -not (Test-Path -LiteralPath (Join-Path $cache 'manifests') -PathType Container)) {
    throw 'Supply the existing Ollama executable and model cache. This script never downloads models.'
}
$runtime = Join-Path (Split-Path -Parent $PSScriptRoot) 'tmp'
New-Item -ItemType Directory -Path $runtime -Force | Out-Null
$names = @('OLLAMA_HOST', 'OLLAMA_MODELS', 'OLLAMA_NO_CLOUD', 'OLLAMA_CONTEXT_LENGTH', 'OLLAMA_DEBUG')
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
try {
    # Child-process settings only; no registry, global environment or LAN binding changes.
    $env:OLLAMA_HOST = "127.0.0.1:$Port"
    $env:OLLAMA_MODELS = $cache
    $env:OLLAMA_NO_CLOUD = '1'
    $env:OLLAMA_CONTEXT_LENGTH = '4096'
    $env:OLLAMA_DEBUG = '0'
    $stamp = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfff')
    $server = Start-Process -FilePath $binary -ArgumentList 'serve' -WorkingDirectory $runtime -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $runtime "ollama-$stamp.stdout.log") `
        -RedirectStandardError (Join-Path $runtime "ollama-$stamp.stderr.log")
    @{ ProcessId = $server.Id; Executable = $binary; StartedAt = $server.StartTime.ToUniversalTime().ToString('o') } |
        ConvertTo-Json | Set-Content (Join-Path $runtime "ollama-started-$Port.json") -Encoding UTF8
    for ($attempt = 0; $attempt -lt 25; $attempt++) {
        if ($server.HasExited) { throw 'Ollama exited during startup. Inspect its local startup log.' }
        try { $version = Invoke-RestMethod "$endpoint/api/version" -TimeoutSec 1 } catch { $version = $null }
        if ($version.version) { break }
        Start-Sleep -Milliseconds 200
    }
    if (-not $version.version) { throw 'Ollama startup did not become ready. No model was downloaded.' }
    Write-Output "Started existing Ollama $($version.version) on Windows loopback; PID $($server.Id)."
    (Invoke-RestMethod "$endpoint/api/tags" -TimeoutSec 5).models | Select-Object name
} finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
}
