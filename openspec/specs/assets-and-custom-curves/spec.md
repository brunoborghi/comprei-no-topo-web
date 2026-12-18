# Capability: Meus Ativos, Raio-X Fundamentalista e Previdência/Outros (Curva Anualizada)

## Purpose
Gerencia a carteira de posições, o Raio-X fundamentalista (múltiplos, DRE 5 anos, Graham, Bazin, Checklist 0–100, Análise IA), o catálogo de produtos não mapeados (Previdência Privada VGBL/PGBL, renda fixa customizada) e o Lançamento Rápido com curva de juros anualizada.

## Requirements

### Requirement: Mestre-Detalhe Responsivo de Ativos
On Desktop (`>= 1200px`), `Meus Ativos` MUST display a left filterable asset list alongside the right-hand `SecurityRaioXPane`. On Mobile (`< 768px`), tapping an asset MUST drill into a full-screen detail view with a back navigation header.

#### Scenario: Valuation Graham e Bazin em Dart puro (Domain)
- GIVEN a security has `lpa > 0` and `vpa > 0`
- WHEN the Domain `ComputeValuationUseCase` executes
- THEN `grahamPrice` MUST equal `sqrt(22.5 * lpa * vpa)` and `grahamMarginPct = ((grahamPrice - price) / price) * 100`
- AND GIVEN average 5-year DPS (`avgDps5y > 0`) and desired DY (`desiredDyPct`, default `6%`)
- THEN `bazinPrice` MUST equal `avgDps5y / (desiredDyPct / 100)`.

### Requirement: Lançamento de Previdência Privada / Outros com Curva Anualizada
The Quick Composer MUST offer a dedicated `Outros / Previdência` mode allowing the user to select or register a `CustomProduct` (VGBL, PGBL, Renda Fixa Customizada, Fundo, Outro) and MUST always require and record an annualized `YieldCurveConfig` (`prefixado`, `pct_cdi`, `ipca_plus`, `cdi_plus`) on every transaction.

#### Scenario: Capitalização composta automática por curva de juros
- GIVEN a user records a contribution of `R$ 10.000,00` on a past date with curve `ipca_plus` at `6.5%` (effective annual rate `((1 + ipcaRef) * (1 + 0.065) - 1)`)
- WHEN the Domain `AccrueYieldCurveUseCase` computes the current balance
- THEN it MUST apply daily compounding from contribution date to today and generate the asset's growth sparkline without querying stock exchanges.

### Requirement: Atalho de Importação e Desfazer (Undo)
Recording a transaction MUST update `transactions` and recalculate affected `assets` weights immediately, exposing an Undo action that restores the previous snapshot.

#### Scenario: Registro de compra atualizando preço médio
- GIVEN an asset exists with `quantity = 100` and `avgPrice = 30.00`
- WHEN the user records a `Compra` of `100` shares at `40.00`
- THEN `quantity` MUST become `200`, `avgPrice` MUST become `35.00`, portfolio weights MUST sum to `100%`, and the updated asset and transaction MUST sync to Firestore when signed in.
