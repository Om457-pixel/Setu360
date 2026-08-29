# Setu360 Deployment Script
# This script helps you deploy to Vercel and prepare for Render

Write-Host "==================================" -ForegroundColor Cyan
Write-Host "  Setu360 Deployment Helper" -ForegroundColor Cyan
Write-Host "==================================" -ForegroundColor Cyan
Write-Host ""

# Check if git is initialized
if (-not (Test-Path ".git")) {
    Write-Host "Git repository not initialized. Initializing..." -ForegroundColor Yellow
    git init
    Write-Host "✓ Git initialized" -ForegroundColor Green
} else {
    Write-Host "✓ Git repository exists" -ForegroundColor Green
}

# Check current git status
Write-Host ""
Write-Host "Checking git status..." -ForegroundColor Cyan
git status --short

Write-Host ""
$continue = Read-Host "Do you want to commit all changes? (y/n)"

if ($continue -eq "y" -or $continue -eq "Y") {
    Write-Host ""
    $commitMsg = Read-Host "Enter commit message (or press Enter for default)"
    
    if ([string]::IsNullOrWhiteSpace($commitMsg)) {
        $commitMsg = "Deploy: Vercel and Render configuration ready"
    }
    
    Write-Host ""
    Write-Host "Adding files..." -ForegroundColor Cyan
    git add .
    
    Write-Host "Committing..." -ForegroundColor Cyan
    git commit -m $commitMsg
    
    Write-Host "✓ Changes committed" -ForegroundColor Green
}

Write-Host ""
Write-Host "==================================" -ForegroundColor Cyan
Write-Host "  Next Steps" -ForegroundColor Cyan
Write-Host "==================================" -ForegroundColor Cyan
Write-Host ""

# Check if remote exists
$remoteExists = git remote get-url origin 2>$null

if (-not $remoteExists) {
    Write-Host "1. Create a GitHub repository:" -ForegroundColor Yellow
    Write-Host "   https://github.com/new" -ForegroundColor White
    Write-Host ""
    Write-Host "2. Add remote and push:" -ForegroundColor Yellow
    Write-Host "   git remote add origin https://github.com/YOUR_USERNAME/setu360.git" -ForegroundColor White
    Write-Host "   git branch -M main" -ForegroundColor White
    Write-Host "   git push -u origin main" -ForegroundColor White
    Write-Host ""
} else {
    Write-Host "Remote origin exists. Push your changes:" -ForegroundColor Yellow
    Write-Host ""
    $push = Read-Host "Push to GitHub now? (y/n)"
    
    if ($push -eq "y" -or $push -eq "Y") {
        Write-Host ""
        Write-Host "Pushing to GitHub..." -ForegroundColor Cyan
        git push
        Write-Host "✓ Pushed to GitHub" -ForegroundColor Green
    } else {
        Write-Host "Remember to push: git push" -ForegroundColor Yellow
    }
    Write-Host ""
}

Write-Host "3. Deploy Backend to Render:" -ForegroundColor Yellow
Write-Host "   https://dashboard.render.com/select-repo" -ForegroundColor White
Write-Host "   - Connect your GitHub repo" -ForegroundColor Gray
Write-Host "   - Render will detect render.yaml automatically" -ForegroundColor Gray
Write-Host "   - Copy the backend URL after deployment" -ForegroundColor Gray
Write-Host ""

Write-Host "4. Deploy Frontend to Vercel:" -ForegroundColor Yellow
Write-Host "   https://vercel.com/new" -ForegroundColor White
Write-Host "   - Import your GitHub repository" -ForegroundColor Gray
Write-Host "   - Set Root Directory to: frontend" -ForegroundColor Gray
Write-Host "   - Add environment variable:" -ForegroundColor Gray
Write-Host "     NEXT_PUBLIC_API_BASE = https://YOUR_BACKEND_URL.onrender.com/api" -ForegroundColor Gray
Write-Host ""

Write-Host "5. Update frontend/.env.production with your actual backend URL" -ForegroundColor Yellow
Write-Host ""

Write-Host "==================================" -ForegroundColor Cyan
Write-Host "For detailed instructions, see DEPLOYMENT.md" -ForegroundColor Cyan
Write-Host "==================================" -ForegroundColor Cyan
Write-Host ""

# Open deployment guide
$openGuide = Read-Host "Open DEPLOYMENT.md now? (y/n)"
if ($openGuide -eq "y" -or $openGuide -eq "Y") {
    Start-Process "DEPLOYMENT.md"
}
