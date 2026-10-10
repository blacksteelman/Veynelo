$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$source = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$output = (Resolve-Path (Join-Path $source '../../outputs')).Path
$version = (Get-Content -LiteralPath (Join-Path $source 'VERSION') -Raw).Trim()
$shortVersion = ($version.Split('.')[0..1] -join '.')
$artifacts = @("Voxora-Setup-$version-x64.exe", "Voxora-Portable-$version-x64.exe", "Voxora-Windows-v$shortVersion.zip", "Voxora-Linux-v$shortVersion.zip")
foreach ($name in $artifacts) { if (Test-Path -LiteralPath (Join-Path $output $name)) { throw "Artifact exists: $name" } }
foreach ($platform in @('Windows', 'Linux')) {
    $folder = "Voxora-$platform-v$shortVersion"
    $stage = (Resolve-Path (Join-Path $output $folder)).Path
    if (-not $stage.StartsWith($output + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Stage outside outputs' }
    $archive = Join-Path $output "$folder.zip"
    [IO.Compression.ZipFile]::CreateFromDirectory($stage, $archive, [IO.Compression.CompressionLevel]::Optimal, $true)
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    try {
        $count = 0
        $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        foreach ($entry in $zip.Entries) {
            if (-not $entry.Name) { continue }
            $name = $entry.FullName.Replace('\','/')
            if (-not $name.StartsWith($folder + '/')) { throw "Invalid archive root: $name" }
            $relative = $name.Substring($folder.Length + 1)
            $original = [IO.Path]::GetFullPath((Join-Path $stage $relative))
            if (-not $original.StartsWith($stage + '\', [StringComparison]::OrdinalIgnoreCase)) { throw "Invalid archive path: $name" }
            if (-not $seen.Add($original)) { throw "Duplicate archive entry: $name" }
            $stream = $entry.Open()
            $sha = [Security.Cryptography.SHA256]::Create()
            try { $entryHash = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') }
            finally { $stream.Dispose(); $sha.Dispose() }
            if ($entryHash -ne (Get-FileHash -LiteralPath $original -Algorithm SHA256).Hash) { throw "Content mismatch: $name" }
            $count++
        }
        $expected = @(Get-ChildItem -LiteralPath $stage -File -Recurse).Count
        if ($count -ne $expected) { throw "Missing entries: $count / $expected" }
        Write-Output "PASS: $folder.zip, $count files match staging by SHA-256"
    } finally { $zip.Dispose() }
}
foreach ($name in $artifacts[0..1]) { Copy-Item -LiteralPath (Join-Path $source "desktop-dist/$name") -Destination (Join-Path $output $name) }
foreach ($name in $artifacts) {
    $file = Join-Path $output $name
    $digest = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Output "$digest  $name"
    Write-Output "Bytes: $((Get-Item -LiteralPath $file).Length)"
}
