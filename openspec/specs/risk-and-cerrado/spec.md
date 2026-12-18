# Capability: Risco, Correlação e Diagrama do Cerrado

## Purpose
Avalia risco quantitativo da carteira (volatilidade anualizada, beta ponderado, Índice Sharpe estimado, matriz de correlação entre grupos de ativos) e fornece o Diagrama do Cerrado para rebalanceamento disciplinado por nota (1 a 10).

## Requirements

### Requirement: Métricas Quantitativas de Risco (Domain Puro)
The Domain layer MUST calculate weighted portfolio volatility, portfolio beta, estimated Sharpe ratio (using reference Selic/CDI rate), and class/group concentration deterministically from current portfolio weights and security risk attributes.

#### Scenario: Recálculo de risco ao alterar composição da carteira
- GIVEN the user adds or sells an asset
- WHEN `RiskCerradoBloc` computes risk metrics
- THEN weighted volatility, beta, and Sharpe MUST recalculate with zero network dependency.

### Requirement: Diagrama do Cerrado e Sugestão de Aporte
The system MUST allow assigning a conviction score (`1` to `10`) to each portfolio asset, persisting `cerradoNotes` in `/users/{uid}`, and computing ideal target weights proportional to score (`score / sum(scores)`) to suggest where to allocate a new cash contribution.

#### Scenario: Simulação de novo aporte pelo Diagrama do Cerrado
- GIVEN the user enters a new contribution amount (e.g., `R$ 5.000,00`)
- WHEN the allocation engine runs
- THEN it MUST prioritize assets with the largest negative gap between ideal score weight and current portfolio weight, never recommending negative buys.
