#!/usr/bin/env bash
# sync-openspec-to-flutter.sh
# Sincroniza a pasta openspec/ (specs, contratos, changes, scripts) e os arquivos
# de configuração do Google Antigravity (AGENTS.md, .agents/rules, .agents/workflows)
# a partir do repositório web upstream (Repo A) para o repositório Flutter (Repo B).
#
# Uso (dentro da raiz do repositório Flutter - Repo B):
#   ./openspec/scripts/sync-openspec-to-flutter.sh <REPO_A_URL_OU_CAMINHO_LOCAL> [BRANCH]
#
# Exemplos:
#   ./openspec/scripts/sync-openspec-to-flutter.sh https://github.com/org/comprei-no-topo-web.git main
#   ./openspec/scripts/sync-openspec-to-flutter.sh ../comprei-no-topo-web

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

SOURCE_OPENSPEC=""

if [[ -d "$SOURCE/openspec" ]]; then
  echo "[OpenSpec Sync] Usando diretorio local: $SOURCE/openspec"
  SOURCE_OPENSPEC="$SOURCE/openspec"
else
  echo "[OpenSpec Sync] Clonando openspec/ de $SOURCE (branch: $BRANCH)..."
  TMP_DIR="$(mktemp -d)"
  git clone --depth 1 --filter=blob:none --sparse --branch "$BRANCH" "$SOURCE" "$TMP_DIR" >/dev/null
  git -C "$TMP_DIR" sparse-checkout set openspec >/dev/null
  SOURCE_OPENSPEC="$TMP_DIR/openspec"
fi

if [[ ! -d "$SOURCE_OPENSPEC" ]]; then
  echo "Erro: pasta 'openspec/' nao encontrada na origem informada."
  exit 1
fi

echo "[OpenSpec Sync] Atualizando ./openspec/..."
mkdir -p ./openspec
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete "$SOURCE_OPENSPEC/" ./openspec/
else
  rm -rf ./openspec
  cp -R "$SOURCE_OPENSPEC" ./openspec
fi

echo "[OpenSpec Sync] Atualizando AGENTS.md e .agents/ para o Google Antigravity..."
if [[ -f ./openspec/antigravity/AGENTS.md ]]; then
  cp ./openspec/antigravity/AGENTS.md ./AGENTS.md
fi

mkdir -p ./.agents/rules ./.agents/workflows
if [[ -d ./openspec/antigravity/rules ]]; then
  rm -rf ./.agents/rules/*
  cp -R ./openspec/antigravity/rules/. ./.agents/rules/
fi
if [[ -d ./openspec/antigravity/workflows ]]; then
  rm -rf ./.agents/workflows/*
  cp -R ./openspec/antigravity/workflows/. ./.agents/workflows/
fi

chmod +x ./openspec/scripts/sync-openspec-to-flutter.sh 2>/dev/null || true

echo ""
echo "[OpenSpec Sync] Sincronizacao concluida com sucesso!"
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo ""
  echo "Resumo de alteracoes detectadas (git status):"
  git status --short openspec/ AGENTS.md .agents/ || true
  echo ""
  echo "Proximo passo no Google Antigravity: execute /sync-openspec para analisar o impacto."
fi
