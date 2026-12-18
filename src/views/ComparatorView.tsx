import React, { useMemo, useState } from 'react';
import { Award, Plus, X } from 'lucide-react';
import { formatCurrency } from '../data/syntheticData';
import {
  MARKET_UNIVERSE,
  MARKET_UNIVERSE_MAP,
  computeFundamentalChecklist,
  computeValuation,
  getEffectivePrice,
} from '../data/marketUniverse';
import type { DensityMode, LiveQuoteEntry } from '../types';
import { CntAssetLogo, CntSectionCard } from '../components/DesignSystem';

interface MetricSpec {
  id: string;
  group: string;
  label: string;
  direction: 'higher' | 'lower';
  extract: (entry: EnrichedEntry) => number | null;
  format: (val: number | null, currency: 'BRL' | 'USD') => string;
}

interface EnrichedEntry {
  ticker: string;
  sec: (typeof MARKET_UNIVERSE)[number];
  price: number;
  pvp: number | null;
  val: ReturnType<typeof computeValuation>;
  check: ReturnType<typeof computeFundamentalChecklist>;
}

const COMPARE_METRICS: MetricSpec[] = [
  {
    id: 'score',
    group: 'Qualidade & Valuation',
    label: 'Score Fundamentalista (0–100)',
    direction: 'higher',
    extract: (e) => e.check.score,
    format: (v) => (v !== null ? `${v} pts` : 'N/D'),
  },
  {
    id: 'bazinMargin',
    group: 'Qualidade & Valuation',
    label: 'Margem Preço Teto Bazin (6%)',
    direction: 'higher',
    extract: (e) => e.val.bazinMarginPct,
    format: (v) => (v !== null ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : 'N/D'),
  },
  {
    id: 'grahamMargin',
    group: 'Qualidade & Valuation',
    label: 'Margem Valor Justo Graham',
    direction: 'higher',
    extract: (e) => e.val.grahamMarginPct,
    format: (v) => (v !== null ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : 'N/D'),
  },
  {
    id: 'pl',
    group: 'Múltiplos',
    label: 'P/L',
    direction: 'lower',
    extract: (e) => e.sec.fundamentals.pl,
    format: (v) => (v !== null ? `${v.toFixed(1)}x` : 'N/D'),
  },
  {
    id: 'pvp',
    group: 'Múltiplos',
    label: 'P/VP',
    direction: 'lower',
    extract: (e) => e.pvp,
    format: (v) => (v !== null ? `${v.toFixed(2)}x` : 'N/D'),
  },
  {
    id: 'evEbitda',
    group: 'Múltiplos',
    label: 'EV / EBITDA',
    direction: 'lower',
    extract: (e) => e.sec.fundamentals.evEbitda,
    format: (v) => (v !== null ? `${v.toFixed(1)}x` : 'N/D'),
  },
  {
    id: 'dy12m',
    group: 'Proventos & Rentabilidade',
    label: 'Dividend Yield (12m)',
    direction: 'higher',
    extract: (e) => e.sec.fundamentals.dy12m,
    format: (v) => (v !== null ? `${v.toFixed(2)}%` : 'N/D'),
  },
  {
    id: 'roe',
    group: 'Proventos & Rentabilidade',
    label: 'ROE',
    direction: 'higher',
    extract: (e) => e.sec.fundamentals.roePct,
    format: (v) => (v !== null ? `${v.toFixed(1)}%` : 'N/D'),
  },
  {
    id: 'roic',
    group: 'Proventos & Rentabilidade',
    label: 'ROIC',
    direction: 'higher',
    extract: (e) => e.sec.fundamentals.roicPct,
    format: (v) => (v !== null ? `${v.toFixed(1)}%` : 'N/D'),
  },
  {
    id: 'netMargin',
    group: 'Proventos & Rentabilidade',
    label: 'Margem Líquida',
    direction: 'higher',
    extract: (e) => e.sec.fundamentals.margemLiquidaPct,
    format: (v) => (v !== null ? `${v.toFixed(1)}%` : 'N/D'),
  },
  {
    id: 'debt',
    group: 'Endividamento & Crescimento',
    label: 'Dívida Líq. / EBITDA',
    direction: 'lower',
    extract: (e) => e.sec.fundamentals.divLiqEbitda,
    format: (v) => (v !== null ? `${v.toFixed(2)}x` : 'N/D'),
  },
  {
    id: 'cagrRev',
    group: 'Endividamento & Crescimento',
    label: 'CAGR Receitas (5a)',
    direction: 'higher',
    extract: (e) => e.sec.fundamentals.cagrReceita5aPct,
    format: (v) => (v !== null ? `${v.toFixed(1)}%` : 'N/D'),
  },
  {
    id: 'cagrNet',
    group: 'Endividamento & Crescimento',
    label: 'CAGR Lucros (5a)',
    direction: 'higher',
    extract: (e) => e.sec.fundamentals.cagrLucro5aPct,
    format: (v) => (v !== null ? `${v.toFixed(1)}%` : 'N/D'),
  },
  {
    id: 'vol',
    group: 'Risco',
    label: 'Volatilidade Anualizada',
    direction: 'lower',
    extract: (e) => e.sec.annualVolatilityPct,
    format: (v) => (v !== null ? `${v.toFixed(1)}%` : 'N/D'),
  },
  {
    id: 'beta',
    group: 'Risco',
    label: 'Beta vs IBOV',
    direction: 'lower',
    extract: (e) => e.sec.beta,
    format: (v) => (v !== null ? v.toFixed(2) : 'N/D'),
  },
];

