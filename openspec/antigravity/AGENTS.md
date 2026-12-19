# AGENTS.md — Comprei no Topo (Flutter Multiplatform)

> **Constituição de Engenharia para o Google Antigravity.**
> Este arquivo define a arquitetura, os contratos imutáveis e o protocolo OpenSpec do aplicativo **Comprei no Topo** em Flutter (Android, iOS e Web Responsivo desde a Onda 1).

---

## 1. Missão & Origem da Verdade (Spec-Driven Development)

Este repositório Flutter (Repo B) é alimentado continuamente pelo protótipo web vivo no Google AI Studio (Repo A) através da pasta `openspec/`.

**Regra de Ouro:** Nunca implemente ou altere regras de negócio, schemas Firestore, rotas HTTP ou tokens visuais por adivinhação. A fonte de verdade é, em ordem de precedência:
1. `openspec/contracts/firestore-contract.json` (coleções, campos, limites e `databaseId` nomeado)
2. `openspec/contracts/openapi.yaml` (contratos HTTP 1:1 do backend **.NET 10 Cloud Run** e Node.js Preview)
3. `openspec/contracts/design-tokens.json` (cores Obsidian Dark / Editorial Light, tipografia, breakpoints)
4. `openspec/specs/<capability>/spec.md` (requisitos e cenários Given/When/Then, incluindo `auth-and-security`)
5. `openspec/flutter-baseline.md` e `openspec/flutter-overrides.md` (baseline real do Flutter e customizações Categoria A protegidas)
6. `openspec/changes/<change-id>/` (deltas ainda não arquivados vindos do protótipo)

---

## 2. Stack Oficial Obrigatória (Dart / Flutter)

| Camada / Necessidade | Pacote / Padrão Oficial |
| :--- | :--- |
| SDK | Flutter 3.24+ / Dart 3.5+ (Null Safety estrito) |
| Estado & Fluxo | `flutter_bloc` (`Bloc` para eventos assíncronos/complexos; `Cubit` para estado simples de UI) |
| Igualdade / Imutabilidade | `equatable` ou `freezed` + `json_serializable` |
| Navegação | `go_router` com `StatefulShellRoute.indexedStack` (6 abas + sub-rotas responsivas) |
| Injeção de Dependência | `get_it` + `injectable` |
| Rede (`.NET 10` Cloud Run API) | `dio` (`^5.11.1`) em `core/network/dio_client.dart` + `cnt_auth_client.dart` com Bearer JWT Firebase, retry 1x em `401` e timeout (25s IA / 12s mercado) |
| Persistência & Auth | `firebase_core`, `firebase_auth`, `google_sign_in`, `cloud_firestore` (Login Gate obrigatório via `GET /api/auth/me`, sem modo visitante) |
| Cache / Preferências Locais | `shared_preferences` (tema, modo privacidade, ordenação) + cache offline nativo do Firestore |
| Gráficos Analíticos & SVG | `syncfusion_flutter_charts` + `fl_chart` + `flutter_svg` (logos via `/api/market/logo/{ticker}` com header `Authorization: Bearer`) |
| Gráfico TradingView (Mercado ao Vivo) | **TradingView `lightweight-charts` v5.4.0 local** em `assets/charts/` via `webview_flutter` (Android/iOS) + `HtmlElementView` `srcdoc` (`package:web` na Web) |
| Importação / Exportação & Links | `file_picker`, `excel`, `csv`, `share_plus`, `url_launcher`, `web` |
| Tipografia & Ícones | `google_fonts` pré-computado em `CntTextStyles` (**`IBM Plex Sans` + `FontFeature.tabularFigures()`** em TODOS os KPIs, tabelas, moedas e legendas; `IBM Plex Mono` APENAS no badge `⌘K` e eixo interno do TradingView — **NUNCA** chamar `GoogleFonts.*()` dentro de `build()`) + `lucide_icons_flutter` |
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
│   ├── theme/                   # CntColors, CntTextStyles (ThemeExtension), CntTheme (baseado em openspec/antigravity/reference/cnt_design_system.dart)
│   ├── utils/                   # Formatters BRL/USD/%, Calculadoras financeiras puras, Debouncer
│   └── widgets/                 # CntBrandMark, CntMaskedValue, CntSectionCard, CntSegmentedTabs, showCntRightDrawer, CntShell
└── features/
    ├── auth/                    # Google Sign-In, Guest fallback, Firestore sync bootstrap
    ├── portfolio/               # Visão Geral, KPIs, Heatmap, Alocação, Performance
    ├── assets/                  # Lista, Detalhes, Modais CRUD, Curvas Customizadas (CDI/IPCA/Selic)
    ├── dividends/               # Proventos, Agenda, Extrato (Ledger), Progresso Renda Passiva
    ├── risk_cerrado/            # Diagrama do Cerrado, Volatilidade, Sharpe, Correlação, Rebalanceamento
    ├── market_news/             # Cotações live, TradingView v5 local, Buscador, Notícias, Focus BCB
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
2. **Backend `.NET 10` Cloud Run + IA 100% Server-Side:** Nunca colocar `GEMINI_API_KEY` ou `BRAPI_TOKEN` no código Flutter. Toda chamada `/api/*` (mercado, catálogo, proventos, logos e IA) passa pelo backend `.NET 10` no Cloud Run (`https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app`, configurável via `--dart-define=API_BASE_URL`) autenticada com `Authorization: Bearer <Firebase ID Token>`.
3. **Login Gate Obrigatório (Zero Modo Visitante):** Toda sessão deve autenticar via Google/Firebase Auth e validar `GET /api/auth/me` (`200 OK`) na allowlist do servidor antes de disparar chamadas `/api/*` ou leituras Firestore. Contas fora da allowlist (`403`) devem permanecer bloqueadas na tela de Acesso Restrito.
4. **Preservação de Overrides Manuais do Flutter (Categoria A):** Melhorias manuais de UI/UX, responsividade mobile/tablet/desktop, gestos e animações registradas em `openspec/flutter-overrides.md` (`lib/features/**/presentation/pages/`, `lib/features/**/presentation/widgets/`, `lib/core/widgets/app_shell.dart`, `lib/core/theme/`) **DEVEM** ser preservadas durante reconciliações de contrato/rede.
5. **Paridade Visual 1:1, Tipografia & Leitura Obrigatória de `openspec/_web_ref/src/`:**
   - **ANTES** de criar uma tela nova, leia o componente React equivalente em `openspec/_web_ref/src/views/*.tsx` e `components/*.tsx`. Nunca simplifique, centralize tabelas ou omita funções.
   - **Tipografia Unificada:** `IBM Plex Sans` + `FontFeature.tabularFigures()` em 100% dos KPIs, tabelas, moedas, porcentagens e legendas (via `context.cntText` pré-computado). **`IBM Plex Mono` é PROIBIDA** em KPIs, tabelas e legendas — usada APENAS no atalho `⌘K` e no eixo interno do TradingView.
   - Paleta **Obsidian Violet Dark** (`#120E20`, `#161126`, `#1B152E`, CTA primário `#7C3AED` + texto `#FFFFFF`, `#9D7BFF`, `#34D399`, `#FB7185`) e **Editorial Light** (`#F6F5FA`, `#FFFFFF`, `#6335C9`).
   - Superfícies flat com borda `1px` (`elevation: 0`, `surfaceTintColor: Colors.transparent`), ícones `lucide_icons_flutter` e zero widgets Material 3 genéricos (`SegmentedButton`, `FilterChip`, `AlertDialog`).
   - Gráficos: **TradingView `lightweight-charts` v5 local** (`assets/charts/tv_chart.html`) em Mercado ao Vivo + **`syncfusion_flutter_charts`** (`animationDuration: 0` em gráficos reativos, envolvido em `RepaintBoundary`).
