import { auth } from '../firebase';
import { apiFetch } from '../services/apiClient';
import { sample, metricLabel, readRisk, type RiskReport } from '../services/observedRisk';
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
  onSaveCerradoNotes: (next: Record<string, number>) => Promise<boolean>;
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

  const [report, setReport] = useState<RiskReport>();
  const [status, setStatus] = useState('Consultando série mensal…');
  const [attempt, setAttempt] = useState(0);
  const owner = auth.currentUser;
  React.useEffect(() => {
    setReport(undefined);
    if (!owner) { setStatus('Entre para consultar o histórico.'); return; }
    const controller = new AbortController();
    const active = () => !controller.signal.aborted && auth.currentUser === owner;
    setStatus('Consultando série mensal…');
    void apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + '/api/v1/portfolio', {signal:controller.signal})
      .then(async response => {
        if (!response.ok) throw new Error();
        const result = readRisk(await response.json(), owner.uid);
        if (!active()) return;
        setReport(result);
        setStatus(result ? '' : 'Sem série verificada para a carteira.');
      }).catch(() => { if (active()) setStatus('Falha ao consultar risco.'); });
    return () => controller.abort();
  }, [owner, attempt]);
  const exposure = report?.rates.reduce((sum,r)=>sum+r.balance,0) ?? 0;
  const covered = report?.rates.reduce((sum,r)=>sum+(r.impact200Bp==null ? 0 : r.balance),0) ?? 0;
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
      if (check.evaluatedCount) next[a.ticker] = Math.max(1, Math.min(10, Math.round(check.score / 10)));
    }
    setDraftNotes(next);
  };

  const handleSaveNotes = async () => {
    if (!await onSaveCerradoNotes(draftNotes)) return;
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
      <CntSectionCard title="Risco da carteira" subtitle={report ? report.from + ' a ' + report.through + ' · Dietz modificado em reais · Revisão ' + report.revision : status}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {(['volatility','sharpe','beta'] as const).map(key => {
            const m = report?.portfolio[key];
            return <div key={key} className="rounded-xl bg-[var(--cnt-elevated)] p-3">
              <div className="text-xs">{{volatility:'Volatilidade anual',sharpe:'Sharpe · CDI',beta:'Beta · IBOV'}[key]}</div>
              <div className="text-2xl font-semibold tnum my-1">{metricLabel(m,key === 'volatility' ? '%' : '')}</div>
              <div className="text-xs">{sample(m)}</div>
            </div>;
          })}
          <div className="rounded-xl bg-[var(--cnt-elevated)] p-3">
            <div className="text-xs">Posições efetivas</div>
            <div className="text-2xl font-semibold my-1">{risk.effectivePositions?.toFixed(1) ?? '—'}</div>
            <div className="text-xs">Pelos pesos atuais</div>
          </div>
        </div>
        {owner && <button type="button" className="mt-3 text-sm underline" onClick={()=>setAttempt(v=>v+1)}>Atualizar histórico</button>}
      </CntSectionCard>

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
                  Restaurar notas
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

      <CntSectionCard title="Correlação entre ativos" subtitle="Retornos verificados nos mesmos meses. Cada par exige pelo menos 12 observações.">
        {!report?.rows.some(r => r.scope === 'instrument') ? <p>{status || 'Sem histórico por instrumento.'}</p> :
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-separate border-spacing-1">
            <thead><tr><th className="text-left p-2">Ativo</th>{report.rows.filter(r=>r.scope==='instrument').map(r=><th key={r.key} className="px-3">{r.key}</th>)}</tr></thead>
            <tbody>{report.rows.filter(r=>r.scope==='instrument').map(r=><tr key={r.key}>
              <th className="p-2 text-left">{r.key}</th>
              {report.rows.filter(c=>c.scope==='instrument').map(c=>{
                const m = report.pairs.find(p=>p.scope==='instrument' && ((p.left===r.key && p.right===c.key)||(p.right===r.key && p.left===c.key)))?.correlation;
                return <td key={c.key} title={sample(m)} className={'p-2 text-center ' + (metricLabel(m)==='—' ? '' : getCorrCellStyle(m!.value!))}>
                  {metricLabel(m)}<div className="text-[10px]">n={m?.n ?? 0}</div></td>;
              })}
            </tr>)}</tbody>
          </table>
          {report.omittedInstruments>0 && <p>Limite de 20 ativos · {report.omittedInstruments} fora da matriz</p>}
        </div>}
      </CntSectionCard>
      {report && <CntSectionCard title="Sensibilidade a juros" subtitle="Choque paralelo de +2 pp. Somente durações modificadas observadas entram na estimativa.">
        {exposure>0 && <p>Cobertura de duração observada · {(100*covered/exposure).toFixed(1)}%</p>}
        {!report.rates.length && <p>Sem exposição identificada.</p>}
        {report.rates.map((r,i)=><p key={i} className="py-2 text-sm">{[r.key,r.indexer??'Indexador ausente',r.maturity??'Vencimento ausente',r.vertex,
          r.impact200Bp == null ? 'Sem duração observada' : r.duration+' anos · '+(-2*r.duration!).toFixed(2)+'% · '+r.source].filter(Boolean).join(' · ')}</p>)}
      </CntSectionCard>}
    </div>
  );
}
