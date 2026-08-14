# Starts both Setu360 processes in separate windows.
# Usage:  powershell -ExecutionPolicy Bypass -File .\start-dev.ps1

$root = $PSScriptRoot
$apiPort = 8787
$uiPort = 3000

Write-Host "Setu360: starting Go API on :$apiPort" -ForegroundColor Cyan
Start-Process powershell -ArgumentList @(
  "-NoExit", "-Command",
  "Set-Location '$root\backend'; `$env:PORT=$apiPort; go run ."
)

Start-Sleep -Seconds 4

if (-not (Test-Path "$root\frontend\node_modules")) {
  Write-Host "Setu360: installing frontend dependencies (first run only)" -ForegroundColor Yellow
  Push-Location "$root\frontend"
  & npm.cmd install --no-audit --no-fund
  Pop-Location
}

Write-Host "Setu360: starting Next.js UI on :$uiPort" -ForegroundColor Cyan
Start-Process powershell -ArgumentList @(
  "-NoExit", "-Command",
  "Set-Location '$root\frontend'; npm.cmd run dev"
)

Start-Sleep -Seconds 6
Write-Host "Setu360 is up: http://localhost:$uiPort  (API: http://localhost:$apiPort/api/health)" -ForegroundColor Green
