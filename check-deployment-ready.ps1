# Deployment Readiness Check
Write-Host "==================================" -ForegroundColor Cyan
Write-Host "  Deployment Readiness Check" -ForegroundColor Cyan
Write-Host "==================================" -ForegroundColor Cyan
Write-Host ""

$allGood = $true

# Check Git
Write-Host "Checking Git..." -ForegroundColor Cyan
if (Get-Command git -ErrorAction SilentlyContinue) {
    Write-Host "OK Git is installed" -ForegroundColor Green
} else {
    Write-Host "FAIL Git is not installed" -ForegroundColor Red
    Write-Host "  Install from: https://git-scm.com/download/win" -ForegroundColor Yellow
    $allGood = $false
}

# Check Node.js
Write-Host "Checking Node.js..." -ForegroundColor Cyan
if (Get-Command node -ErrorAction SilentlyContinue) {
    $nodeVersion = node --version
    Write-Host "OK Node.js is installed ($nodeVersion)" -ForegroundColor Green
} else {
    Write-Host "FAIL Node.js is not installed" -ForegroundColor Red
    Write-Host "  Install from: https://nodejs.org/" -ForegroundColor Yellow
    $allGood = $false
}

# Check Go
Write-Host "Checking Go..." -ForegroundColor Cyan
if (Get-Command go -ErrorAction SilentlyContinue) {
    $goVersion = go version
    Write-Host "OK Go is installed ($goVersion)" -ForegroundColor Green
} else {
    Write-Host "FAIL Go is not installed" -ForegroundColor Red
    Write-Host "  Install from: https://go.dev/dl/" -ForegroundColor Yellow
    $allGood = $false
}

# Check deployment files
Write-Host ""
Write-Host "Checking deployment files..." -ForegroundColor Cyan

$files = @(
    "vercel.json",
    "render.yaml",
    "frontend/vercel.json",
    "frontend/.env.production",
    "DEPLOYMENT.md"
)

foreach ($file in $files) {
    if (Test-Path $file) {
        Write-Host "OK $file exists" -ForegroundColor Green
    } else {
        Write-Host "FAIL $file is missing" -ForegroundColor Red
        $allGood = $false
    }
}

# Check backend structure
Write-Host ""
Write-Host "Checking backend structure..." -ForegroundColor Cyan
if (Test-Path "backend/main.go") {
    Write-Host "OK Backend main.go exists" -ForegroundColor Green
} else {
    Write-Host "FAIL Backend main.go is missing" -ForegroundColor Red
    $allGood = $false
}

if (Test-Path "backend/go.mod") {
    Write-Host "OK Backend go.mod exists" -ForegroundColor Green
} else {
    Write-Host "FAIL Backend go.mod is missing" -ForegroundColor Red
    $allGood = $false
}

# Check frontend structure
Write-Host ""
Write-Host "Checking frontend structure..." -ForegroundColor Cyan
if (Test-Path "frontend/package.json") {
    Write-Host "OK Frontend package.json exists" -ForegroundColor Green
} else {
    Write-Host "FAIL Frontend package.json is missing" -ForegroundColor Red
    $allGood = $false
}

if (Test-Path "frontend/next.config.ts") {
    Write-Host "OK Frontend next.config.ts exists" -ForegroundColor Green
} else {
    Write-Host "FAIL Frontend next.config.ts is missing" -ForegroundColor Red
    $allGood = $false
}

# Final verdict
Write-Host ""
Write-Host "==================================" -ForegroundColor Cyan
if ($allGood) {
    Write-Host "ALL CHECKS PASSED!" -ForegroundColor Green
    Write-Host ""
    Write-Host "You are ready to deploy! Run:" -ForegroundColor White
    Write-Host "  .\deploy.ps1" -ForegroundColor Cyan
} else {
    Write-Host "SOME CHECKS FAILED" -ForegroundColor Red
    Write-Host ""
    Write-Host "Please fix the issues above before deploying." -ForegroundColor Yellow
}
Write-Host "==================================" -ForegroundColor Cyan
Write-Host ""
