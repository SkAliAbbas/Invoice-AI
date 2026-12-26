$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

function Test-TcpPort {
    param([int]$Port)
    try {
        $listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop
        return [bool]$listener
    } catch {
        return $false
    }
}

function Start-ServiceWindow {
    param([string]$Title, [string]$Command)
    Start-Process powershell -ArgumentList '-NoExit', '-NoProfile', '-Command', "Set-Location '$root'; Write-Host '$Title'; $Command"
}

if (-not (Test-TcpPort 5001)) {
    Start-ServiceWindow 'InvoiceAI Backend (5001)' 'Set-Location "backend"; $env:PORT="5001"; npm run dev'
}

if (-not (Test-TcpPort 3001)) {
    Start-ServiceWindow 'InvoiceAI Frontend (3001)' 'Set-Location "frontend"; npx vite --host 0.0.0.0 --port 3001 --strictPort'
}

$ngrokRunning = $false
try {
    $tunnels = Invoke-RestMethod -Uri 'http://127.0.0.1:4040/api/tunnels' -TimeoutSec 2
    $ngrokRunning = $tunnels.tunnels.Count -gt 0
} catch {}

if (-not $ngrokRunning) {
    Start-ServiceWindow 'InvoiceAI ngrok (5001)' 'ngrok http 5001 --log=stdout'
}

Write-Host 'InvoiceAI services are starting.'
Write-Host 'Frontend: http://localhost:3001'
Write-Host 'Backend:  http://localhost:5001'
Write-Host 'ngrok:    http://127.0.0.1:4040'
