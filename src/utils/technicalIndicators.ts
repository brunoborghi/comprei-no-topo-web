import type { CandleBar } from '../types';

export interface LinePoint {
  time: number;
  value: number;
}

export interface BollingerResult {
  upper: LinePoint[];
  middle: LinePoint[];
  lower: LinePoint[];
}

export interface MacdResult {
  macd: LinePoint[];
  signal: LinePoint[];
  histogram: Array<{ time: number; value: number; color: string }>;
}

/** Simple Moving Average (SMA) */
export function computeSma(bars: CandleBar[], period: number): LinePoint[] {
  if (bars.length < period || period <= 0) return [];
  const out: LinePoint[] = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) {
      sum -= bars[i - period].close;
    }
    if (i >= period - 1) {
      out.push({ time: bars[i].time, value: Number((sum / period).toFixed(4)) });
    }
  }
  return out;
}

/** Exponential Moving Average (EMA) */
export function computeEma(bars: CandleBar[], period: number): LinePoint[] {
  if (bars.length < period || period <= 0) return [];
  const k = 2 / (period + 1);
  let ema = 0;
  for (let i = 0; i < period; i++) {
    ema += bars[i].close;
  }
  ema /= period;

  const out: LinePoint[] = [{ time: bars[period - 1].time, value: Number(ema.toFixed(4)) }];
  for (let i = period; i < bars.length; i++) {
    ema = bars[i].close * k + ema * (1 - k);
    out.push({ time: bars[i].time, value: Number(ema.toFixed(4)) });
  }
  return out;
}

/** Bollinger Bands (default 20, 2σ) */
export function computeBollinger(
  bars: CandleBar[],
  period = 20,
  multiplier = 2,
): BollingerResult {
  if (bars.length < period) return { upper: [], middle: [], lower: [] };
  const upper: LinePoint[] = [];
  const middle: LinePoint[] = [];
  const lower: LinePoint[] = [];

  for (let i = period - 1; i < bars.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += bars[j].close;
    }
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = bars[j].close - mean;
      sq += diff * diff;
    }
    const std = Math.sqrt(sq / period);
    const t = bars[i].time;
    middle.push({ time: t, value: Number(mean.toFixed(4)) });
    upper.push({ time: t, value: Number((mean + multiplier * std).toFixed(4)) });
    lower.push({ time: t, value: Number((mean - multiplier * std).toFixed(4)) });
  }

  return { upper, middle, lower };
}

/** Wilder's Relative Strength Index (RSI 14) */
export function computeRsi(bars: CandleBar[], period = 14): LinePoint[] {
  if (bars.length <= period) return [];
  let gainSum = 0;
  let lossSum = 0;

  for (let i = 1; i <= period; i++) {
    const delta = bars[i].close - bars[i - 1].close;
    if (delta >= 0) gainSum += delta;
    else lossSum += Math.abs(delta);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  const out: LinePoint[] = [];

  const toRsi = (g: number, l: number) => {
    if (l === 0) return 100;
    const rs = g / l;
    return Number((100 - 100 / (1 + rs)).toFixed(2));
  };

  out.push({ time: bars[period].time, value: toRsi(avgGain, avgLoss) });

  for (let i = period + 1; i < bars.length; i++) {
    const delta = bars[i].close - bars[i - 1].close;
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? Math.abs(delta) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out.push({ time: bars[i].time, value: toRsi(avgGain, avgLoss) });
  }

  return out;
}

/** MACD (12, 26, 9) */
export function computeMacd(
  bars: CandleBar[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9,
): MacdResult {
  if (bars.length < slowPeriod + signalPeriod) {
    return { macd: [], signal: [], histogram: [] };
  }

  const fastMap = new Map(computeEma(bars, fastPeriod).map((p) => [p.time, p.value]));
  const slow = computeEma(bars, slowPeriod);
  const macdLine: LinePoint[] = [];

  for (const s of slow) {
    const f = fastMap.get(s.time);
    if (f !== undefined) {
      macdLine.push({ time: s.time, value: Number((f - s.value).toFixed(4)) });
    }
  }

  if (macdLine.length < signalPeriod) {
    return { macd: macdLine, signal: [], histogram: [] };
  }

  const k = 2 / (signalPeriod + 1);
  let sig = 0;
  for (let i = 0; i < signalPeriod; i++) sig += macdLine[i].value;
  sig /= signalPeriod;

  const signalLine: LinePoint[] = [
    { time: macdLine[signalPeriod - 1].time, value: Number(sig.toFixed(4)) },
  ];
  const histogram: Array<{ time: number; value: number; color: string }> = [
    {
      time: macdLine[signalPeriod - 1].time,
      value: Number((macdLine[signalPeriod - 1].value - sig).toFixed(4)),
      color:
        macdLine[signalPeriod - 1].value - sig >= 0
          ? 'rgba(34, 197, 94, 0.55)'
          : 'rgba(239, 68, 68, 0.55)',
    },
  ];

  for (let i = signalPeriod; i < macdLine.length; i++) {
    sig = macdLine[i].value * k + sig * (1 - k);
    const diff = Number((macdLine[i].value - sig).toFixed(4));
    signalLine.push({ time: macdLine[i].time, value: Number(sig.toFixed(4)) });
    histogram.push({
      time: macdLine[i].time,
      value: diff,
      color: diff >= 0 ? 'rgba(34, 197, 94, 0.55)' : 'rgba(239, 68, 68, 0.55)',
    });
  }

  return { macd: macdLine, signal: signalLine, histogram };
}

/** Compact volume formatting (ex: 12,4M / 840K) */
export function formatCompactVolume(vol: number): string {
  if (!Number.isFinite(vol) || vol <= 0) return '—';
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2).replace('.', ',')}B`;
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2).replace('.', ',')}M`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(1).replace('.', ',')}K`;
  return String(Math.round(vol));
}

/** Format market price cleanly depending on symbol type (Index pts, FX 4 decimals, Stock/Crypto) */
export function formatMarketPrice(price: number | null, currency: string, symbol?: string): string {
  if (price === null || !Number.isFinite(price)) return '—';
  if (symbol?.startsWith('^')) {
    return `${price.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} pts`;
  }
  if (symbol?.includes('=X')) {
    return `R$ ${price.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 4 })}`;
  }
  if (currency === 'USD') {
    return `US$ ${price.toLocaleString('pt-BR', {
      minimumFractionDigits: price >= 1000 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `R$ ${price.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
