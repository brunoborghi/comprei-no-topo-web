# Capability: IA Resiliente (Custo Zero), Importação Inteligente e Exportação Multi-Formato

## Purpose
Define a orquestração resiliente de IA no backend Express (Cloud Run) e a Central de Importação Inteligente (`.xlsx`, `.xls`, `.csv`, `.json`) com revisão editável anti-duplicidade + Exportação multi-formato (Excel multi-abas, CSV PT-BR e JSON integral).

## Requirements

### Requirement: Orquestração de IA Custo Zero com Circuit Breaker
All Gemini requests MUST run exclusively on the Cloud Run Express server using `@google/genai` Interactions API (`store: false`) with:
- Primary free-tier model: `gemini-4-hydrogen` (`thinking_level: "low"`, 7s hard timeout).
- Automatic 5-minute circuit breaker on transient timeout/503/429 routing immediately to fallback free-tier model `gemini-3.5-flash-lite` (`thinking_level: "minimal"`, 14s timeout).
- Server-side TTL cache (`15m` asset analysis, `10m` market briefing) bypassed when `forceRefresh: true`.
- Client-side `25s` abort timeout and zero API key UI.

#### Scenario: Failover transparente sob pico de demanda
- GIVEN `gemini-4-hydrogen` exceeds 7 seconds or returns 503
- WHEN `/api/ai/market-briefing`, `/api/ai/analyze-asset`, or `/api/ai/analyze-import` executes
- THEN the server MUST immediately switch to `gemini-3.5-flash-lite`, activate the 5-minute cooldown, and return `200 OK` with `usedFallback: true` and real model output.

### Requirement: Importação Híbrida Inteligente (JSON, CSV, XLSX)
The client MUST parse `.xlsx`, `.xls`, `.csv`, and `.json` locally:
- If a native **Comprei no Topo** JSON backup is detected, the app MUST offer direct restore/merge with **zero AI calls**.
- For external spreadsheets/files, the client MUST send **only sheet headers + up to 12 sample rows** to `POST /api/ai/analyze-import` to obtain an `ImportAnalysisProposal` mapping columns to `transactions`, `positions`, `dividends`, `custom_products` (with annualized yield curve), or `ignore`.
- If the AI call fails, the UI MUST display the real error alongside a `Tentar novamente com IA` button and an explicit deterministic local header-mapping option.

#### Scenario: Prévia editável com detecção de Novo, Duplicado e Conflito
- GIVEN a column mapping proposal is applied deterministically across 100% of file rows in the Domain layer
- WHEN each row is reconciled against existing `assets`, `transactions`, and `customProducts`
- THEN every row MUST be tagged as `novo`, `duplicado` (default action `ignorar`), or `conflito` (default action `mesclar`) with an explicit reason
- AND the user MUST be able to edit ticker, date, type, class, quantity, unit price, total BRL, yield curve, and action (`importar`, `mesclar`, `ignorar`) before committing with Undo support and batched Firestore sync.

### Requirement: Exportação Multi-Formato
The system MUST export the user's portfolio locally across Android, iOS, and Web in 3 formats:
1. **Excel Multi-Abas (`.xlsx`)**: 5 sheets (`Posicoes`, `Extrato`, `Proventos`, `Previdencia_Outros`, `Metas_e_IR`).
2. **CSV PT-BR (`.csv`)**: UTF-8 BOM + semicolon (`;`) delimiter for `posicoes`, `extrato`, or `proventos`.
3. **Backup Completo (`.json`)**: Lossless snapshot restorable in 1 click without AI.

#### Scenario: Exportação compatível com Excel brasileiro
- GIVEN the user exports a CSV file
- WHEN opened in PT-BR Microsoft Excel or Google Sheets
- THEN accented Portuguese characters and decimal commas MUST render cleanly without encoding corruption.
