# One-time setup for Windows/PowerShell: creates .env files with a generated JWT secret.
# Safe to re-run -- it will not overwrite existing .env files.

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path

$BackendEnv = Join-Path $RootDir "backend\.env"
$BackendEnvExample = Join-Path $RootDir "backend\.env.example"

if (-not (Test-Path $BackendEnv)) {
    Copy-Item $BackendEnvExample $BackendEnv

    # Generate a random 64-char hex secret without relying on python or openssl
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $JwtSecret = -join ($bytes | ForEach-Object { $_.ToString("x2") })

    (Get-Content $BackendEnv) `
        -replace 'JWT_SECRET_KEY=.*', "JWT_SECRET_KEY=$JwtSecret" `
        -replace 'STORAGE_BACKEND=s3', 'STORAGE_BACKEND=local' `
        | Set-Content $BackendEnv

    Write-Host "Created backend\.env with a generated JWT_SECRET_KEY."
} else {
    Write-Host "backend\.env already exists, leaving it alone."
}

$FrontendEnv = Join-Path $RootDir "frontend\.env"
$FrontendEnvExample = Join-Path $RootDir "frontend\.env.example"

if (-not (Test-Path $FrontendEnv)) {
    Copy-Item $FrontendEnvExample $FrontendEnv
    Write-Host "Created frontend\.env."
} else {
    Write-Host "frontend\.env already exists, leaving it alone."
}

Write-Host ""
Write-Host "Setup complete. Next:"
Write-Host "  docker compose up --build"
Write-Host ""
Write-Host "Then open:"
Write-Host "  Frontend:  http://localhost:5173"
Write-Host "  API docs:  http://localhost:8000/api/docs"
