import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  CloudUpload,
  Database,
  ExternalLink,
  FileArchive,
  Loader2,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  fetchCvmFinancials,
  fetchDumpStatus,
  fetchInvestorFlow,
  fetchTreasurySnapshot,
  formatMarketSourceLabel,
  syncMarketSnapshotsToFirestore,
  uploadDumpFile,
  type CvmFinancialsPayload,
  type DumpDatasetKey,
  type DumpStatusSummary,
  type InvestorFlowPayload,
  type MacroSnapshotPayload,
  type TreasuryBondItem,
  type TreasurySnapshotPayload,
} from '../services/marketIntelligenceApi';
import { CntSectionCard } from './DesignSystem';
import type { TransactionType, ViewportMode } from '../types';

function formatPtBrDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const clean = iso.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return clean;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatBrlCompact(val: number | null | undefined): string {
  const safe = Number.isFinite(val) ? Number(val) : 0;
  return safe.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatBn(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/D';
  return `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bi`;
}

function formatFlowMn(val: number | null | undefined): string {
  const safe = Number.isFinite(val) ? Number(val) : 0;
  const sign = safe > 0 ? '+' : '';
  if (Math.abs(safe) >= 1000) {
    return `${sign}R$ ${(safe / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bi`;
  }
  return `${sign}R$ ${safe.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} Mi`;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function isSafeExternalUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/* ============================================================================
 * 1. ETTJ YIELD CURVE + LIVE BCB RATES PANEL (embedded in Boletim Focus tab)
 * ============================================================================ */
export function YieldCurveAndRatesSection({
  macro,
  loading,
  error,
  onRefresh,
  viewportMode,
}: {
  macro: MacroSnapshotPayload | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  viewportMode: ViewportMode;
}) {
  const isMobile = viewportMode === 'mobile';
  const [curveMode, setCurveMode] = useState<'ambas' | 'pre' | 'ipca'>('ambas');

  if (loading && !macro) {
    return (
      <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-6 flex items-center justify-center gap-2 text-xs text-[var(--cnt-text-secondary)]">
        <Loader2 className="w-4 h-4 animate-spin text-[var(--cnt-accent)]" />
        <span>Consultando taxas oficiais do Banco Central (SGS/Focus) e curva ETTJ...</span>
      </div>
    );
  }

  if (error && !macro) {
    return (
      <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[var(--cnt-negative)]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="min-h-[36px] px-3.5 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!macro) return null;

  return (
    <div className="space-y-4">
      {Object.entries(macro.rateSources??{}).map(([key,s])=><p className="text-xs" key={key}>{key} · {s.source} · {s.referenceDate??"N/D"} · {s.state}</p>)}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Meta Selic (BCB 432)', value: macro.currentRates?.selicPct == null ? 'N/D' : `${(macro.currentRates?.selicPct ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}% a.a.` },
          { label: 'Taxa CDI (BCB 4389)', value: macro.currentRates?.cdiPct == null ? 'N/D' : `${(macro.currentRates?.cdiPct ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}% a.a.` },
          { label: 'IPCA 12m (BCB 13522)', value: macro.currentRates?.ipca12mPct == null ? 'N/D' : `${(macro.currentRates?.ipca12mPct ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}%` },
          { label: 'Dólar PTAX (BCB 1)', value: macro.currentRates?.usdBrl == null ? 'N/D' : `R$ ${(macro.currentRates?.usdBrl ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 4 })}` },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] px-4 py-3.5"
          >
            <div className="text-[11px] text-[var(--cnt-text-secondary)]">{item.label}</div>
            <div className="mt-1 text-lg font-semibold tnum text-[var(--cnt-text-primary)]">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* ETTJ Yield Curve Chart */}
      <CntSectionCard
        title="Curva de Juros (ETTJ Pré vs. Juro Real IPCA+)"
        subtitle={`Fonte: ${formatMarketSourceLabel(macro.source)} · Ref. ${formatPtBrDate(macro.referenceDate)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 rounded-[9px] bg-[var(--cnt-elevated)]">
              {(
                [
                  { id: 'ambas', label: 'Pré + IPCA+' },
                  { id: 'pre', label: 'ETTJ Pré' },
                  { id: 'ipca', label: 'ETTJ IPCA+' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCurveMode(opt.id)}
                  className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    curveMode === opt.id
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Atualizar macro e curva ETTJ"
              className="min-h-[34px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] bg-[var(--cnt-card)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          </div>
        }
      >
        <div className="w-full touch-pan-y" style={{ height: isMobile ? 220 : 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={macro.yieldCurves} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--cnt-border-subtle)" />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={['auto', 'auto']}
                tickFormatter={(v: number) => `${v.toFixed(1)}%`}
                tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={52}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--cnt-elevated)',
                  borderColor: 'var(--cnt-border-strong)',
                  borderRadius: 12,
                  fontSize: 12,
                  color: 'var(--cnt-text-primary)',
                }}
                formatter={(val: unknown, name: unknown) => [
                  `${Number(val || 0).toFixed(2)}% a.a.`,
                  name === 'preRatePct'
                    ? 'ETTJ Prefixada'
                    : name === 'ipcaRealRatePct'
                      ? 'ETTJ IPCA+ (Real)'
                      : 'Inflação Implícita',
                ]}
              />
              {(curveMode === 'ambas' || curveMode === 'pre') && (
                <Line
                  type="monotone"
                  dataKey="preRatePct"
                  stroke="#8B5CF6"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#8B5CF6' }}
                />
              )}
              {(curveMode === 'ambas' || curveMode === 'ipca') && (
                <Line
                  type="monotone"
                  dataKey="ipcaRealRatePct"
                  stroke="#34D399"
                  strokeWidth={2.2}
                  dot={{ r: 3, fill: '#34D399' }}
                />
              )}
              {curveMode === 'ambas' && (
                <Line
                  type="monotone"
                  dataKey="impliedInflationPct"
                  stroke="#38BDF8"
                  strokeWidth={1.75}
                  strokeDasharray="4 3"
                  dot={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 pt-3 border-t border-[var(--cnt-border-subtle)] flex flex-wrap items-center gap-4 text-[11px] text-[var(--cnt-text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#8B5CF6]" />
            ETTJ Pré (% a.a.)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#34D399]" />
            ETTJ IPCA+ (Juro Real)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 border-t border-dashed border-[#38BDF8]" />
            Inflação Implícita
          </span>
        </div>
      </CntSectionCard>
    </div>
  );
}

/* ============================================================================
 * 2. TESOURO DIRETO (GOV.BR PUBLIC) + B3 INVESTOR FLOW PANEL
 * ============================================================================ */
export function TreasuryAndFlowPanel({
  viewportMode,
  onOpenComposer,
  onDataLoaded,
}: {
  viewportMode: ViewportMode;
  onOpenComposer?: (opts?: { ticker?: string; type?: TransactionType }) => void;
  onDataLoaded?: (data: { treasury?: TreasurySnapshotPayload; flow?: InvestorFlowPayload }) => void;
}) {
  const isMobile = viewportMode === 'mobile';

  const [treasury, setTreasury] = useState<TreasurySnapshotPayload | null>(null);
  const [treasuryLoading, setTreasuryLoading] = useState(true);
  const [treasuryError, setTreasuryError] = useState<string | null>(null);
  const [bondFilter, setBondFilter] = useState<'Todos' | TreasuryBondItem['category']>('Todos');
  const [bondSearch, setBondSearch] = useState('');

  const [flowRange, setFlowRange] = useState<'30d' | '12m' | '5y'>('12m');
  const [flow, setFlow] = useState<InvestorFlowPayload | null>(null);
  const [flowLoading, setFlowLoading] = useState(true);
  const [flowError, setFlowError] = useState<string | null>(null);

  const loadTreasury = useCallback(async () => {
    setTreasuryLoading(true);
    setTreasuryError(null);
    try {
      const data = await fetchTreasurySnapshot();
      setTreasury(data);
      onDataLoaded?.({ treasury: data });
    } catch (err) {
      setTreasuryError(err instanceof Error ? err.message : 'Erro ao consultar Tesouro Direto.');
    } finally {
      setTreasuryLoading(false);
    }
  }, [onDataLoaded]);

  const latestFlow = useRef(0);
  const loadFlow = useCallback(
    async (range: '30d' | '12m' | '5y') => {
      const id = ++latestFlow.current;
      setFlow(null);
      setFlowLoading(true);
      setFlowError(null);
      try {
        const data = await fetchInvestorFlow(range);
        if (id !== latestFlow.current || range !== data.range) return;
        setFlow(data);
        onDataLoaded?.({ flow: data });
      } catch (err) {
        if (id === latestFlow.current) setFlowError(err instanceof Error ? err.message : 'Erro ao consultar fluxo da B3.');
      } finally {
        if (id === latestFlow.current) setFlowLoading(false);
      }
    },
    [onDataLoaded],
  );

  useEffect(() => {
    void loadTreasury();
  }, [loadTreasury]);

  useEffect(() => {
    void loadFlow(flowRange);
  }, [flowRange, loadFlow]);

  const filteredBonds = useMemo(() => {
    if (!treasury) return [];
    const q = bondSearch.trim().toLowerCase();
    return treasury.bonds.filter((b) => {
      if (bondFilter !== 'Todos' && b.category !== bondFilter) return false;
      if (!q) return true;
      return b.name.toLowerCase().includes(q) || b.annualRateLabel.toLowerCase().includes(q);
    });
  }, [bondFilter, bondSearch, treasury]);

  return (
    <div className="space-y-6">
      {/* SECTION A: B3 INVESTOR FLOW */}
      <CntSectionCard
        title="Fluxo de Investidores na B3 (Estrangeiro · Institucional · Pessoa Física)"
        subtitle={
          flow
            ? `Fonte: ${formatMarketSourceLabel(flow.source)} · ${flow.retained?"Leitura anterior · ":""}${flow.complete?"Janela completa":"Janela parcial"} · R$ milhões · Atualizado em ${formatPtBrDate(flow.updatedAt)}`
            : 'Saldo líquido acumulado de compras menos vendas na B3.'
        }
        action={
          <div className="inline-flex p-0.5 rounded-[9px] bg-[var(--cnt-elevated)]">
            {(
              [
                { id: '30d', label: '30D' },
                { id: '12m', label: '12M' },
                { id: '5y', label: '5A' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setFlowRange(r.id)}
                className={`min-h-[32px] px-3 rounded-[7px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  flowRange === r.id
                    ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                    : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        }
      >
        {flowLoading && !flow ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--cnt-text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--cnt-accent)]" />
            <span>Carregando fluxo de investidores da B3...</span>
          </div>
        ) : flowError && !flow ? (
          <div className="py-8 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--cnt-negative)]">
            <span>{flowError}</span>
            <button
              type="button"
              onClick={() => void loadFlow(flowRange)}
              className="min-h-[36px] px-3.5 rounded-[9px] bg-[var(--cnt-primary)] text-white font-semibold cursor-pointer"
            >
              Tentar novamente
            </button>
          </div>
        ) : flow?.series.length ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: 'Investidor Estrangeiro', val: flow.totalsMn.foreignMn },
                { label: 'Institucional Local', val: flow.totalsMn.institutionalMn },
                { label: 'Pessoa Física', val: flow.totalsMn.individualMn },
              ].map((k) => (
                <div
                  key={k.label}
                  className="rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 px-4 py-3"
                >
                  <div className="text-[11px] text-[var(--cnt-text-secondary)]">{k.label}</div>
                  <div
                    className={`mt-1 text-base font-semibold tnum ${
                      k.val >= 0 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                    }`}
                  >
                    {formatFlowMn(k.val)}
                  </div>
                </div>
              ))}
            </div>

            <div className="w-full touch-pan-y" style={{ height: isMobile ? 220 : 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={flow.series} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--cnt-border-subtle)" />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}B` : `${v}M`)}
                    tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <ReferenceLine y={0} stroke="var(--cnt-border-strong)" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--cnt-elevated)',
                      borderColor: 'var(--cnt-border-strong)',
                      borderRadius: 12,
                      fontSize: 12,
                      color: 'var(--cnt-text-primary)',
                    }}
                    formatter={(val: unknown, name: unknown) => [
                      formatFlowMn(Number(val || 0)),
                      name === 'foreignMn'
                        ? 'Estrangeiro'
                        : name === 'institutionalMn'
                          ? 'Institucional'
                          : 'Pessoa Física',
                    ]}
                  />
                  <Bar dataKey="foreignMn" fill="#34D399" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="institutionalMn" fill="#8B5CF6" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="individualMn" fill="#38BDF8" radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="pt-2 border-t border-[var(--cnt-border-subtle)] flex flex-wrap items-center gap-4 text-[11px] text-[var(--cnt-text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#34D399]" />
                Estrangeiro
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#8B5CF6]" />
                Institucional
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#38BDF8]" />
                Pessoa Física
              </span>
            </div>
          </div>
        ) : null}
      </CntSectionCard>

      {/* SECTION B: REAL TESOURO DIRETO RATES & UNIT PRICES */}
      <CntSectionCard
        title="Tesouro Direto — Taxas e Preços Unitários Oficiais"
        subtitle={
          treasury
            ? `Fonte: ${formatMarketSourceLabel(treasury.source)} · ${treasury.bonds.length} títulos ofertados · Base ${formatPtBrDate(treasury.updatedAt)}`
            : 'Taxas de compra e preços unitários (PU) publicados pelo Tesouro Transparente.'
        }
        action={
          <button
            type="button"
            disabled={treasuryLoading}
            onClick={() => void loadTreasury()}
            className="min-h-[36px] px-3.5 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] bg-[var(--cnt-card)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${treasuryLoading ? 'animate-spin' : ''}`} />
            <span>Atualizar taxas</span>
          </button>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap p-0.5 rounded-[9px] bg-[var(--cnt-elevated)] gap-0.5">
              {(['Todos', 'Selic', 'IPCA+', 'Prefixado', 'Renda+', 'Educa+'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBondFilter(cat)}
                  className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    bondFilter === cat
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={bondSearch}
              onChange={(e) => setBondSearch(e.target.value)}
              placeholder="Filtrar título (ex: 2035, Selic)..."
              className="min-h-[36px] w-full sm:w-64 px-3 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none focus:border-[var(--cnt-primary)]"
            />
          </div>

          {treasuryLoading && !treasury ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--cnt-text-secondary)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--cnt-accent)]" />
              <span>Consultando Tesouro Transparente (Gov.BR)...</span>
            </div>
          ) : treasuryError && !treasury ? (
            <div className="py-8 flex items-center justify-between gap-3 text-xs text-[var(--cnt-negative)]">
              <span>{treasuryError}</span>
              <button
                type="button"
                onClick={() => void loadTreasury()}
                className="min-h-[36px] px-3.5 rounded-[9px] bg-[var(--cnt-primary)] text-white font-semibold cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : filteredBonds.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--cnt-text-secondary)]">
              Nenhum título encontrado para o filtro selecionado.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                    <th className="text-left font-medium py-2.5 px-3">Título Público</th>
                    <th className="text-left font-medium py-2.5 px-3">Vencimento</th>
                    <th className="text-right font-medium py-2.5 px-3">Rentabilidade Anual</th>
                    <th className="text-right font-medium py-2.5 px-3">Preço Unitário (PU)</th>
                    <th className="text-right font-medium py-2.5 px-3">Mínimo</th>
                    {onOpenComposer && <th className="text-right font-medium py-2.5 px-3">Ação</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                  {filteredBonds.map((bond) => (
                    <tr key={bond.id} className="hover:bg-[var(--cnt-elevated)]/35">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[var(--cnt-text-primary)]">{bond.name}</div>
                        <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                          {bond.category} · {bond.priceKind==='buy'?'PU de compra':'PU de referência'} · {bond.provenance?.referenceDate??'N/D'} · Liquidez {bond.liquidity}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[var(--cnt-text-secondary)]">
                        {formatPtBrDate(bond.maturityDate)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[var(--cnt-positive)]">
                        {bond.annualRateLabel}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--cnt-text-primary)]">
                        {formatBrlCompact(bond.unitPriceBrl)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--cnt-text-secondary)]">
                        {formatBrlCompact(bond.minInvestmentBrl)}
                      </td>
                      {onOpenComposer && (
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenComposer({
                                ticker: bond.name.toUpperCase().slice(0, 20),
                                type: 'Compra',
                              })
                            }
                            className="min-h-[30px] px-2.5 rounded-[7px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-primary)] text-[11px] font-semibold text-[var(--cnt-text-primary)] hover:text-[var(--cnt-accent)] cursor-pointer whitespace-nowrap"
                          >
                            Aportar
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </CntSectionCard>
    </div>
  );
}

/* ============================================================================
 * 3. WEEKLY DUMPS INGESTION CENTER (.jsonl.zip) + FIRESTORE CLOUD SYNC
 * ============================================================================ */
export function DumpsIngestionCenter({
  macro,
  treasury,
  investorFlow,
  onDumpsUpdated,
}: {
  macro?: MacroSnapshotPayload | null;
  treasury?: TreasurySnapshotPayload | null;
  investorFlow?: InvestorFlowPayload | null;
  onDumpsUpdated?: () => void;
}) {
  const [status, setStatus] = useState<DumpStatusSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDataset, setSelectedDataset] = useState<DumpDatasetKey | ''>('');
  const [uploading, setUploading] = useState(false);
  const [uploadLog, setUploadLog] = useState<Array<{ file: string; ok: boolean; detail: string }>>([]);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [cloudMessage, setCloudMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDumpStatus();
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar status dos dumps.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setCloudMessage(null);
    const results: Array<{ file: string; ok: boolean; detail: string }> = [];

    for (const file of Array.from(files)) {
      try {
        const res = await uploadDumpFile(file, selectedDataset);
        setStatus(res.status);
        results.push({
          file: file.name,
          ok: true,
          detail: `${res.dataset} · ${(res.recordCount ?? 0).toLocaleString('pt-BR')} registros (${formatBytes(res.bytesStored ?? 0)})`,
        });
      } catch (err) {
        results.push({
          file: file.name,
          ok: false,
          detail: err instanceof Error ? err.message : 'Falha na leitura do arquivo.',
        });
      }
    }

    setUploadLog((prev) => [...results, ...prev].slice(0, 12));
    setUploading(false);
    if (results.some((r) => r.ok)) {
      onDumpsUpdated?.();
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSyncCloud = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setCloudMessage('Faça login com sua conta Google para sincronizar os snapshots no Firestore.');
      return;
    }
    setSyncingCloud(true);
    setCloudMessage(null);
    try {
      const count = await syncMarketSnapshotsToFirestore(uid, {
        macro,
        treasury,
        investorFlow,
        dumpStatus: status,
      });
      setCloudMessage(
        `${count} snapshot(s) compacto(s) sincronizado(s) com segurança no Firestore (Web + Flutter).`,
      );
    } catch (err) {
      setCloudMessage(err instanceof Error ? err.message : 'Erro ao gravar snapshots no Firestore.');
    } finally {
      setSyncingCloud(false);
    }
  };

  return (
    <div className="space-y-5">
      <CntSectionCard
        title="Central de Dados Abertos & Ingestão de Dumps (.jsonl.zip)"
        subtitle="Carregue os dumps semanais do Dados de Mercado uma única vez para consultas locais instantâneas (zero chamadas externas) e sincronize os resumos no Firestore."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingCloud}
              onClick={() => void handleSyncCloud()}
              className="min-h-[36px] px-3.5 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] bg-[var(--cnt-card)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {syncingCloud ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
              )}
              <span>Sincronizar Snapshots na Nuvem</span>
            </button>
            <a
              href="https://www.dadosdemercado.com.br/dumps"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] px-3.5 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Portal de Dumps</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Summary Strip */}
          {status && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--cnt-text-secondary)]">
              <span>
                Datasets carregados:{' '}
                <strong className="text-[var(--cnt-text-primary)] tnum">
                  {status.loadedCount ?? 0} / {status.totalSupported ?? status.datasets?.length ?? 8}
                </strong>
              </span>
              <span>·</span>
              <span>
                Registros indexados:{' '}
                <strong className="text-[var(--cnt-text-primary)] tnum">
                  {(status.totalRecordsIndexed ?? 0).toLocaleString('pt-BR')}
                </strong>
              </span>
              <span>·</span>
              <span>
                Feeds públicos Gov.BR:{' '}
                <strong className="text-[var(--cnt-positive)]">BCB Focus, SGS e Tesouro Transparente ativos</strong>
              </span>
            </div>
          )}

          {cloudMessage && (
            <div className="rounded-[12px] border border-[var(--cnt-border-strong)] bg-[var(--cnt-elevated)]/40 px-4 py-2.5 text-xs text-[var(--cnt-text-primary)] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--cnt-positive)] shrink-0" />
              <span>{cloudMessage}</span>
            </div>
          )}

          {/* Upload Dropzone */}
          <div className="rounded-[14px] border border-dashed border-[var(--cnt-border-strong)] bg-[var(--cnt-elevated)]/25 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[var(--cnt-text-primary)] flex items-center gap-2">
                  <FileArchive className="w-4 h-4 text-[var(--cnt-accent)]" />
                  <span>Importar arquivos .jsonl.zip ou .jsonl (até 50 MB por arquivo)</span>
                </div>
                <p className="text-[11px] text-[var(--cnt-text-secondary)]">
                  Detecção automática pelo nome do arquivo ou estrutura JSONL. Suporta upload múltiplo em lote.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedDataset}
                  onChange={(e) => setSelectedDataset(e.target.value as DumpDatasetKey | '')}
                  className="min-h-[38px] px-3 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                >
                  <option value="">Detectar dataset automaticamente</option>
                  {(status?.datasets || []).map((ds) => (
                    <option key={ds.key} value={ds.key}>
                      {ds.label}
                    </option>
                  ))}
                </select>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".zip,.jsonl,.json"
                  onChange={(e) => void handleFilesSelected(e.target.files)}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[38px] px-4 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Processando...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Selecionar arquivos</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {uploadLog.length > 0 && (
              <div className="pt-3 border-t border-[var(--cnt-border-subtle)] space-y-1.5">
                {uploadLog.map((entry, idx) => (
                  <div
                    key={`${entry.file}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="font-medium text-[var(--cnt-text-primary)]">{entry.file}</span>
                    <span
                      className={
                        entry.ok ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                      }
                    >
                      {entry.detail}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 8 Supported Datasets Table */}
          {loading && !status ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--cnt-text-secondary)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--cnt-accent)]" />
              <span>Consultando catálogo de snapshots do servidor...</span>
            </div>
          ) : error && !status ? (
            <div className="py-6 flex items-center justify-between gap-2 text-xs text-[var(--cnt-negative)]">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadStatus()}
                className="min-h-[34px] px-3 rounded-[8px] bg-[var(--cnt-primary)] text-white font-semibold cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : status ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                    <th className="text-left font-medium py-2.5 px-3">Dataset</th>
                    <th className="text-left font-medium py-2.5 px-3">Estado</th>
                    <th className="text-right font-medium py-2.5 px-3">Registros</th>
                    <th className="text-right font-medium py-2.5 px-3">Ativos</th>
                    <th className="text-right font-medium py-2.5 px-3">Atualização</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                  {status.datasets.map((ds) => (
                    <tr key={ds.key} className="hover:bg-[var(--cnt-elevated)]/30">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[var(--cnt-text-primary)]">{ds.label}</div>
                        <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                          {ds.description}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={
                            ds.loaded
                              ? 'font-semibold text-[var(--cnt-positive)]'
                              : 'text-[var(--cnt-text-secondary)]'
                          }
                        >
                          {ds.loaded ? 'Snapshot ativo' : 'Aguardando dump'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--cnt-text-primary)]">
                        {(ds.recordCount ?? 0).toLocaleString('pt-BR')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--cnt-text-secondary)]">
                        {(ds.tickersIndexed ?? 0) > 0 ? (ds.tickersIndexed ?? 0).toLocaleString('pt-BR') : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--cnt-text-secondary)]">
                        {ds.ingestedAt ? formatPtBrDate(ds.ingestedAt) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </CntSectionCard>
    </div>
  );
}

/* ============================================================================
 * 4. CVM 10-YEAR FINANCIALS PANEL (embedded in AtivosView Raio-X)
 * ============================================================================ */
export function CvmFinancialsPanel({ ticker }: { ticker: string }) {
  const [data, setData] = useState<CvmFinancialsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subView, setSubView] = useState<'dre' | 'balanco' | 'dfc' | 'docs'>('dre');

  const isB3Candidate = useMemo(() => {
    const clean = ticker.trim().toUpperCase().replace(/\.SA$/, '');
    return /^[A-Z]{4}\d{1,2}$/.test(clean);
  }, [ticker]);

  const load = useCallback(async () => {
    if (!isB3Candidate) {
      setLoading(false);
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCvmFinancials(ticker);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar demonstrativos CVM.');
    } finally {
      setLoading(false);
    }
  }, [isB3Candidate, ticker]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isB3Candidate) return null;

  return (
    <div className="space-y-4 pt-4 border-t border-[var(--cnt-border-subtle)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)] flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--cnt-accent)]" />
            <span>Demonstrativos CVM 10 Anos — DRE, Balanço, DFC & Documentos</span>
          </h3>
          <p className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            {data
              ? `Fonte: ${formatMarketSourceLabel(data.source)} · CVM ${data.cvmCode ?? 'N/D'} · Atualizado em ${formatPtBrDate(data.updatedAt)}`
              : 'Séries anuais padronizadas da CVM alimentadas por dumps locais ou consulta pública.'}
          </p>
        </div>

        <div className="inline-flex p-0.5 rounded-[9px] bg-[var(--cnt-elevated)]">
          {(
            [
              { id: 'dre', label: 'DRE 10a' },
              { id: 'balanco', label: 'Balanço' },
              { id: 'dfc', label: 'Fluxo de Caixa' },
              { id: 'docs', label: 'Docs CVM' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubView(t.id)}
              className={`min-h-[30px] px-2.5 rounded-[7px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                subView === t.id
                  ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                  : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/20 py-8 flex items-center justify-center gap-2 text-xs text-[var(--cnt-text-secondary)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--cnt-accent)]" />
          <span>Carregando série CVM de 10 anos de {ticker}...</span>
        </div>
      ) : error ? (
        <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/20 p-4 flex items-center justify-between gap-3 text-xs text-[var(--cnt-negative)]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-[32px] px-3 rounded-[8px] bg-[var(--cnt-primary)] text-white font-semibold cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      ) : !data ? (
        <div className="rounded-[14px] border border-dashed border-[var(--cnt-border-strong)] p-4 text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
          Demonstrativos CVM de 10 anos ainda não ingeridos para{' '}
          <strong className="text-[var(--cnt-text-primary)]">{ticker}</strong>. Acesse{' '}
          <strong className="text-[var(--cnt-text-primary)]">Notícias & Focus → Central de Dumps</strong> e
          importe <code className="tnum">financial-statements-10y.jsonl.zip</code> para desbloquear todas as
          empresas listadas na B3 sem chamadas externas.
        </div>
      ) : (
        <div className="space-y-4">
          {data.source==='reference' && <p>Referência ilustrativa · sem pontuação</p>}
          {data.fiscalYear && <p>Exercício {data.fiscalYear}</p>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tnum">
            {[
              { label: 'ROE', val: data.ratios.roePct !== null ? `${data.ratios.roePct.toFixed(1)}%` : 'N/D' },
              { label: 'Margem Líq.', val: data.ratios.netMarginPct !== null ? `${data.ratios.netMarginPct.toFixed(1)}%` : 'N/D' },
              {
                label: 'Dív. Líq. / EBITDA',
                val: data.ratios.netDebtToEbitda !== null ? `${data.ratios.netDebtToEbitda.toFixed(2)}x` : 'N/D',
              },
              {
                label: 'CAGR Rec. 5a',
                val:
                  data.ratios.cagrRevenue5yPct !== null
                    ? `${data.ratios.cagrRevenue5yPct >= 0 ? '+' : ''}${data.ratios.cagrRevenue5yPct.toFixed(1)}%`
                    : 'N/D',
              },
            ].map((r) => (
              <div
                key={r.label}
                className="rounded-[10px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 px-3 py-2.5"
              >
                <div className="text-[11px] text-[var(--cnt-text-secondary)]">{r.label}</div>
                <div className="text-sm font-semibold text-[var(--cnt-text-primary)] mt-0.5">{r.val}</div>
              </div>
            ))}
          </div>

          {/* SUBTAB: DRE 10 ANOS */}
          {subView === 'dre' && (
            <div className="space-y-3">
              {data.incomes.length > 0 && (
                <div className="h-[190px] w-full rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/20 p-3 touch-pan-y">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.incomes} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--cnt-border-subtle)" />
                      <XAxis dataKey="year" tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={(v: number) => `${v}B`} tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--cnt-elevated)',
                          borderColor: 'var(--cnt-border-strong)',
                          borderRadius: 10,
                          fontSize: 12,
                          color: 'var(--cnt-text-primary)',
                        }}
                        formatter={(val: unknown, name: unknown) => [
                          formatBn(Number(val || 0)),
                          name === 'revenueBn' ? 'Receita Líquida' : 'Lucro Líquido',
                        ]}
                      />
                      <Bar dataKey="revenueBn" fill="#8B5CF6" fillOpacity={0.65} radius={[4, 4, 0, 0]} maxBarSize={24} />
                      <Bar dataKey="netIncomeBn" fill="#34D399" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[var(--cnt-elevated)]/45 border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                      <th className="text-left font-medium py-2 px-3">Ano</th>
                      <th className="text-right font-medium py-2 px-3">Receita Líq.</th>
                      <th className="text-right font-medium py-2 px-3">EBITDA</th>
                      <th className="text-right font-medium py-2 px-3">Lucro Líq.</th>
                      <th className="text-right font-medium py-2 px-3">Margem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                    {[...data.incomes].reverse().map((row) => (
                      <tr key={row.year} className="hover:bg-[var(--cnt-elevated)]/30">
                        <td className="py-2 px-3 font-semibold text-[var(--cnt-text-primary)]">{row.year}</td>
                        <td className="py-2 px-3 text-right text-[var(--cnt-text-primary)]">{formatBn(row.revenueBn)}</td>
                        <td className="py-2 px-3 text-right text-[var(--cnt-text-secondary)]">{formatBn(row.ebitdaBn)}</td>
                        <td
                          className={`py-2 px-3 text-right font-semibold ${
                            row.netIncomeBn >= 0 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                          }`}
                        >
                          {formatBn(row.netIncomeBn)}
                        </td>
                        <td className="py-2 px-3 text-right text-[var(--cnt-text-secondary)]">
                          {row.netMarginPct==null?'N/D':row.netMarginPct.toFixed(1)+'%'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUBTAB: BALANÇO PATRIMONIAL */}
          {subView === 'balanco' && (
            <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[var(--cnt-elevated)]/45 border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                    <th className="text-left font-medium py-2 px-3">Ano</th>
                    <th className="text-right font-medium py-2 px-3">Ativo Total</th>
                    <th className="text-right font-medium py-2 px-3">Caixa</th>
                    <th className="text-right font-medium py-2 px-3">Dívida Líq.</th>
                    <th className="text-right font-medium py-2 px-3">Patrimônio Líq.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                  {[...data.balances].reverse().map((row) => (
                    <tr key={row.year} className="hover:bg-[var(--cnt-elevated)]/30">
                      <td className="py-2 px-3 font-semibold text-[var(--cnt-text-primary)]">{row.year}</td>
                      <td className="py-2 px-3 text-right text-[var(--cnt-text-primary)]">{formatBn(row.totalAssetsBn)}</td>
                      <td className="py-2 px-3 text-right text-[var(--cnt-positive)]">{formatBn(row.cashAndEquivalentsBn)}</td>
                      <td className="py-2 px-3 text-right text-[var(--cnt-text-secondary)]">{formatBn(row.netDebtBn)}</td>
                      <td className="py-2 px-3 text-right font-semibold text-[var(--cnt-text-primary)]">{formatBn(row.equityBn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* SUBTAB: FLUXO DE CAIXA (DFC) */}
          {subView === 'dfc' && (
            <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[var(--cnt-elevated)]/45 border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                    <th className="text-left font-medium py-2 px-3">Ano</th>
                    <th className="text-right font-medium py-2 px-3">FCO (Operac.)</th>
                    <th className="text-right font-medium py-2 px-3">FCI (Invest.)</th>
                    <th className="text-right font-medium py-2 px-3">FCF (Financ.)</th>
                    <th className="text-right font-medium py-2 px-3">Fluxo Livre (FCL)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                  {[...data.cashFlows].reverse().map((row) => (
                    <tr key={row.year} className="hover:bg-[var(--cnt-elevated)]/30">
                      <td className="py-2 px-3 font-semibold text-[var(--cnt-text-primary)]">{row.year}</td>
                      <td className="py-2 px-3 text-right text-[var(--cnt-text-primary)]">{formatBn(row.operatingCfBn)}</td>
                      <td className="py-2 px-3 text-right text-[var(--cnt-text-secondary)]">{formatBn(row.investingCfBn)}</td>
                      <td className="py-2 px-3 text-right text-[var(--cnt-text-secondary)]">{formatBn(row.financingCfBn)}</td>
                      <td
                        className={`py-2 px-3 text-right font-semibold ${
                          row.freeCashFlowBn >= 0 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                        }`}
                      >
                        {formatBn(row.freeCashFlowBn)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* SUBTAB: FATOS RELEVANTES & DOCUMENTOS CVM */}
          {subView === 'docs' && (
            <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] divide-y divide-[var(--cnt-border-subtle)]">
              {data.documents.length === 0 ? (
                <div className="py-6 px-4 text-center text-xs text-[var(--cnt-text-secondary)]">
                  Nenhum documento CVM listado para {ticker} neste snapshot.
                </div>
              ) : (
                data.documents.map((doc) => (
                  <div key={doc.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] text-[var(--cnt-text-secondary)] tnum">
                        <span className="font-semibold text-[var(--cnt-accent)]">{doc.category}</span>
                        <span> · </span>
                        <span>{formatPtBrDate(doc.date)}</span>
                      </div>
                      <div className="text-xs font-medium text-[var(--cnt-text-primary)] mt-0.5">
                        {doc.title}
                      </div>
                    </div>
                    {isSafeExternalUrl(doc.url) && (
                      <a
                        href={doc.url!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 text-xs font-semibold text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-accent)] inline-flex items-center gap-1"
                      >
                        <span>Abrir</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
