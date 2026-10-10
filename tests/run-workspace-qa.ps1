param([string[]]$Checks=@('desktop-devices','desktop-workspace','desktop-design','desktop-conversation','desktop-activity','desktop-cinema','desktop-usability','desktop-join-cancel','desktop-room-switch','desktop-community'))
$ErrorActionPreference='Stop'
foreach ($check in $Checks) {
    if ($check -notmatch '^desktop-[a-z-]+$') { throw 'Invalid test name' }
    $p=Start-Process '.\node_modules\electron\dist\electron.exe' -ArgumentList "tests/$check.mjs" -WindowStyle Hidden -PassThru -RedirectStandardOutput "tests/$check-final.log" -RedirectStandardError "tests/$check-final.err"
    if (-not $p.WaitForExit(90000)) { Stop-Process -Id $p.Id; throw "Test timeout: $check" }
    Get-Content -LiteralPath "tests/$check-final.log"
    Get-Content -LiteralPath "tests/$check-final.err"
    if ($p.ExitCode -ne 0) { throw "Test failed: $check ($($p.ExitCode))" }
}
