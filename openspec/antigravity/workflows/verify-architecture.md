---
title: Verify Clean Architecture & Contracts
description: Audita fronteiras da Clean Architecture, uso correto do Firestore nomeado, ausência de chaves de API no cliente, aderência aos design tokens, flutter analyze e flutter test.
---

# Workflow `/verify-architecture`

Execute este workflow antes de abrir PRs ou finalizar qualquer onda/mudança no repositório Flutter.

## Passos de Auditoria Automatizada

1. **Auditar isolamento da camada `domain/`:**
   - Procure imports proibidos dentro de `lib/features/*/domain/`:
     - `package:flutter/`
     - `package:cloud_firestore/`
     - `package:firebase_auth/`
     - `package:dio/`
     - `package:shared_preferences/`
     - `/data/` ou `/presentation/`
   - Qualquer ocorrência encontrada é bloqueante e deve ser refatorada imediatamente.

2. **Auditar isolamento entre `presentation/` e `data/`:**
   - Verifique que arquivos em `lib/features/*/presentation/` não importam diretamente `data/datasources/` ou `data/models/` (exceto via DI em `core/di/`).

3. **Auditar segurança e Firestore nomeado:**
   - Confirme que `FirebaseFirestore.instance` (sem `instanceFor` + `databaseId`) NÃO é usado em nenhum lugar de `lib/`.
   - Confirme que `GEMINI_API_KEY`, `google_generative_ai` ou `AIza` (exceto `firebase_options.dart` gerado pelo FlutterFire) não existem no código cliente.

4. **Auditar paridade de UI & Tokens:**
   - Verifique ausência de cores hexadecimais hardcoded (`Color(0xFF...)`) fora de `lib/core/theme/`.
   - Verifique que valores monetários em novas telas usam `PrivacyMaskText` e fonte tabular (`IBM Plex Mono` + `tabularFigures()`).

5. **Executar gates oficiais Flutter:**
   - Rode `flutter analyze` (exigir 0 issues).
   - Rode `flutter test` (exigir 100% de aprovação).
   - Em entregas de onda, rode `flutter build web --release`.

6. **Gerar resumo de auditoria:**
   - Reporte o status de cada item (`PASS` / `FAIL`) e corrija qualquer falha antes de encerrar.
