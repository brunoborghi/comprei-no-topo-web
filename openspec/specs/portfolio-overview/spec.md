# Capability: Visão Geral Executiva da Carteira

## Purpose
Fornece o painel executivo completo (`visao-geral`) consolidando patrimônio, rentabilidade, dividend yield, score fundamentalista, saúde de risco, maiores altas e baixas do dia, resumo de mercado, progresso FIRE, próximos proventos e alertas disparados.

## Requirements

### Requirement: Faixa de 4 KPIs Executivos
The Overview screen MUST display a 4-KPI summary band:
1. **Patrimônio Total (BRL)** (masked when privacy is active) + valor investido.
2. **Lucro / Variação Acumulada** (BRL e percentual).
3. **Dividend Yield Médio 12m (DY / Renda Projetada)**.
4. **Score Fundamentalista Ponderado (0–100)**.

#### Scenario: Recálculo dinâmico com cotações ao vivo
- GIVEN live quotes are fetched from `GET /api/market/quotes`
- WHEN a listed asset price changes
- THEN the Overview BLoC MUST recalculate `balanceBrl`, `priceChangePct`, `weightPct`, and all 4 KPIs while preserving custom-curve assets (`Previdência / Outros`) untouched by exchange quotes.

### Requirement: Blocos Analíticos de Profundidade
The Overview screen MUST include:
- **Alocação Atual vs Metas por Classe** com editor de metas somando 100% e desvio em pontos percentuais (`p.p.`).
- **Maiores Altas e Baixas do Dia + Top Posições** com atalho direto para abrir o Raio-X ou Gráfico ao Vivo do ativo.
- **Saúde da Carteira**: Volatilidade anual estimada, Índice Sharpe estimado e Índice de Concentração (Top 3 posições).
- **Resumo de Mercado e Notícias**: Ibovespa, Dólar (USD/BRL), S&P 500 e manchetes recentes com atalho para `Notícias e Focus`.
- **Progresso FIRE, Próximos Proventos e Alertas**: Barra de progresso rumo ao número FIRE, resumo de proventos previstos e alertas de preço disparados.

#### Scenario: Edição de metas de alocação com persistência
- GIVEN the user adjusts target percentages across the 6 asset classes
- WHEN the user saves valid targets
- THEN the `PortfolioOverviewBloc` MUST persist `classTargets` locally and sync to `/users/{uid}` in Firestore if signed in.
