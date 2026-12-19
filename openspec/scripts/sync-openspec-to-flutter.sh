#!/usr/bin/env bash
# sync-openspec-to-flutter.sh
# Sincroniza do repositório web upstream (Repo A) para o repositório Flutter (Repo B):
#   1. ./openspec/ (specs, contratos, changes, VISUAL_BLUEPRINT, referências Dart e assets TradingView)
#   2. ./AGENTS.md, ./.agents/rules/* e ./.agents/workflows/* (configuração do Google Antigravity)
#   3. ./assets/charts/* (TradingView Lightweight Charts v5 local bundle + tv_chart.html)
#   4. ./openspec/_web_ref/src/ (espelho somente-leitura de src/views, src/components, src/utils e index.css
#      para que o Antigravity inspecione o layout exato do protótipo antes de portar cada tela!)
#
# Uso (dentro da raiz do repositório Flutter - Repo B):
#   ./openspec/scripts/sync-openspec-to-flutter.sh <REPO_A_URL_OU_CAMINHO_LOCAL> [BRANCH]

set -euo pipefail

SOURCE="${1:-${OPENSPEC_UPSTREAM_REPO:-}}"
BRANCH="${2:-${OPENSPEC_UPSTREAM_BRANCH:-main}}"

if [[ -z "$SOURCE" ]]; then
  echo "Erro: informe a URL Git ou caminho local do repositório web (Repo A)."
  echo "Uso: $0 <REPO_A_URL_OU_CAMINHO_LOCAL> [BRANCH]"
  echo "Dica: voce pode exportar OPENSPEC_UPSTREAM_REPO para omitir o argumento."
  exit 1
fi

