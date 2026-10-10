$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
Write-Host ''
Write-Host 'VEYNELO - HOME SERVER SETUP' -ForegroundColor Magenta
Write-Host '--------------------------'
$lan = $null
try {
  $cfg = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -ne $null -and $_.NetAdapter.Status -eq 'Up' } | Select-Object -First 1
  if ($cfg) { $lan = $cfg.IPv4Address.IPAddress }
} catch {}
if ($lan) { Write-Host "Local PC address: $lan" }
$publicHost = (Read-Host 'Public IP or domain').Trim()
if (-not $publicHost) { Write-Host 'Nothing changed.'; exit 1 }
$roomSizeText = (Read-Host 'Maximum people in room [6]').Trim()
$roomSize = 6
if ($roomSizeText) { $tmp=0; if ([int]::TryParse($roomSizeText,[ref]$tmp) -and $tmp -ge 2 -and $tmp -le 12) { $roomSize=$tmp } }
$path = Join-Path (Get-Location) 'home.env'
if (Test-Path $path) {
  $answer=(Read-Host 'home.env already exists. Overwrite? [y/N]').Trim().ToLowerInvariant()
  if ($answer -notin @('y','yes')) { exit 0 }
}
$content=@(
  '# VEYNELO - home server',
  'HOST=127.0.0.1',
  'PORT=8787',
  "MAX_ROOM_SIZE=$roomSize",
  'BUILTIN_STUN=1',
  'STUN_PORT=3478',
  'STUN_BIND=0.0.0.0',
  "STUN_PUBLIC_HOST=$publicHost"
) -join "`r`n"
[System.IO.File]::WriteAllText($path,$content + "`r`n",[System.Text.UTF8Encoding]::new($false))
Write-Host 'home.env created.' -ForegroundColor Green
Write-Host 'START_VOXORA.cmd will now use home-server mode.'
exit 0
