import type {FireGoal} from '../services/fireProjection';
import {normalizeTargets} from '../services/targetPrecision';
import React, { useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, RotateCcw, Scale, TrendingUp } from 'lucide-react';
import {
  ASSET_CLASSES,
  CLASS_COLORS,
  INITIAL_CLASS_TARGETS,
  PERFORMANCE_SERIES,
  formatBrl,
  formatPct,
} from '../data/syntheticData';
import { scrollElementInsideMain } from '../utils/scrollLock';
import type {
  Asset,
  AssetClass,
  DensityMode,
  LiveQuoteEntry,
  PriceAlert,
  ViewportMode,
  WorkspaceId,
} from '../types';
import {
  CntInfoHint,
  CntMaskedValue,
  CntSectionCard,
  CntStatusText,
  usePrivacyMasked,
} from '../components/DesignSystem';
import {
  ExecutiveKpiStrip,
  MarketIndicesAndNewsRow,
  MoversAndTopPositionsGrid,
  OperationalTriad,
  PortfolioHealthRiskCard,
} from '../components/OverviewWidgets';

type Horizon = '3M' | '6M' | '12M' | 'Tudo';
type BenchKey = 'cdiIdx' | 'ipcaIdx' | 'ibovIdx' | 'ifixIdx' | 'ivvbIdx';

const BENCHMARKS: { key: BenchKey; label: string; color: string }[] = [
  { key: 'cdiIdx', label: 'CDI', color: '#38BDF8' },
  { key: 'ipcaIdx', label: 'IPCA', color: '#FBBF24' },
  { key: 'ibovIdx', label: 'IBOV', color: '#34D399' },
  { key: 'ifixIdx', label: 'IFIX', color: '#F472B6' },
  { key: 'ivvbIdx', label: 'S&P 500', color: '#818CF8' },
];

