# Use in a private PowerShell 7 window. No command-line secrets or credential files.
[CmdletBinding()]
param(
  [ValidateSet('groq','openai')][string]$Provider='groq',
  [ValidateRange(1024,65535)][int]$Port=5182,
  [ValidateRange(1,250000)][int]$LimitMicrousd=250000
)
$ErrorActionPreference='Stop'
if ($PSVersionTable.PSVersion.Major -lt 7) { throw 'Use PowerShell 7 for masked input.' }
$root=Split-Path -Parent $PSScriptRoot
$worker=$null
Push-Location -LiteralPath $root
try {
  if (!(Test-Path -LiteralPath 'dist/index.html')) { throw 'Run npm.cmd run build first.' }
  if (Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue) {throw 'This port is already in use.'}
  $model=if ($Provider -eq 'groq') { 'openai/gpt-oss-120b' } else { 'gpt-4.1-mini' }
  $rateIn=if ($Provider -eq 'groq') { 330000 } else { 400000 }
  $rateOut=if ($Provider -eq 'groq') { 710000 } else { 1600000 }
  Write-Host "Provider $Provider · $model · maximum cumulative estimated spend $LimitMicrousd micro-USD"
  Write-Host "Confirm host pricing in micro-USD per million tokens. Input $rateIn, output $rateOut."
  if ((Read-Host 'Type YES to authorize this spending limit or press Enter to cancel') -cne 'YES') {return}
  $proc=[Diagnostics.ProcessStartInfo]::new()
  $proc.FileName=(Get-Command node -ErrorAction Stop).Source
  $proc.WorkingDirectory=$root
  $proc.UseShellExecute=$false
  foreach ($name in @($proc.Environment.Keys)) {
    if ($name -match '^(VISION_|GROQ_|OPENAI_|VITE_)') { [void]$proc.Environment.Remove($name) }
  }
  $keyName=if ($Provider -eq 'groq') { 'GROQ_API_KEY' } else { 'OPENAI_API_KEY' }
  $secret=Read-Host "Enter $Provider key locally" -AsSecureString
  if (!$secret.Length) {throw 'No credential entered. No server started.'}
  $proc.Environment[$keyName]=[System.Net.NetworkCredential]::new('', $secret).Password
  $secret.Dispose()
  $proc.Environment['VISION_MODEL_PROVIDER']=$Provider
  $proc.Environment['VISION_'+$Provider.ToUpperInvariant()+'_MODEL']=$model
  $proc.Environment['VISION_AUTHORIZE_LIVE']='YES'
  $proc.Environment['VISION_LIVE_CAP_MICROUSD']=[string]$LimitMicrousd
  $proc.Environment['VISION_INPUT_RATE_MICROUSD_PER_MILLION']=[string]$rateIn
  $proc.Environment['VISION_OUTPUT_RATE_MICROUSD_PER_MILLION']=[string]$rateOut
  $proc.Environment['VISION_EXECUTION_DB']=Join-Path $root '.vision-local/atlas-qualification.sqlite'
  foreach ($arg in @('node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',[string]$Port,'--strictPort','--mode','employee')) {
    $proc.ArgumentList.Add($arg)
  }
  $worker=[Diagnostics.Process]::Start($proc)
  [void]$proc.Environment.Remove($keyName)
  Write-Host 'Authorization configured for this server only. No request has been sent. Stop with Ctrl+C.'
  $worker.WaitForExit()
} finally {
  if ($worker -and !$worker.HasExited) {$worker.Kill()}
  Pop-Location
}
