# Capability: Proventos, Indicadores de Renda e Extrato

## Purpose
Consolida toda a renda passiva recebida (Dividendos, JCP, Rendimentos de FIIs) com comparativos ano a ano (YoY), Yield on Cost vs Dividend Yield, ranking de pagadores, matriz mensal e extrato completo filtrável de movimentações.

## Requirements

### Requirement: Análise Comparativa de Proventos
The `Proventos e Extrato` workspace MUST provide:
- Total acumulado 12m, média mensal, crescimento YoY (%), Yield on Cost (YoC) vs Dividend Yield (DY) médio e projeção anual.
- Gráfico comparativo multi-ano (ano atual vs ano anterior mês a mês) com barras limpas sem bordas arredondadas no meio de séries empilhadas.
- Ranking de maiores pagadores e distribuição por classe de ativo.
- Matriz mensal de proventos por ativo com escala de calor (`heat0` a `heat5` dos Design Tokens).

#### Scenario: Filtragem de extrato por grupo e busca textual
- GIVEN the user switches to the `Extrato` tab and filters by group (`Negociação`, `Renda`, `Fluxo externo`, `Custo`) or ticker search
- WHEN the filter state updates in `DividendsLedgerBloc`
- THEN the ledger MUST update synchronously showing date, type, ticker, quantity, unit price, total BRL, fees, yield curve (when applicable), and notes.
