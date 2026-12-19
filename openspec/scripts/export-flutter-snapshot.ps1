<#
.SYNOPSIS
    Gera um relatorio compacto das alteracoes feitas manualmente no repositorio Flutter (Repo B)
    para reconciliacao reversa com o OpenSpec mestre (Repo A / AI Studio) no Windows PowerShell.

.EXAMPLE
    .\openspec\scripts\export-flutter-snapshot.ps1
.EXAMPLE
    .\openspec\scripts\export-flutter-snapshot.ps1 -BaseRef "HEAD~10"
#>

param(
    [Parameter(Mandatory = $false, Position = 0)]
    [string]$BaseRef = "HEAD~10"
)

$ErrorActionPreference = "Stop"

$OutFile = ".\openspec\flutter-divergence-report.md"
New-Item -ItemType Directory -Path ".\openspec" -Force | Out-Null

$Timestamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$Lines = New-Object System.Collections.Generic.List[string]

$Lines.Add("# Flutter Divergence & Manual Changes Snapshot")
$Lines.Add("")
$Lines.Add("- **Gerado em**: ``$Timestamp``")

$IsGit = $false
try {
    $inside = git rev-parse --is-inside-work-tree 2>$null
    if ($inside -eq "true") { $IsGit = $true }
} catch {}

if ($IsGit) {
    $branch = (git rev-parse --abbrev-ref HEAD 2>$null)
    $commitHash = (git rev-parse --short HEAD 2>$null)
    $commitMsg = (git log -1 --pretty=%s 2>$null)
    $Lines.Add("- **Branch atual**: ``$branch``")
    $Lines.Add("- **Ultimo commit**: ``$commitHash`` - $commitMsg")
}

$Lines.Add("")
$Lines.Add("## 1. Registro de Overrides Locais (``openspec/flutter-overrides.md``)")
$Lines.Add("")
if (Test-Path ".\openspec\flutter-overrides.md" -PathType Leaf) {
    $Lines.Add((Get-Content ".\openspec\flutter-overrides.md" -Raw))
} else {
    $Lines.Add("_Nenhum arquivo ``openspec/flutter-overrides.md`` encontrado._")
}

$Lines.Add("")
$Lines.Add("## 2. Arquivos de Codigo Flutter (``lib/``)")
$Lines.Add("")
if (Test-Path ".\lib" -PathType Container) {
    $Lines.Add('```text')
    Get-ChildItem -Path ".\lib" -Recurse -Filter "*.dart" -File |
        Sort-Object FullName |
        ForEach-Object {
            $rel = Resolve-Path -Relative $_.FullName
            $Lines.Add($rel.Replace('\', '/'))
        }
    $Lines.Add('```')
} else {
    $Lines.Add("_Diretorio ``lib/`` nao encontrado._")
}

if ($IsGit) {
    $Lines.Add("")
    $Lines.Add("## 3. Commits Recentes em ``lib/`` e ``pubspec.yaml``")
    $Lines.Add("")
    $Lines.Add('```text')
    $logOut = git log -n 20 --oneline -- lib/ pubspec.yaml 2>$null
    if ($logOut) { $logOut | ForEach-Object { $Lines.Add($_) } }
    $Lines.Add('```')

    $Lines.Add("")
    $Lines.Add("## 4. Estatistica de Diferencas Recentes (``$BaseRef..HEAD``)")
    $Lines.Add("")
    $Lines.Add('```text')
    $diffOut = git diff --stat "$BaseRef..HEAD" -- lib/ pubspec.yaml 2>$null
    if ($diffOut) {
        $diffOut | ForEach-Object { $Lines.Add($_) }
    } else {
        $statusFallback = git status --short lib/ pubspec.yaml 2>$null
        if ($statusFallback) { $statusFallback | ForEach-Object { $Lines.Add($_) } }
    }
    $Lines.Add('```')

    $Lines.Add("")
    $Lines.Add("## 5. Alteracoes Nao Commitadas no Working Tree")
    $Lines.Add("")
    $Lines.Add('```text')
    $wtOut = git status --short lib/ pubspec.yaml .agents/local/ 2>$null
    if ($wtOut) { $wtOut | ForEach-Object { $Lines.Add($_) } }
    $Lines.Add('```')
}

$Lines.Add("")
$Lines.Add("## 6. Dependencias Atuais (``pubspec.yaml``)")
$Lines.Add("")
if (Test-Path ".\pubspec.yaml" -PathType Leaf) {
    $Lines.Add('```yaml')
    $inDeps = $false
    foreach ($line in Get-Content ".\pubspec.yaml") {
        if ($line -match '^dependencies:') { $inDeps = $true }
        elseif ($line -match '^dev_dependencies:') { $inDeps = $false; break }
        if ($inDeps) { $Lines.Add($line) }
    }
    $Lines.Add('```')
}

$Lines | Set-Content -Path $OutFile -Encoding utf8
Write-Host "[OpenSpec Reverse Sync] Relatorio gerado em: $OutFile" -ForegroundColor Green
Write-Host "Envie ou cole o conteudo de $OutFile no Repo A (AI Studio) para manter a spec mestre sincronizada."
