# Capability: Mercado ao Vivo, Notícias Reais e Boletim Focus BCB

## Purpose
Fornece acompanhamento em tempo real de índices globais e gráficos Candlestick interativos (`mercado`) e uma central dedicada de notícias reais do mercado/carteira, Boletim Focus BCB com gráficos de tendência, calendário de eventos e Resumo Diário Inteligente com IA (`noticias`).

## Requirements

### Requirement: Mercado ao Vivo e Gráficos Candlestick
The `Mercado ao Vivo` workspace MUST fetch live OHLCV candles from `GET /api/market/candles`, symbol suggestions from `GET /api/market/search`, and index quotes from `GET /api/market/quotes`.

#### Scenario: Troca de símbolo, período e indicadores técnicos
- GIVEN the user searches and selects a symbol (e.g., `PETR4`, `NVDA`, `^BVSP`) and toggles timeframe (`1d`, `5d`, `1mo`, `6mo`, `1y`) or indicators (`SMA 20`, `EMA 9`, `RSI`, `Volume`)
- WHEN `LiveMarketBloc` loads the bars
- THEN the chart MUST render cleanly across Android, iOS, and Web without blocking vertical page scroll gestures on mobile.

### Requirement: Feed Real de Notícias, Boletim Focus e Calendário
The `Notícias e Focus` workspace MUST fetch real headlines via `GET /api/market/news?tickers=<portfolioTickers>` with deduplicated IDs and related tickers, display complete BCB Focus expectations (Selic, IPCA, PIB, Câmbio for 2026/2027 with 4-week trend charts), and filter the market calendar (Balanços, Copom, Fed, Datas-Com).

#### Scenario: Filtragem de notícias somente da carteira
- GIVEN real news items are loaded
- WHEN the user toggles `Somente minha carteira`
- THEN only news whose `relatedTickers` intersect the user's owned tickers MUST remain visible.

### Requirement: Resumo Diário Inteligente com IA
The user MUST be able to trigger `POST /api/ai/market-briefing` passing portfolio tickers, allocation summary, top headlines, and Focus expectations, displaying sentiment, macro highlights, portfolio impact, watch items, and the exact model metadata (`model`, `usedFallback`, `cached`).

#### Scenario: Resposta rápida e tolerante a falhas
- GIVEN the user requests the daily market briefing
- WHEN the Cloud Run Express backend responds (primary model with 7s circuit breaker or fast fallback `gemini-3.5-flash-lite`)
- THEN the UI MUST render the structured briefing within a 25s client abort guard, or show a clear error message with a `Tentar novamente` action without hanging.
