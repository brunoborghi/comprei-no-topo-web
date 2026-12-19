import React, { useMemo, useState } from 'react';
import {
  Check,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { formatBrl } from '../data/syntheticData';
import {
  MARKET_UNIVERSE_MAP,
  computeCerradoAllocation,
  computeFundamentalChecklist,
  computePortfolioRiskMetrics,
  getEffectivePrice,
} from '../data/marketUniverse';
import type {
  Asset,
  DensityMode,
  LiveQuoteEntry,
  TransactionType,
} from '../types';
import {
  CntAssetLogo,
  CntInfoHint,
  CntMaskedValue,
  CntSectionCard,
} from '../components/DesignSystem';

export function RiskCerradoView({
  assets,
  liveQuotes,
  cerradoNotes,
  onSaveCerradoNotes,
  onOpenSecurity,
  onOpenComposer,
  density,
}: {
  assets: Asset[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  cerradoNotes: Record<string, number>;
  onSaveCerradoNotes: (next: Record<string, number>) => void;
  onOpenSecurity: (ticker: string) => void;
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType }) => void;
  density: DensityMode;
}) {
  const [draftNotes, setDraftNotes] = useState<Record<string, number>>(cerradoNotes);
  const [contribution, setContribution] = useState<string>('5000');
  const [savedToast, setSavedToast] = useState(false);

  React.useEffect(() => {
    setDraftNotes(cerradoNotes);
  }, [cerradoNotes]);

  const risk = useMemo(() => computePortfolioRiskMetrics(assets), [assets]);

  const parsedContribution = Math.max(0, Number(contribution.replace(',', '.')) || 0);
  const cerradoRows = useMemo(
    () => computeCerradoAllocation(assets, draftNotes, parsedContribution),
    [assets, draftNotes, parsedContribution],
  );

  const isDirty = useMemo(
    () => assets.some((a) => (draftNotes[a.ticker] ?? 5) !== (cerradoNotes[a.ticker] ?? 5)),
    [assets, cerradoNotes, draftNotes],
  );

  const handleImportFromChecklist = () => {
    const next: Record<string, number> = { ...draftNotes };
    for (const a of assets) {
      const sec = MARKET_UNIVERSE_MAP[a.ticker];
      if (!sec) continue;
      const eff = getEffectivePrice(sec, liveQuotes);
      const check = computeFundamentalChecklist(sec, eff.price);
      next[a.ticker] = Math.max(1, Math.min(10, Math.round(check.score / 10)));
    }
    setDraftNotes(next);
  };

  const handleSaveNotes = () => {
    onSaveCerradoNotes(draftNotes);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const getCorrCellStyle = (corr: number) => {
    if (corr >= 0.99) return 'bg-[var(--cnt-elevated)] text-[var(--cnt-text-secondary)]';
    if (corr >= 0.7) return 'bg-[var(--cnt-warning)]/25 text-[var(--cnt-text-primary)] font-semibold';
    if (corr >= 0.4) return 'bg-[var(--cnt-primary)]/20 text-[var(--cnt-text-primary)]';
    if (corr >= 0.1) return 'bg-[var(--cnt-elevated)]/50 text-[var(--cnt-text-secondary)]';
    return 'bg-[var(--cnt-positive)]/22 text-[var(--cnt-positive)] font-semibold';
  };

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-6'}>
      {/* 1. QUANTITATIVE RISK STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--cnt-text-secondary)]">
            <span>Índice de Sharpe</span>
            <CntInfoHint text="Mede retorno excedente sobre a Selic (11,75% a.a.) por unidade de volatilidade. Acima de 0,5 indica boa eficiência risco-retorno." />
          </div>
          <div className="text-2xl font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
            {risk.sharpeRatio.toFixed(2)}
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Base Selic 11,75% a.a.
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="text-xs text-[var(--cnt-text-secondary)]">Volatilidade Anual</div>
          <div className="text-2xl font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
            {risk.annualVolatilityPct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-[var(--cnt-positive)] mt-0.5">
            Risco moderado-equilibrado
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="text-xs text-[var(--cnt-text-secondary)]">Beta vs IBOV</div>
          <div className="text-2xl font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
            {risk.portfolioBeta.toFixed(2)}
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            {risk.portfolioBeta < 0.85 ? 'Mais defensiva que o índice' : 'Sensibilidade próxima ao IBOV'}
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="text-xs text-[var(--cnt-text-secondary)]">Drawdown Máximo (12m)</div>
          <div className="text-2xl font-semibold tnum text-[var(--cnt-warning)] mt-1">
            {risk.maxDrawdownPct.toFixed(2)}%
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Maior queda pico-a-vale
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4 col-span-2 sm:col-span-1">
          <div className="text-xs text-[var(--cnt-text-secondary)]">Diversificação</div>
          <div className="text-2xl font-semibold tnum text-[var(--cnt-positive)] mt-1">
            {risk.diversificationScore}/100
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Baixa correlação média
          </div>
        </div>
      </div>

      {/* 2. DIAGRAMA DO CERRADO — REBALANCEAMENTO INTELIGENTE POR NOTAS (0-10) */}
      <CntSectionCard
        title="Rebalanceamento por Nota — Diagrama do Cerrado"
        subtitle="Atribua notas de 0 a 10 para cada ativo (ou importe do Checklist Fundamentalista) e descubra exatamente onde aportar."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleImportFromChecklist}
              className="min-h-[36px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-primary)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
              <span>Usar notas do Checklist</span>
            </button>
            {isDirty && (
              <>
                <button
                  type="button"
                  onClick={() => setDraftNotes(cerradoNotes)}
                  className="min-h-[36px] px-2.5 rounded-[9px] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-secondary)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Resetar
                </button>
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  className="min-h-[36px] px-3.5 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
                >
                  Salvar notas
                </button>
              </>
            )}
            {savedToast && (
              <span className="text-xs font-medium text-[var(--cnt-positive)] inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                Salvo
              </span>
            )}
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[var(--cnt-elevated)]/55 border border-[var(--cnt-border-subtle)] px-4 py-3">
            <div className="flex items-center gap-3">
              <label htmlFor="cerrado-aporte" className="text-xs font-medium text-[var(--cnt-text-secondary)]">
                Valor do novo aporte (R$):
              </label>
              <input
                id="cerrado-aporte"
                type="number"
                min="0"
                step="500"
                value={contribution}
                onChange={(e) => setContribution(e.target.value)}
                className="w-36 min-h-[36px] px-3 rounded-[8px] bg-[var(--cnt-card)] border border-[var(--cnt-border-strong)] text-sm font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
              />
            </div>
            <span className="text-xs text-[var(--cnt-text-secondary)]">
              O algoritmo prioriza exclusivamente ativos abaixo do peso ideal pela nota (sem vender posições).
            </span>
          </div>

          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full min-w-[820px] text-xs">
              <thead>
                <tr className="border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                  <th className="text-left font-medium py-2.5 px-2">Ativo</th>
                  <th className="text-left font-medium py-2.5 px-2 w-[170px]">Nota (0–10)</th>
                  <th className="text-right font-medium py-2.5 px-2">Peso Atual</th>
                  <th className="text-right font-medium py-2.5 px-2">Peso Ideal</th>
                  <th className="text-right font-medium py-2.5 px-2">Desvio</th>
                  <th className="text-right font-medium py-2.5 px-2">Aporte Sugerido</th>
                  <th className="text-right font-medium py-2.5 px-2">Qtd. Est.</th>
                  <th className="text-right font-medium py-2.5 px-2">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                {cerradoRows.map((row) => (
                  <tr key={row.asset.id} className="hover:bg-[var(--cnt-elevated)]/40">
                    <td className="py-2.5 px-2">
                      <button
                        type="button"
                        onClick={() => onOpenSecurity(row.asset.ticker)}
                        className="flex items-center gap-2.5 text-left cursor-pointer group"
                      >
                        <CntAssetLogo
                          ticker={row.asset.ticker}
                          code={row.asset.brandCode}
                          bg={row.asset.brandBg}
                          fg={row.asset.brandFg}
                          size="sm"
                        />
                        <div>
                          <div className="font-semibold text-[var(--cnt-text-primary)] group-hover:text-[var(--cnt-accent)]">
                            {row.asset.ticker}
                          </div>
                          <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                            {row.asset.assetClass}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={10}
                          step={1}
                          aria-label={`Nota de ${row.asset.ticker}`}
                          value={row.note}
                          onChange={(e) =>
                            setDraftNotes((prev) => ({
                              ...prev,
                              [row.asset.ticker]: Number(e.target.value),
                            }))
                          }
                          className="w-24 accent-[var(--cnt-primary)] cursor-pointer"
                        />
                        <span className="w-7 text-right font-semibold text-[var(--cnt-text-primary)]">
                          {row.note}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right text-[var(--cnt-text-secondary)]">
                      {row.currentWeightPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-[var(--cnt-text-primary)]">
                      {row.idealWeightPct.toFixed(1)}%
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-medium ${
                        row.diffPp < -0.5
                          ? 'text-[var(--cnt-warning)]'
                          : row.diffPp > 0.5
                            ? 'text-[var(--cnt-info)]'
                            : 'text-[var(--cnt-positive)]'
                      }`}
                    >
                      {row.diffPp > 0 ? '+' : ''}
                      {row.diffPp.toFixed(1)} pp
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold">
                      {row.buyBrl > 1 ? (
                        <span className="text-[var(--cnt-positive)]">
                          <CntMaskedValue value={formatBrl(row.buyBrl)} placeholder="R$ •••" />
                        </span>
                      ) : (
                        <span className="text-[var(--cnt-text-secondary)]">Aguardar</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[var(--cnt-text-primary)]">
                      {row.buyBrl > 1 ? (
                        <CntMaskedValue value={`~${row.estimatedUnits} un.`} placeholder="•• un." />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {row.buyBrl > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenComposer({ ticker: row.asset.ticker, type: 'Compra' })
                          }
                          className="min-h-[30px] px-2.5 rounded-[7px] bg-[var(--cnt-primary)]/14 hover:bg-[var(--cnt-primary)] hover:text-white text-[var(--cnt-accent)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Comprar</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </CntSectionCard>

      {/* 3. CORRELATION MATRIX HEATMAP */}
      <CntSectionCard
        title="Matriz de Correlação entre Ativos da Carteira"
        subtitle="Valores próximos a +1,00 movem-se juntos (risco concentrado); valores próximos a 0 ou negativos oferecem proteção."
      >
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full min-w-[660px] border-separate border-spacing-1 text-[11px] tnum">
            <thead>
              <tr className="text-[var(--cnt-text-secondary)]">
                <th className="text-left py-1.5 px-2">Ativo</th>
                {risk.correlationMatrix.map((c) => (
                  <th key={c.ticker} className="text-center font-medium py-1.5 px-1">
                    {c.ticker}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {risk.correlationMatrix.map((row) => (
                <tr key={row.ticker}>
                  <td className="font-semibold text-[var(--cnt-text-primary)] py-1.5 px-2">
                    {row.ticker}
                  </td>
                  {row.values.map((cell) => (
                    <td key={cell.ticker} className="p-0">
                      <div
                        className={`min-h-[34px] rounded-[7px] flex items-center justify-center ${getCorrCellStyle(
                          cell.corr,
                        )}`}
                      >
                        {cell.corr.toFixed(2)}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 pt-3 border-t border-[var(--cnt-border-subtle)] flex flex-wrap items-center gap-4 text-[11px] text-[var(--cnt-text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[var(--cnt-positive)]/25" />
            Proteção / Descorrelacionado (&lt; 0,10)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[var(--cnt-primary)]/20" />
            Moderada (0,40 – 0,69)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[var(--cnt-warning)]/25" />
            Alta correlação (≥ 0,70)
          </span>
        </div>
      </CntSectionCard>
    </div>
  );
}
