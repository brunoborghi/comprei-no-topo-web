import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Flame, Plus, Repeat } from 'lucide-react';
import { formatBrl } from '../data/syntheticData';
import { MARKET_UNIVERSE_MAP, getEffectivePrice } from '../data/marketUniverse';
import type {
  Asset,
  DensityMode,
  LiveQuoteEntry,
  TransactionType,
  ViewportMode,
} from '../types';
import {
  CntAssetLogo,
  CntMaskedValue,
  CntSectionCard,
  usePrivacyMasked,
} from '../components/DesignSystem';

type ScenarioPreset = 'conservador' | 'base' | 'otimista';

function simulatePath(
  initialCapital: number,
  monthlyContribution: number,
  realReturnPct: number,
  portfolioDyPct: number,
  years: number,
  reinvestDividends: boolean,
  targetMonthlyIncome: number,
) {
  const monthlyGrowthRate = Math.pow(1 + realReturnPct / 100, 1 / 12) - 1;
  const monthlyDyRate = portfolioDyPct / 100 / 12;
  let balance = initialCapital;
  let totalInvested = initialCapital;
  let fireMonthReached: number | null =
    balance * monthlyDyRate >= targetMonthlyIncome ? 0 : null;

  const yearly: {
    year: number;
    calendarYear: number;
    balance: number;
    invested: number;
    interest: number;
    monthlyIncome: number;
  }[] = [
    {
      year: 0,
      calendarYear: 2026,
      balance,
      invested: totalInvested,
      interest: 0,
      monthlyIncome: balance * monthlyDyRate,
    },
  ];

  const totalMonths = years * 12;
  for (let m = 1; m <= totalMonths; m++) {
    const dividendMonth = balance * monthlyDyRate;
    const capitalGrowth = balance * Math.max(0, monthlyGrowthRate - monthlyDyRate);
    balance =
      balance +
      capitalGrowth +
      (reinvestDividends ? dividendMonth : 0) +
      monthlyContribution;
    totalInvested += monthlyContribution;

    const currentPassive = balance * monthlyDyRate;
    if (fireMonthReached === null && currentPassive >= targetMonthlyIncome) {
      fireMonthReached = m;
    }

    if (m % 12 === 0) {
      yearly.push({
        year: m / 12,
        calendarYear: 2026 + m / 12,
        balance,
        invested: totalInvested,
        interest: Math.max(0, balance - totalInvested),
        monthlyIncome: currentPassive,
      });
    }
  }

  return { yearly, fireMonthReached };
}

