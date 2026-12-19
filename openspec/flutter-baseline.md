# Flutter Repo B — Baseline Sincronizada (Reverse Sync)

> Última equalização recebida do repositório Flutter (`comprei-no-topo-app`):
> - **Data:** `2026-12-19T12:13:28Z`
> - **Branch:** `feat/integracao-api-dotnet10`
> - **Commit base:** `4d8ec48` (*feat: implement multiplatform Flutter app, adaptive mobile UX, and data consistency*)

## 1. Backend de Produção Ativo

- **Runtime:** `.NET 10` Minimal APIs + Scalar (`/scalar`)
- **Cloud Run URL:** `https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app`
- **Firebase Auth / Firestore Project:** `manifest-camera-vlhpf`
- **Firestore Named DB:** `ai-studio-compreinotopo-d38a7977-39d6-49f9-a2bb-429b57ab36c8`

## 2. Áreas Protegidas do Flutter (Categoria A — Nunca Sobrescrever)

Registradas em `openspec/flutter-overrides.md` no Repo B:
- `lib/features/**/presentation/pages/`
- `lib/features/**/presentation/widgets/`
- `lib/core/widgets/app_shell.dart`
- `lib/core/theme/`

Todas as evoluções futuras de spec no Repo A (AI Studio) devem respeitar integralmente os ajustes multiplataforma, responsividade mobile/tablet/desktop, gestos e animações nessas pastas.

## 3. Stack Real do Flutter (`pubspec.yaml` Equalizado)

- **Estado & DI:** `flutter_bloc: ^9.1.4`, `bloc_concurrency: ^0.3.2`, `equatable: ^2.1.0`, `get_it: ^9.3.0`, `injectable: ^3.0.0`
- **Roteamento:** `go_router: ^18.2.1`
- **Rede & Auth:** `dio: ^5.11.1` (`lib/core/network/dio_client.dart` + `cnt_auth_client.dart`), `firebase_core: ^5.3.0`, `firebase_auth: ^7.2.0`, `google_sign_in: ^7.2.0`, `cloud_firestore: ^7.3.0`
- **Gráficos & Mídia:** `syncfusion_flutter_charts: ^36.1.28`, `fl_chart: ^1.3.2`, `webview_flutter: ^4.14.1`, `web: ^1.1.2`, `flutter_svg: ^2.6.0`, `lucide_icons_flutter: ^4.0.5`
- **Arquivos & Utilitários:** `file_picker: ^13.6.3`, `excel: ^4.0.6`, `csv: ^8.1.0`, `share_plus: ^13.3.1`, `url_launcher: ^6.3.3`, `shared_preferences: ^2.5.6`, `google_fonts: ^9.0.0`, `intl: ^0.20.3`, `material_ui: ^1.1.0`

## 4. Integrações Reconciliadas na Branch `feat/integracao-api-dotnet10`

- **Rede & Configuração:** `env_config.dart`, `dio_client.dart`, `cnt_auth_client.dart`, `api_health_service.dart`, `register_module.dart`, `injection.config.dart`
- **Autenticação & Login Gate:** `app.dart`, `auth_repository_impl.dart`, `auth_session_entity.dart`, `auth_bloc.dart`, `auth_state.dart`
- **Logos Protegidos (Bearer JWT):** `cnt_asset_logo.dart`
- **Explorar, Catálogo & Cotações Live (.NET 10):** `explore_cubit.dart`, `market_remote_datasource.dart`, `live_quote_model.dart`, `live_quote_entity.dart`, `live_market_repository_impl.dart`, `market_quotes_repository_impl.dart`, `market_quotes_repository.dart`

## 5. Próximos Pontos de Paridade para Validar no Flutter

1. **Remover/desativar modo visitante legado (`lib/features/auth/domain/usecases/continue_as_guest_usecase.dart`):** garantir que nenhum fluxo permita pular o Login Gate (`GET /api/auth/me`), em conformidade com `openspec/specs/auth-and-security/spec.md`.
2. **Consolidação automática de Proventos & Splits (`lib/features/dividends/`):** confirmar se `dividends_analytics_service.dart` / `dividends_ledger_cubit.dart` já consomem `GET /api/market/events?tickers=...&range=5y` via `DioClient` autenticado com o motor `CntCorporateEventsEngine`.
3. **Endpoints de Notícias e IA (`market_news/` e `ai_import_export/`):** confirmar que todas as chamadas `/api/market/news`, `/api/ai/status`, `/api/ai/analyze-asset`, `/api/ai/market-briefing` e `/api/ai/analyze-import` passam pelo mesmo `DioClient` com `Authorization: Bearer`.
4. **Acessos Públicos Gov.BR, CVM 10 Anos & Dumps (`openspec/specs/dados-de-mercado-public-and-dumps/spec.md`):** integrar no DataSource remoto os 6 novos endpoints da API `.NET 10` (`/api/market/macro`, `/api/market/treasury`, `/api/market/investor-flow`, `/api/market/financials/{ticker}`, `/api/market/dumps/status`, `/api/market/dumps/ingest`) e a leitura compacta de `/users/{uid}/marketSnapshots/{snapshotId}`, preservando integralmente os widgets da Categoria A.