export function ComparatorView({
  compareTickers,
  onSetCompareTickers,
  liveQuotes,
  onOpenSecurity,
  density,
}: {
  compareTickers: string[];
  onSetCompareTickers: (next: string[]) => void;
  liveQuotes: Record<string, LiveQuoteEntry>;
  onOpenSecurity: (ticker: string) => void;
  density: DensityMode;
}) {
  const [addTicker, setAddTicker] = useState<string>('PETR4');

  const entries = useMemo<EnrichedEntry[]>(() => {
    return compareTickers
      .map((t) => MARKET_UNIVERSE_MAP[t])
      .filter(Boolean)
      .map((sec) => {
        const eff = getEffectivePrice(sec, liveQuotes);
        const pvp =
          sec.fiiMetrics && sec.fiiMetrics.vpPorCota > 0
            ? Number((eff.price / sec.fiiMetrics.vpPorCota).toFixed(2))
            : sec.fundamentals.pvp;
        return {
          ticker: sec.ticker,
          sec,
          price: eff.price,
          pvp,
          val: computeValuation(sec, eff.price, 6),
          check: computeFundamentalChecklist(sec, eff.price, 6),
        };
      });
  }, [compareTickers, liveQuotes]);

  const availableToAdd = useMemo(
    () => MARKET_UNIVERSE.filter((s) => !compareTickers.includes(s.ticker)),
    [compareTickers],
  );

  // Tally how many metrics each ticker wins
  const winCounts = useMemo(() => {
    const counts: Record<string, number> = Object.fromEntries(
      entries.map((e) => [e.ticker, 0]),
    );
    if (entries.length < 2) return counts;

    for (const metric of COMPARE_METRICS) {
      const valid = entries
        .map((e) => ({ ticker: e.ticker, val: metric.extract(e) }))
        .filter((x): x is { ticker: string; val: number } => x.val !== null);
      if (valid.length < 2) continue;
      const bestVal =
        metric.direction === 'higher'
          ? Math.max(...valid.map((v) => v.val))
          : Math.min(...valid.map((v) => v.val));
      valid.filter((v) => v.val === bestVal).forEach((v) => {
        counts[v.ticker] = (counts[v.ticker] || 0) + 1;
      });
    }
    return counts;
  }, [entries]);

  const handleAdd = () => {
    if (compareTickers.length >= 4 || !addTicker) return;
    if (!compareTickers.includes(addTicker)) {
      const next = [...compareTickers, addTicker];
      onSetCompareTickers(next);
      const nextFirst = MARKET_UNIVERSE.find((s) => !next.includes(s.ticker));
      if (nextFirst) setAddTicker(nextFirst.ticker);
    }
  };

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-6'}>
      <CntSectionCard
        title="Comparador Lado a Lado (até 4 ativos)"
        subtitle="O melhor indicador em cada linha é destacado automaticamente para acelerar sua decisão."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSetCompareTickers(['ITUB4', 'BBAS3', 'BBSE3'])}
              className="min-h-[34px] px-2.5 rounded-[8px] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
            >
              Bancos & Seguros
            </button>
            <button
              type="button"
              onClick={() => onSetCompareTickers(['HGLG11', 'BTLG11', 'XPML11', 'MXRF11'])}
              className="min-h-[34px] px-2.5 rounded-[8px] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
            >
              Top FIIs
            </button>
            <button
              type="button"
              onClick={() => onSetCompareTickers(['AAPL', 'MSFT', 'VOO', 'SCHD'])}
              className="min-h-[34px] px-2.5 rounded-[8px] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
            >
              Exterior EUA
            </button>
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {entries.map((entry) => (
            <div
              key={entry.ticker}
              className="rounded-[12px] bg-[var(--cnt-elevated)]/70 border border-[var(--cnt-border-subtle)] px-3 py-2 flex items-center gap-2.5"
            >
              <CntAssetLogo
                ticker={entry.ticker}
                code={entry.sec.brandCode}
                bg={entry.sec.brandBg}
                fg={entry.sec.brandFg}
                size="sm"
              />
              <div className="text-xs">
                <button
                  type="button"
                  onClick={() => onOpenSecurity(entry.ticker)}
                  className="font-semibold text-[var(--cnt-text-primary)] hover:text-[var(--cnt-accent)] cursor-pointer"
                >
                  {entry.ticker}
                </button>
                <div className="text-[11px] text-[var(--cnt-text-secondary)] tnum">
                  {winCounts[entry.ticker] || 0} vitórias
                </div>
              </div>
              {entries.length > 2 && (
                <button
                  type="button"
                  onClick={() =>
                    onSetCompareTickers(compareTickers.filter((t) => t !== entry.ticker))
                  }
                  aria-label={`Remover ${entry.ticker}`}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}

          {compareTickers.length < 4 && availableToAdd.length > 0 && (
            <div className="flex items-center gap-1.5">
              <select
                value={addTicker}
                onChange={(e) => setAddTicker(e.target.value)}
                aria-label="Selecionar ativo para comparar"
                className="min-h-[40px] px-2.5 rounded-[10px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
              >
                {availableToAdd.map((s) => (
                  <option key={s.ticker} value={s.ticker}>
                    {s.ticker} — {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAdd}
                className="min-h-[40px] px-3 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar</span>
              </button>
            </div>
          )}
        </div>
      </CntSectionCard>

      {/* Side-by-Side Comparison Matrix */}
      <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] overflow-x-auto">
        <table className="w-full min-w-[680px] text-xs">
          <thead>
            <tr className="border-b border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/45">
              <th className="text-left font-medium py-3 px-4 text-[var(--cnt-text-secondary)] w-[240px]">
                Indicador
              </th>
              {entries.map((entry) => (
                <th key={entry.ticker} className="text-right py-3 px-4">
                  <button
                    type="button"
                    onClick={() => onOpenSecurity(entry.ticker)}
                    className="font-semibold text-sm text-[var(--cnt-text-primary)] hover:text-[var(--cnt-accent)] cursor-pointer"
                  >
                    {entry.ticker}
                  </button>
                  <div className="text-[11px] font-normal text-[var(--cnt-text-secondary)] tnum">
                    {formatCurrency(entry.price, entry.sec.currency)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
            {COMPARE_METRICS.map((metric) => {
              const vals = entries.map((e) => metric.extract(e));
              const numericVals = vals.filter((v): v is number => v !== null);
              const best =
                numericVals.length >= 2
                  ? metric.direction === 'higher'
                    ? Math.max(...numericVals)
                    : Math.min(...numericVals)
                  : null;

              return (
                <tr key={metric.id} className="hover:bg-[var(--cnt-elevated)]/35">
                  <td className="py-2.5 px-4 text-[var(--cnt-text-secondary)]">
                    <span className="font-medium text-[var(--cnt-text-primary)]">
                      {metric.label}
                    </span>
                  </td>
                  {entries.map((entry, idx) => {
                    const val = vals[idx];
                    const isBest = best !== null && val !== null && val === best;
                    return (
                      <td
                        key={entry.ticker}
                        className={`py-2.5 px-4 text-right ${
                          isBest
                            ? 'text-[var(--cnt-positive)] font-semibold bg-[var(--cnt-positive)]/6'
                            : 'text-[var(--cnt-text-primary)]'
                        }`}
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          {isBest && <Award className="w-3.5 h-3.5 shrink-0" />}
                          <span>{metric.format(val, entry.sec.currency)}</span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
