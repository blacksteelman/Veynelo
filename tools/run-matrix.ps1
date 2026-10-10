# Runs the layout tests that take one look and one window size per run across a matrix of looks and sizes.
# Usage: powershell -File tools/run-matrix.ps1 [-Full] [-Tests desktop-screens-audit] [-Themes glass-dark,olive-dark] [-Sizes 1024x700,1784x1080]
#   quick (default): 4 looks x 3 sizes;  -Full: 18 looks x 10 sizes (long: pauses keep under 20 joins a minute).
# The tests read VOXORA_THEME, VOXORA_SCHEME and VOXORA_FIELD_SIZE. Never runs tests/*.mjs wholesale.
param([switch]$Full, [string[]]$Tests = @(), [string[]]$Themes = @(), [string[]]$Sizes = @())
$ErrorActionPreference = 'Continue'
$split = { param($list) @($list | ForEach-Object { $_ -split ',' } | Where-Object { $_ }) }
$Tests = & $split $Tests; $Themes = & $split $Themes; $Sizes = & $split $Sizes
$root = Split-Path -Parent $PSScriptRoot
$logs = Join-Path ([IO.Path]::GetTempPath()) 'voxora-run-matrix'
$runDir = Join-Path $logs 'qa-run\a\b'
New-Item -ItemType Directory -Force $runDir | Out-Null; New-Item -ItemType Directory -Force (Join-Path $logs 'qa-run\outputs') | Out-Null
if (-not $env:STUN_PORT) { $env:STUN_PORT = '3499' }
$env:VOXORA_QA_OUT = $logs
$allThemes = @('glass','neon','hearth','graphite','slate','ink','warm','terminal' | ForEach-Object { "$_-dark"; "$_-light" }) + 'zone-dark','olive-dark'
$allSizes = '900x640','940x700','1024x700','1100x1000','1280x800','1366x768','1600x900','1784x1080','1920x1080','2560x1440'
if (-not $Themes.Count) { $Themes = if ($Full) { $allThemes } else { 'glass-dark','terminal-dark','zone-dark','olive-dark' } }
if (-not $Sizes.Count) { $Sizes = if ($Full) { $allSizes } else { '1024x700','1280x800','1920x1080' } }
# Tests that honour the window size, and tests that only honour the look.
$sized = @('desktop-screens-audit')
$looks = 'desktop-text-audit','desktop-lobby-settings'
if (-not $Tests.Count) { $Tests = $sized + $looks }
$electron = Join-Path $root 'node_modules\electron\dist\electron.exe'
$failed = @(); $count = 0; $started = Get-Date
foreach ($t in $Tests) {
  foreach ($look in $Themes) {
    $theme, $scheme = $look -split '-'
    $sizeList = if ($t -in $sized) { $Sizes } else { @('') }
    foreach ($size in $sizeList) {
      $env:VOXORA_THEME = $theme; $env:VOXORA_SCHEME = $scheme; $env:VOXORA_FIELD_SIZE = $size
      $tag = "$t-$look$(if ($size) { "-$size" })"; $log = Join-Path $logs "$tag.log"; $err = Join-Path $logs "$tag.err"
      $p = Start-Process $electron -ArgumentList "`"$root\tests\$t.mjs`"" -WorkingDirectory $runDir -WindowStyle Hidden -PassThru -RedirectStandardOutput $log -RedirectStandardError $err
      $null = $p.Handle; $count++
      if (-not $p.WaitForExit(600000)) { Stop-Process -Id $p.Id -Force; $failed += "$tag :: timeout"; Write-Output "FAIL $tag :: timeout"; continue }
      if ($p.ExitCode -ne 0) {
        $why = (Get-Content $log, $err -Encoding UTF8 -ErrorAction SilentlyContinue | Where-Object { $_ -match '^FAIL|AssertionError|^Error|Timeout' -and $_ -notmatch 'gpu|GPU|command_buffer' } | Select-Object -First 1)
        if (-not $why) { $why = '' }
        $failed += "$tag :: $why"; Write-Output ("FAIL $tag :: " + $why.Substring(0, [Math]::Min(260, $why.Length)))
      } else { Write-Output "OK   $tag" }
      Start-Sleep -Seconds 12   # these tests join 3-6 people each: stay under 20 joins a minute
    }
  }
}
$env:VOXORA_THEME = $null; $env:VOXORA_SCHEME = $null; $env:VOXORA_FIELD_SIZE = $null
$minutes = [Math]::Round(((Get-Date) - $started).TotalMinutes, 1)
if ($failed.Count) { Write-Output "RESULT: $($failed.Count) of $count failed in $minutes min (logs: $logs)"; exit 1 }
Write-Output "RESULT: all $count passed in $minutes min"