export function PulsoView({
  fireGoal,
  assets,
  alerts,
  liveQuotes,
  classTargets,
  onSaveTargets,
  viewportMode,
  density,
  onNavigate,
  onOpenAsset,
  onOpenLiveChart,
}: {
  fireGoal?: FireGoal;
  assets: Asset[];
  alerts: PriceAlert[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  classTargets: Record<AssetClass, number>;
  onSaveTargets: (next: Record<AssetClass, number>) => Promise<boolean>;
  viewportMode: ViewportMode;
  density: DensityMode;
  onNavigate: (ws: WorkspaceId) => void;
  onOpenAsset: (ticker: string) => void;
  onOpenLiveChart: (ticker: string) => void;
}) {
  const isMasked = usePrivacyMasked();
  const [horizon, setHorizon] = useState<Horizon>('12M');
  const [chartMode, setChartMode] = useState<'patrimonio' | 'retorno'>('patrimonio');
  const [activeBenchmarks, setActiveBenchmarks] = useState<BenchKey[]>(['cdiIdx', 'ibovIdx']);

  // Rebalance Dial state
  const [draftTargets, setDraftTargets] = useState<Record<AssetClass, number>>(classTargets);
  const [contributionInput, setContributionInput] = useState<string>('5000');
  const [hoveredClass, setHoveredClass] = useState<AssetClass | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const dialRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setDraftTargets(classTargets);
  }, [classTargets]);

  const totalBalance = useMemo(
    () => assets.reduce((sum, a) => sum + a.balanceBrl, 0),
    [assets],
  );
  const totalInvested = useMemo(
    () => assets.reduce((sum, a) => sum + a.investedBrl, 0),
    [assets],
  );
  const totalGainBrl = totalBalance - totalInvested;
  const totalGainPct = totalInvested > 0 ? (totalGainBrl / totalInvested) * 100 : 0;

  // Dynamic series anchored to current live portfolio total on the last point
  const series = useMemo(() => {
    const baseLast = PERFORMANCE_SERIES[PERFORMANCE_SERIES.length - 1].portfolioBrl;
    const scale = baseLast > 0 ? totalBalance / baseLast : 1;
    const scaled = PERFORMANCE_SERIES.map((pt, i) => ({
      ...pt,
      portfolioBrl: i === PERFORMANCE_SERIES.length - 1 ? totalBalance : pt.portfolioBrl * scale,
    }));

    if (horizon === '3M') return scaled.slice(-4);
    if (horizon === '6M') return scaled.slice(-6);
    return scaled;
  }, [horizon, totalBalance]);

  const basePoint = series[0];
  const lastPoint = series[series.length - 1];
  const personalReturnPct =
    basePoint.personalIdx > 0
      ? ((lastPoint.personalIdx / basePoint.personalIdx) - 1) * 100
      : 0;

  const effectiveChartMode = isMasked ? 'retorno' : chartMode;

  const chartData = useMemo(() => {
    return series.map((pt) => ({
      month: pt.month,
      portfolioBrl: Math.round(pt.portfolioBrl),
      investedBrl: Math.round(pt.investedBrl),
      personalPct: Number((((pt.personalIdx / basePoint.personalIdx) - 1) * 100).toFixed(2)),
      cdiIdx: Number((((pt.cdiIdx / basePoint.cdiIdx) - 1) * 100).toFixed(2)),
      ipcaIdx: Number((((pt.ipcaIdx / basePoint.ipcaIdx) - 1) * 100).toFixed(2)),
      ibovIdx: Number((((pt.ibovIdx / basePoint.ibovIdx) - 1) * 100).toFixed(2)),
      ifixIdx: Number((((pt.ifixIdx / basePoint.ifixIdx) - 1) * 100).toFixed(2)),
      ivvbIdx: Number((((pt.ivvbIdx / basePoint.ivvbIdx) - 1) * 100).toFixed(2)),
    }));
  }, [basePoint, series]);

  // Class aggregation & Rebalance Calculations (now includes Previdência / Outros)
  const classBreakdown = useMemo(() => {
    const contribution = Math.max(0, Number(contributionInput.replace(',', '.')) || 0);
    const futureTotal = totalBalance + contribution;
    const draftSum = Object.values(draftTargets).reduce((s, v) => s + v, 0);

    const rows = ASSET_CLASSES.map((cls) => {
      const currentBrl = assets
        .filter((a) => a.assetClass === cls)
        .reduce((s, a) => s + a.balanceBrl, 0);
      const currentPct = totalBalance > 0 ? (currentBrl / totalBalance) * 100 : 0;
      const targetPct = draftTargets[cls] ?? 0;
      const normTarget = draftSum > 0 ? (targetPct / draftSum) * 100 : 0;
      const desiredBrl = (normTarget / 100) * futureTotal;
      const gapBrl = Math.max(0, desiredBrl - currentBrl);
      return {
        cls,
        color: CLASS_COLORS[cls],
        currentBrl,
        currentPct,
        targetPct,
        diffPp: currentPct - targetPct,
        gapBrl,
      };
    });

    const totalGap = rows.reduce((s, r) => s + r.gapBrl, 0);
    return rows.map((r) => ({
      ...r,
      suggestedBuyBrl: totalGap > 0 ? (r.gapBrl / totalGap) * contribution : 0,
    }));
  }, [assets, contributionInput, draftTargets, totalBalance]);

  const draftTargetSum = useMemo(
    () => Object.values(draftTargets).reduce((s, v) => s + v, 0),
    [draftTargets],
  );

  const isTargetsDirty = useMemo(
    () =>
      ASSET_CLASSES.some(
        (c) => Math.abs((draftTargets[c] || 0) - (classTargets[c] || 0)) >= 0.005,
      ),
    [classTargets, draftTargets],
  );

  const biggestUnderweight = useMemo(() => {
    return [...classBreakdown].sort((a, b) => a.diffPp - b.diffPp)[0];
  }, [classBreakdown]);

  // Donut Ring SVG math
  const donutSegments = useMemo(() => {
    const r = 74;
    const circumference = 2 * Math.PI * r;
    let accOffset = 0;
    return classBreakdown.map((item) => {
      const length = (item.currentPct / 100) * circumference;
      const seg = {
        ...item,
        dashArray: `${Math.max(0, length - 2.5)} ${circumference}`,
        dashOffset: -accOffset,
      };
      accOffset += length;
      return seg;
    });
  }, [classBreakdown]);

  const toggleBenchmark = (key: BenchKey) => {
    setActiveBenchmarks((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleNormalizeTargets = () => {
    if (draftTargetSum <= 0) {
      setDraftTargets(INITIAL_CLASS_TARGETS);
      return;
    }
    const next = { ...draftTargets };
    const shares = ASSET_CLASSES.map(cls => {
      const exact = draftTargets[cls] / draftTargetSum * 10000;
      return { cls, units: Math.floor(exact), fraction: exact - Math.floor(exact) };
    });
    const residual = 10000 - shares.reduce((sum, item) => sum + item.units, 0);
    shares.sort((a, b) => b.fraction - a.fraction).forEach(({cls, units}, i) => {
      next[cls] = (units + (i < residual ? 1 : 0)) / 100;
    });
    setDraftTargets(next);
  };

  const [saving,setSaving]=useState(false);
  const handleSaveDraft = async () => {
    const next=normalizeTargets(draftTargets);
    if(!next||saving)return;
    setSaving(true);
    const confirmed=await onSaveTargets(next);
    setSaving(false);
    if(!confirmed)return;
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2200);
  };

  const activeDonutClass = hoveredClass
    ? classBreakdown.find((c) => c.cls === hoveredClass)
    : null;

  const chartHeight = viewportMode === 'mobile' ? 220 : 270;

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-6'}>
      {/* 1. EXECUTIVE 4-KPI STRIP */}
      <ExecutiveKpiStrip
        assets={assets}
        alerts={alerts}
        liveQuotes={liveQuotes}
        onNavigate={onNavigate}
      />

      {/* 2. WEALTH EVOLUTION (RECHARTS) + PORTFOLIO HEALTH & RISK */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <CntSectionCard className="xl:col-span-8 flex flex-col justify-between">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-[var(--cnt-text-secondary)]">
                <span>Evolução patrimonial</span>
                <span>·</span>
                <span className="tnum text-[var(--cnt-text-primary)] font-medium">
                  {lastPoint.month}
                </span>
                {effectiveChartMode === 'retorno' && (
                  <>
                    <span>·</span>
                    <CntStatusText status="Parcial" />
                    <CntInfoHint
                      label="Sobre retorno pessoal e benchmarks"
                      text="Retorno pessoal considera aportes e proventos no período. Índices como CDI, IBOV e IPCA são séries de referência comparadas na mesma janela."
                    />
                  </>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
                <div className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--cnt-text-primary)]">
                  <CntMaskedValue value={formatBrl(totalBalance)} />
                </div>
                <div
                  className={`text-sm font-semibold tnum inline-flex items-center gap-1 ${
                    personalReturnPct >= 0
                      ? 'text-[var(--cnt-positive)]'
                      : 'text-[var(--cnt-negative)]'
                  }`}
                >
                  <TrendingUp className="w-4 h-4 shrink-0" />
                  <span>{formatPct(personalReturnPct)}</span>
                  <span className="text-xs font-normal text-[var(--cnt-text-secondary)]">
                    ({horizon})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => scrollElementInsideMain(dialRef.current)}
                  className="text-xs font-medium text-[var(--cnt-accent)] hover:underline inline-flex items-center gap-1 cursor-pointer ml-auto lg:ml-2"
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>
                    Rebalancear ({biggestUnderweight.cls}{' '}
                    {biggestUnderweight.diffPp.toFixed(1)} pp)
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isMasked && (
                <div className="inline-flex p-1 rounded-[10px] bg-[var(--cnt-elevated)]">
                  {(
                    [
                      { id: 'patrimonio', label: 'Patrimônio' },
                      { id: 'retorno', label: 'Retorno %' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setChartMode(m.id)}
                      className={`min-h-[34px] px-3 rounded-[7px] text-xs font-semibold transition-colors cursor-pointer ${
                        chartMode === m.id
                          ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                          : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="inline-flex p-1 rounded-[10px] bg-[var(--cnt-elevated)]">
                {(['3M', '6M', '12M', 'Tudo'] as Horizon[]).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHorizon(h)}
                    className={`min-h-[34px] px-2.5 rounded-[7px] text-xs font-semibold tnum transition-colors cursor-pointer ${
                      horizon === h
                        ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                        : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Recharts Responsive Wealth / Benchmark Chart (touch-pan-y safe!) */}
          <div className="w-full touch-pan-y" style={{ height: chartHeight }}>
            <ResponsiveContainer width="100%" height="100%">
              {effectiveChartMode === 'patrimonio' ? (
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="cntOverviewWealthGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#8B5CF6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 4"
                    vertical={false}
                    stroke="var(--cnt-border-subtle)"
                  />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                    }
                    tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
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
                      formatBrl(Number(val || 0)),
                      name === 'portfolioBrl' ? 'Patrimônio' : 'Capital aplicado',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="portfolioBrl"
                    stroke="#A78BFA"
                    strokeWidth={2.5}
                    fill="url(#cntOverviewWealthGrad)"
                    activeDot={{ r: 5, fill: '#A78BFA', stroke: 'var(--cnt-card)', strokeWidth: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="investedBrl"
                    stroke="var(--cnt-text-secondary)"
                    strokeWidth={1.6}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                </AreaChart>
              ) : (
                <LineChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 4"
                    vertical={false}
                    stroke="var(--cnt-border-subtle)"
                  />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) => `${v > 0 ? '+' : ''}${v.toFixed(0)}%`}
                    tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--cnt-elevated)',
                      borderColor: 'var(--cnt-border-strong)',
                      borderRadius: 12,
                      fontSize: 12,
                      color: 'var(--cnt-text-primary)',
                    }}
                    formatter={(val: unknown, name: unknown) => {
                      const labelMap: Record<string, string> = {
                        personalPct: 'Sua carteira',
                        cdiIdx: 'CDI',
                        ipcaIdx: 'IPCA',
                        ibovIdx: 'IBOV',
                        ifixIdx: 'IFIX',
                        ivvbIdx: 'S&P 500',
                      };
                      const num = Number(val || 0);
                      return [
                        `${num >= 0 ? '+' : ''}${num.toFixed(2)}%`,
                        labelMap[String(name)] || String(name),
                      ];
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="personalPct"
                    stroke="#A78BFA"
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                  {activeBenchmarks.map((bKey) => {
                    const meta = BENCHMARKS.find((b) => b.key === bKey)!;
                    return (
                      <Line
                        key={bKey}
                        type="monotone"
                        dataKey={bKey}
                        stroke={meta.color}
                        strokeWidth={1.75}
                        dot={false}
                      />
                    );
                  })}
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--cnt-border-subtle)] flex flex-wrap items-center justify-between gap-2">
            {effectiveChartMode === 'retorno' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[var(--cnt-text-secondary)] mr-1">Comparar:</span>
                {BENCHMARKS.map((b) => {
                  const on = activeBenchmarks.includes(b.key);
                  const val = ((lastPoint[b.key] / basePoint[b.key]) - 1) * 100;
                  return (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => toggleBenchmark(b.key)}
                      aria-pressed={on}
                      className={`min-h-[32px] px-2.5 rounded-[8px] border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        on
                          ? 'border-[var(--cnt-border-strong)] bg-[var(--cnt-elevated)] text-[var(--cnt-text-primary)]'
                          : 'border-transparent text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: b.color, opacity: on ? 1 : 0.35 }}
                      />
                      <span>{b.label}</span>
                      {on && <span className="tnum opacity-80">{formatPct(val)}</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--cnt-text-secondary)]">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-0.5 bg-[#A78BFA] rounded-full" />
                  Patrimônio consolidado
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 border-t border-dashed border-[var(--cnt-text-secondary)]" />
                  Capital aplicado líquido ({formatPct(totalGainPct)})
                </span>
              </div>
            )}
          </div>
        </CntSectionCard>

        <div className="xl:col-span-4">
          <PortfolioHealthRiskCard assets={assets} onNavigate={onNavigate} />
        </div>
      </div>

      {/* 3. TOP MOVERS + TOP 5 POSITIONS */}
      <MoversAndTopPositionsGrid
        assets={assets}
        liveQuotes={liveQuotes}
        onOpenAsset={onOpenAsset}
        onNavigate={onNavigate}
      />

      {/* 4. MARKET INDICES + NEWS & FOCUS BCB PREVIEW */}
      <MarketIndicesAndNewsRow
        assets={assets}
        onNavigate={onNavigate}
        onOpenLiveChart={onOpenLiveChart}
      />

      {/* 5. OPERATIONAL TRIAD: FIRE PROGRESS + UPCOMING DIVIDENDS + ACTIVE ALERTS */}
      <OperationalTriad fireGoal={fireGoal} assets={assets} alerts={alerts} onNavigate={onNavigate} />

      {/* 6. DIRECT MANIPULATION ALLOCATION DIAL & LIVE REBALANCER */}
      <div ref={dialRef}>
        <CntSectionCard
          title="Alocação e Rebalanceamento ao Vivo"
          subtitle="Arraste as metas por classe (incluindo Previdência / Outros) e simule a distribuição ideal do seu próximo aporte."
          action={
            <div className="flex items-center gap-2">
              {isTargetsDirty && (
                <>
                  <button
                    type="button"
                    onClick={() => setDraftTargets(classTargets)}
                    className="min-h-[38px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restaurar metas
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    disabled={saving||!normalizeTargets(draftTargets)}
                    className="min-h-[38px] px-3.5 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer"
                  >
                    Salvar metas
                  </button>
                </>
              )}
              {savedFeedback && (
                <span className="text-xs font-medium text-[var(--cnt-positive)] inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Metas salvas
                </span>
              )}
            </div>
          }
        >
          <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-center">
            {/* Interactive Donut Ring */}
            <div className="flex flex-col items-center">
              <div className="relative w-[196px] h-[196px]">
                <svg viewBox="0 0 196 196" className="w-full h-full -rotate-90">
                  <circle
                    cx="98"
                    cy="98"
                    r="74"
                    fill="none"
                    stroke="var(--cnt-elevated)"
                    strokeWidth="16"
                  />
                  {donutSegments.map((seg) => {
                    const active = hoveredClass === seg.cls;
                    return (
                      <circle
                        key={seg.cls}
                        cx="98"
                        cy="98"
                        r="74"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={active ? 20 : 16}
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                        strokeLinecap="butt"
                        className="transition-all duration-150 cursor-pointer"
                        onMouseEnter={() => setHoveredClass(seg.cls)}
                        onMouseLeave={() => setHoveredClass(null)}
                      />
                    );
                  })}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                  <span className="text-[11px] text-[var(--cnt-text-secondary)] truncate max-w-full">
                    {activeDonutClass ? activeDonutClass.cls : `${ASSET_CLASSES.length} classes`}
                  </span>
                  <span className="text-lg font-semibold tnum text-[var(--cnt-text-primary)] mt-0.5">
                    {activeDonutClass ? `${activeDonutClass.currentPct.toFixed(1)}%` : '100%'}
                  </span>
                  <span className="text-xs text-[var(--cnt-text-secondary)] mt-0.5">
                    <CntMaskedValue
                      value={formatBrl(
                        activeDonutClass ? activeDonutClass.currentBrl : totalBalance,
                        true,
                      )}
                      placeholder="R$ •••"
                    />
                  </span>
                </div>
              </div>

              <div className="w-full mt-4 rounded-[12px] bg-[var(--cnt-elevated)]/70 border border-[var(--cnt-border-subtle)] p-3">
                <label
                  htmlFor="rebalance-aporte"
                  className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1"
                >
                  Aporte planejado (R$)
                </label>
                <input
                  id="rebalance-aporte"
                  type="number"
                  min="0"
                  step="500"
                  value={contributionInput}
                  onChange={(e) => setContributionInput(e.target.value)}
                  className="w-full bg-transparent text-base font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>
            </div>

            {/* Sliders & Live Buy Suggestions */}
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--cnt-text-secondary)]">
                <span>
                  Soma das metas:{' '}
                  <strong
                    className={`tnum ${
                      normalizeTargets(draftTargets)!=null
                        ? 'text-[var(--cnt-positive)]'
                        : 'text-[var(--cnt-warning)]'
                    }`}
                  >
                    {draftTargetSum.toFixed(2)}%
                  </strong>
                </span>
                {!normalizeTargets(draftTargets) && (
                  <button
                    type="button"
                    onClick={handleNormalizeTargets}
                    className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline cursor-pointer"
                  >
                    Normalizar para 100%
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 2xl:grid-cols-2 gap-3">
                {classBreakdown.map((item) => (
                  <div
                    key={item.cls}
                    onMouseEnter={() => setHoveredClass(item.cls)}
                    onMouseLeave={() => setHoveredClass(null)}
                    className={`rounded-[12px] border px-3.5 py-3 transition-colors ${
                      hoveredClass === item.cls
                        ? 'border-[var(--cnt-border-strong)] bg-[var(--cnt-elevated)]/65'
                        : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/25'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-sm font-semibold text-[var(--cnt-text-primary)] truncate">
                          {item.cls}
                        </span>
                        <span className="text-xs text-[var(--cnt-text-secondary)] tnum shrink-0">
                          {item.currentPct.toFixed(1)}%
                        </span>
                        <span
                          className={`text-xs font-medium tnum shrink-0 ${
                            item.diffPp < -0.5
                              ? 'text-[var(--cnt-warning)]'
                              : item.diffPp > 0.5
                                ? 'text-[var(--cnt-info)]'
                                : 'text-[var(--cnt-positive)]'
                          }`}
                        >
                          ({item.diffPp > 0 ? '+' : ''}
                          {item.diffPp.toFixed(1)} pp)
                        </span>
                      </div>

                      <div className="text-xs text-right tnum">
                        {item.suggestedBuyBrl > 1 ? (
                          <span className="font-semibold text-[var(--cnt-positive)]">
                            Aportar{' '}
                            <CntMaskedValue
                              value={formatBrl(item.suggestedBuyBrl)}
                              placeholder="R$ •••"
                            />
                          </span>
                        ) : (
                          <span className="text-[var(--cnt-text-secondary)]">Na meta / acima</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={0.01}
                        aria-label={`Meta de alocação para ${item.cls}`}
                        value={item.targetPct}
                        onChange={(e) =>
                          setDraftTargets((prev) => ({
                            ...prev,
                            [item.cls]: Number(e.target.value),
                          }))
                        }
                        className="flex-1 accent-[var(--cnt-primary)] cursor-pointer h-1.5"
                      />
                      <span className="w-16 text-right text-xs font-semibold tnum text-[var(--cnt-text-primary)]">
                        {item.targetPct.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CntSectionCard>
      </div>
    </div>
  );
}
