---
title: Implement Migration Wave
description: Executa uma onda completa da migração Flutter (Wave 0, 1, 2 ou 3) de forma vertical seguindo OpenSpec, Clean Architecture Feature-First, BLoC e responsividade Android/iOS/Web.
---

# Workflow `/implement-wave`

Use este workflow passando o número da onda (ex.: `/implement-wave 0`, `/implement-wave 1`, `/implement-wave 2`, `/implement-wave 3`).

## Mapa de Ondas (conforme `openspec/MIGRATION_PLAYBOOK.md`)

- **Wave 0 (Fundação Multiplataforma):** Setup `core/` (DI, `AppTheme` + `AppSemanticColors` de `design-tokens.json`, `PrivacyCubit`, `ThemeCubit`, `GoRouter` + `AppShell` responsivo Mobile/Tablet/Desktop, `Dio` client + `/api/health`, `FirebaseFirestore` com `databaseId` nomeado, `AuthBloc` Google Sign-In + modo visitante).
- **Wave 1 (Core Carteira em Produção):** `auth-and-sync`, `portfolio-overview`, `assets-and-custom-curves`, `dividends-and-ledger` + cotações live (`/api/market/quotes` e `/api/market/search`).
- **Wave 2 (Inteligência de Mercado & Risco):** `risk-and-cerrado`, `live-market-and-news-focus` (candles, notícias, Focus, alertas de preço), `explore-fire-and-tax` (Explorar, Simulador FIRE, Calculadora IR).
- **Wave 3 (IA & Importação/Exportação Inteligente):** `ai-and-smart-import-export` (Análise IA de ativo, Briefing de Mercado, Importador JSON/CSV/XLSX com prévia editável `Novo`/`Duplicado`/`Conflito` + fallback local, Exportador XLSX multi-abas / CSV / JSON).

## Passos de Execução Vertical (Obrigatório para cada feature da onda)

1. **Ler as fontes de verdade antes de codar:**
   - Leia `openspec/specs/<capability>/spec.md`.
   - Leia as seções correspondentes em `openspec/contracts/firestore-contract.json`, `openapi.yaml` e `design-tokens.json`.
   - Leia `openspec/antigravity/VISUAL_BLUEPRINT.md` e `openspec/antigravity/reference/cnt_design_system.dart` para garantir paridade visual 1:1 (sem Material 3 genérico).
   - Releia `.agents/rules/01-clean-architecture.md` a `05-testing-and-quality.md`.

2. **Camada `domain/` primeiro (Dart puro):**
   - Crie `entities/`, `repositories/` (interfaces), `services/` (fórmulas puras) e `usecases/`.
   - Escreva testes unitários em `test/features/<feature>/domain/` cobrindo todos os cálculos e cenários da spec.

3. **Camada `data/`:**
   - Crie `models/` com `fromFirestore`/`toFirestore` e/ou `fromJson`/`toJson` alinhados 1:1 aos contratos.
   - Crie `datasources/` (Firestore nomeado / Dio) e implementações de `repositories/` com mapeamento para `Result<T>` e `Failure`.
   - Escreva testes de serialização em `test/features/<feature>/data/`.

4. **Camada `presentation/` (BLoC + UI Responsiva):**
   - Crie `Bloc`/`Cubit`, eventos e estados imutáveis (`Equatable`).
   - Escreva testes `bloc_test` em `test/features/<feature>/presentation/bloc/`.
   - Construa páginas e widgets usando `AppSemanticColors`, `IBM Plex Mono` com `tabularFigures()`, `PrivacyMaskText` e layout adaptativo `<768`, `768–1199` e `>=1200`.
   - Conecte rotas no `GoRouter` e registre dependências no `get_it` (`dart run build_runner build --delete-conflicting-outputs` se usar `injectable`/`freezed`).

5. **Validação da Onda (Gate Obrigatório):**
   - Execute `/verify-architecture`.
   - Rode `flutter analyze`, `flutter test` e `flutter build web --release`.
   - Revise cada `#### Scenario:` das specs da onda e reporte o status final.
