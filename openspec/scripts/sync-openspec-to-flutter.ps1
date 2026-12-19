<#
.SYNOPSIS
    Sincroniza OpenSpec, contratos, referencias Dart e configuracao do Antigravity
    do repositorio Web (Repo A) para o repositorio Flutter (Repo B) no Windows PowerShell,
    preservando integralmente lib/, .agents/local/ e openspec/flutter-overrides.md.

.EXAMPLE
    .\openspec\scripts\sync-openspec-to-flutter.ps1 -Source "C:\caminho\do\repo-web"
.EXAMPLE
    .\openspec\scripts\sync-openspec-to-flutter.ps1 -Source "https://github.com/usuario/repo-web.git" -Branch "main"
#>

param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Source,

    [Parameter(Mandatory = $false, Position = 1)]
    [string]$Branch = "main"
)

$ErrorActionPreference = "Stop"

$TmpDir = $null
try {
    $RepoRoot = $null

    if (Test-Path (Join-Path $Source "openspec") -PathType Container) {
        Write-Host "[OpenSpec Sync] Usando diretorio local: $Source" -ForegroundColor Cyan
        $RepoRoot = (Resolve-Path $Source).Path
    }
    else {
        Write-Host "[OpenSpec Sync] Clonando openspec/ e referencia web de $Source (branch: $Branch)..." -ForegroundColor Cyan
        $TmpDir = Join-Path $env:TEMP ("openspec-sync-" + [Guid]::NewGuid().ToString("N"))
        git clone --depth 1 --filter=blob:none --sparse --branch $Branch $Source $TmpDir | Out-Null
        git -C $TmpDir sparse-checkout set openspec src | Out-Null
        $RepoRoot = $TmpDir
    }

    $SourceOpenSpec = Join-Path $RepoRoot "openspec"
    if (-not (Test-Path $SourceOpenSpec -PathType Container)) {
        throw "Pasta 'openspec/' nao encontrada na origem informada: $Source"
    }

    Write-Host "[OpenSpec Sync] Atualizando .\openspec\ (preservando overrides locais do Flutter)..." -ForegroundColor Cyan
    if (-not (Test-Path ".\openspec")) {
        New-Item -ItemType Directory -Path ".\openspec" -Force | Out-Null
    }

    $ProtectedItems = @("_web_ref", "flutter-overrides.md", "flutter-divergence-report.md")
    Get-ChildItem -Path ".\openspec" -Force | ForEach-Object {
        if ($ProtectedItems -notcontains $_.Name) {
            Remove-Item -Path $_.FullName -Recurse -Force
        }
    }

    Get-ChildItem -Path $SourceOpenSpec -Force | ForEach-Object {
        if ($ProtectedItems -notcontains $_.Name) {
            Copy-Item -Path $_.FullName -Destination ".\openspec" -Recurse -Force
        }
    }

    if (-not (Test-Path ".\openspec\flutter-overrides.md")) {
        @"
# Flutter Local Overrides (Protegido contra sobrescrita)

Registre aqui ajustes manuais feitos diretamente no projeto Flutter (Repo B) que devem ser preservados durante /sync-openspec e /reconcile-flutter-changes.

## Alteracoes Manuais Ativas
- (Exemplo) ``lib/features/live_market/...``: ajustes locais de gesto/layout.
"@ | Set-Content -Path ".\openspec\flutter-overrides.md" -Encoding utf8
    }

    $SourceSrc = Join-Path $RepoRoot "src"
    if (Test-Path $SourceSrc -PathType Container) {
        Write-Host "[OpenSpec Sync] Atualizando espelho visual somente-leitura .\openspec\_web_ref\src\..." -ForegroundColor Cyan
        if (Test-Path ".\openspec\_web_ref") {
            Remove-Item -Path ".\openspec\_web_ref" -Recurse -Force
        }
        New-Item -ItemType Directory -Path ".\openspec\_web_ref\src" -Force | Out-Null

        foreach ($sub in @("views", "components", "utils", "services")) {
            $subPath = Join-Path $SourceSrc $sub
            if (Test-Path $subPath -PathType Container) {
                Copy-Item -Path $subPath -Destination (Join-Path ".\openspec\_web_ref\src" $sub) -Recurse -Force
            }
        }

        $indexCss = Join-Path $SourceSrc "index.css"
        if (Test-Path $indexCss -PathType Leaf) {
            Copy-Item -Path $indexCss -Destination ".\openspec\_web_ref\src\index.css" -Force
        }

        $synthData = Join-Path $SourceSrc "data\syntheticData.ts"
        if (Test-Path $synthData -PathType Leaf) {
            New-Item -ItemType Directory -Path ".\openspec\_web_ref\src\data" -Force | Out-Null
            Copy-Item -Path $synthData -Destination ".\openspec\_web_ref\src\data\syntheticData.ts" -Force
        }
    }

    Write-Host "[OpenSpec Sync] Atualizando AGENTS.md e .agents\ (preservando .agents\local\)..." -ForegroundColor Cyan
    if (Test-Path ".\openspec\antigravity\AGENTS.md" -PathType Leaf) {
        Copy-Item -Path ".\openspec\antigravity\AGENTS.md" -Destination ".\AGENTS.md" -Force
    }

    New-Item -ItemType Directory -Path ".\.agents\rules", ".\.agents\workflows", ".\.agents\local" -Force | Out-Null
    if (Test-Path ".\openspec\antigravity\rules" -PathType Container) {
        Get-ChildItem -Path ".\.agents\rules" -Force | Remove-Item -Recurse -Force
        Copy-Item -Path ".\openspec\antigravity\rules\*" -Destination ".\.agents\rules" -Recurse -Force
    }
    if (Test-Path ".\openspec\antigravity\workflows" -PathType Container) {
        Get-ChildItem -Path ".\.agents\workflows" -Force | Remove-Item -Recurse -Force
        Copy-Item -Path ".\openspec\antigravity\workflows\*" -Destination ".\.agents\workflows" -Recurse -Force
    }

    if (Test-Path ".\openspec\antigravity\assets\charts" -PathType Container) {
        Write-Host "[OpenSpec Sync] Atualizando .\assets\charts\ (TradingView Lightweight Charts v5)..." -ForegroundColor Cyan
        New-Item -ItemType Directory -Path ".\assets\charts" -Force | Out-Null
        Copy-Item -Path ".\openspec\antigravity\assets\charts\*" -Destination ".\assets\charts" -Recurse -Force
    }

    if (Test-Path ".\openspec\antigravity\assets\branding" -PathType Container) {
        Write-Host "[OpenSpec Sync] Atualizando .\assets\branding\ (Favicon oficial)..." -ForegroundColor Cyan
        New-Item -ItemType Directory -Path ".\assets\branding" -Force | Out-Null
        Copy-Item -Path ".\openspec\antigravity\assets\branding\*" -Destination ".\assets\branding" -Recurse -Force
        if ((Test-Path ".\web" -PathType Container) -and (Test-Path ".\openspec\antigravity\assets\branding\favicon.svg" -PathType Leaf)) {
            Copy-Item -Path ".\openspec\antigravity\assets\branding\favicon.svg" -Destination ".\web\favicon.svg" -Force
        }
    }

    Write-Host ""
    Write-Host "[OpenSpec Sync] Sincronizacao segura concluida no Windows!" -ForegroundColor Green
    Write-Host "  - Specs, contratos e blueprints: .\openspec\"
    Write-Host "  - Arquivos locais PRESERVADOS: .\lib\, .\.agents\local\, .\openspec\flutter-overrides.md"
    Write-Host "  - Espelho visual React (somente-leitura): .\openspec\_web_ref\src\"
    Write-Host "  - Proximo passo no Antigravity: /reconcile-flutter-changes"
}
finally {
    if ($TmpDir -and (Test-Path $TmpDir)) {
        Remove-Item -Path $TmpDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
