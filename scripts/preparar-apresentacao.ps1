# Prepara o DataPlate local para a apresentacao: sobe o Docker, a API e o banco e traz os dados para hoje.
#   powershell -ExecutionPolicy Bypass -File scripts\preparar-apresentacao.ps1
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Abrindo o Docker Desktop..."
    Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep -Seconds 3
        docker info *> $null
        if ($LASTEXITCODE -eq 0) { break }
    }
}

Write-Host "Subindo banco e API..."
docker compose -f backend-python\docker-compose.yml up -d
for ($i = 0; $i -lt 30; $i++) {
    docker exec backend-python-db-1 pg_isready -U postgres -d dataplate *> $null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 2
}

Write-Host "Trazendo os dados para hoje..."
Get-Content -Raw "$PSScriptRoot\preparar-apresentacao.sql" | docker exec -i backend-python-db-1 psql -U postgres -d dataplate -q -At
Write-Host "Pronto."
