---
title: Reconcile Manual Flutter Changes with OpenSpec
description: Executa reconciliação em 3 vias entre alterações feitas manualmente em lib/ (Flutter) e novas specs/contratos vindos do Repo A, preservando melhorias locais sem perder segurança ou contratos de API.
---

# Workflow `/reconcile-flutter-changes`

Use este workflow no repositório **Flutter (Repo B)** sempre que você tiver feito alterações manuais diretamente no Flutter fora do AI Studio e precisar absorver novas atualizações do OpenSpec (como OAuth 2.0, Login Gate ou novas rotas de API).

## Regra de Ouro (3-Way Merge Seguro)

Classifique **toda** divergência entre `lib/` atual e `openspec/` novo em uma das 3 categorias antes de editar qualquer arquivo:

1. **Categoria A — Melhorias Manuais de UX/UI no Flutter (PRESERVAR)**
   - Ajustes de gestos, animações, ergonomia mobile, layout nativo ou correções específicas de plataforma feitos manualmente em `lib/`.
   - **Ação**: Manter integralmente em `lib/` e documentar o motivo em `openspec/flutter-overrides.md`. Nunca reverter para o layout web sem aprovação explícita.

2. **Categoria B — Contratos Obrigatórios de Segurança, Auth e API (ADOTAR)**
   - Novas regras em `openspec/contracts/openapi.yaml`, `openspec/specs/auth-and-security/spec.md`, `firestore.rules` e referências `cnt_auth_client.dart`.
   - Exemplos: envio obrigatório de `Authorization: Bearer <Firebase ID Token>` em todas as chamadas `/api/*` e logos, bloqueio por Login Gate / `/api/auth/me` (`401`/`403`), renovação automática de token.
   - **Ação**: Aplicar na camada `core/network` e `features/auth` preservando a UI local da Categoria A.

3. **Categoria C — Conflitos Reais (PERGUNTAR ANTES DE EDITAR)**
   - Quando uma mudança manual em `lib/` altera a mesma tela ou fluxo modificado no Repo A de forma incompatível.
   - **Ação**: Listar arquivo, comportamento local atual vs. comportamento na spec nova, e pedir confirmação ao desenvolvedor antes de sobrescrever.

## Passos de Execução

1. **Ler overrides e regras protegidas:**
   - Leia `openspec/flutter-overrides.md` e todos os arquivos em `.agents/local/` (se existirem).
2. **Inspecionar o estado local do Git:**
   - Rode `git status --short lib/` e `git log -n 10 --oneline -- lib/` para identificar o que foi alterado manualmente no Flutter.
3. **Inspecionar o que mudou nos contratos recebidos:**
   - Leia `openspec/contracts/openapi.yaml`, `openspec/specs/auth-and-security/spec.md` e `openspec/antigravity/reference/cnt_auth_client.dart`.
4. **Produzir a matriz de reconciliação (Categoria A / B / C):**
   - Apresente uma tabela curta antes de editar qualquer arquivo em `lib/`.
5. **Aplicar Categoria B primeiro (Auth & Contratos):**
   - Garanta que todas as chamadas HTTP e de logo (`/api/market/logo/:ticker`) enviem `Authorization: Bearer`, que o Login Gate valide `/api/auth/me` e que `API_BASE_URL` aceite tanto Node.js quanto `.NET 10`.
6. **Gerar snapshot reverso para manter o Repo A atualizado:**
   - Execute `./openspec/scripts/export-flutter-snapshot.sh` para gerar `openspec/flutter-divergence-report.md` e informe ao desenvolvedor que esse resumo pode ser colado no Repo A (AI Studio) para atualizar a spec mestre.