6. **Performance 60 FPS (Web + Mobile) & Responsividade 3 Plataformas:**
   - Cumprir rigorosamente as 6 Leis de Performance em `.agents/rules/07-performance-and-functional-parity.md` (zero `GoogleFonts.*()` em `build()`, `BlocSelector` / `ValueNotifier` isolando timers e hover, sliders locais com `onChangeEnd`, `pointer-events: none` no iframe Web quando houver overlay aberto, `ListView.builder` e lazy tabs).
   - `< 768px` (Mobile): `CntMobileBottomBar` `64px` (5 abas flat: `Início`, `Ativos`, `Mercado`, `Explorar`, `Mais` -> BottomSheet `24px`) + header `56px`.
   - `768px – 1199px` (Tablet): `CntDesktopSidebar` recolhida (`76px`) + header `64px` + grid 2 colunas.
   - `>= 1200px` (Desktop/Web): `CntDesktopSidebar` fixa (`252px`, recolhível para `76px`) + header `64px` + conteúdo fluido full-width alinhado à esquerda + drawer lateral direito `460px` (`ControlSheet`).
7. **Segurança & Qualidade:**
   - Zero `dynamic` não justificado em `domain/` e `presentation/bloc/`.
   - Zero lógica de negócio ou cálculo financeiro dentro de `Widget.build()`.
   - Toda alteração deve passar por `flutter analyze` (0 erros/warnings) e `flutter test` (100% verde).

---

## 5. Regras Modulares & Workflows Disponíveis

