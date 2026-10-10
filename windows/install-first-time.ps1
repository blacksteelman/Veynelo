$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
function Test-Node {
  try { $v = (& node -p "process.versions.node.split('.')[0]").Trim(); return ([int]$v -ge 22) } catch { return $false }
}
Write-Host ''
Write-Host 'VEYNELO - FIRST INSTALL' -ForegroundColor Magenta
Write-Host '----------------------'
if (-not (Test-Node)) {
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if (-not $winget) {
    Write-Host 'Node.js 22+ is not installed and winget is unavailable.' -ForegroundColor Yellow
    Write-Host 'Install Node.js LTS once, then run this file again.'
    exit 1
  }
  Write-Host 'Installing Node.js LTS with winget...'
  & winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-source-agreements --accept-package-agreements
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  $env:Path += ";$env:ProgramFiles\nodejs;$env:LOCALAPPDATA\Programs\nodejs"
  if (-not (Test-Node)) {
    Write-Host 'Node.js was installed. Close this window and run INSTALL_FIRST_TIME.bat again.' -ForegroundColor Yellow
    exit 0
  }
}
Write-Host "Node.js ready: v$((& node -p 'process.versions.node').Trim())"
Write-Host 'Running VEYNELO self-test...'
& node 'self-test.mjs'
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host ''
Write-Host 'Ready. Use START_VOXORA.cmd for normal launches.' -ForegroundColor Green
exit 0
