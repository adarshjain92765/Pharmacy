# PharmaTrust - Windows Quick Install Script
# Run this in PowerShell from the pharmatrust folder

Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "  PharmaTrust - Quick Install" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan

# Check Node.js
Write-Host "`nChecking prerequisites..." -ForegroundColor Yellow

try {
    $nodeVersion = node --version 2>&1
    Write-Host "  Node.js: $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "  Node.js NOT FOUND - Install from https://nodejs.org" -ForegroundColor Red
    exit 1
}

try {
    $npmVersion = npm --version 2>&1
    Write-Host "  npm: $npmVersion" -ForegroundColor Green
} catch {
    Write-Host "  npm NOT FOUND" -ForegroundColor Red
    exit 1
}

# Check Docker
try {
    $dockerVersion = docker --version 2>&1
    Write-Host "  Docker: $dockerVersion" -ForegroundColor Green
} catch {
    Write-Host "  Docker NOT FOUND - Install from https://docker.com" -ForegroundColor Yellow
    Write-Host "  (Docker needed for MongoDB and Fabric network)" -ForegroundColor Yellow
}

# Install backend dependencies
Write-Host "`nInstalling backend dependencies..." -ForegroundColor Yellow
Set-Location backend
npm install
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Backend dependencies installed" -ForegroundColor Green
} else {
    Write-Host "  Backend install failed" -ForegroundColor Red
    exit 1
}
Set-Location ..

# Install frontend dependencies
Write-Host "`nInstalling frontend dependencies..." -ForegroundColor Yellow
Set-Location frontend
npm install
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Frontend dependencies installed" -ForegroundColor Green
} else {
    Write-Host "  Frontend install failed" -ForegroundColor Red
    exit 1
}
Set-Location ..

# Install chaincode dependencies
Write-Host "`nInstalling chaincode dependencies..." -ForegroundColor Yellow
Set-Location chaincode/pharma-contract
npm install
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Chaincode dependencies installed" -ForegroundColor Green
} else {
    Write-Host "  Chaincode install failed" -ForegroundColor Red
}
Set-Location ../..

# Start MongoDB with Docker
Write-Host "`nStarting MongoDB..." -ForegroundColor Yellow
$mongoRunning = docker ps --filter "name=mongo" --format "{{.Names}}" 2>&1
if ($mongoRunning -like "*mongo*") {
    Write-Host "  MongoDB already running" -ForegroundColor Green
} else {
    docker run -d -p 27017:27017 --name pharma-mongo --restart always mongo:latest
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  MongoDB started on port 27017" -ForegroundColor Green
    } else {
        Write-Host "  Could not start MongoDB (is Docker running?)" -ForegroundColor Yellow
    }
}

Write-Host "`n=====================================" -ForegroundColor Cyan
Write-Host "  Installation Complete!" -ForegroundColor Green
Write-Host "=====================================" -ForegroundColor Cyan

Write-Host "`nNext steps:" -ForegroundColor Yellow
Write-Host "  1. Open Terminal 1: cd backend && npm run dev" -ForegroundColor White
Write-Host "  2. Open Terminal 2: cd frontend && npm run dev" -ForegroundColor White
Write-Host "  3. Open browser:    http://localhost:3000" -ForegroundColor White
Write-Host "`nNote: Running in DEMO mode (no blockchain needed)" -ForegroundColor Cyan
Write-Host "  To enable Fabric: set FABRIC_ENABLED=true in backend/.env" -ForegroundColor Gray
Write-Host ""
