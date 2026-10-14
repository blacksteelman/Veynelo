$ErrorActionPreference = 'Stop'
$Host.UI.RawUI.WindowTitle = 'VEYNELO'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$root = (Get-Location).Path
function Wait-And-Open([string]$Url) {
  Start-Job -ScriptBlock { param($u) Start-Sleep -Milliseconds 900; Start-Process $u } -ArgumentList $Url | Out-Null
}
try {
  $node = Get-Command node -ErrorAction Stop
} catch {
  Write-Host ''
  Write-Host 'VEYNELO: Node.js 22+ is required.' -ForegroundColor Yellow
  Write-Host 'Run INSTALL_FIRST_TIME.bat once, then start VEYNELO again.'
  exit 1
}
$major = [int]((& node -p "process.versions.node.split('.')[0]").Trim())
if ($major -lt 22) {
  Write-Host 'VEYNELO: Node.js 22+ is required.' -ForegroundColor Yellow
  exit 1
}
try {
  $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8787/api/health' -TimeoutSec 1
  if ($health.ok -and $health.mode -eq 'p2p-mesh') {
    if ([string]$health.version -eq '15.1.2') {
      Write-Host 'VEYNELO already running. Opening browser...'
      Start-Process 'http://localhost:8787'
      exit 0
    }
    Write-Host ''
    Write-Host "На порту 8787 работает старая версия $($health.version)." -ForegroundColor Yellow
    Write-Host 'Close that server window, then start START_VOXORA.cmd again.'
    Write-Host 'Новая сборка больше не будет молча открывать старый интерфейс.'
    exit 2
  }
} catch {}
Write-Host ''
Write-Host 'VEYNELO' -ForegroundColor Magenta
Write-Host '-----------------'
if (Test-Path -LiteralPath (Join-Path $root 'home.env')) {
  Write-Host 'Mode: home server'
  Write-Host 'Local panel: http://localhost:8787'
  Wait-And-Open 'http://localhost:8787'
  & node '--env-file=home.env' 'server.mjs'
} else {
  Write-Host 'Mode: local test'
  $env:HOST='127.0.0.1'; $env:PORT='8787'; $env:BUILTIN_STUN='1'; $env:STUN_PORT='3478'
  Wait-And-Open 'http://localhost:8787'
  & node 'server.mjs'
}
exit $LASTEXITCODE
