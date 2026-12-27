# On a trusted Windows QA host, keep the original export and receipt intact.
# Sign a copy under <ReviewDirectory>\signed. The five manual QA confirmations
# must refer to this exact build, installer and previous stable version.
param(
    [Parameter(Mandatory)] [string] $ReviewDirectory,
    [Parameter(Mandatory)] [string] $WindowsDirectory,
    [Parameter(Mandatory)] [version] $PreviousVersion,
    [Parameter(Mandatory)]
    [ValidateSet('cleanInstall', 'upgrade', 'preservedProfile', 'rollback', 'compatibility')]
    [string[]] $ConfirmedChecks
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$review = (Resolve-Path -LiteralPath $ReviewDirectory).Path
$windows = (Resolve-Path -LiteralPath $WindowsDirectory).Path
$receipt = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $review 'receipt.json') | ConvertFrom-Json
$release = [version] $receipt.version
if ($release.Major -ne 17 -or $PreviousVersion.Major -ne 17 -or $PreviousVersion -ge $release -or
        $PreviousVersion.ToString(3) -ne $PreviousVersion.ToString()) {
    throw 'Supply the prior stable VEYNELO 17 version.'
}
$checks = [ordered]@{}
foreach ($check in 'cleanInstall', 'upgrade', 'preservedProfile', 'rollback', 'compatibility') {
    if ($ConfirmedChecks -notcontains $check) { throw "Missing Windows QA confirmation: $check" }
    $checks[$check] = 'PASS'
}
$name = "Voxora-Setup-$release-x64.exe"
$signed = Join-Path $review 'signed'
$setup = Join-Path $signed $name
$report = Join-Path $signed 'windows-checks.json'
if (Test-Path -LiteralPath $report) {
    throw 'An existing Windows review must be archived before repeating this check.'
}
function Get-ReleaseHash([string]$Path) {
    (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}
if ((Get-ReleaseHash (Join-Path $review $name)) -ne $receipt.installerSha256) {
    throw 'The original unsigned NSIS setup differs from the export.'
}
$payload = [ordered]@{}
foreach ($file in 'VEYNELO.exe', 'InstallClient.exe', 'Voxora.ProcessAudio.exe', 'WebView2Loader.dll', 'veynelo-address.exe') {
    $path = Join-Path $windows $file
    $payload[$path] = $receipt.inputs.$file
}
$payload[$setup] = Get-ReleaseHash $setup
foreach ($path in $payload.Keys) {
    if ((Get-ReleaseHash $path) -ne $payload[$path]) { throw "Unexpected Windows input: $path" }
    $signature = Get-AuthenticodeSignature -LiteralPath $path
    if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode') {
        throw "Authenticode validation failed: $path ($($signature.Status))"
    }
}
$checks.authenticode = 'PASS'
$status = Get-MpComputerStatus
if (-not $status.AntivirusEnabled -or -not $status.RealTimeProtectionEnabled -or
        $status.DefenderSignaturesOutOfDate) {
    throw 'Microsoft Defender must be active and up to date.'
}
$scanner = Join-Path $env:ProgramFiles 'Windows Defender\MpCmdRun.exe'
$started = Get-Date
foreach ($path in $payload.Keys) {
    & $scanner -Scan -ScanType 3 -File $path
    if ($LASTEXITCODE -ne 0) { throw "Defender failed or reported a detection: $path" }
    if ((Get-ReleaseHash $path) -ne $payload[$path]) { throw "Changed file during scan: $path" }
}
$detected = Get-MpThreatDetection | Where-Object { $_.LastThreatStatusChangeTime -ge $started }
if ($detected) { throw 'A threat was reported during the review. Investigate before release.' }
$checks.defender = 'PASS'
$result = [ordered]@{
    version = $receipt.version
    publicKey = $receipt.publicKey
    inputs = $receipt.inputs
    installerSha256 = $receipt.installerSha256
    previousVersion = $PreviousVersion.ToString()
    signedInstallerSha256 = $payload[$setup]
    checks = $checks
}
$json = $result | ConvertTo-Json -Depth 4
[IO.File]::WriteAllText($report, $json, [Text.UTF8Encoding]::new($false))
Write-Output "Reviewed $release. Return the signed directory to the trusted export: $signed"
