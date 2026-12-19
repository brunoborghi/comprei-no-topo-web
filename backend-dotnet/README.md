# Comprei no Topo — Backend `.NET 10` + Scalar Sandbox

Implementação completa em **.NET 10 (ASP.NET Core Minimal APIs)** com **100% de paridade de endpoints (1:1)** com o contrato `openspec/contracts/openapi.yaml` e o servidor Node.js, pronta para execução local ou deploy no **Google Cloud Run**.

## Endpoints Portados (100% de Paridade)

### Autenticação & Sistema
- `GET /.well-known/oauth-authorization-server` — Descoberta OAuth 2.0 (RFC 8414)
- `GET /api/health` — Status operacional da API (público, sem segredos)
- `GET /api/oauth/authorize` — Consentimento OAuth 2.0 + PKCE (`S256`) com login Google/Firebase
- `POST /api/oauth/authorize/issue` — Emissão de código de autorização (requer Firebase JWT allowlisted)
- `POST /api/oauth/token` — Troca PKCE (`S256`) por Access Token JWT (`HS256`)
- `GET /api/auth/me` — Identidade, provedor e escopos do investidor autenticado
- `GET /openapi/v1.json` e `GET /scalar` — Documentação OpenAPI 3.1 + Sandbox interativo Scalar

### Mercado (Protegidos por `AllowlistedInvestor`)
- `GET /api/market/quotes` — Cotações ao vivo (Brapi + Yahoo Finance + fallback de mercado)
- `GET /api/market/candles` — Velas OHLCV com suporte intraday e histórico
- `GET /api/market/search` — Busca unificada B3 (Brapi) + EUA/ETFs/Cripto (Yahoo)
- `GET /api/market/catalog` — Catálogo completo B3 + presets globais com paginação e setores
- `GET /api/market/profile/{ticker}` — Perfil fundamentalista completo on-demand + sparkline + eventos
- `GET /api/market/events` — Proventos (dividendos/JCP) e desdobramentos/grupamentos em lote
- `GET /api/market/news` — Feed de notícias (Google News BR RSS + Yahoo Finance) com classificação por carteira
- `GET /api/market/logo/{ticker}` — Proxy seguro de logos (CoinCap/Brapi/FMP/Google S2) com sanitizador SVG e cache 24h

### Inteligência Artificial — Gemini (Protegidos por `AllowlistedInvestor`)
- `GET /api/ai/status` — Status dos modelos, circuit breaker e contagem de cache
- `POST /api/ai/analyze-asset` — Análise fundamentalista estruturada (JSON Schema)
- `POST /api/ai/market-briefing` — Resumo diário inteligente de mercado conectado à carteira
- `POST /api/ai/analyze-import` — Mapeamento inteligente de colunas de planilhas e extratos

## Pré-requisitos
- [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0)
- Projeto Firebase configurado (`manifest-camera-vlhpf`)

## Executar localmente

```bash
cd backend-dotnet
export ALLOWED_EMAILS="bruno.borghi@gmail.com"
export FIREBASE_WEB_API_KEY="<sua-web-api-key-publica-do-firebase-applet-config>"
export FIREBASE_APP_ID="<seu-app-id-do-firebase-applet-config>"
export BRAPI_TOKEN="<opcional>"
export GEMINI_API_KEY="<opcional>"
dotnet run
```

Depois abra o **Scalar Sandbox** em:
- `http://localhost:5080/scalar`
- OpenAPI 3.1 JSON: `http://localhost:5080/openapi/v1.json`

## Deploy no Google Cloud Run

```bash
cd backend-dotnet
gcloud run deploy comprei-no-topo-api-dotnet10 \
  --source . \
  --region us-west2 \
  --allow-unauthenticated \
  --set-env-vars="ALLOWED_EMAILS=bruno.borghi@gmail.com,FIREBASE_PROJECT_ID=manifest-camera-vlhpf,FIREBASE_WEB_API_KEY=<web-api-key>,FIREBASE_APP_ID=<app-id>,CORS_ALLOWED_ORIGINS=https://seu-app-flutter-web.web.app" \
  --set-secrets="OAUTH_JWT_SECRET=OAUTH_JWT_SECRET:latest,BRAPI_TOKEN=BRAPI_TOKEN:latest,GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

> Nota: `--allow-unauthenticated` no Cloud Run apenas permite que o tráfego HTTPS chegue até o container; toda rota `/api/*` (exceto `/api/health` e `/api/oauth/*`) é protegida internamente pela policy `AllowlistedInvestor` (Bearer JWT + Allowlist).

## Conectar o Flutter ao Backend `.NET 10`

Basta apontar o build do Flutter para a URL publicada:

```bash
flutter run --dart-define=API_BASE_URL=https://comprei-no-topo-api-dotnet10-xxxx.run.app
```
