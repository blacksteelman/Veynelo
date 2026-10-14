# Full run of the allowed tests (never tests/*.mjs wholesale: that folder also holds scripts that rewrite the project).
# Usage: powershell -File tools/run-all.ps1 [-Only unit|desktop] [-Tests name1,name2]
# Prints one line per test and a summary of what failed and why. Exit code 1 when anything failed.
param([string]$Only = '', [string[]]$Tests = @())
$ErrorActionPreference = 'Continue'
$Tests = @($Tests | ForEach-Object { $_ -split ',' } | Where-Object { $_ })
$root = Split-Path -Parent $PSScriptRoot
$logs = Join-Path ([IO.Path]::GetTempPath()) 'voxora-run-all'
$runDir = Join-Path $logs 'qa-run\a\b'
New-Item -ItemType Directory -Force $runDir | Out-Null; New-Item -ItemType Directory -Force (Join-Path $logs 'qa-run\outputs') | Out-Null
if (-not $env:STUN_PORT) { $env:STUN_PORT = '3499' }   # never the port of an installed VEYNELO
$env:VOXORA_QA_OUT = $logs
$unit = 'release-scripts','home15','prune-themes','prune-dead-css','module-preload','push15','server-roles','server-place','server-push','room15','audio-profile-auto','olive-sounds','own-sounds','native-helper-name','frame-drag','touch-gestures','link-bar','quiet-hours','enter-send','room-views','nav-width','lobby-keys','tray-icons','server-connection','chat-extras','presence','community','conversation','design-motion','accounts-server','channels-server','room-deletion','workspace-layout','activity','audio-devices','avatar-race','join-attempt','profile-save-race','voice-activity','screen-policy','notify-window','server-backup','server-upgrade','server-security','files-server','rooms-server','people-server','desktop-shell-units','olive-world','avatar-crop','voice-tune','turn-server','click-guard','frame-pace','default-server','open-in-app','update-gate','mobile-call','avatar-still','room-drafts'
$desktop = 'desktop-v8','desktop-chat-links','desktop-channels','desktop-friends','desktop-hand','desktop-call-quality','desktop-overlay','desktop-app-update','desktop-server-restart','desktop-boost','desktop-audio-resume','desktop-reload-restore','desktop-lobby-scroll','desktop-tour','desktop-theme-sounds','desktop-ui-consistency','desktop-mobile-shots','desktop-text-audit','desktop-first-run','desktop-v9-usability','desktop-keyboard','desktop-lobby-settings','desktop-screens-audit','desktop-screen-measure','desktop-screen-e2e','desktop-screen-quality','desktop-screen','desktop-capture-fps','desktop-notify','desktop-frame','desktop-join-leave','desktop-chat-cap','desktop-long-call','desktop-network-drop','desktop-screen-viewers','desktop-screen-source','desktop-lobby-search','desktop-notify-settings','desktop-settings-search','desktop-finite-anim','desktop-frame-contrast','desktop-no-overlap','desktop-screen-multi','desktop-chat-files','desktop-rooms12','desktop-people','desktop-app12','desktop-windows12','desktop-avatars12','desktop-voice12','desktop-turn12','desktop-room12','desktop-first12','desktop-settings12','desktop-fixes121','desktop-entry-shots','desktop-buttons121','desktop-buttons15','desktop-room-file15','desktop-polish151','desktop-slow-net151','desktop-sw16','desktop-scroll121','desktop-idle13','desktop-crash14','desktop-hand-queue14','desktop-own-server13','desktop-update-gate13','desktop-update-gate13-bad','desktop-phone13','desktop-icons13','desktop-focus13'
$desktop += 'desktop-stable-home'
$desktop += 'desktop-chat-enter'
$desktop += 'desktop-mic-comparison'
$desktop += 'desktop-sound-draft'
$desktop += 'desktop-activity-personalization'
$unit += 'sound-trim'
$unit += 'installed-library'
$failed = @(); $started = Get-Date
function Report($name, $ok, $why, $sec) { $line = '{0} {1,-30} {2,5:N0}s  {3}' -f $(if ($ok) { 'OK  ' } else { 'FAIL' }), $name, $sec, $why; Write-Output $line }
if ($Only -ne 'desktop') {
  $t0 = Get-Date; $o = & node (Join-Path $root 'self-test.mjs') 2>&1; $ok = $LASTEXITCODE -eq 0
  Report 'self-test' $ok '' ((Get-Date) - $t0).TotalSeconds; if (-not $ok) { $failed += 'self-test' }
  foreach ($t in $unit) {
    if ($Tests.Count -and $t -notin $Tests) { continue }
    $t0 = Get-Date; $o = & node (Join-Path $root "tests\$t.mjs") 2>&1; $ok = $LASTEXITCODE -eq 0
    $o | Out-File -LiteralPath (Join-Path $logs "$t.unit.log") -Encoding utf8
    $why = if ($ok) { '' } else { ("$($o | Select-Object -Last 1)") }
    Report $t $ok $why.Substring(0, [Math]::Min(150, $why.Length)) ((Get-Date) - $t0).TotalSeconds; if (-not $ok) { $failed += $t }
  }
}
if ($Only -ne 'unit') {
  # only one run at a time: two runs share the port of the local core and clean up each other's tests
  $other = @(Get-CimInstance Win32_Process -Filter "name='powershell.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*run-all.ps1*' -and $_.ProcessId -ne $PID -and $_.ProcessId -ne (Get-CimInstance Win32_Process -Filter "ProcessId=$PID").ParentProcessId })
  if ($other.Count) { Write-Output ("RESULT: NOT STARTED — another run-all is already running (pid " + ($other.ProcessId -join ', ') + "). Stop it first.") ; exit 2 }
  $electron = Join-Path $root 'node_modules\electron\dist\electron.exe'
  foreach ($t in $desktop) {
    if ($Tests.Count -and $t -notin $Tests) { continue }
    if (-not (Test-Path (Join-Path $root "tests\$t.mjs"))) { continue }
    # nothing of this project may be left running from the test before (it would hold the port of the local core)
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { ($_.Name -in 'electron.exe','node.exe') -and $_.CommandLine -like "*$root*" -and ($_.CommandLine -like '*tests*' -or $_.CommandLine -like '*server.mjs*') } | ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch {} }
    $log = Join-Path $logs "$t.log"; $err = Join-Path $logs "$t.err"; $t0 = Get-Date
    $dir = if ($t -in 'desktop-activity','desktop-audio','desktop-activity-personalization') { $root } else { $runDir }
    # measuring which style rules are really used: the test runs inside the recorder (tools/prune-unused-css.mjs reads the result)
    $entry = "$root\tests\$t.mjs"; if ($env:VOXORA_CSS_COVERAGE) { $env:VOXORA_COVERAGE_TEST = $entry; $entry = "$root\tests\css-coverage-run.mjs" }
    $p = Start-Process $electron -ArgumentList "`"$entry`"" -WorkingDirectory $dir -WindowStyle Hidden -PassThru -RedirectStandardOutput $log -RedirectStandardError $err
    $null = $p.Handle
    if (-not $p.WaitForExit(900000)) { Stop-Process -Id $p.Id -Force; Report $t $false 'timeout after 15 min' 900; $failed += $t; continue }
    $ok = $p.ExitCode -eq 0
    # 15.0: exit code 0 is not enough — the application may have failed to start; the log must say PASS
    $out = @(Get-Content $log, $err -Encoding UTF8 -ErrorAction SilentlyContinue)
    $notStarted = [bool]($out | Where-Object { $_ -match 'не запустилось вовремя' } | Select-Object -First 1)
    $saysPass = [bool]($out | Where-Object { $_ -match '^PASS' } | Select-Object -First 1)
    $silent = $t -in 'desktop-audio','desktop-click-probe','desktop-diag-click','desktop-diag-eval','desktop-diag-mem','desktop-diag-own','desktop-sound-measure','desktop-update-gate13-bad','desktop-voice-loss'
    if ($ok -and ($notStarted -or (-not $saysPass -and -not $silent))) { $ok = $false; $forced = if ($notStarted) { 'NOT STARTED: the local core did not come up (a leftover process holds the port?)' } else { 'NO PASS LINE in the log although the exit code is 0' } } else { $forced = '' }
    $why = if ($ok) { '' } elseif ($forced) { $forced } else { (Get-Content $log, $err -Encoding UTF8 -ErrorAction SilentlyContinue | Where-Object { $_ -match '^FAIL|AssertionError|^Error|Timeout' -and $_ -notmatch 'gpu|GPU|command_buffer' } | Select-Object -First 1) }
    if (-not $why) { $why = '' }
    Report $t $ok $why.Substring(0, [Math]::Min(170, $why.Length)) ((Get-Date) - $t0).TotalSeconds; if (-not $ok) { $failed += $t }
    Start-Sleep -Seconds 4   # the server allows 20 joins a minute per address
  }
}
$minutes = [Math]::Round(((Get-Date) - $started).TotalMinutes, 1)
if ($failed.Count) { Write-Output "RESULT: $($failed.Count) failed in $minutes min: $($failed -join ', ')  (logs: $logs)"; exit 1 }
Write-Output "RESULT: all passed in $minutes min"
