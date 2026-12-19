# OpenSpec — Inteligência de Mercado: Acessos Públicos Gov.BR & Dumps Dados de Mercado

## 1. Visão Geral & Cadeia de Prioridade (3 Níveis)

O motor de inteligência de mercado do **Comprei no Topo** (com paridade 1:1 entre **`.NET 10` Cloud Run** e **Node.js Preview**) opera sem dependência obrigatória de tokens pagos, priorizando fontes locais e dados abertos oficiais do governo brasileiro:

1. **Nível 1 — Dumps Semanais `.jsonl.zip` (Latência ~2ms, 0 chamadas externas):**
   - Ingeridos via `POST /api/market/dumps/ingest` (com limite de `50 MB` comprimido / `150 MB` descomprimido, máximo `10` entradas ZIP e leitura em streaming em memória).
   - 8 datasets suportados: `financial-statements-10y`, `dividends-5y`, `corporate-actions-10y`, `macro-indicators-10y`, `yield-curves-10y`, `investor-flow-5y`, `quotes-5y`, `ibov-composition-10y`.
2. **Nível 2 — Acessos Públicos Oficiais Gov.BR (Gratuitos, sem token):**
   - **BCB Olinda Boletim Focus:** medianas anuais de IPCA, Selic, PIB Total e Câmbio (2026–2028).
   - **BCB SGS (Séries Temporais):** Meta Selic (`432`), CDI anualizado (`4389`), IPCA 12m (`13522`) e Dólar PTAX (`1`).
   - **Tesouro Transparente (CKAN Gov.BR):** leitura parcial via HTTP `Range: bytes=0-98304` do CSV oficial `precotaxatesourodireto.csv` com validação estrita de host (`www.tesourotransparente.gov.br`).
3. **Nível 3 — Enriquecimento Opcional Dados de Mercado API v1 + Fallback Resiliente:**
   - Quando `DADOSDEMERCADO_API_TOKEN` está presente no servidor, complementa curvas ETTJ, demonstrativos CVM e fluxo B3; na ausência, mantém degradação elegante sem quebrar nenhuma tela.

---

## 2. Requisitos Normativos & Cenários Testáveis

### Requirement: Endpoints Protegidos no Backend `.NET 10` / Node.js
O cliente Flutter **MUST** consumir exclusivamente os 6 novos endpoints autenticados via `DioClient` com `Authorization: Bearer <Firebase ID Token>` (nunca chamar APIs do BCB, Tesouro Transparente ou Dados de Mercado diretamente do cliente):
- `GET /api/market/macro`
- `GET /api/market/treasury`
- `GET /api/market/investor-flow?range=30d|12m|5y`
- `GET /api/market/financials/{ticker}`
- `GET /api/market/dumps/status`
- `POST /api/market/dumps/ingest`

#### Scenario: Consulta de taxas ao vivo e curva ETTJ na aba Notícias & Focus
- **GIVEN** um investidor autenticado na allowlist no app Flutter
- **WHEN** ele abre a aba `Notícias & Focus`
- **THEN** o app consulta `GET /api/market/macro` via `DioClient` autenticado
- **AND** exibe os 4 indicadores BCB SGS (Selic, CDI, IPCA 12m, PTAX), a tabela Focus e o gráfico da curva de juros ETTJ (`Pré`, `IPCA+` e `Inflação Implícita`) com `IBM Plex Sans` tabular.

#### Scenario: Consulta de Tesouro Direto e Fluxo de Investidores B3
- **GIVEN** o investidor navega para a sub-aba `Tesouro & Fluxo B3`
- **WHEN** a tela carrega ou alterna o período (`30D`, `12M`, `5A`)
- **THEN** o app consulta `GET /api/market/treasury` e `GET /api/market/investor-flow?range=...`
- **AND** permite filtrar títulos por categoria (`Selic`, `IPCA+`, `Prefixado`, `Renda+`, `Educa+`) e iniciar um lançamento de compra a partir do botão `Aportar`.

