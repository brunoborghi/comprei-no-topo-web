export type Metric = { value?: number | null; n: number; reason?: string };
type Row = {scope: string; key: string; volatility: Metric; sharpe: Metric; beta: Metric};
export type RiskReport = {
  revision: string; from: string; through: string; source: string;
  portfolio: Row; rows: Row[]; omittedInstruments: number;
  pairs: {scope:string; left:string; right:string; correlation:Metric}[];
  rates: {key:string; indexer?:string; maturity?:string; duration?:number; source?:string; vertex?:string; impact200Bp?:number; balance:number}[];
};

export function metricLabel(m?: Metric, unit = '') {
  if (!m || m.n < 12 || typeof m.value !== 'number' || !Number.isFinite(m.value)) return '—';
  return m.value.toLocaleString('pt-BR', {minimumFractionDigits:2,maximumFractionDigits:2}) + unit;
}

export function sample(m?: Metric) {
  const reason = m?.reason === 'constant_benchmark' ? 'IBOV sem variância'
    : m?.reason === 'constant_excess' ? 'Excesso constante'
    : m?.reason === 'constant_series' ? 'Série constante'
    : metricLabel(m) === '—' ? 'Mínimo de 12 meses' : 'Meses comuns';
  return reason + ' · n=' + (m?.n ?? 0);
}

export function readRisk(snapshot: any, uid: string): RiskReport | undefined {
  const report = snapshot?.risk;
  if (snapshot?.ownerId !== uid || !report?.revision ||
      report.revision !== snapshot?.consolidatedSummary?.returns?.revision ||
      !report.portfolio || !Array.isArray(report.pairs) || !Array.isArray(report.rows) || !Array.isArray(report.rates)) return;
  return report;
}
