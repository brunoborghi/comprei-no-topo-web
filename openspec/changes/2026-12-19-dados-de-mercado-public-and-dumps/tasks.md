# Tasks — `2026-12-19-dados-de-mercado-public-and-dumps` (Flutter Repo B)

> **Regra de Segurança de Merge:** Preservar 100% das customizações Categoria A registradas em `openspec/flutter-overrides.md`. Adicionar apenas novas entidades, models, datasources, cubits e widgets incrementais.

## 1. Camada de Domínio & Modelos (`lib/features/market_news/` e `lib/features/assets/`)

- [ ] Criar entidades imutáveis (`Equatable`) em `lib/features/market_news/domain/entities/market_intelligence_entities.dart`:
  - `MacroSnapshotEntity` (`source`, `updatedAt`, `referenceDate`, `currentRates`, `focus`, `yieldCurves`, `history8w`)
  - `TreasurySnapshotEntity` e `TreasuryBondEntity`
  - `InvestorFlowEntity` e `InvestorFlowPointEntity`
  - `CvmFinancialsEntity` (`ratios`, `incomes`, `balances`, `cashFlows`, `documents`)
  - `DumpStatusSummaryEntity` e `DumpDatasetMetaEntity` (`loadedCount`, `totalSupported`, `totalRecordsIndexed`, `datasets`)
- [ ] Criar DTOs com `fromJson` defensivo (fallback `0` para inteiros/doubles ausentes e normalização de `loadedCount`/`loadedDumpsCount` e `totalRecordsIndexed`/`totalRecords`) em `lib/features/market_news/data/models/dados_de_mercado_models.dart`.

## 2. DataSource Remoto `.NET 10` & Firestore Sync

- [ ] Adicionar no `MarketRemoteDataSource` (usando o `DioClient` autenticado com Bearer JWT):
  - `getMacroSnapshot()` → `GET /api/market/macro`
  - `getTreasurySnapshot()` → `GET /api/market/treasury`
  - `getInvestorFlow(String range)` → `GET /api/market/investor-flow?range=$range`
  - `getCvmFinancials(String ticker)` → `GET /api/market/financials/$ticker` (retornar `null` em `404`)
  - `getDumpStatus()` → `GET /api/market/dumps/status`
  - `uploadDumpBytes({required String fileName, required Uint8List bytes, String? datasetType})` → `POST /api/market/dumps/ingest` (`Content-Type: application/octet-stream`, headers `x-file-name` e `x-dataset-type`)
- [ ] Criar repositório/método Firestore para `/users/{uid}/marketSnapshots/{snapshotId}` usando `FirebaseFirestore.instanceFor(app: Firebase.app(), databaseId: EnvConfig.firestoreDatabaseId)`:
  - Gravar mapa nativo `summary` (máx. 24 chaves), `ownerId`, `snapshotKey`, `source`, `recordCount`, `createdAt` (preservando existente), `updatedAt: FieldValue.serverTimestamp()`.
- [ ] Registrar novos repositórios/cubits em `lib/core/di/` e rodar `dart run build_runner build --delete-conflicting-outputs` se usar `injectable`.

## 3. Estado (BLoC / Cubit)

- [ ] Criar `MarketIntelligenceCubit` (`loading`, `macro`, `treasury`, `investorFlow`, `flowRange`, `dumpStatus`, `uploading`, `syncingCloud`, `error`).
- [ ] Criar `CvmFinancialsCubit` para carregamento sob demanda por ticker no Raio-X do ativo.

## 4. UI Incremental (Respeitando Categoria A & Design System)

- [ ] **Notícias & Focus:** adicionar a faixa de 4 taxas BCB SGS + gráfico da Curva de Juros ETTJ (`syncfusion_flutter_charts` envolvido em `RepaintBoundary` com `animationDuration: 0` e `IBM Plex Sans` tabular) e as sub-abas `Tesouro & Fluxo B3` e `Central de Dumps` (upload via `file_picker` com `withData: true` para funcionar em Android, iOS e Web).
- [ ] **Raio-X do Ativo (`lib/features/assets/`):** embutir seção `Demonstrativos CVM 10 Anos` (`DRE 10a`, `Balanço`, `Fluxo de Caixa`, `Docs CVM`) para tickers B3 (`^[A-Z]{4}\d{1,2}$`), validando `Uri.tryParse(url)?.scheme` (`http`/`https`) antes de abrir com `url_launcher`.

## 5. Validação Final no Flutter

- [ ] Executar `flutter analyze` (0 erros/warnings).
- [ ] Adicionar testes unitários de parsing defensivo dos DTOs (`DumpStatusSummaryModel.fromJson`, `MacroSnapshotModel.fromJson`, `CvmFinancialsModel.fromJson`) e rodar `flutter test`.
- [ ] Validar em Android/iOS/Web que o botão `Sincronizar Snapshots na Nuvem` grava em `/users/{uid}/marketSnapshots/*` sem erro de permissão.
