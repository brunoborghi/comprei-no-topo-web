# 09 — Busca Universal de Ativos & Consolidação Automática de Eventos Corporativos

> **Objetivo:** Permitir que o investidor importe ou cadastre **apenas suas transações de Compra e Venda**, enquanto toda a descoberta de ativos (B3 completa, EUA e Cripto), o Raio-X sob demanda, os proventos (Dividendos/JCP/Rendimentos) e os eventos de capital (Splits, Agrupamentos e Bonificações) são buscados automaticamente via backend e consolidados deterministicamente com opção de ajuste manual.

---

## 1. Busca Universal & Catálogo Aberto (Zero Pré-Cadastro)

1. **Fontes no Backend Express (Server-Side Only):**
   - `GET /api/market/catalog?market=todos|acoes|fiis|etfs|bdrs|eua|cripto&search=...&sector=...&limit=40&page=1`
   - `GET /api/market/search?q=<termo>&market=<opcional>`
   - `GET /api/market/profile/:ticker` — Raio-X dinâmico sob demanda (preço live, variação, sparkline, DY 12m, DPS 5a, fundamentos disponíveis, eventos recentes).
   - **Provedores gratuitos por padrão:** Brapi (`/api/quote/list`) + Yahoo Finance Chart/Search + presets curados de EUA/Cripto.
   - **Upgrade opcional com `BRAPI_TOKEN`:** Variável **exclusivamente server-side** (`process.env.BRAPI_TOKEN`). Quando presente, o backend enriquece automaticamente `/api/market/profile/:ticker` e `/api/market/events` com fundamentos B3 e separação de JCP/Dividendos sem nenhuma alteração no app Flutter. **Nunca** expor `BRAPI_TOKEN` ao cliente.

2. **Superfícies no App Flutter (Paridade 1:1 com Web):**
   - **Command Bar (`⌘K` / busca global):** Além dos ativos da carteira e da base curada, dispara busca debounced (`280ms`) em `GET /api/market/search?q=...` no grupo **"Busca Global (B3 · EUA · Cripto)"**. Tocar abre diretamente o Raio-X do ticker via GoRouter.
   - **Explorar Mercado (`ScreenerView`):** Switch segmentado **`Base Fundamentalista (22)` | `Catálogo Aberto (B3 · EUA · Cripto)`**. Na aba Catálogo Aberto, exibir filtros de mercado (`Todos`, `Ações BR`, `FIIs`, `ETFs`, `BDRs`, `EUA`, `Cripto`), busca live, paginação e abertura direta no Raio-X. Se a busca na Base Fundamentalista retornar vazio, oferecer CTA direto para pesquisar no Catálogo Aberto.
   - **Meus Ativos & Raio-X (`AtivosView`):** Se o ticker selecionado não estiver na base estática de 22 ativos, carregar automaticamente `GET /api/market/profile/:ticker` em cache de memória, exibir estado de carregamento elegante e renderizar o Raio-X completo (incluindo logo via `/api/market/logo/:ticker` e lista real de proventos/splits).
   - **Quick Composer (`+ Transação`):** Campo de ticker com autocomplete conectado a `/api/market/search`, preenchendo automaticamente classe (`Ações BR`, `FIIs`, `ETFs`, `BDRs`, `Stocks EUA`, `Cripto`), moeda (`BRL`/`USD`) e nome ao selecionar qualquer papel.

---

## 2. Motor Determinístico de Consolidação (Ledger Replay Engine)

Referência Dart pronta em: `openspec/antigravity/reference/cnt_corporate_events_engine.dart` (espelho 1:1 de `src/utils/corporateEventsEngine.ts`).

### Regras Inegociáveis do Replay Cronológico
1. **Ordem de execução por ticker:**
   - Ordenar compras/vendas e eventos corporativos pela data (`YYYY-MM-DD`). Na mesma data, aplicar `Compra`/`Venda` (`order: 0`) **antes** de `split`/`bonus`/`dividend`/`jcp` (`order: 1`).
2. **Desdobramentos, Agrupamentos e Bonificações (`split` | `bonus`):**
   - Fator `f = numerator / denominator`.
   - `qtyAfter = qtyBefore * f` e `avgPriceAfter = avgPriceBefore / f`.
   - **Invariante:** Custo total investido (`qty * avgPrice`) permanece preservado antes e depois do evento.
3. **Proventos (`dividend` | `jcp`):**
   - Base de custódia exata na `exDate` (data-com): `grossBrl = runningQty * amountPerShare * fxRate` (`fxRate = usdBrlRate` para ativos em `USD`, `1.0` para `BRL`).
   - Imposto padrão: `15%` para `jcp`, `0%` para `dividend` (respeitando `taxRatePct` ou `totalOverrideBrl` se ajustado pelo usuário).
   - Transações manuais de renda (`Dividendo`, `Rendimento`, `JCP`) no extrato só são somadas se não houver evento automático já computado no mesmo `ticker + YYYY-MM` (evitando contagem dupla).
4. **Sobreposição de Ajustes Manuais (`CorporateEventOverride`):**
   - `ignore`: remove o evento automático do cálculo (pode ser restaurado a qualquer momento).
   - `override`: substitui valor por cota, valor total líquido em BRL, razão de split ou alíquota de IR.
   - `manual`: injeta um evento customizado (ex.: bonificação ou JCP ausente na fonte pública).

---

## 3. Persistência Firestore & Fluxo de Importação "Apenas Transações"

1. **Coleção Firestore:**
   - `/users/{userId}/corporateEventOverrides/{overrideId}` (limite de leitura `200`, `ownerId == uid`, validado em `firestore.rules` e `openspec/contracts/firestore-contract.json` v1.1.0).
   - Novas classes de ativo suportadas em `PortfolioAsset.assetClass`: `"ETFs"`, `"BDRs"`, `"Cripto"`.
2. **Importação Inteligente (`ImportExportModal`):**
   - Toggle ativado por padrão: **"Consolidar automaticamente com a base de mercado (Apenas transações)"**.
   - Ao concluir a importação de compras/vendas, o app busca cotações (`/api/market/quotes`), perfis desconhecidos (`/api/market/profile/:ticker`) e histórico de eventos (`/api/market/events?tickers=...&range=5y`), aplicando automaticamente os splits nas posições e populando a matriz de proventos na aba **Proventos & Extrato**.
3. **Aba `Eventos (Splits & Proventos)` em Fluxo de Renda:**
   - KPIs de resumo (`Proventos Auto`, `Splits/Bonificações`, `Ajustes Manuais`).
   - Seletor de ano (`2026`, `2025`, `2024`) alimentando Heatmap, Barras Mensais e Top Pagadores com a matriz real consolidada.
   - Botão **"Sincronizar mercado"** e ações inline por evento (**Editar**, **Ignorar**, **Restaurar**) + modal **+ Evento manual**.
