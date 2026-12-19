#!/usr/bin/env bash
# export-flutter-snapshot.sh
# Gera um relatório compacto das alterações feitas manualmente no repositório Flutter (Repo B)
# para reconciliação reversa com o OpenSpec mestre (Repo A / AI Studio).
#
# Uso (dentro da raiz do repositório Flutter - Repo B):
#   ./openspec/scripts/export-flutter-snapshot.sh [BASE_REF]

set -euo pipefail

BASE_REF="${1:-HEAD~10}"
OUT_FILE="./openspec/flutter-divergence-report.md"
mkdir -p ./openspec

TIMESTAMP="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

{
  echo "# Flutter Divergence & Manual Changes Snapshot"
  echo ""
  echo "- **Gerado em**: \`${TIMESTAMP}\`"
  if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    echo "- **Branch atual**: \`$(git rev-parse --abbrev-ref HEAD)\`"
    echo "- **Último commit**: \`$(git rev-parse --short HEAD)\` — $(git log -1 --pretty=%s)"
  fi
  echo ""
  echo "## 1. Registro de Overrides Locais (\`openspec/flutter-overrides.md\`)"
  echo ""
  if [[ -f ./openspec/flutter-overrides.md ]]; then
    cat ./openspec/flutter-overrides.md
  else
    echo "_Nenhum arquivo \`openspec/flutter-overrides.md\` encontrado._"
  fi
  echo ""
  echo "## 2. Arquivos de Código Flutter (\`lib/\`)"
  echo ""
  if [[ -d ./lib ]]; then
    echo '```text'
    find ./lib -type f -name '*.dart' | sort
    echo '```'
  else
    echo "_Diretório \`lib/\` não encontrado._"
  fi
  echo ""
  echo "## 3. Commits Recentes em \`lib/\` e \`pubspec.yaml\`"
  echo ""
  if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    echo '```text'
    git log -n 20 --oneline -- lib/ pubspec.yaml 2>/dev/null || true
    echo '```'
    echo ""
    echo "## 4. Estatística de Diferenças Recentes (\`${BASE_REF}..HEAD\`)"
    echo ""
    echo '```text'
    git diff --stat "${BASE_REF}..HEAD" -- lib/ pubspec.yaml 2>/dev/null || git status --short lib/ pubspec.yaml || true
    echo '```'
    echo ""
    echo "## 5. Alterações Não Commitadas no Working Tree"
    echo ""
    echo '```text'
    git status --short lib/ pubspec.yaml .agents/local/ 2>/dev/null || true
    echo '```'
  fi
  echo ""
  echo "## 6. Dependências Atuais (\`pubspec.yaml\`)"
  echo ""
  if [[ -f ./pubspec.yaml ]]; then
    echo '```yaml'
    awk '/^dependencies:/,/^dev_dependencies:/' ./pubspec.yaml
    echo '```'
  fi
} > "$OUT_FILE"

echo "[OpenSpec Reverse Sync] Relatório gerado em: $OUT_FILE"
echo "Envie ou cole o conteúdo de $OUT_FILE no Repo A (AI Studio) para manter a spec mestre sincronizada com suas melhorias do Flutter."
