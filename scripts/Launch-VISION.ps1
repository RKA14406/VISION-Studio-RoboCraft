param(
    [ValidateRange(1024, 65535)][int]$Port = 5181,
    [switch]$Install,
    [switch]$Build,
    [switch]$NoOpen,
    [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$url = "http://127.0.0.1:$Port/"
Push-Location -LiteralPath $repo
try {
    $node = (Get-Command node -ErrorAction Stop).Source
    $npm = (Get-Command npm.cmd -ErrorAction Stop).Source
    $version = [version]((& $node --version).TrimStart('v'))
    if (!(($version.Major -eq 22 -and $version.Minor -ge 12) -or $version.Major -eq 24 -or $version.Major -ge 26)) {
        throw 'Use Node.js 22.12+ on the 22.x line, Node.js 24.x, or Node.js 26 or later. Tested with 26.13.0.'
    }
    & $node --input-type=module -e "await import('node:sqlite')"
    if ($LASTEXITCODE) { throw 'Node.js must support node:sqlite.' }

    $python = Get-Command python -ErrorAction SilentlyContinue
    $ffmpeg = Get-Command ffmpeg -ErrorAction SilentlyContinue
    if (!$python -or !$ffmpeg) {
        Write-Warning 'Install Python 3 and FFmpeg with libass and libx264 on PATH for PNG and MP4 generation.'
    } else {
        $filters = & $ffmpeg.Source -hide_banner -filters
        $encoders = & $ffmpeg.Source -hide_banner -encoders
        if (!($filters -match '\bass\s+V->V') -or !($encoders -match '\blibx264\s+')) {
            Write-Warning 'This FFmpeg build may lack libass or libx264. Check the media prerequisites in README.md.'
        }
    }
    if (!$env:VISION_EXECUTION_DB) { $env:VISION_EXECUTION_DB = Join-Path $repo '.vision-local/competition.sqlite' }
    if (!$env:VISION_MODEL_PROVIDER) { $env:VISION_MODEL_PROVIDER = 'groq' }
    if (!$env:VISION_GROQ_MODEL) { $env:VISION_GROQ_MODEL = 'openai/gpt-oss-120b' }
    if (!$env:GROQ_API_KEY -or $env:VISION_AUTHORIZE_LIVE -cne 'YES') {
        Write-Host 'Live inference needs a private Groq key, prices and an authorized cap. See README.md.'
    }
    Write-Host "Node $version | Local address $url"
    if ($CheckOnly) { return }

    if ($Install -or !(Test-Path -LiteralPath 'node_modules/vite/bin/vite.js')) {
        & $npm ci
        if ($LASTEXITCODE) { throw 'npm ci failed. Check the Node version and npm registry access.' }
    }
    if ($Build) {
        & $npm run build
        if ($LASTEXITCODE) { throw 'Build failed. Review the compiler output.' }
    }
    if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
        throw "Port $Port is already in use. Stop that server or choose a different -Port. The Google launcher requires 5181."
    }
    $openJob = $null
    try {
        if (!$NoOpen) {
            $openJob = Start-Job -ArgumentList $url -ScriptBlock {
                param($Address)
                for ($attempt = 0; $attempt -lt 40; $attempt++) {
                    try {
                        $ready = Invoke-WebRequest -Uri $Address -TimeoutSec 2 -UseBasicParsing
                        if ($ready.StatusCode -eq 200) { Start-Process $Address; break }
                    } catch { Start-Sleep -Milliseconds 500 }
                }
            }
        }
        & $node 'node_modules/vite/bin/vite.js' --host 127.0.0.1 --port $Port --strictPort --mode employee
        if ($LASTEXITCODE) { throw "VISION exited with code $LASTEXITCODE." }
    } finally {
        if ($openJob) { Remove-Job -Job $openJob -Force -ErrorAction SilentlyContinue }
    }
} finally {
    Pop-Location
}
