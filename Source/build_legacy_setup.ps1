param(
    [Parameter(Mandatory)] [string] $Client,
    [Parameter(Mandatory)] [string] $Loader,
    [Parameter(Mandatory)] [string] $Audio,
    [Parameter(Mandatory)] [string] $Address,
    [Parameter(Mandatory)] [string] $Output,
    [string] $UpdatePublicKey,
    [switch] $EmbedPayload
)

$ErrorActionPreference = 'Stop'
$outputPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
$source = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'LegacySetup.cs') -Raw -Encoding UTF8
# Both packaging/ in the workspace and Source/ in the Linux bundle are
# siblings of public/. Keep the installer icon identical to the client.
$icon = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../public/icon.ico')).Path
$version = (Get-Item -LiteralPath $Client).VersionInfo.ProductVersion
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'The client has no valid release version.' }
$source = $source.Replace('__CLIENT_SHA256__', (Get-FileHash -LiteralPath $Client).Hash)
$source = $source.Replace('__LOADER_SHA256__', (Get-FileHash -LiteralPath $Loader).Hash)
$source = $source.Replace('__AUDIO_SHA256__', (Get-FileHash -LiteralPath $Audio).Hash)
$source = $source.Replace('__ADDRESS_SHA256__', (Get-FileHash -LiteralPath $Address).Hash)
if ($EmbedPayload) {
    # Embedded upgrades retain the already installed trust anchor.
    $source = $source.Replace('__PUBLIC_KEY_SHA256__', 'not-embedded')
} else {
    if (-not $UpdatePublicKey) { throw 'Supply the existing channel public key file.' }
    $keyText = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $UpdatePublicKey).Path).Trim()
    if ($keyText -cnotmatch '^[0-9a-f]{64}$') { throw 'Invalid public key file.' }
    $source = $source.Replace('__PUBLIC_KEY_SHA256__', (Get-FileHash -LiteralPath $UpdatePublicKey -Algorithm SHA256).Hash)
}
$source = $source.Replace('__RELEASE_VERSION__', $version)
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$generated = "$outputPath.cs"
[IO.File]::WriteAllText($generated, $source, [Text.UTF8Encoding]::new($true))
try {
    $resources = @()
    if ($EmbedPayload) {
        $resources = @(
            "/resource:$((Resolve-Path -LiteralPath $Client).Path),VEYNELO.exe",
            "/resource:$((Resolve-Path -LiteralPath $Loader).Path),WebView2Loader.dll",
            "/resource:$((Resolve-Path -LiteralPath $Audio).Path),Voxora.ProcessAudio.exe",
            "/resource:$((Resolve-Path -LiteralPath $Address).Path),veynelo-address.exe"
        )
    }
    & $compiler /nologo /target:winexe /platform:x64 /optimize+ "/win32icon:$icon" "/out:$outputPath" /reference:System.Windows.Forms.dll /reference:Microsoft.CSharp.dll @resources $generated
    if ($LASTEXITCODE -ne 0) { throw "Installer compiler returned $LASTEXITCODE." }
} finally {
    Remove-Item -LiteralPath $generated
}