#### Scenario: Demonstrativos CVM de 10 Anos no Raio-X do Ativo
- **GIVEN** um ativo B3 válido selecionado no Raio-X (`^[A-Z]{4}\d{1,2}$`)
- **WHEN** o usuário abre a aba de múltiplos/fundamentalista do ativo
- **THEN** o app consulta `GET /api/market/financials/{ticker}`
- **AND** exibe ratios (ROE, Margem Líquida, Dív. Líq./EBITDA, CAGR Receita 5a) e as visões `DRE 10a`, `Balanço`, `Fluxo de Caixa` e `Docs CVM` (abrindo links apenas se `http:`/`https:`).
- **AND** se o servidor responder `404`, exibe um estado vazio educativo orientando a importar `financial-statements-10y.jsonl.zip` na `Central de Dumps`.

#### Scenario: Status e Upload de Dumps `.jsonl.zip` + Normalização Defensiva
- **GIVEN** o investidor abre a sub-aba `Central de Dumps`
- **WHEN** consulta `GET /api/market/dumps/status` ou envia um arquivo via `file_picker` para `POST /api/market/dumps/ingest` (headers `Content-Type: application/octet-stream`, `x-file-name`, `x-dataset-type` opcional)
- **THEN** o app lê `loadedCount`, `totalSupported`, `totalRecordsIndexed` e `datasets[]` (com fallback seguro para `0` se algum campo vier ausente)
- **AND** exibe o progresso/resultado de ingestão sem travar a UI.

---

### Requirement: Persistência Compacta no Firestore (`/marketSnapshots`)
A sincronização de resumos de mercado entre Web e Flutter **MUST** obedecer integralmente a `openspec/contracts/firestore-contract.json` (`v1.2.0`):
- Caminho: `/users/{userId}/marketSnapshots/{snapshotId}` (`snapshotId` estritamente em `macro | treasury | investor_flow | dump_manifest`).
- Database nomeado: `ai-studio-compreinotopo-d38a7977-39d6-49f9-a2bb-429b57ab36c8`.
- Campos obrigatórios: `ownerId == uid`, `snapshotKey == snapshotId`, `source` (`dump | dadosdemercado_api | bcb_public | reference`), `summary` (mapa nativo `Map<String, dynamic>` com no máximo 24 chaves — **nunca** JSON string), `recordCount` (`int >= 0`), `createdAt` e `updatedAt` via `FieldValue.serverTimestamp()`.

#### Scenario: Sincronização de snapshots compactos na nuvem
- **GIVEN** dados carregados de Macro, Tesouro, Fluxo B3 ou Manifesto de Dumps
- **WHEN** o usuário aciona `Sincronizar Snapshots na Nuvem`
- **THEN** o cliente grava documentos compactos em `/users/{uid}/marketSnapshots/{snapshotKey}` respeitando a regra de no máximo 24 chaves em `summary` e preservando `createdAt` em atualizações.

---

## 3. Diretriz de Sincronização para o Flutter (Repo B)

- **Preservar Categoria A (UI/UX):** nunca sobrescrever `lib/features/**/presentation/pages/`, `lib/features/**/presentation/widgets/`, `lib/core/widgets/app_shell.dart` ou `lib/core/theme/`.
- **Referência Visual:** antes de compor qualquer novo card/sub-aba, inspecionar `openspec/_web_ref/src/components/DadosDeMercadoHub.tsx`, `openspec/_web_ref/src/services/marketIntelligenceApi.ts` e `openspec/_web_ref/src/views/NoticiasFocusView.tsx`.
- **Sincronização no Windows PowerShell:** executar `openspec/scripts/sync-openspec-to-flutter.ps1` apontando para o repositório Web sincronizado via GitHub e, em seguida, rodar `/apply-openspec-change` com `2026-12-19-dados-de-mercado-public-and-dumps` ou `/reconcile-flutter-changes` no Antigravity IDE.
