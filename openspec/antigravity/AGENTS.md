# AGENTS.md — Comprei no Topo (Flutter Multiplatform)

> **Constituição de Engenharia para o Google Antigravity.**
> Este arquivo define a arquitetura, os contratos imutáveis e o protocolo OpenSpec do aplicativo **Comprei no Topo** em Flutter (Android, iOS e Web Responsivo desde a Onda 1).

---

## 1. Missão & Origem da Verdade (Spec-Driven Development)

Este repositório Flutter (Repo B) é alimentado continuamente pelo protótipo web vivo no Google AI Studio (Repo A) através da pasta `openspec/`.

**Regra de Ouro:** Nunca implemente ou altere regras de negócio, schemas Firestore, rotas HTTP ou tokens visuais por adivinhação. A fonte de verdade é, em ordem de precedência:
1. `openspec/contracts/firestore-contract.json` (coleções, campos, limites e `databaseId` nomeado)
2. `openspec/contracts/openapi.yaml` (contratos HTTP do backend Express no Cloud Run)
3. `openspec/contracts/design-tokens.json` (cores Obsidian Dark / Editorial Light, tipografia, breakpoints)
4. `openspec/specs/<capability>/spec.md` (requisitos e cenários Given/When/Then)
5. `openspec/changes/<change-id>/` (deltas ainda não arquivados vindos do protótipo)

---

## 2. Stack Oficial Obrigatória (Dart / Flutter)

| Camada / Necessidade | Pacote / Padrão Oficial |
| :--- | :--- |
| SDK | Flutter 3.24+ / Dart 3.5+ (Null Safety estrito) |
| Estado & Fluxo | `flutter_bloc` (`Bloc` para eventos assíncronos/complexos; `Cubit` para estado simples de UI) |
| Igualdade / Imutabilidade | `equatable` ou `freezed` + `json_serializable` |
| Navegação | `go_router` com `StatefulShellRoute.indexedStack` (6 abas + sub-rotas responsivas) |
| Injeção de Dependência | `get_it` + `injectable` |
| Rede (Cloud Run API) | `dio` com interceptor de timeout (25s IA / 12s mercado), retry exponencial e cancelamento |
| Persistência & Auth | `firebase_core`, `firebase_auth`, `google_sign_in`, `cloud_firestore` |
| Cache / Preferências Locais | `shared_preferences` (tema, modo privacidade, ordenação) + cache offline nativo do Firestore |
| Gráficos | `fl_chart` (donut alocação, linha/área patrimônio, barras proventos, scatter risco x retorno) + `CustomPainter` (heatmap 6 níveis e candlestick) |
| Importação / Exportação | `file_picker`, `excel`, `csv`, `share_plus` / download web via `universal_html` ou `web` |
| Tipografia | `google_fonts` (`IBM Plex Sans` + `IBM Plex Mono`) |
| Internacionalização / Moeda | `intl` (`pt_BR`, `R$ #,##0.00`, `fontFeatures: [FontFeature.tabularFigures()]`) |
| Testes | `flutter_test`, `bloc_test`, `mocktail`, `golden_toolkit` (opcional para design tokens) |

---

## 3. Arquitetura: Clean Architecture (Feature-First)

```text
lib/
├── app/                         # MaterialApp.router, GoRouter, AppShell responsivo, BlocProviders globais
├── core/
│   ├── config/                  # EnvConfig (--dart-define API_BASE_URL, FIRESTORE_DATABASE_ID)
│   ├── di/                      # GetIt + Injectable setup
│   ├── error/                   # Failure (sealed class) e AppException
│   ├── network/                 # Dio client, interceptors, ApiHealthService
│   ├── theme/                   # AppColors, AppTypography, AppTheme (gerados de design-tokens.json)
│   ├── utils/                   # Formatters BRL/USD/%, Calculadoras financeiras puras, Debouncer
│   └── widgets/                 # PrivacyMaskText, KpiCard, ResponsiveScaffold, PillSegmentedControl
└── features/
    ├── auth/                    # Google Sign-In, Guest fallback, Firestore sync bootstrap
    ├── portfolio/               # Visão Geral, KPIs, Heatmap, Alocação, Performance
    ├── assets/                  # Lista, Detalhes, Modais CRUD, Curvas Customizadas (CDI/IPCA/Selic)
    ├── dividends/               # Proventos, Agenda, Extrato (Ledger), Progresso Renda Passiva
    ├── risk_cerrado/            # Diagrama do Cerrado, Volatilidade, Sharpe, Correlação, Rebalanceamento
    ├── market_news/             # Cotações live, Buscador B3/US/Crypto, Notícias, Relatório Focus
    ├── explore_fire_tax/        # Explorar Mercado, Simulador FIRE, Calculadora IR (DARF / Isenções)
    └── ai_import_export/        # Análise IA (Ativo + Briefing), Importador IA (JSON/CSV/XLSX), Exportador
```