Consulte as regras detalhadas em `.agents/rules/`:
- `01-clean-architecture.md` — Fronteiras de dependência, Result/Failure e organização feature-first.
- `02-bloc-state-management.md` — Convenções de `Bloc` vs `Cubit`, estados selados e reatividade Firestore.
- `03-responsive-design-tokens.md` — Paridade visual 1:1 (Obsidian Violet / Editorial Light), política `IBM Plex Sans` tabular, contraste WCAG AA e anti-Material genérico.
- `04-firebase-and-cloudrun-api.md` — Contratos Firestore, `databaseId` nomeado, `Dio` e resiliência IA.
- `05-testing-and-quality.md` — Pirâmide de testes (`domain`, `bloc_test`, widget) e critérios de aceite.
- `06-charts-and-screen-parity.md` — TradingView Lightweight Charts v5 local, Syncfusion Charts e mapa tela-a-tela `openspec/_web_ref/src/`.
- `07-performance-and-functional-parity.md` — 6 Leis de Performance 60 FPS (Web + Mobile), tabelas full-width alinhadas à esquerda e matriz funcional completa sem botões mortos.
- `08-ux-motion-logos-and-deeplinks.md` — `CntPressable` isolado (sem vazamento de clique), `CntHaptics`, formulários editoriais (`CntFieldWell`), logos via `/api/market/logo/:ticker`, favicon, gráficos magnéticos, tempo da vela no candlestick, Heatmap & Comparador full-width, links cruzados `GoRouter` e abertura de notícias (`url_launcher`).
- `09-universal-search-and-corporate-events.md` — Busca universal B3/EUA/Cripto (`/api/market/catalog`, `/api/market/search`, `/api/market/profile/:ticker`), motor determinístico de proventos + splits/bonificações (`/api/market/events`), ajustes manuais (`corporateEventOverrides`) e importação apenas por transações.

Referências prontas em `openspec/antigravity/`:
- `VISUAL_BLUEPRINT.md` — Anatomia pixel-a-pixel do Shell, Header, Cards, Gráficos e Telas.
- `assets/branding/favicon.svg` — Favicon oficial do Comprei no Topo (copiar para `web/favicon.svg`).
- `reference/cnt_design_system.dart` — `CntColors`, `CntTextStyles`, `CntTheme` cacheado, `CntHaptics`, `CntPressable` isolado, `CntAssetLogo`, `CntFieldWell`, `CntBrandMark`, `CntSectionCard`, `CntSegmentedTabs` e `showCntRightDrawer`.
- `reference/cnt_tradingview_chart.dart` — Bridge multiplataforma do TradingView v5 local (`webview_flutter` + Web `srcdoc`, Overlay Guard, contador de tempo da vela, `hover` com RSI/`click`, filtro de bolsa e `IBOV`/`IFIX`).
- `reference/cnt_analytical_charts.dart` — Gráficos analíticos Syncfusion (`RepaintBoundary`, `animationDuration: 0`, hover contínuo magnético via `MouseRegion` + haptic scrub, eixo Y em 1 linha, barras mensais `width: 0.58`).
- `reference/cnt_auth_client.dart` — Camada `Dio` + Bearer JWT Firebase Auth + Allowlist Gate (`GET /api/auth/me`) + headers de logo (`/api/market/logo/{ticker}`) compatível com o backend `.NET 10` Cloud Run.
- `reference/cnt_corporate_events_engine.dart` — Motor puro Dart (`CntCorporateEventsEngine.consolidate`) espelhando 1:1 `src/utils/corporateEventsEngine.ts` (replay cronológico de compras/vendas, splits/bonificações preservando custo, proventos/JCP e overrides manuais).

Workflows executáveis em `.agents/workflows/`:
- `/reconcile-flutter-changes` — Reconciliação segura em 3 vias entre melhorias manuais em `lib/` (Categoria A) e novos contratos/auth (Categoria B), compatível com Windows PowerShell (`sync-openspec-to-flutter.ps1` e `export-flutter-snapshot.ps1`).
- `/sync-openspec` — Sincroniza specs, contratos, TradingView assets, favicon e espelho visual `_web_ref` do Repo A.
- `/polish-ux-and-ds` — **Workflow em 3 ondas (`onda-1` a `onda-3`)** para `CntPressable` isolado, Haptic Touch, formulários editoriais, logos reais, favicon, gráficos magnéticos, tempo da vela, Heatmap & Comparador full-width, links cruzados e abertura de notícias.
- `/fix-parity-and-perf` — **Workflow cirúrgico em 5 ondas (`onda-1` a `onda-5`)** para corrigir tipografia, performance 60 FPS, `Mercado ao Vivo`, tabelas full-width, modais/drawers e paridade funcional 1:1.
- `/align-visual-parity` — Audita e refatora tema, Shell, TradingView v5, Syncfusion Charts e telas contra `openspec/_web_ref/src/`.
- `/implement-wave` — Implementa uma onda completa da migração verticalmente (Domain -> Data -> UI -> Tests).
- `/apply-openspec-change` — Aplica uma proposta `openspec/changes/<id>/` no app Flutter e valida cenários.
- `/verify-architecture` — Audita fronteiras Clean Architecture, contratos, `flutter analyze` e `flutter test`.
