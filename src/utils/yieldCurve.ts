import type { CustomProduct, Transaction, YieldCurveConfig, YieldCurveType } from '../types';

/** Reference macro rates aligned with Focus BCB 2026 baseline */
export const MACRO_REFERENCE_RATES = {
  cdiAnnualPct: 11.65,
  ipcaAnnualPct: 4.42,
  selicAnnualPct: 11.75,
};

export const YIELD_CURVE_LABELS: Record<YieldCurveType, string> = {
  prefixado: 'Taxa Fixa (% a.a.)',
  pct_cdi: '% do CDI',
  ipca_plus: 'IPCA + Taxa (% a.a.)',
  cdi_plus: 'CDI + Spread (% a.a.)',
};

/** Computes effective annualized interest rate (% p.a.) from any curve definition */
export function computeEffectiveAnnualRatePct(curve: YieldCurveConfig): number {
  const rate = Number.isFinite(curve.rateValue) ? Math.max(0, curve.rateValue) : 0;
  switch (curve.curveType) {
    case 'prefixado':
      return Number(rate.toFixed(2));
    case 'pct_cdi':
      return Number(((rate / 100) * MACRO_REFERENCE_RATES.cdiAnnualPct).toFixed(2));
    case 'ipca_plus': {
      const eff =
        ((1 + MACRO_REFERENCE_RATES.ipcaAnnualPct / 100) * (1 + rate / 100) - 1) * 100;
      return Number(eff.toFixed(2));
    }
    case 'cdi_plus': {
      const eff =
        ((1 + MACRO_REFERENCE_RATES.cdiAnnualPct / 100) * (1 + rate / 100) - 1) * 100;
      return Number(eff.toFixed(2));
    }
  }
}

export function formatYieldCurveLabel(curve: YieldCurveConfig): string {
  const fmt = (v: number) =>
    v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  switch (curve.curveType) {
    case 'prefixado':
      return `${fmt(curve.rateValue)}% a.a. (Pré)`;
    case 'pct_cdi':
      return `${curve.rateValue.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do CDI`;
    case 'ipca_plus':
      return `IPCA + ${fmt(curve.rateValue)}% a.a.`;
    case 'cdi_plus':
      return `CDI + ${fmt(curve.rateValue)}% a.a.`;
  }
}

/**
 * Computes compounded balance of a single contribution from isoDate until referenceDate
 * using exact annualized compound interest: amount * (1 + r)^(days / 365).
 */
export function accrueContributionBrl(
  principalBrl: number,
  isoDate: string,
  curve: YieldCurveConfig,
  referenceDate: Date = new Date('2026-12-18T12:00:00Z'),
): { accruedBrl: number; effectiveAnnualPct: number; elapsedDays: number } {
  const effectiveAnnualPct = computeEffectiveAnnualRatePct(curve);
  const parsed = new Date(`${isoDate}T12:00:00Z`);
  const diffMs = Number.isNaN(parsed.getTime())
    ? 0
    : Math.max(0, referenceDate.getTime() - parsed.getTime());
  const elapsedDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const years = elapsedDays / 365;
  const factor = Math.pow(1 + effectiveAnnualPct / 100, years);
  return {
    accruedBrl: Number((principalBrl * factor).toFixed(2)),
    effectiveAnnualPct,
    elapsedDays,
  };
}

/** Builds a smooth 12-point historical curve sparkline for a custom yield-curve asset */
export function buildCurveSparkline(
  investedBrl: number,
  effectiveAnnualPct: number,
): number[] {
  const base = Math.max(100, investedBrl);
  const monthlyRate = Math.pow(1 + effectiveAnnualPct / 100, 1 / 12) - 1;
  return Array.from({ length: 12 }, (_, i) =>
    Number((base * Math.pow(1 + monthlyRate, i)).toFixed(2)),
  );
}

/** Recomputes total invested & accrued balance for a custom product from its ledger history */
export function computeCustomProductPosition(
  product: CustomProduct,
  transactions: Transaction[],
  referenceDate: Date = new Date('2026-12-18T12:00:00Z'),
): {
  investedBrl: number;
  balanceBrl: number;
  changePct: number;
  effectiveAnnualPct: number;
} {
  const relevant = transactions.filter(
    (tx) =>
      (tx.customProductId === product.id || tx.ticker === product.code) &&
      (tx.type === 'Compra' || tx.type === 'Venda'),
  );

  const defaultCurve: YieldCurveConfig = {
    curveType: product.curveType,
    rateValue: product.rateValue,
  };

  if (relevant.length === 0) {
    return {
      investedBrl: 0,
      balanceBrl: 0,
      changePct: 0,
      effectiveAnnualPct: computeEffectiveAnnualRatePct(defaultCurve),
    };
  }

  let investedBrl = 0;
  let balanceBrl = 0;

  for (const tx of relevant) {
    const curve = tx.yieldCurve || defaultCurve;
    if (tx.type === 'Compra') {
      investedBrl += tx.totalBrl;
      balanceBrl += accrueContributionBrl(tx.totalBrl, tx.date, curve, referenceDate).accruedBrl;
    } else if (tx.type === 'Venda') {
      const ratio = balanceBrl > 0 ? Math.min(1, tx.totalBrl / balanceBrl) : 1;
      investedBrl = Math.max(0, investedBrl * (1 - ratio));
      balanceBrl = Math.max(0, balanceBrl - tx.totalBrl);
    }
  }

  const changePct =
    investedBrl > 0 ? Number((((balanceBrl - investedBrl) / investedBrl) * 100).toFixed(2)) : 0;

  return {
    investedBrl: Number(investedBrl.toFixed(2)),
    balanceBrl: Number(balanceBrl.toFixed(2)),
    changePct,
    effectiveAnnualPct: computeEffectiveAnnualRatePct(defaultCurve),
  };
}
