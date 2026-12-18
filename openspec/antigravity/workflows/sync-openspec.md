---
title: Sync OpenSpec from Web Prototype
description: Puxa a versão mais recente de openspec/ (specs, contratos e regras) do repositório web upstream (Repo A), analisa o diff e lista mudanças pendentes para o app Flutter.
---

# Workflow `/sync-openspec`

Use este workflow no repositório Flutter (Repo B) sempre que o protótipo web (Repo A) receber uma nova funcionalidade, ajuste de contrato ou alteração visual.

## Passos

1. **Executar script de sincronização:**
   - Rode `./scripts/sync-openspec-to-flutter.sh` (ou `./openspec/scripts/sync-openspec-to-flutter.sh <repo-a-url-ou-caminho>`).
   - Verifique se `AGENTS.md`, `.agents/rules/` e `.agents/workflows/` foram atualizados junto com `openspec/specs/` e `openspec/contracts/`.

2. **Inspecionar o que mudou:**
   - Execute `git status --short openspec/ AGENTS.md .agents/` e `git diff --stat openspec/`.
   - Separe as alterações detectadas em 3 categorias:
     1. **Contratos (`openspec/contracts/`)**: novos campos Firestore, rotas OpenAPI ou tokens de design.
     2. **Specs vivas (`openspec/specs/`)**: requisitos `### Requirement:` alterados.
     3. **Mudanças propostas (`openspec/changes/<change-id>/`)**: pastas ativas (exceto `_template/` e `archive/`).

3. **Gerar relatório de impacto no Flutter:**
   - Para cada contrato ou spec modificada, mapeie quais features em `lib/features/<feature>/` são afetadas (`domain`, `data`, `presentation`).
   - Se houver novos campos no `firestore-contract.json`, verifique compatibilidade retroativa com documentos existentes (`nullable` / defaults seguros).
   - Se houver novas rotas no `openapi.yaml`, verifique se o backend Cloud Run já foi publicado com a versão correspondente (`GET /api/health`).

4. **Propor próximos passos:**
   - Liste as mudanças em ordem de prioridade (Contratos -> Domínio -> UI) e pergunte ao desenvolvedor se deseja rodar `/apply-openspec-change <change-id>` para implementar a primeira mudança.