TMP_DIR=""
cleanup() {
  if [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT

REPO_ROOT=""

if [[ -d "$SOURCE/openspec" ]]; then
  echo "[OpenSpec Sync] Usando diretorio local: $SOURCE"
  REPO_ROOT="$SOURCE"
else
  echo "[OpenSpec Sync] Clonando openspec/ e referencia visual web de $SOURCE (branch: $BRANCH)..."
  TMP_DIR="$(mktemp -d)"
  git clone --depth 1 --filter=blob:none --sparse --branch "$BRANCH" "$SOURCE" "$TMP_DIR" >/dev/null
  git -C "$TMP_DIR" sparse-checkout set openspec src >/dev/null
  REPO_ROOT="$TMP_DIR"
fi

SOURCE_OPENSPEC="$REPO_ROOT/openspec"
if [[ ! -d "$SOURCE_OPENSPEC" ]]; then
  echo "Erro: pasta 'openspec/' nao encontrada na origem informada."
  exit 1
fi

echo "[OpenSpec Sync] Atualizando ./openspec/ (preservando overrides locais do Flutter)..."
mkdir -p ./openspec
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete \
    --exclude='_web_ref' \
    --exclude='flutter-overrides.md' \
    --exclude='flutter-divergence-report.md' \
    "$SOURCE_OPENSPEC/" ./openspec/
else
  find ./openspec -mindepth 1 -maxdepth 1 \
    ! -name '_web_ref' \
    ! -name 'flutter-overrides.md' \
    ! -name 'flutter-divergence-report.md' \
    -exec rm -rf {} +
  cp -R "$SOURCE_OPENSPEC/." ./openspec/
fi

# Garante arquivo de registro de customizações manuais do Flutter (nunca sobrescrito)
if [[ ! -f ./openspec/flutter-overrides.md ]]; then
  cat <<'EOF' > ./openspec/flutter-overrides.md
# Flutter Local Overrides (Protegido contra sobrescrita)

Registre aqui ajustes manuais feitos diretamente no projeto Flutter (Repo B) que devem ser preservados durante `/sync-openspec` e `/reconcile-flutter-changes`.

## Alterações Manuais Ativas
- (Exemplo) `lib/features/live_market/...`: ajustes locais de gesto/layout.
EOF
fi

# Espelho somente-leitura das telas React reais para paridade visual 1:1 no Antigravity
if [[ -d "$REPO_ROOT/src" ]]; then
  echo "[OpenSpec Sync] Atualizando espelho visual somente-leitura ./openspec/_web_ref/src/..."
  rm -rf ./openspec/_web_ref
  mkdir -p ./openspec/_web_ref/src
  for sub in views components utils services; do
    if [[ -d "$REPO_ROOT/src/$sub" ]]; then
      cp -R "$REPO_ROOT/src/$sub" "./openspec/_web_ref/src/$sub"
    fi
  done
  [[ -f "$REPO_ROOT/src/index.css" ]] && cp "$REPO_ROOT/src/index.css" ./openspec/_web_ref/src/index.css
  if [[ -f "$REPO_ROOT/src/data/syntheticData.ts" ]]; then
    mkdir -p ./openspec/_web_ref/src/data
    cp "$REPO_ROOT/src/data/syntheticData.ts" ./openspec/_web_ref/src/data/syntheticData.ts
  fi
fi

echo "[OpenSpec Sync] Atualizando AGENTS.md e .agents/ (preservando .agents/local/)..."
if [[ -f ./openspec/antigravity/AGENTS.md ]]; then
  cp ./openspec/antigravity/AGENTS.md ./AGENTS.md
fi

mkdir -p ./.agents/rules ./.agents/workflows ./.agents/local
if [[ -d ./openspec/antigravity/rules ]]; then
  rm -rf ./.agents/rules/*
  cp -R ./openspec/antigravity/rules/. ./.agents/rules/
fi
if [[ -d ./openspec/antigravity/workflows ]]; then
  rm -rf ./.agents/workflows/*
  cp -R ./openspec/antigravity/workflows/. ./.agents/workflows/
fi

# Copiar bundle local do TradingView Lightweight Charts v5 para assets/charts/ do Flutter
if [[ -d ./openspec/antigravity/assets/charts ]]; then
  echo "[OpenSpec Sync] Atualizando ./assets/charts/ (TradingView Lightweight Charts v5)..."
  mkdir -p ./assets/charts
  cp -R ./openspec/antigravity/assets/charts/. ./assets/charts/
fi

# Copiar favicon oficial da marca para assets/branding/ e web/favicon.svg
if [[ -d ./openspec/antigravity/assets/branding ]]; then
  echo "[OpenSpec Sync] Atualizando ./assets/branding/ (Favicon oficial)..."
  mkdir -p ./assets/branding
  cp -R ./openspec/antigravity/assets/branding/. ./assets/branding/
  if [[ -d ./web && -f ./openspec/antigravity/assets/branding/favicon.svg ]]; then
    cp ./openspec/antigravity/assets/branding/favicon.svg ./web/favicon.svg
  fi
fi

chmod +x ./openspec/scripts/sync-openspec-to-flutter.sh 2>/dev/null || true
chmod +x ./openspec/scripts/export-flutter-snapshot.sh 2>/dev/null || true

echo ""
echo "[OpenSpec Sync] Sincronizacao segura concluida!"
echo "  - Specs, contratos e blueprints: ./openspec/"
echo "  - Arquivos locais PRESERVADOS: ./lib/, ./.agents/local/, ./openspec/flutter-overrides.md"
echo "  - Espelho visual React (somente-leitura): ./openspec/_web_ref/src/"
echo "  - TradingView Lightweight Charts v5 local: ./assets/charts/"
echo "  - Constituicao, regras e workflows Antigravity: ./AGENTS.md e ./.agents/"
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo ""
  echo "Resumo de alteracoes detectadas (git status):"
  git status --short openspec/ AGENTS.md .agents/ assets/charts/ || true
  echo ""
  echo "Proximos passos recomendados no Google Antigravity:"
  echo "  1) Se voce alterou telas manualmente no Flutter: /reconcile-flutter-changes"
  echo "  2) Para enviar um resumo das suas mudancas Flutter ao Repo A: ./openspec/scripts/export-flutter-snapshot.sh"
  echo "  3) Para analisar novas mudancas de spec: /sync-openspec"
fi
