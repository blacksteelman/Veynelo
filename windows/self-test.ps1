$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try { $major=[int]((& node -p "process.versions.node.split('.')[0]").Trim()) } catch { Write-Host 'Node.js 22+ is required.' -ForegroundColor Yellow; exit 1 }
if ($major -lt 22) { Write-Host 'Node.js 22+ is required.' -ForegroundColor Yellow; exit 1 }
& node 'self-test.mjs'
exit $LASTEXITCODE
