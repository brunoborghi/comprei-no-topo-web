# Change Proposal: Dados de Mercado (Acessos Públicos Gov.BR + Dumps `.jsonl.zip` + CVM 10 Anos)

- **Change ID:** `2026-12-19-dados-de-mercado-public-and-dumps`
- **Origem:** Repo A (Google AI Studio Web + Backend `.NET 10` Cloud Run)
- **Destino:** Repo B (Flutter Multiplatform — Android, iOS e Web)
- **Compatibilidade com Overrides Locais:** 100% aditivo — **ZERO** sobrescrita em arquivos Categoria A (`lib/core/theme/`, `lib/core/widgets/app_shell.dart` ou layouts manuais já existentes em `pages/` e `widgets/`).

## 1. Resumo da Mudança

Introduz no aplicativo Flutter o consumo dos **6 novos endpoints protegidos** da API `.NET 10` Cloud Run (`https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app`) e a sincronização compacta da subcoleção Firestore `/users/{uid}/marketSnapshots/{snapshotId}`:

1. **Macro & Curva ETTJ (`GET /api/market/macro`):** taxas oficiais ao vivo BCB SGS (Selic `432`, CDI `4389`, IPCA 12m `13522`, PTAX `1`), Boletim Focus BCB Olinda e curva ETTJ (`Pré`, `IPCA+`, `Inflação Implícita`).
2. **Tesouro Direto Oficial (`GET /api/market/treasury`):** títulos públicos do Tesouro Transparente Gov.BR com taxas, PU, mínimo e atalho `Aportar`.
3. **Fluxo de Investidores B3 (`GET /api/market/investor-flow?range=30d|12m|5y`):** saldo líquido de Estrangeiro, Institucional e Pessoa Física em R$ Milhões.
4. **Demonstrativos CVM 10 Anos (`GET /api/market/financials/{ticker}`):** DRE, Balanço Patrimonial, Fluxo de Caixa (DFC), ratios e documentos CVM para ativos B3 no Raio-X.
5. **Central de Dumps (`GET /api/market/dumps/status` e `POST /api/market/dumps/ingest`):** visualização dos 8 datasets semanais `.jsonl.zip` e upload binário (`application/octet-stream` via `file_picker`).
6. **Firestore Cloud Sync (`/users/{uid}/marketSnapshots/{snapshotId}`):** persistência compacta com mapa nativo `summary` (máx. 24 chaves) alinhado à `firestore.rules` publicada.

## 2. Pré-requisito de Infraestrutura

- **Firestore Rules:** já publicadas no projeto `manifest-camera-vlhpf` (banco `ai-studio-compreinotopo-d38a7977-39d6-49f9-a2bb-429b57ab36c8`).
- **Backend `.NET 10` Cloud Run:** redeploy da pasta `backend-dotnet/` (agora com `DadosDeMercadoService.cs` + `ApiModels.cs` alinhados ao OpenAPI `v2.6.0`) antes de testar em produção no Flutter.

## 3. Referências Canônicas (Repo A → `_web_ref`)

- OpenAPI 3.1: `openspec/contracts/openapi.yaml` (22 rotas)
- Firestore Contract: `openspec/contracts/firestore-contract.json` (`v1.2.0`)
- Spec Consolidada: `openspec/specs/dados-de-mercado-public-and-dumps/spec.md`
- Referência TypeScript/React (somente leitura após sync):
  - `openspec/_web_ref/src/services/marketIntelligenceApi.ts`
  - `openspec/_web_ref/src/components/DadosDeMercadoHub.tsx`
  - `openspec/_web_ref/src/views/NoticiasFocusView.tsx`
  - `openspec/_web_ref/src/views/AtivosView.tsx`
