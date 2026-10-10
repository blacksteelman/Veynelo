$ErrorActionPreference='Stop'
$qaProfile=Join-Path ([IO.Path]::GetTempPath()) ('voxora-packaged-qa-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $qaProfile | Out-Null
$previousSmoke=$env:VOXORA_DESKTOP_SMOKE
try {
  $env:VOXORA_DESKTOP_SMOKE='1'
  $p=Start-Process '.\desktop-dist\win-unpacked\Voxora.exe' -ArgumentList "--user-data-dir=`"$qaProfile`"" -WindowStyle Hidden -PassThru -RedirectStandardOutput 'tests/packaged-720.log' -RedirectStandardError 'tests/packaged-720.err'
  $null=$p.Handle # Windows PowerShell 5 reports an empty ExitCode unless the handle is taken
  if(-not $p.WaitForExit(60000)){Stop-Process -Id $p.Id;throw 'Packaged smoke timeout'}
  Get-Content 'tests/packaged-720.log'
  Get-Content 'tests/packaged-720.err'
  if($p.ExitCode -ne 0){throw "Packaged smoke failed: $($p.ExitCode)"}
  if(-not (Select-String -Path 'tests/packaged-720.log' -SimpleMatch 'VOXORA_DESKTOP_READY' -Quiet)){throw 'Missing readiness marker'}
  Write-Output "PASS: packaged client ready; isolated profile $qaProfile"
} finally {$env:VOXORA_DESKTOP_SMOKE=$previousSmoke}