Cada feature segue rigorosamente 3 camadas internas:
```text
features/<feature>/
├── domain/
│   ├── entities/                # Dart puro (ZERO Flutter, ZERO Firebase, ZERO Dio)
│   ├── repositories/            # Interfaces abstratas retornando Result<T, Failure> ou Stream<T>
│   ├── services/                # Regras de cálculo puro (PM, IR, Cerrado, Curva CDI, Deduplicação)
│   └── usecases/                # Caso de uso único por operação (ex.: UpsertAssetUseCase)
├── data/
│   ├── models/                  # DTOs com fromFirestore/toFirestore e fromJson/toJson
│   ├── datasources/             # RemoteDataSource (Firestore / Dio) e LocalDataSource
│   └── repositories/            # Implementação das interfaces de domain + mapeamento de erros
└── presentation/
    ├── bloc/                    # Bloc/Cubit + Event + State (sealed classes / Equatable)
    ├── pages/                   # Páginas completas conectadas ao GoRouter
    └── widgets/                 # Componentes de UI reutilizáveis da feature
```

---

## 4. Invariantes Inegociáveis (Zero Desvio)

1. **Banco Firestore Nomeado:** Nunca usar `FirebaseFirestore.instance` padrão. Sempre instanciar via:
   ```dart
   FirebaseFirestore.instanceFor(
     app: Firebase.app(),
     databaseId: 'ai-studio-compreinotopo-d38a7977-39d6-49f9-a2bb-429b57ab36c8',
   );
   ```
2. **IA 100% Server-Side:** Nunca colocar `GEMINI_API_KEY` ou SDK Gemini no código Flutter. Toda chamada de IA passa pelo backend Express no Cloud Run (`/api/ai/*`).
3. **Alinhamento Numérico & Privacidade:** Todo valor monetário, percentual e quantidade usa `IBM Plex Mono` com `FontFeature.tabularFigures()`. Todo valor sensível respeita o `PrivacyCubit` (mascarado com `•••••` quando ativo).
4. **Responsividade 3 Plataformas desde a Onda 1:**
   - `< 768px` (Mobile): `NavigationBar` inferior + AppBar compacta + sheets modais.
   - `768px – 1199px` (Tablet): `NavigationRail` compacto + grid 2 colunas.
   - `>= 1200px` (Desktop/Web): Sidebar fixa `240px` + conteúdo centralizado (max `1440px`) + drawers laterais.
5. **Segurança & Qualidade:**
   - Zero `dynamic` não justificado em `domain/` e `presentation/bloc/`.
   - Zero lógica de negócio ou cálculo financeiro dentro de `Widget.build()`.
   - Toda alteração deve passar por `flutter analyze` (0 erros/warnings) e `flutter test` (100% verde).

---

## 5. Regras Modulares & Workflows Disponíveis

Consulte as regras detalhadas em `.agents/rules/`:
- `01-clean-architecture.md` — Fronteiras de dependência, Result/Failure e organização feature-first.
- `02-bloc-state-management.md` — Convenções de `Bloc` vs `Cubit`, estados selados e reatividade Firestore.
- `03-responsive-design-tokens.md` — Mapeamento de `design-tokens.json` para `ThemeExtension` e layout adaptativo.
- `04-firebase-and-cloudrun-api.md` — Contratos Firestore, `databaseId` nomeado, `Dio` e resiliência IA.
- `05-testing-and-quality.md` — Pirâmide de testes (`domain`, `bloc_test`, widget) e critérios de aceite.

Workflows executáveis em `.agents/workflows/`:
- `/sync-openspec` — Sincroniza specs e contratos do Repo A e lista deltas pendentes.
- `/implement-wave` — Implementa uma onda completa da migração verticalmente (Domain -> Data -> UI -> Tests).
- `/apply-openspec-change` — Aplica uma proposta `openspec/changes/<id>/` no app Flutter e valida cenários.
- `/verify-architecture` — Audita fronteiras Clean Architecture, contratos, `flutter analyze` e `flutter test`.
