---
title: Apply OpenSpec Change Proposal
description: Implementa no Flutter uma mudança incremental (delta) criada em openspec/changes/<change-id>/ no protótipo web, garantindo paridade completa e testes.
---

# Workflow `/apply-openspec-change`

Use este workflow passando o identificador da mudança (ex.: `/apply-openspec-change add-crypto-staking`).

## Passos

1. **Carregar o pacote da mudança:**
   - Leia `openspec/changes/<change-id>/proposal.md`.
   - Leia `openspec/changes/<change-id>/tasks.md`.
   - Leia todos os deltas em `openspec/changes/<change-id>/specs/*/spec.md` (seções `## ADDED`, `## MODIFIED` e `## REMOVED Requirements`).
   - Verifique se `openspec/contracts/firestore-contract.json`, `openapi.yaml` ou `design-tokens.json` foram atualizados junto com a proposta.

2. **Validar pré-requisitos de contrato:**
   - Se a mudança introduz novos campos no Firestore, atualize o `Model` em `data/models/` mantendo fallback seguro para documentos antigos sem o novo campo.
   - Se a mudança introduz ou altera um endpoint HTTP, atualize o `RemoteDataSource` em `data/datasources/` seguindo o schema exato do `openapi.yaml`.

3. **Implementar respeitando Clean Architecture + BLoC:**
   - Atualize `domain/` (entidades, serviços de cálculo, casos de uso) sem dependências externas.
   - Atualize `data/` (DTOs, datasources, repositórios).
   - Atualize `presentation/` (Bloc/Cubit + UI responsiva Mobile/Tablet/Desktop + suporte a `PrivacyCubit` e temas Obsidian Dark / Editorial Light).

4. **Cobrir todos os cenários do delta com testes:**
   - Crie ou atualize testes unitários de domínio, `bloc_test` e testes de serialização/widget correspondentes a cada `#### Scenario:` do delta.

5. **Verificar e concluir:**
   - Marque os itens concluídos no checklist Flutter da proposta (ou no PR).
   - Execute `flutter analyze` e `flutter test` (zero falhas).
   - Se o delta já tiver sido incorporado nas specs vivas do Repo A, mova a cópia local de `openspec/changes/<change-id>/` apenas quando o próximo `/sync-openspec` confirmar o arquivamento upstream.