export function FireSimulatorView({
  assets,
  liveQuotes,
  viewportMode,
  density,
  onOpenComposer,
}: {
  assets: Asset[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  viewportMode: ViewportMode;
  density: DensityMode;
  onOpenComposer?: (opts?: { ticker?: string; type?: TransactionType }) => void;
}) {
  const isMasked = usePrivacyMasked();
  const isMobile = viewportMode === 'mobile';
  const portfolioTotal = useMemo(
    () => Math.round(assets.reduce((s, a) => s + a.balanceBrl, 0)),
    [assets],
  );

  const [preset, setPreset] = useState<ScenarioPreset>('base');
  const [initialCapital, setInitialCapital] = useState<number>(portfolioTotal || 515000);
  const [monthlyContribution, setMonthlyContribution] = useState<number>(4500);
  const [targetMonthlyIncome, setTargetMonthlyIncome] = useState<number>(10000);
  const [realReturnPct, setRealReturnPct] = useState<number>(8.5);
  const [portfolioDyPct, setPortfolioDyPct] = useState<number>(7.2);
  const [years, setYears] = useState<number>(20);
  const [reinvestDividends, setReinvestDividends] = useState<boolean>(true);
  const [compareScenarios, setCompareScenarios] = useState<boolean>(true);

  const applyPreset = (next: ScenarioPreset) => {
    setPreset(next);
    if (next === 'conservador') {
      setRealReturnPct(6.5);
      setPortfolioDyPct(6.0);
    } else if (next === 'base') {
      setRealReturnPct(8.5);
      setPortfolioDyPct(7.2);
    } else {
      setRealReturnPct(11.0);
      setPortfolioDyPct(8.0);
    }
  };

  const projection = useMemo(() => {
    const requiredFireCapital =
      portfolioDyPct > 0 ? (targetMonthlyIncome * 12) / (portfolioDyPct / 100) : 0;

    const baseSim = simulatePath(
      initialCapital,
      monthlyContribution,
      realReturnPct,
      portfolioDyPct,
      years,
      reinvestDividends,
      targetMonthlyIncome,
    );
    const consSim = simulatePath(
      initialCapital,
      monthlyContribution,
      Math.max(3.5, realReturnPct - 2.0),
      portfolioDyPct,
      years,
      reinvestDividends,
      targetMonthlyIncome,
    );
    const optSim = simulatePath(
      initialCapital,
      monthlyContribution,
      realReturnPct + 2.0,
      portfolioDyPct,
      years,
      reinvestDividends,
      targetMonthlyIncome,
    );

    const chartRows = baseSim.yearly.map((pt, i) => ({
      calendarYear: pt.calendarYear,
      year: pt.year,
      balance: Math.round(pt.balance),
      invested: Math.round(pt.invested),
      interest: Math.round(pt.interest),
      monthlyIncome: Math.round(pt.monthlyIncome),
      conservative: Math.round(consSim.yearly[i]?.balance ?? pt.balance),
      optimistic: Math.round(optSim.yearly[i]?.balance ?? pt.balance),
    }));

    const finalPt = baseSim.yearly[baseSim.yearly.length - 1];
    const progressPct =
      requiredFireCapital > 0
        ? Math.min(100, (initialCapital / requiredFireCapital) * 100)
        : 0;

    return {
      yearlyPoints: baseSim.yearly,
      chartRows,
      requiredFireCapital,
      fireMonthReached: baseSim.fireMonthReached,
      finalBalance: finalPt.balance,
      finalInvested: finalPt.invested,
      finalMonthlyIncome: finalPt.monthlyIncome,
      progressPct,
    };
  }, [
    initialCapital,
    monthlyContribution,
    portfolioDyPct,
    realReturnPct,
    reinvestDividends,
    targetMonthlyIncome,
    years,
  ]);

  const magicNumbers = useMemo(() => {
    return assets
      .filter((a) => a.dy12m !== null && a.dy12m > 2 && !a.customProductId)
      .map((a) => {
        const sec = MARKET_UNIVERSE_MAP[a.ticker];
        const effPrice = sec ? getEffectivePrice(sec, liveQuotes).price : a.currentPrice;
        const monthlyDivPerUnit =
          sec?.fiiMetrics?.ultimoRendimento ??
          (effPrice * ((a.dy12m || 0) / 100)) / 12;
        const magicUnits =
          monthlyDivPerUnit > 0 ? Math.ceil(effPrice / monthlyDivPerUnit) : null;
        const selfBoughtPerMonth =
          monthlyDivPerUnit > 0 && effPrice > 0
            ? (a.quantity * monthlyDivPerUnit) / effPrice
            : 0;
        const pctToMagic =
          magicUnits && magicUnits > 0
            ? Math.min(100, (a.quantity / magicUnits) * 100)
            : 0;
        return {
          asset: a,
          effPrice,
          monthlyDivPerUnit,
          magicUnits,
          selfBoughtPerMonth,
          pctToMagic,
        };
      });
  }, [assets, liveQuotes]);

  const fireMilestoneLabel = useMemo(() => {
    if (projection.fireMonthReached === null) {
      return `Acima de ${years} anos`;
    }
    if (projection.fireMonthReached === 0) return 'Meta já atingida hoje';
    const yrs = Math.floor(projection.fireMonthReached / 12);
    const mos = projection.fireMonthReached % 12;
    const targetYear = 2026 + yrs;
    return `${yrs}a ${mos}m (${targetYear})`;
  }, [projection.fireMonthReached, years]);

  const milestoneRows = useMemo(() => {
    const step = years > 20 ? 5 : years > 10 ? 2 : 1;
    return projection.yearlyPoints.filter(
      (pt, idx, arr) => pt.year > 0 && (pt.year % step === 0 || idx === arr.length - 1),
    );
  }, [projection.yearlyPoints, years]);

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-6'}>
      {/* 1. HERO FIRE MILESTONE SUMMARY */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--cnt-accent)] font-medium">
            <Flame className="w-3.5 h-3.5" />
            <span>Marco Independência (FIRE)</span>
          </div>
          <div className="text-xl font-semibold tnum text-[var(--cnt-text-primary)] mt-1.5">
            {fireMilestoneLabel}
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Progresso atual:{' '}
            <span className="tnum font-semibold">{projection.progressPct.toFixed(1)}%</span>
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="text-xs text-[var(--cnt-text-secondary)]">
            Patrimônio necessário p/ meta
          </div>
          <div className="text-xl font-semibold text-[var(--cnt-text-primary)] mt-1.5">
            <CntMaskedValue value={formatBrl(projection.requiredFireCapital)} />
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Para gerar{' '}
            <CntMaskedValue value={formatBrl(targetMonthlyIncome)} placeholder="R$ •••" />/mês a{' '}
            {portfolioDyPct.toFixed(1)}% DY
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="text-xs text-[var(--cnt-text-secondary)]">
            Patrimônio em {2026 + years}
          </div>
          <div className="text-xl font-semibold text-[var(--cnt-positive)] mt-1.5">
            <CntMaskedValue value={formatBrl(projection.finalBalance)} />
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Aportado:{' '}
            <CntMaskedValue value={formatBrl(projection.finalInvested)} placeholder="R$ •••" />
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="text-xs text-[var(--cnt-text-secondary)]">
            Renda passiva em {2026 + years}
          </div>
          <div className="text-xl font-semibold text-[var(--cnt-text-primary)] mt-1.5">
            <CntMaskedValue value={formatBrl(projection.finalMonthlyIncome)} />
            <span className="text-xs font-normal text-[var(--cnt-text-secondary)]">/mês</span>
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Em poder de compra real de hoje
          </div>
        </div>
      </div>

      {/* 2. CONTROLS + RECHARTS 3-SCENARIO COMPOUNDING CHART */}
      <CntSectionCard
        title="Simulador de Renda Passiva e Juros Compostos"
        subtitle="Projeção em valores reais (acima da inflação) com comparação entre cenários Conservador, Base e Otimista."
        action={
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex p-0.5 rounded-[9px] bg-[var(--cnt-elevated)]">
              {(
                [
                  { id: 'conservador', label: 'Conservador' },
                  { id: 'base', label: 'Base' },
                  { id: 'otimista', label: 'Otimista' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold cursor-pointer ${
                    preset === p.id
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--cnt-text-primary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={reinvestDividends}
                onChange={(e) => setReinvestDividends(e.target.checked)}
                className="accent-[var(--cnt-primary)] w-4 h-4"
              />
              <span>Reinvestir proventos</span>
            </label>
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-6 items-start">
          {/* Interactive Sliders */}
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[var(--cnt-text-secondary)]">Patrimônio inicial</span>
                <strong className="tnum text-[var(--cnt-text-primary)]">
                  <CntMaskedValue value={formatBrl(initialCapital)} placeholder="R$ •••••" />
                </strong>
              </div>
              <input
                type="number"
                step="10000"
                min="0"
                value={initialCapital}
                onChange={(e) => setInitialCapital(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[40px] px-3 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[var(--cnt-text-secondary)]">Aporte mensal</span>
                <strong className="tnum text-[var(--cnt-text-primary)]">
                  <CntMaskedValue value={formatBrl(monthlyContribution)} placeholder="R$ •••" />
                </strong>
              </div>
              <input
                type="range"
                min={500}
                max={25000}
                step={500}
                value={monthlyContribution}
                onChange={(e) => setMonthlyContribution(Number(e.target.value))}
                className="w-full accent-[var(--cnt-primary)] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[var(--cnt-text-secondary)]">
                  Meta de renda passiva / mês
                </span>
                <strong className="tnum text-[var(--cnt-accent)]">
                  <CntMaskedValue value={formatBrl(targetMonthlyIncome)} placeholder="R$ •••" />
                </strong>
              </div>
              <input
                type="range"
                min={2000}
                max={40000}
                step={1000}
                value={targetMonthlyIncome}
                onChange={(e) => setTargetMonthlyIncome(Number(e.target.value))}
                className="w-full accent-[var(--cnt-primary)] cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[var(--cnt-text-secondary)]">Retorno real</span>
                  <strong className="tnum text-[var(--cnt-text-primary)]">
                    {realReturnPct.toFixed(1)}%
                  </strong>
                </div>
                <input
                  type="range"
                  min={4}
                  max={14}
                  step={0.5}
                  value={realReturnPct}
                  onChange={(e) => setRealReturnPct(Number(e.target.value))}
                  className="w-full accent-[var(--cnt-primary)] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[var(--cnt-text-secondary)]">DY carteira</span>
                  <strong className="tnum text-[var(--cnt-text-primary)]">
                    {portfolioDyPct.toFixed(1)}%
                  </strong>
                </div>
                <input
                  type="range"
                  min={3}
                  max={12}
                  step={0.2}
                  value={portfolioDyPct}
                  onChange={(e) => setPortfolioDyPct(Number(e.target.value))}
                  className="w-full accent-[var(--cnt-primary)] cursor-pointer"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[var(--cnt-text-secondary)]">Horizonte</span>
                <strong className="tnum text-[var(--cnt-text-primary)]">{years} anos</strong>
              </div>
              <input
                type="range"
                min={5}
                max={35}
                step={1}
                value={years}
                onChange={(e) => setYears(Number(e.target.value))}
                className="w-full accent-[var(--cnt-primary)] cursor-pointer"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--cnt-text-secondary)] cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={compareScenarios}
                onChange={(e) => setCompareScenarios(e.target.checked)}
                className="accent-[var(--cnt-primary)] w-4 h-4"
              />
              <span>Comparar faixa Conservador (-2%) / Otimista (+2%)</span>
            </label>
          </div>

          {/* Recharts Projection Curve */}
          <div className="space-y-3">
            <div className="w-full touch-pan-y" style={{ height: isMobile ? 240 : 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={projection.chartRows}
                  margin={{ top: 14, right: 12, left: 4, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="cntFireBaseGrad" x1="0" y1="0" x2="0" y2="1">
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
                    dataKey="calendarYear"
                    tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) =>
                      isMasked
                        ? '•••'
                        : v >= 1_000_000
                          ? `${(v / 1_000_000).toFixed(1)}M`
                          : `${(v / 1000).toFixed(0)}k`
                    }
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
                    formatter={(val: unknown, name: unknown) => {
                      const labels: Record<string, string> = {
                        balance: 'Cenário base',
                        optimistic: 'Cenário otimista (+2%)',
                        conservative: 'Cenário conservador (-2%)',
                        invested: 'Total aportado',
                      };
                      return [
                        isMasked ? 'R$ •••••' : formatBrl(Number(val || 0)),
                        labels[String(name)] || String(name),
                      ];
                    }}
                    labelFormatter={(yr) => `Ano ${yr}`}
                  />
                  {projection.requiredFireCapital > 0 && (
                    <ReferenceLine
                      y={projection.requiredFireCapital}
                      stroke="#22C55E"
                      strokeDasharray="4 4"
                      label={{
                        value: isMasked
                          ? 'Meta FIRE'
                          : `Meta FIRE ${formatBrl(projection.requiredFireCapital, true)}`,
                        fill: '#22C55E',
                        fontSize: 11,
                        position: 'insideTopRight',
                      }}
                    />
                  )}
                  {compareScenarios && (
                    <Line
                      type="monotone"
                      dataKey="optimistic"
                      stroke="#34D399"
                      strokeWidth={1.6}
                      strokeDasharray="4 3"
                      dot={false}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="balance"
                    stroke="#A78BFA"
                    strokeWidth={2.5}
                    fill="url(#cntFireBaseGrad)"
                  />
                  {compareScenarios && (
                    <Line
                      type="monotone"
                      dataKey="conservative"
                      stroke="#FBBF24"
                      strokeWidth={1.6}
                      strokeDasharray="4 3"
                      dot={false}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="invested"
                    stroke="var(--cnt-text-secondary)"
                    strokeWidth={1.5}
                    strokeDasharray="3 3"
                    dot={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--cnt-text-secondary)] pt-2 border-t border-[var(--cnt-border-subtle)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#A78BFA]" />
                Cenário base ({realReturnPct.toFixed(1)}% real)
              </span>
              {compareScenarios && (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-[#34D399]" />
                    Otimista ({(realReturnPct + 2).toFixed(1)}%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-[#FBBF24]" />
                    Conservador ({Math.max(3.5, realReturnPct - 2).toFixed(1)}%)
                  </span>
                </>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t border-dashed border-[var(--cnt-text-secondary)]" />
                Total aportado
              </span>
            </div>
          </div>
        </div>
      </CntSectionCard>

      {/* 3. MARCOS ANUAIS DA TRAJETÓRIA */}
      <CntSectionCard
        title="Marcos da Trajetória FIRE"
        subtitle="Evolução de capital desembolsado, juros compostos e renda passiva mensal."
      >
        {isMobile ? (
          <div className="space-y-2.5">
            {milestoneRows.map((row) => (
              <div
                key={row.calendarYear}
                className="rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 p-3 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--cnt-text-primary)] tnum">
                    {row.calendarYear} (Ano {row.year})
                  </span>
                  <span className="font-semibold text-[var(--cnt-positive)] tnum">
                    <CntMaskedValue value={formatBrl(row.monthlyIncome)} placeholder="R$ •••" />/mês
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--cnt-text-secondary)]">
                  <div>
                    Patrimônio:{' '}
                    <strong className="text-[var(--cnt-text-primary)]">
                      <CntMaskedValue value={formatBrl(row.balance, true)} placeholder="R$ •••" />
                    </strong>
                  </div>
                  <div className="text-right">
                    Juros:{' '}
                    <strong className="text-[var(--cnt-accent)]">
                      <CntMaskedValue value={formatBrl(row.interest, true)} placeholder="R$ •••" />
                    </strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                  <th className="text-left font-medium py-2.5 px-3">Ano</th>
                  <th className="text-right font-medium py-2.5 px-3">Total aportado</th>
                  <th className="text-right font-medium py-2.5 px-3">Juros compostos</th>
                  <th className="text-right font-medium py-2.5 px-3">Patrimônio projetado</th>
                  <th className="text-right font-medium py-2.5 px-3">Renda passiva / mês</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                {milestoneRows.map((row) => {
                  const hitFire = row.monthlyIncome >= targetMonthlyIncome;
                  return (
                    <tr key={row.calendarYear} className="hover:bg-[var(--cnt-elevated)]/35">
                      <td className="py-2.5 px-3 font-semibold text-[var(--cnt-text-primary)]">
                        {row.calendarYear}{' '}
                        <span className="font-normal text-[var(--cnt-text-secondary)]">
                          (Ano {row.year})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--cnt-text-secondary)]">
                        <CntMaskedValue value={formatBrl(row.invested)} placeholder="R$ •••••" />
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--cnt-accent)] font-medium">
                        <CntMaskedValue value={formatBrl(row.interest)} placeholder="R$ •••••" />
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[var(--cnt-text-primary)]">
                        <CntMaskedValue value={formatBrl(row.balance)} placeholder="R$ •••••" />
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold ${
                          hitFire ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-text-primary)]'
                        }`}
                      >
                        <CntMaskedValue value={formatBrl(row.monthlyIncome)} placeholder="R$ •••" />
                        {hitFire && <span className="ml-1.5 text-[10px]">FIRE</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CntSectionCard>

      {/* 4. EFEITO BOLA DE NEVE (NÚMERO MÁGICO) */}
      <CntSectionCard
        title="Efeito Bola de Neve (Número Mágico na Carteira)"
        subtitle="Quantas cotas/ações você precisa para que o próprio dividendo mensal compre 1 nova unidade automaticamente."
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {magicNumbers.map((m) => (
            <div
              key={m.asset.id}
              className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/35 p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <CntAssetLogo
                      ticker={m.asset.ticker}
                      code={m.asset.brandCode}
                      bg={m.asset.brandBg}
                      fg={m.asset.brandFg}
                      size="sm"
                    />
                    <div>
                      <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        {m.asset.ticker}
                      </div>
                      <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                        DY {m.asset.dy12m?.toFixed(2)}%
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold tnum text-[var(--cnt-positive)] inline-flex items-center gap-1">
                    <Repeat className="w-3.5 h-3.5" />
                    {m.selfBoughtPerMonth.toFixed(1)} un./mês
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] text-[var(--cnt-text-secondary)] tnum">
                    <span>
                      Você tem:{' '}
                      <strong className="text-[var(--cnt-text-primary)]">
                        <CntMaskedValue value={`${m.asset.quantity}`} placeholder="•••" />
                      </strong>
                    </span>
                    <span>
                      Número mágico:{' '}
                      <strong className="text-[var(--cnt-text-primary)]">
                        {m.magicUnits ?? 'N/D'}
                      </strong>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--cnt-bg)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--cnt-primary)]"
                      style={{ width: `${m.pctToMagic}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                    {m.selfBoughtPerMonth >= 1
                      ? 'Bola de neve ativa: proventos já compram novas cotas todos os meses.'
                      : `Faltam ${Math.max(0, (m.magicUnits || 0) - m.asset.quantity).toFixed(0)} un. para atingir o 1º ciclo automático.`}
                  </div>
                </div>
              </div>

              {onOpenComposer && (
                <button
                  type="button"
                  onClick={() => onOpenComposer({ ticker: m.asset.ticker, type: 'Compra' })}
                  className="w-full min-h-[36px] rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-primary)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
                  <span>Aportar em {m.asset.ticker}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </CntSectionCard>
    </div>
  );
}
