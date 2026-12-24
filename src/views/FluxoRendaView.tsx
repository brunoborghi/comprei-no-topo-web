import type {FireGoal} from '../services/fireProjection';
import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Edit3,
  EyeOff,
  GitBranch,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  CLASS_COLORS,
  DIVIDEND_MATRIX,
  DIVIDEND_YOY_ANNUAL,
  MONTHS_SHORT,
  formatBrl,
  formatCurrency,
  formatDateBr,
  formatPct,
} from '../data/syntheticData';
import { consolidateCorporateEvents } from '../utils/corporateEventsEngine';
import type {
  ActiveFilterChip,
  Asset,
  AssetClass,
  ComputedDividendRecord,
  CorporateEvent,
  CorporateEventKind,
  CorporateEventOverride,
  DensityMode,
  DividendCell,
  Transaction,
  TransactionGroup,
  TransactionType,
  ViewportMode,
} from '../types';
import {
  CntAssetLogo,
  CntDetailOverlay,
  CntFilterBar,
  CntInfoHint,
  CntMaskedValue,
  CntSectionCard,
  CntStatusText,
  CntTabs,
  usePrivacyMasked,
} from '../components/DesignSystem';

type SubTab = 'analise' | 'extrato' | 'mapa' | 'eventos';
type GroupFilter = 'Todos' | TransactionGroup;
type YoyMode = 'anual' | 'mensal';
type EventsFilter = 'todos' | 'proventos' | 'splits' | 'ajustados';

/**
 * Custom SVG Bar shape for Recharts stacked bars:
 * Rounds ONLY the top corners of the topmost non-zero segment in each column.
 * Internal stacked segments stay flat/flush with zero curves in the middle of the bar.
 */
function StackedSegmentShape(props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  fillOpacity?: number;
  payload?: Record<string, number>;
  segmentKey: string;
  stackOrder: string[];
}) {
  const {
    x = 0,
    y = 0,
    width = 0,
    height = 0,
    fill = '#8B5CF6',
    fillOpacity = 1,
    payload,
    segmentKey,
    stackOrder,
  } = props;

  if (width <= 0 || height <= 0) return null;

  const myIndex = stackOrder.indexOf(segmentKey);
  const hasSegmentAbove = stackOrder
    .slice(myIndex + 1)
    .some((k) => Number(payload?.[k] || 0) > 0);

  if (hasSegmentAbove) {
    return (
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={fill}
        fillOpacity={fillOpacity}
      />
    );
  }

  const r = Math.min(6, width / 2, height);
  const path = `
    M ${x},${y + height}
    L ${x},${y + r}
    Q ${x},${y} ${x + r},${y}
    L ${x + width - r},${y}
    Q ${x + width},${y} ${x + width},${y + r}
    L ${x + width},${y + height}
    Z
  `;
  return <path d={path} fill={fill} fillOpacity={fillOpacity} />;
}

export function FluxoRendaView({
  fireGoal,
  transactions,
  assets,
  corporateEventsByTicker = {},
  corporateEventOverrides = [],
  usdBrlRate = 5.65,
  eventsLoading = false,
  onRefreshCorporateEvents,
  onSaveEventOverride,
  onDeleteEventOverride,
  viewportMode,
  density,
  onOpenComposer,
  onOpenAsset,
}: {
  transactions: Transaction[];
  fireGoal?: FireGoal;
  assets: Asset[];
  corporateEventsByTicker?: Record<string, CorporateEvent[]>;
  corporateEventOverrides?: CorporateEventOverride[];
  usdBrlRate?: number;
  eventsLoading?: boolean;
  onRefreshCorporateEvents?: () => void;
  onSaveEventOverride?: (ov: CorporateEventOverride) => void;
  onDeleteEventOverride?: (id: string) => void;
  viewportMode: ViewportMode;
  density: DensityMode;
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType }) => void;
  onOpenAsset: (ticker: string) => void;
}) {
  const isMasked = usePrivacyMasked();
  const isMobile = viewportMode === 'mobile';
  const [subTab, setSubTab] = useState<SubTab>('analise');
  const [yoyMode, setYoyMode] = useState<YoyMode>('anual');
  const [year, setYear] = useState<'2026' | '2025' | '2024'>('2026');
  const [taxBasis, setTaxBasis] = useState<'Líquido' | 'Bruto'>('Líquido');
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);

  // Extrato filters
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('Todos');
  const [search, setSearch] = useState('');
  const [activeTx, setActiveTx] = useState<Transaction | null>(null);

  // Events & Overrides UI state
  const [eventsFilter, setEventsFilter] = useState<EventsFilter>('todos');
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingOverrideId, setEditingOverrideId] = useState<string | null>(null);
  const [evTicker, setEvTicker] = useState(assets[0]?.ticker || 'ITUB4');
  const [evKind, setEvKind] = useState<CorporateEventKind>('dividend');
  const [evExDate, setEvExDate] = useState('2026-12-01');
  const [evPaymentDate, setEvPaymentDate] = useState('2026-12-15');
  const [evAmountPerShare, setEvAmountPerShare] = useState('0.50');
  const [evRatioFactor, setEvRatioFactor] = useState('2');
  const [evRatioLabel, setEvRatioLabel] = useState('2:1');
  const [evTaxRatePct, setEvTaxRatePct] = useState('0');
  const [evNotes, setEvNotes] = useState('');

  // Heatmap state
  const [scaleMode, setScaleMode] = useState<'global' | 'row'>('global');
  const [inspectedCell, setInspectedCell] = useState<{
    ticker: string;
    name: string;
    cell: DividendCell;
  } | null>(null);

  const yearNum = Number(year);
  const yearFactor = year === '2026' ? 1 : year === '2025' ? 0.84 : 0.68;
  const taxFactor = taxBasis === 'Líquido' ? 1 : 1.085;
  const mult = yearFactor * taxFactor;

  const consolidated = useMemo(
    () =>
      consolidateCorporateEvents({
        transactions,
        assets,
        eventsByTicker: corporateEventsByTicker,
        overrides: corporateEventOverrides,
        selectedYear: yearNum,
        usdBrlRate,
      }),
    [assets, corporateEventOverrides, corporateEventsByTicker, transactions, usdBrlRate, yearNum],
  );

  const hasAutoDividends = useMemo(
    () =>
      consolidated.dividendMatrix.some(
        (r) => r.totalReceivedBrl + r.totalAnnouncedBrl > 0,
      ),
    [consolidated.dividendMatrix],
  );

  const totalPortfolioBalance = useMemo(
    () => assets.reduce((s, a) => s + a.balanceBrl, 0),
    [assets],
  );
  const totalPortfolioInvested = useMemo(
    () => assets.reduce((s, a) => s + a.investedBrl, 0),
    [assets],
  );

  // Dynamic matrix: prefers real consolidated corporate events when available, else demo matrix
  const scaledMatrix = useMemo(() => {
    if (hasAutoDividends) {
      return consolidated.dividendMatrix.map((row) => {
        if (taxBasis === 'Líquido') return row;
        const grossCells = row.cells.map((c) => {
          if (c.amountBrl === null || c.status === 'N/D' || c.status === 'Zero comprovado') {
            return { ...c, taxBasis };
          }
          // Recompute exact gross from computedDividends for that ticker+month
          const monthIdx = MONTHS_SHORT.indexOf(c.month);
          const matching = consolidated.computedDividends.filter(
            (d) =>
              d.ticker === row.ticker &&
              d.exDate.startsWith(`${year}-`) &&
              Number(d.exDate.slice(5, 7)) - 1 === monthIdx,
          );
          const grossSum =
            matching.length > 0
              ? matching.reduce((s, d) => s + d.grossBrl, 0)
              : c.amountBrl;
          return {
            ...c,
            amountBrl: Number(grossSum.toFixed(2)),
            taxBasis,
          };
        });
        return {
          ...row,
          cells: grossCells,
          totalReceivedBrl: Number(
            grossCells
              .filter((c) => c.status === 'Recebido')
              .reduce((s, c) => s + (c.amountBrl || 0), 0)
              .toFixed(2),
          ),
          totalAnnouncedBrl: Number(
            grossCells
              .filter((c) => c.status === 'Anunciado')
              .reduce((s, c) => s + (c.amountBrl || 0), 0)
              .toFixed(2),
          ),
          totalEstimatedBrl: Number(
            grossCells
              .filter((c) => c.status === 'Estimado')
              .reduce((s, c) => s + (c.amountBrl || 0), 0)
              .toFixed(2),
          ),
        };
      });
    }

    return DIVIDEND_MATRIX.map((row) => {
      const cells = row.cells.map((c) => {
        if (c.amountBrl === null || c.status === 'N/D') return c;
        const scaledAmt = Number((c.amountBrl * mult).toFixed(2));
        return {
          ...c,
          amountBrl: scaledAmt,
          taxBasis,
          status:
            year !== '2026' && (c.status === 'Anunciado' || c.status === 'Estimado')
              ? ('Recebido' as const)
              : c.status,
        };
      });

      const totalReceivedBrl = cells
        .filter((c) => c.status === 'Recebido')
        .reduce((s, c) => s + (c.amountBrl || 0), 0);
      const totalAnnouncedBrl = cells
        .filter((c) => c.status === 'Anunciado')
        .reduce((s, c) => s + (c.amountBrl || 0), 0);
      const totalEstimatedBrl = cells
        .filter((c) => c.status === 'Estimado')
        .reduce((s, c) => s + (c.amountBrl || 0), 0);

      return {
        ...row,
        cells,
        totalReceivedBrl,
        totalAnnouncedBrl,
        totalEstimatedBrl,
      };
    });
  }, [consolidated.computedDividends, consolidated.dividendMatrix, hasAutoDividends, mult, taxBasis, year]);

  const overrideMap = useMemo(
    () => new Map(corporateEventOverrides.map((ov) => [ov.eventKey, ov])),
    [corporateEventOverrides],
  );

  const formatEventKindLabel = (kind: CorporateEventKind): string => {
    if (kind === 'jcp') return 'JCP';
    if (kind === 'split') return 'Desdobramento';
    if (kind === 'bonus') return 'Bonificação';
    return 'Provento';
  };

  const openNewManualEventModal = () => {
    setEditingOverrideId(null);
    setEvTicker(assets.find((a) => !a.customProductId)?.ticker || 'ITUB4');
    setEvKind('dividend');
    setEvExDate(new Date().toISOString().slice(0, 10));
    setEvPaymentDate(new Date().toISOString().slice(0, 10));
    setEvAmountPerShare('0.50');
    setEvRatioFactor('2');
    setEvRatioLabel('2:1');
    setEvTaxRatePct('0');
    setEvNotes('');
    setEventModalOpen(true);
  };

  const openEditDividendModal = (rec: ComputedDividendRecord) => {
    setEditingOverrideId(rec.eventKey);
    setEvTicker(rec.ticker);
    setEvKind(rec.kind);
    setEvExDate(rec.exDate);
    setEvPaymentDate(rec.paymentDate || rec.exDate);
    setEvAmountPerShare(String(rec.amountPerShare));
    setEvTaxRatePct(String(rec.taxRatePct));
    setEvNotes(rec.notes || '');
    setEventModalOpen(true);
  };

  const handleSaveEventModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveEventOverride) return;
    const isSplitType = evKind === 'split' || evKind === 'bonus';
    const cleanTicker = evTicker.trim().toUpperCase();
    if (!cleanTicker) return;

    const existingOv = editingOverrideId ? overrideMap.get(editingOverrideId) : null;
    const isManualNew = !editingOverrideId;
    const eventKey = isManualNew ? `manual-${cleanTicker}-${Date.now()}` : editingOverrideId;
    const ovId = existingOv?.id || `ov-${eventKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

    const parsedAmt = Math.max(0, Number(evAmountPerShare.replace(',', '.')) || 0);
    const parsedRatio = Math.max(0.01, Number(evRatioFactor.replace(',', '.')) || 1);
    const parsedTax = Math.max(0, Math.min(40, Number(evTaxRatePct.replace(',', '.')) || 0));

    let numerator: number | null = null;
    let denominator: number | null = null;
    if (isSplitType) {
      const ratioParts = evRatioLabel.split(':').map((s) => Number(s.trim().replace(',', '.')));
      if (
        ratioParts.length === 2 &&
        Number.isFinite(ratioParts[0]) &&
        Number.isFinite(ratioParts[1]) &&
        ratioParts[0] > 0 &&
        ratioParts[1] > 0
      ) {
        numerator = ratioParts[0];
        denominator = ratioParts[1];
      } else {
        numerator = parsedRatio;
        denominator = 1;
      }
    }

    const payload: CorporateEventOverride = {
      id: ovId,
      eventKey,
      ticker: cleanTicker,
      action: isManualNew ? 'manual' : 'override',
      kind: evKind,
      exDate: evExDate,
      paymentDate: isSplitType ? null : evPaymentDate || null,
      amountPerShare: isSplitType ? null : parsedAmt,
      numerator,
      denominator,
      taxRatePct: isSplitType ? 0 : parsedTax,
      notes: evNotes.trim() || (isManualNew ? 'Evento corporativo manual' : 'Ajustado manualmente'),
    };
    onSaveEventOverride(payload);
    setEventModalOpen(false);
  };

  const handleIgnoreMarketEvent = (
    eventKey: string,
    ticker: string,
    kind: CorporateEventKind,
    exDate: string,
  ) => {
    if (!onSaveEventOverride) return;
    const existing = overrideMap.get(eventKey);
    onSaveEventOverride({
      id: existing?.id || `ov-${eventKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      eventKey,
      ticker: ticker.toUpperCase(),
      action: 'ignore',
      kind,
      exDate,
      notes: 'Ignorado manualmente pelo investidor',
    });
  };

  // Monthly stacked bars for clickable Recharts BarChart
  const monthlyBars = useMemo(() => {
    return MONTHS_SHORT.map((month, idx) => {
      let received = 0;
      let announced = 0;
      let estimated = 0;
      let prevYear = 0;
      for (const row of scaledMatrix) {
        const cell = row.cells[idx];
        if (!cell || cell.amountBrl === null) continue;
        if (cell.status === 'Recebido') received += cell.amountBrl;
        else if (cell.status === 'Anunciado') announced += cell.amountBrl;
        else if (cell.status === 'Estimado') estimated += cell.amountBrl;
      }
      // Compute 2025 comparison using deterministic 0.84 ratio + mild seasonal variance
      const seasonal = 0.78 + ((idx * 7) % 11) * 0.014;
      prevYear = Number((received * seasonal).toFixed(2));

      return {
        month,
        shortMonth: isMobile ? month.slice(0, 1) : month,
        idx,
        received: Number(received.toFixed(2)),
        announced: Number(announced.toFixed(2)),
        estimated: Number(estimated.toFixed(2)),
        prevYear,
        totalStack: Number((received + announced + estimated).toFixed(2)),
      };
    });
  }, [isMobile, scaledMatrix]);

  // Strict separation of Received, Announced, and Estimated totals + Rich KPIs
  const incomeSummary = useMemo(() => {
    const received = scaledMatrix.reduce((s, r) => s + r.totalReceivedBrl, 0);
    const announced = scaledMatrix.reduce((s, r) => s + r.totalAnnouncedBrl, 0);
    const estimated = scaledMatrix.reduce((s, r) => s + r.totalEstimatedBrl, 0);
    const monthlyAvg = received / 12;
    const dailyAvg = received / 365;
    const bestMonth = [...monthlyBars].sort((a, b) => b.received - a.received)[0];
    const yocPct = totalPortfolioInvested > 0 ? (received / totalPortfolioInvested) * 100 : 0;
    const dyPct = totalPortfolioBalance > 0 ? (received / totalPortfolioBalance) * 100 : 0;
    const fireCapital = (fireGoal?.monthlyIncomeBrl ?? 8000) * 1200 / (fireGoal?.swrPct ?? 4);
    const fireCoveragePct = Math.min(100, Math.max(0,totalPortfolioBalance) / fireCapital * 100);

    // YoY growth based on annual series
    const y2026 = DIVIDEND_YOY_ANNUAL[DIVIDEND_YOY_ANNUAL.length - 1];
    const y2025 = DIVIDEND_YOY_ANNUAL[DIVIDEND_YOY_ANNUAL.length - 2];
    const y2023 = DIVIDEND_YOY_ANNUAL[0];
    const yoyGrowthPct =
      year === '2026'
        ? ((y2026.total - y2025.total) / y2025.total) * 100
        : ((y2025.total - DIVIDEND_YOY_ANNUAL[1].total) / DIVIDEND_YOY_ANNUAL[1].total) * 100;
    const cagr3yPct = (Math.pow(y2026.total / y2023.total, 1 / 3) - 1) * 100;

    return {
      received,
      announced,
      estimated,
      monthlyAvg,
      dailyAvg,
      bestMonth,
      yocPct,
      dyPct,
      fireCoveragePct,
      yoyGrowthPct,
      cagr3yPct,
    };
  }, [
    fireGoal,
    monthlyBars,
    scaledMatrix,
    totalPortfolioBalance,
    totalPortfolioInvested,
    year,
  ]);

  // Annual YoY data scaled by tax basis
  const annualYoyChartData = useMemo(() => {
    return DIVIDEND_YOY_ANNUAL.map((row) => ({
      year: row.year,
      acoes: Math.round(row.acoes * taxFactor),
      fiis: Math.round(row.fiis * taxFactor),
      eua: Math.round(row.eua * taxFactor),
      total: Math.round(row.total * taxFactor),
    }));
  }, [taxFactor]);

  // Proventos por Classe & Top Pagadores
  const classIncomeBreakdown = useMemo(() => {
    const map = new Map<AssetClass, number>();
    for (const row of scaledMatrix) {
      map.set(row.assetClass, (map.get(row.assetClass) || 0) + row.totalReceivedBrl);
    }
    const total = Math.max(1, incomeSummary.received);
    return Array.from(map.entries())
      .map(([assetClass, value]) => ({
        assetClass,
        value,
        pct: (value / total) * 100,
        color: CLASS_COLORS[assetClass] || '#8B5CF6',
      }))
      .sort((a, b) => b.value - a.value);
  }, [incomeSummary.received, scaledMatrix]);

  const topPayers = useMemo(() => {
    const assetByTicker = new Map(assets.map((a) => [a.ticker, a]));
    const total = Math.max(1, incomeSummary.received);
    return scaledMatrix
      .filter((r) => r.totalReceivedBrl > 0)
      .map((row) => {
        const owned = assetByTicker.get(row.ticker);
        const monthsPaid = row.cells.filter(
          (c) => c.status === 'Recebido' && (c.amountBrl || 0) > 0,
        ).length;
        const yoc =
          owned && owned.investedBrl > 0
            ? (row.totalReceivedBrl / owned.investedBrl) * 100
            : null;
        return {
          ticker: row.ticker,
          name: row.name,
          assetClass: row.assetClass,
          owned,
          received: row.totalReceivedBrl,
          sharePct: (row.totalReceivedBrl / total) * 100,
          dy: owned?.dy12m ?? null,
          yoc,
          monthsPaid,
        };
      })
      .sort((a, b) => b.received - a.received);
  }, [assets, incomeSummary.received, scaledMatrix]);

  // External Flow Summary
  const externalFlowSummary = useMemo(() => {
    let aportes = 0;
    let retiradas = 0;
    for (const tx of transactions) {
      if (tx.type === 'Aporte') aportes += tx.totalBrl;
      if (tx.type === 'Retirada') retiradas += tx.totalBrl;
    }
    return { aportes, retiradas, net: aportes - retiradas };
  }, [transactions]);

  // Filtered Transactions
  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (groupFilter !== 'Todos' && tx.group !== groupFilter) return false;
      if (selectedMonthIdx !== null) {
        const m = Number(tx.date.split('-')[1]) - 1;
        if (m !== selectedMonthIdx) return false;
      }
      if (!q) return true;
      return (
        (tx.ticker || '').toLowerCase().includes(q) ||
        tx.type.toLowerCase().includes(q) ||
        tx.notes.toLowerCase().includes(q) ||
        tx.assetClass.toLowerCase().includes(q)
      );
    });
  }, [groupFilter, search, selectedMonthIdx, transactions]);

  const extratoChips = useMemo<ActiveFilterChip[]>(() => {
    const list: ActiveFilterChip[] = [];
    if (groupFilter !== 'Todos') {
      list.push({
        id: 'group',
        label: `Grupo: ${groupFilter}`,
        onRemove: () => setGroupFilter('Todos'),
      });
    }
    if (selectedMonthIdx !== null) {
      list.push({
        id: 'month',
        label: `Mês: ${MONTHS_SHORT[selectedMonthIdx]}/${year}`,
        onRemove: () => setSelectedMonthIdx(null),
      });
    }
    return list;
  }, [groupFilter, selectedMonthIdx, year]);

  const clearExtratoFilters = () => {
    setSearch('');
    setGroupFilter('Todos');
    setSelectedMonthIdx(null);
  };

  // Heatmap global max
  const globalHeatMax = useMemo(() => {
    let m = 1;
    for (const row of scaledMatrix) {
      for (const c of row.cells) {
        if (c.amountBrl && c.amountBrl > m) m = c.amountBrl;
      }
    }
    return m;
  }, [scaledMatrix]);

  const getHeatLevelClass = (cell: DividendCell, rowMax: number): string => {
    if (cell.status === 'N/D') {
      return 'cnt-nd-pattern border border-dashed border-[var(--cnt-border-strong)] text-[var(--cnt-text-secondary)]';
    }
    if (cell.status === 'Zero comprovado' || !cell.amountBrl || cell.amountBrl <= 0) {
      return 'bg-[var(--cnt-heat-0)] text-[var(--cnt-text-secondary)]/70 border border-transparent';
    }
    const denom = scaleMode === 'global' ? globalHeatMax : Math.max(1, rowMax);
    const ratio = cell.amountBrl / denom;
    if (ratio < 0.22) return 'bg-[var(--cnt-heat-1)] text-[var(--cnt-text-primary)]';
    if (ratio < 0.45) return 'bg-[var(--cnt-heat-2)] text-[var(--cnt-text-primary)]';
    if (ratio < 0.72) return 'bg-[var(--cnt-heat-3)] text-white';
    return 'bg-[var(--cnt-heat-4)] text-white font-semibold';
  };

  const MONTHLY_STACK_ORDER = ['received', 'announced', 'estimated'];
  const ANNUAL_STACK_ORDER = ['acoes', 'fiis', 'eua'];

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-6'}>
      {/* 1. FIVE ROBUST DIVIDEND KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-3.5">
        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--cnt-text-secondary)]">
            <span>Recebido em {year} ({taxBasis})</span>
            <span className="tnum font-semibold text-[var(--cnt-positive)] inline-flex items-center gap-0.5">
              <TrendingUp className="w-3 h-3" />
              {formatPct(incomeSummary.yoyGrowthPct)} YoY
            </span>
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-[var(--cnt-text-primary)]">
            <CntMaskedValue value={formatBrl(incomeSummary.received)} />
          </div>
          <div className="mt-1 text-[11px] text-[var(--cnt-text-secondary)]">
            CAGR 3 anos: <strong className="tnum text-[var(--cnt-text-primary)]">+{incomeSummary.cagr3yPct.toFixed(1)}% a.a.</strong>
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--cnt-text-secondary)]">
            <span>Média mensal</span>
            <span className="tnum">Recorde: {incomeSummary.bestMonth?.month}</span>
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-[var(--cnt-text-primary)]">
            <CntMaskedValue value={formatBrl(incomeSummary.monthlyAvg)} />
          </div>
          <div className="mt-1 text-[11px] text-[var(--cnt-text-secondary)]">
            Melhor mês:{' '}
            <strong className="text-[var(--cnt-text-primary)]">
              <CntMaskedValue
                value={formatBrl(incomeSummary.bestMonth?.received || 0)}
                placeholder="R$ •••"
              />
            </strong>
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--cnt-text-secondary)]">
            <span>Yield on Cost (YoC)</span>
            <span className="tnum">DY: {incomeSummary.dyPct.toFixed(2)}%</span>
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold tnum text-[var(--cnt-positive)]">
            {incomeSummary.yocPct.toFixed(2)}%
          </div>
          <div className="mt-1 text-[11px] text-[var(--cnt-text-secondary)]">
            Proventos isentos · ref. CDI líq. ~11,7%
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--cnt-text-secondary)]">
            <span>Renda diária média</span>
            <span className="tnum text-[var(--cnt-accent)] font-semibold">
              {incomeSummary.fireCoveragePct.toFixed(1)}% FIRE
            </span>
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-[var(--cnt-text-primary)]">
            <CntMaskedValue value={formatBrl(incomeSummary.dailyAvg)} placeholder="R$ ••" />
            <span className="text-xs font-normal text-[var(--cnt-text-secondary)]">/dia</span>
          </div>
          <div className="mt-1 text-[11px] text-[var(--cnt-text-secondary)]">
            {fireGoal?'Progresso patrimonial · meta da carteira':'Progresso patrimonial · referência padrão'}
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4 sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs text-[var(--cnt-text-secondary)]">
            <span>Provisionados (separados)</span>
            <CntInfoHint
              label="Separação de estados de proventos"
              text="Anunciados e Estimados nunca são somados ao total Recebido para evitar dupla contagem."
            />
          </div>
          <div className="mt-1.5 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--cnt-info)] font-medium">Anunciado</span>
              <span className="font-semibold text-[var(--cnt-text-primary)]">
                <CntMaskedValue value={formatBrl(incomeSummary.announced)} placeholder="R$ •••" />
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--cnt-warning)] font-medium">Estimado</span>
              <span className="font-semibold text-[var(--cnt-text-primary)]">
                <CntMaskedValue value={formatBrl(incomeSummary.estimated)} placeholder="R$ •••" />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. CLICKABLE MONTHLY STACKED BAR CHART (RECHARTS — ZERO MID-BAR CURVES!) */}
      <CntSectionCard
        title={`Evolução Mensal de Proventos (${year} · ${taxBasis})`}
        subtitle={
          selectedMonthIdx !== null
            ? `Mês selecionado: ${MONTHS_SHORT[selectedMonthIdx]}/${year} — extrato filtrado automaticamente.`
            : 'Clique em qualquer barra mensal para filtrar os lançamentos do extrato abaixo.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {selectedMonthIdx !== null && (
              <button
                type="button"
                onClick={() => setSelectedMonthIdx(null)}
                className="min-h-[34px] px-2.5 rounded-[8px] border border-[var(--cnt-primary)]/40 bg-[var(--cnt-primary)]/10 text-xs font-semibold text-[var(--cnt-accent)] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{MONTHS_SHORT[selectedMonthIdx]}</span>
              </button>
            )}

            <div className="inline-flex p-1 rounded-[10px] bg-[var(--cnt-elevated)]">
              {(['2026', '2025', '2024'] as const).map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => {
                    setYear(y);
                    setSelectedMonthIdx(null);
                  }}
                  className={`min-h-[32px] px-3 rounded-[7px] text-xs font-semibold tnum cursor-pointer ${
                    year === y
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>

            <div className="inline-flex p-1 rounded-[10px] bg-[var(--cnt-elevated)]">
              {(['Líquido', 'Bruto'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setTaxBasis(b)}
                  className={`min-h-[32px] px-3 rounded-[7px] text-xs font-semibold cursor-pointer ${
                    taxBasis === b
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>
        }
      >
        <div className="w-full touch-pan-y" style={{ height: isMobile ? 220 : 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlyBars}
              margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
              onClick={(state) => {
                const idx = state?.activeTooltipIndex;
                if (typeof idx === 'number') {
                  setSelectedMonthIdx((prev) => (prev === idx ? null : idx));
                }
              }}
            >
              <CartesianGrid
                strokeDasharray="3 4"
                vertical={false}
                stroke="var(--cnt-border-subtle)"
              />
              <XAxis
                dataKey="shortMonth"
                tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => (isMasked ? '••' : `R$${v}`)}
                tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                cursor={{ fill: 'rgba(139, 92, 246, 0.08)' }}
                contentStyle={{
                  backgroundColor: 'var(--cnt-elevated)',
                  borderColor: 'var(--cnt-border-strong)',
                  borderRadius: 12,
                  fontSize: 12,
                  color: 'var(--cnt-text-primary)',
                }}
                labelFormatter={(_, payload) => {
                  const row = payload?.[0]?.payload as { month?: string } | undefined;
                  return row?.month ? `${row.month}/${year}` : '';
                }}
                formatter={(val: unknown, name: unknown) => {
                  const labels: Record<string, string> = {
                    received: 'Recebido',
                    announced: 'Anunciado',
                    estimated: 'Estimado',
                  };
                  return [
                    isMasked ? 'R$ •••' : formatBrl(Number(val || 0)),
                    labels[String(name)] || String(name),
                  ];
                }}
              />
              <Bar
                dataKey="received"
                stackId="income"
                maxBarSize={38}
                shape={(p: unknown) => (
                  <StackedSegmentShape
                    {...(p as Record<string, unknown>)}
                    segmentKey="received"
                    stackOrder={MONTHLY_STACK_ORDER}
                  />
                )}
              >
                {monthlyBars.map((entry) => (
                  <Cell
                    key={`rec-${entry.idx}`}
                    fill={
                      selectedMonthIdx === null || selectedMonthIdx === entry.idx
                        ? '#8B5CF6'
                        : '#8B5CF6'
                    }
                    fillOpacity={
                      selectedMonthIdx === null || selectedMonthIdx === entry.idx ? 0.92 : 0.35
                    }
                    className="cursor-pointer"
                  />
                ))}
              </Bar>
              <Bar
                dataKey="announced"
                stackId="income"
                maxBarSize={38}
                fill="#38BDF8"
                shape={(p: unknown) => (
                  <StackedSegmentShape
                    {...(p as Record<string, unknown>)}
                    segmentKey="announced"
                    stackOrder={MONTHLY_STACK_ORDER}
                  />
                )}
              />
              <Bar
                dataKey="estimated"
                stackId="income"
                maxBarSize={38}
                fill="#F59E0B"
                shape={(p: unknown) => (
                  <StackedSegmentShape
                    {...(p as Record<string, unknown>)}
                    segmentKey="estimated"
                    stackOrder={MONTHLY_STACK_ORDER}
                  />
                )}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 pt-3 border-t border-[var(--cnt-border-subtle)] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[var(--cnt-text-secondary)]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#8B5CF6]" />
              Recebido
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#38BDF8]" />
              Anunciado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#F59E0B]" />
              Estimado
            </span>
          </div>
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>Toque em um mês para filtrar o extrato</span>
          </span>
        </div>
      </CntSectionCard>

      {/* 3. WORKSPACE SWITCHER: ANÁLISE | EXTRATO | MAPA ANUAL | EVENTOS (SPLITS & PROVENTOS) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CntTabs
          ariaLabel="Visão de Proventos e Extrato"
          active={subTab}
          onChange={setSubTab}
          variant="underline"
          tabs={[
            { id: 'analise', label: 'Análise & Ano a Ano' },
            { id: 'extrato', label: 'Extrato & Fluxos', count: filteredTransactions.length },
            { id: 'mapa', label: 'Mapa Anual (Heatmap)', count: scaledMatrix.length },
            {
              id: 'eventos',
              label: 'Eventos (Splits & Proventos)',
              count: consolidated.appliedSplits.length + consolidated.computedDividends.length,
            },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          {onRefreshCorporateEvents && (
            <button
              type="button"
              onClick={onRefreshCorporateEvents}
              disabled={eventsLoading}
              className="min-h-[38px] px-3 rounded-[10px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] bg-[var(--cnt-card)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {eventsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--cnt-accent)]" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[var(--cnt-positive)]" />
              )}
              <span>Sincronizar mercado</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenComposer({ type: 'Dividendo' })}
            className="min-h-[38px] px-3.5 rounded-[10px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] bg-[var(--cnt-card)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
            <span>Registrar aporte / provento</span>
          </button>
        </div>
      </div>

      {subTab === 'analise' ? (
        <div className="space-y-5">
          {/* YoY Comparative Chart + Breakdown by Class */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            <CntSectionCard
              title={
                yoyMode === 'anual'
                  ? 'Evolução Anual de Proventos (2023–2026)'
                  : 'Comparativo Mensal: 2025 vs 2026'
              }
              subtitle={
                yoyMode === 'anual'
                  ? `Crescimento composto de +${incomeSummary.cagr3yPct.toFixed(1)}% ao ano por classe pagadora.`
                  : 'Compare mês a mês o avanço dos proventos recebidos em 2026 frente a 2025.'
              }
              action={
                <div className="inline-flex p-0.5 rounded-[9px] bg-[var(--cnt-elevated)]">
                  {(
                    [
                      { id: 'anual', label: 'Anual (4 anos)' },
                      { id: 'mensal', label: '2025 vs 2026' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setYoyMode(m.id)}
                      className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold cursor-pointer ${
                        yoyMode === m.id
                          ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                          : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              }
              className="xl:col-span-8"
            >
              <div className="w-full touch-pan-y" style={{ height: isMobile ? 230 : 275 }}>
                <ResponsiveContainer width="100%" height="100%">
                  {yoyMode === 'anual' ? (
                    <BarChart
                      data={annualYoyChartData}
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 4"
                        vertical={false}
                        stroke="var(--cnt-border-subtle)"
                      />
                      <XAxis
                        dataKey="year"
                        tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v: number) =>
                          isMasked ? '••' : `R$${(v / 1000).toFixed(0)}k`
                        }
                        tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={54}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(139, 92, 246, 0.08)' }}
                        contentStyle={{
                          backgroundColor: 'var(--cnt-elevated)',
                          borderColor: 'var(--cnt-border-strong)',
                          borderRadius: 12,
                          fontSize: 12,
                          color: 'var(--cnt-text-primary)',
                        }}
                        formatter={(val: unknown, name: unknown) => {
                          const map: Record<string, string> = {
                            acoes: 'Ações BR',
                            fiis: 'FIIs',
                            eua: 'Stocks EUA',
                          };
                          return [
                            isMasked ? 'R$ •••••' : formatBrl(Number(val || 0)),
                            map[String(name)] || String(name),
                          ];
                        }}
                      />
                      <Bar
                        dataKey="acoes"
                        stackId="yoy"
                        fill={CLASS_COLORS['Ações BR']}
                        maxBarSize={56}
                        shape={(p: unknown) => (
                          <StackedSegmentShape
                            {...(p as Record<string, unknown>)}
                            segmentKey="acoes"
                            stackOrder={ANNUAL_STACK_ORDER}
                          />
                        )}
                      />
                      <Bar
                        dataKey="fiis"
                        stackId="yoy"
                        fill={CLASS_COLORS.FIIs}
                        maxBarSize={56}
                        shape={(p: unknown) => (
                          <StackedSegmentShape
                            {...(p as Record<string, unknown>)}
                            segmentKey="fiis"
                            stackOrder={ANNUAL_STACK_ORDER}
                          />
                        )}
                      />
                      <Bar
                        dataKey="eua"
                        stackId="yoy"
                        fill={CLASS_COLORS['Stocks EUA']}
                        maxBarSize={56}
                        shape={(p: unknown) => (
                          <StackedSegmentShape
                            {...(p as Record<string, unknown>)}
                            segmentKey="eua"
                            stackOrder={ANNUAL_STACK_ORDER}
                          />
                        )}
                      />
                    </BarChart>
                  ) : (
                    <BarChart
                      data={monthlyBars}
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                      barGap={4}
                    >
                      <CartesianGrid
                        strokeDasharray="3 4"
                        vertical={false}
                        stroke="var(--cnt-border-subtle)"
                      />
                      <XAxis
                        dataKey="shortMonth"
                        tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v: number) => (isMasked ? '••' : `R$${v}`)}
                        tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={54}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(139, 92, 246, 0.08)' }}
                        contentStyle={{
                          backgroundColor: 'var(--cnt-elevated)',
                          borderColor: 'var(--cnt-border-strong)',
                          borderRadius: 12,
                          fontSize: 12,
                          color: 'var(--cnt-text-primary)',
                        }}
                        formatter={(val: unknown, name: unknown) => [
                          isMasked ? 'R$ •••' : formatBrl(Number(val || 0)),
                          name === 'received' ? '2026 (Atual)' : '2025 (Anterior)',
                        ]}
                      />
                      <Bar
                        dataKey="prevYear"
                        fill="var(--cnt-text-secondary)"
                        fillOpacity={0.45}
                        radius={[5, 5, 0, 0]}
                        maxBarSize={18}
                      />
                      <Bar
                        dataKey="received"
                        fill="#8B5CF6"
                        radius={[5, 5, 0, 0]}
                        maxBarSize={18}
                      />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>

              <div className="mt-3 pt-3 border-t border-[var(--cnt-border-subtle)] flex flex-wrap items-center gap-4 text-[11px] text-[var(--cnt-text-secondary)]">
                {yoyMode === 'anual' ? (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-[3px]"
                        style={{ backgroundColor: CLASS_COLORS['Ações BR'] }}
                      />
                      Ações BR
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-[3px]"
                        style={{ backgroundColor: CLASS_COLORS.FIIs }}
                      />
                      FIIs
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-[3px]"
                        style={{ backgroundColor: CLASS_COLORS['Stocks EUA'] }}
                      />
                      Stocks EUA
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-[3px] bg-[var(--cnt-text-secondary)]/50" />
                      2025
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-[3px] bg-[#8B5CF6]" />
                      2026
                    </span>
                  </>
                )}
              </div>
            </CntSectionCard>

            {/* Proventos por Classe */}
            <CntSectionCard
              title="Proventos por Classe"
              subtitle={`Origem da renda recebida em ${year}.`}
              className="xl:col-span-4 flex flex-col justify-between"
            >
              <div className="space-y-4">
                {classIncomeBreakdown.map((item) => (
                  <div key={item.assetClass} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-[var(--cnt-text-primary)]">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.assetClass}
                      </span>
                      <span className="tnum font-semibold text-[var(--cnt-text-primary)]">
                        <CntMaskedValue value={formatBrl(item.value)} placeholder="R$ •••" />{' '}
                        <span className="text-[var(--cnt-text-secondary)] font-normal">
                          ({item.pct.toFixed(1)}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--cnt-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 pt-3.5 border-t border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-secondary)] space-y-1.5">
                <div className="flex justify-between">
                  <span>Ativos pagadores no ano</span>
                  <strong className="tnum text-[var(--cnt-text-primary)]">
                    {topPayers.length} ativos
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Maior pagador individual</span>
                  <strong className="tnum text-[var(--cnt-text-primary)]">
                    {topPayers[0]
                      ? `${topPayers[0].ticker} (${topPayers[0].sharePct.toFixed(1)}%)`
                      : '—'}
                  </strong>
                </div>
              </div>
            </CntSectionCard>
          </div>

          {/* Top Payers Ranking (Table on Desktop, Native Cards on Mobile) */}
          <CntSectionCard
            title={`Maiores Pagadores da Carteira (${year})`}
            subtitle="Ranking consolidado por valor recebido, Yield on Cost e regularidade de pagamentos."
          >
            {isMobile ? (
              <div className="space-y-2.5">
                {topPayers.map((item) => (
                  <button
                    key={item.ticker}
                    type="button"
                    onClick={() => onOpenAsset(item.ticker)}
                    className="w-full text-left rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 p-3.5 space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.owned && (
                          <CntAssetLogo
                            ticker={item.ticker}
                            code={item.owned.brandCode}
                            bg={item.owned.brandBg}
                            fg={item.owned.brandFg}
                            size="sm"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                            {item.ticker}
                          </div>
                          <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                            {item.assetClass} · {item.monthsPaid}/12 meses
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-semibold text-[var(--cnt-positive)]">
                          <CntMaskedValue value={formatBrl(item.received)} placeholder="R$ •••" />
                        </div>
                        <div className="text-[11px] tnum text-[var(--cnt-text-secondary)]">
                          {item.sharePct.toFixed(1)}% da renda
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                      <th className="text-left font-medium py-2.5 px-3">Ativo</th>
                      <th className="text-left font-medium py-2.5 px-3">Classe</th>
                      <th className="text-right font-medium py-2.5 px-3">Recebido ({year})</th>
                      <th className="text-right font-medium py-2.5 px-3">Participação</th>
                      <th className="text-right font-medium py-2.5 px-3">DY 12m</th>
                      <th className="text-right font-medium py-2.5 px-3">Yield on Cost</th>
                      <th className="text-right font-medium py-2.5 px-3">Frequência</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                    {topPayers.map((item) => (
                      <tr
                        key={item.ticker}
                        onClick={() => onOpenAsset(item.ticker)}
                        className="hover:bg-[var(--cnt-elevated)]/40 cursor-pointer"
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5">
                            {item.owned && (
                              <CntAssetLogo
                                ticker={item.ticker}
                                code={item.owned.brandCode}
                                bg={item.owned.brandBg}
                                fg={item.owned.brandFg}
                                size="sm"
                              />
                            )}
                            <div>
                              <div className="font-semibold text-[var(--cnt-text-primary)]">
                                {item.ticker}
                              </div>
                              <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                                {item.name}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--cnt-text-secondary)]">
                          {item.assetClass}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[var(--cnt-positive)]">
                          <CntMaskedValue value={formatBrl(item.received)} placeholder="R$ •••" />
                        </td>
                        <td className="py-2.5 px-3 text-right text-[var(--cnt-text-primary)]">
                          {item.sharePct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3 text-right text-[var(--cnt-text-primary)]">
                          {item.dy !== null ? `${item.dy.toFixed(2)}%` : 'N/D'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[var(--cnt-accent)]">
                          {item.yoc !== null ? `${item.yoc.toFixed(2)}%` : 'N/D'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[var(--cnt-text-secondary)]">
                          {item.monthsPaid}/12 meses
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CntSectionCard>
        </div>
      ) : subTab === 'extrato' ? (
        <div className="space-y-4">
          {/* Quiet Net External Flow Strip */}
          <div className="rounded-[14px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-[var(--cnt-text-primary)]">
                Fluxo externo líquido:
              </span>
              <span className="text-[var(--cnt-positive)] font-semibold">
                <CntMaskedValue
                  value={`${externalFlowSummary.net >= 0 ? '+' : ''}${formatBrl(externalFlowSummary.net)}`}
                  placeholder="R$ •••••"
                />
              </span>
              <span className="text-[var(--cnt-text-secondary)]">
                (Aportes{' '}
                <CntMaskedValue value={formatBrl(externalFlowSummary.aportes)} placeholder="R$ •••" />{' '}
                − Retiradas{' '}
                <CntMaskedValue value={formatBrl(externalFlowSummary.retiradas)} placeholder="R$ •••" />)
              </span>
            </div>
            <span className="text-[11px] text-[var(--cnt-text-secondary)]">
              Compras e vendas de ativos não alteram o fluxo externo
            </span>
          </div>

          <CntFilterBar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar por ticker, tipo ou observação..."
            chips={extratoChips}
            onClearAll={clearExtratoFilters}
            resultLabel={`${filteredTransactions.length} ${
              filteredTransactions.length === 1 ? 'lançamento' : 'lançamentos'
            }`}
            panelTitle="Filtrar extrato"
            panelContent={
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                    Grupo de lançamento
                  </label>
                  <select
                    value={groupFilter}
                    onChange={(e) => setGroupFilter(e.target.value as GroupFilter)}
                    className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                  >
                    <option value="Todos">Todos os grupos</option>
                    <option value="Negociação">Negociação (Compra / Venda)</option>
                    <option value="Fluxo externo">Fluxo externo (Aporte / Retirada)</option>
                    <option value="Renda">Renda (Proventos)</option>
                    <option value="Custo">Custos e taxas</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                    Mês de referência ({year})
                  </label>
                  <select
                    value={selectedMonthIdx === null ? '' : String(selectedMonthIdx)}
                    onChange={(e) =>
                      setSelectedMonthIdx(e.target.value === '' ? null : Number(e.target.value))
                    }
                    className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                  >
                    <option value="">Todos os meses</option>
                    {MONTHS_SHORT.map((m, idx) => (
                      <option key={m} value={idx}>
                        {m}/{year}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            }
          />

          <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] overflow-hidden divide-y divide-[var(--cnt-border-subtle)]">
            {filteredTransactions.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <p className="text-sm text-[var(--cnt-text-secondary)]">
                  Nenhum lançamento encontrado para os filtros ativos.
                </p>
                {selectedMonthIdx !== null && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonthIdx(null)}
                    className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline cursor-pointer"
                  >
                    Mostrar todos os meses
                  </button>
                )}
              </div>
            ) : (
              filteredTransactions.map((tx) => {
                const isInflow =
                  tx.group === 'Renda' || tx.type === 'Aporte' || tx.type === 'Venda';
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setActiveTx(tx)}
                    className={`w-full text-left px-4 sm:px-5 ${
                      density === 'compacta' ? 'py-3' : 'py-3.5'
                    } flex items-center justify-between gap-3 hover:bg-[var(--cnt-elevated)]/60 transition-colors cursor-pointer`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${
                          isInflow
                            ? 'bg-[var(--cnt-positive)]/12 text-[var(--cnt-positive)]'
                            : 'bg-[var(--cnt-elevated)] text-[var(--cnt-text-secondary)]'
                        }`}
                      >
                        {isInflow ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                            {tx.type}
                            {tx.ticker ? ` · ${tx.ticker}` : ''}
                          </span>
                          <span className="text-xs text-[var(--cnt-text-secondary)]">
                            {tx.group}
                          </span>
                          <CntStatusText status={tx.status} className="!text-[11px]" />
                        </div>
                        <p className="text-xs text-[var(--cnt-text-secondary)] truncate mt-0.5">
                          <span className="tnum">{formatDateBr(tx.date)}</span> · {tx.notes}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-semibold ${
                          tx.group === 'Renda'
                            ? 'text-[var(--cnt-positive)]'
                            : 'text-[var(--cnt-text-primary)]'
                        }`}
                      >
                        <CntMaskedValue
                          value={`${tx.group === 'Renda' ? '+' : ''}${formatBrl(tx.totalBrl)}`}
                          placeholder="R$ ••••"
                        />
                      </div>
                      {tx.quantity !== null && (
                        <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                          <CntMaskedValue value={`${tx.quantity} un.`} placeholder="•• un." />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : subTab === 'mapa' ? (
        /* MAPA ANUAL HEATMAP */
        <CntSectionCard
          title={`Mapa Anual de Proventos (${year} · ${taxBasis})`}
          subtitle="Clique em qualquer célula para auditar status, eventos e observações. Totais somam apenas valores recebidos."
          action={
            <div className="inline-flex p-1 rounded-[10px] bg-[var(--cnt-elevated)]">
              {(
                [
                  { id: 'global', label: 'Escala Global' },
                  { id: 'row', label: 'Por Ativo' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setScaleMode(s.id)}
                  className={`min-h-[34px] px-3 rounded-[7px] text-xs font-semibold cursor-pointer ${
                    scaleMode === s.id
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          }
        >
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full min-w-[780px] border-separate border-spacing-1 text-xs">
              <thead>
                <tr className="text-[var(--cnt-text-secondary)]">
                  <th className="text-left font-medium py-2 px-2 sticky left-0 bg-[var(--cnt-card)] z-10 w-[124px]">
                    Ativo
                  </th>
                  {MONTHS_SHORT.map((m) => (
                    <th key={m} className="text-center font-medium py-2 px-1">
                      {m}
                    </th>
                  ))}
                  <th className="text-right font-semibold py-2 px-2 text-[var(--cnt-text-primary)]">
                    Recebido
                  </th>
                </tr>
              </thead>
              <tbody>
                {scaledMatrix.map((row) => {
                  const rowMax = Math.max(1, ...row.cells.map((c) => c.amountBrl || 0));
                  return (
                    <tr key={row.ticker}>
                      <td className="py-1.5 px-2 sticky left-0 bg-[var(--cnt-card)] z-10">
                        <div className="font-semibold text-[var(--cnt-text-primary)]">
                          {row.ticker}
                        </div>
                        <div className="text-[10px] text-[var(--cnt-text-secondary)]">
                          {row.assetClass}
                        </div>
                      </td>
                      {row.cells.map((cell) => {
                        const cls = getHeatLevelClass(cell, rowMax);
                        const isSpecial =
                          cell.status === 'Anunciado' || cell.status === 'Estimado';
                        return (
                          <td key={cell.month} className="p-0">
                            <button
                              type="button"
                              onClick={() =>
                                setInspectedCell({
                                  ticker: row.ticker,
                                  name: row.name,
                                  cell,
                                })
                              }
                              className={`w-full min-h-[42px] px-1 rounded-[8px] tnum text-[11px] flex flex-col items-center justify-center transition-transform hover:scale-[1.03] cursor-pointer ${cls} ${
                                isSpecial ? 'ring-1 ring-[var(--cnt-info)]/70' : ''
                              }`}
                            >
                              {cell.status === 'N/D' ? (
                                <span>N/D</span>
                              ) : cell.status === 'Zero comprovado' ? (
                                <span>0</span>
                              ) : isMasked ? (
                                <span>••</span>
                              ) : (
                                <span>
                                  {Math.round(cell.amountBrl || 0).toLocaleString('pt-BR')}
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                      <td className="py-1.5 px-2 text-right font-semibold text-[var(--cnt-text-primary)] bg-[var(--cnt-card)]">
                        <CntMaskedValue
                          value={formatBrl(row.totalReceivedBrl)}
                          placeholder="R$ •••"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--cnt-border-subtle)] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[var(--cnt-text-secondary)]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-[var(--cnt-heat-0)] border border-[var(--cnt-border-subtle)]" />
                Zero comprovado (0)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded cnt-nd-pattern border border-dashed border-[var(--cnt-border-strong)]" />
                N/D (sem posição/dados)
              </span>
              <span className="inline-flex items-center gap-1">
                Menor
                <span className="w-3 h-3 rounded bg-[var(--cnt-heat-1)]" />
                <span className="w-3 h-3 rounded bg-[var(--cnt-heat-2)]" />
                <span className="w-3 h-3 rounded bg-[var(--cnt-heat-3)]" />
                <span className="w-3 h-3 rounded bg-[var(--cnt-heat-4)]" />
                Maior
              </span>
            </div>
            <span>
              {hasAutoDividends
                ? 'Consolidado automaticamente a partir das transações + eventos de mercado'
                : 'Valores exibidos em BRL arredondado nas células'}
            </span>
          </div>
        </CntSectionCard>
      ) : (
        /* 4. EVENTOS CORPORATIVOS (PROVENTOS AUTOMÁTICOS + SPLITS/BONIFICAÇÕES + AJUSTE MANUAL) */
        <div className="space-y-4">
          {/* Summary Strip + Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-[15px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
              <div className="text-xs text-[var(--cnt-text-secondary)]">Proventos consolidados (5 anos)</div>
              <div className="mt-1 text-xl font-semibold tnum text-[var(--cnt-positive)]">
                {consolidated.computedDividends.length} evento(s)
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--cnt-text-secondary)]">
                Calculados pela posição exata na data-com
              </div>
            </div>
            <div className="rounded-[15px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
              <div className="text-xs text-[var(--cnt-text-secondary)]">Splits & Bonificações aplicados</div>
              <div className="mt-1 text-xl font-semibold tnum text-[var(--cnt-accent)]">
                {consolidated.appliedSplits.length} evento(s)
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--cnt-text-secondary)]">
                Quantidade e preço médio ajustados no replay
              </div>
            </div>
            <div className="rounded-[15px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[var(--cnt-text-secondary)]">Ajustes manuais salvos</div>
                <div className="mt-1 text-xl font-semibold tnum text-[var(--cnt-text-primary)]">
                  {corporateEventOverrides.length}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--cnt-text-secondary)]">
                  Sincronizados na nuvem (Firestore)
                </div>
              </div>
              {onSaveEventOverride && (
                <button
                  type="button"
                  onClick={openNewManualEventModal}
                  className="min-h-[38px] px-3 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Evento manual</span>
                </button>
              )}
            </div>
          </div>

          {/* Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex items-center gap-1 p-1 rounded-[10px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)]">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'proventos', label: `Proventos (${consolidated.computedDividends.length})` },
                  { id: 'splits', label: `Splits & Bonificações (${consolidated.appliedSplits.length})` },
                  { id: 'ajustados', label: `Ajustes manuais (${corporateEventOverrides.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEventsFilter(tab.id)}
                  className={`min-h-[32px] px-3 rounded-[7px] text-xs font-semibold cursor-pointer transition-colors ${
                    eventsFilter === tab.id
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className="text-[11px] text-[var(--cnt-text-secondary)]">
              Qualquer evento automático pode ser editado, ignorado ou restaurado.
            </span>
          </div>

          {/* Splits & Bonuses Section */}
          {(eventsFilter === 'todos' || eventsFilter === 'splits') && (
            <CntSectionCard
              title="Desdobramentos, Grupamentos e Bonificações Aplicados"
              subtitle="Replay cronológico sobre suas transações: quantidade e preço médio ajustados na data-com."
            >
              {consolidated.appliedSplits.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--cnt-text-secondary)]">
                  Nenhum desdobramento ou bonificação incidiu sobre suas posições no período. Clique em &ldquo;Sincronizar mercado&rdquo; para buscar eventos recentes.
                </div>
              ) : (
                <div className="divide-y divide-[var(--cnt-border-subtle)]">
                  {consolidated.appliedSplits.map((sp) => {
                    const ov = overrideMap.get(sp.eventKey);
                    return (
                      <div
                        key={sp.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-[9px] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)] flex items-center justify-center shrink-0">
                            <GitBranch className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenAsset(sp.ticker)}
                                className="font-semibold text-[var(--cnt-text-primary)] hover:text-[var(--cnt-accent)] cursor-pointer"
                              >
                                {sp.ticker}
                              </button>
                              <span className="font-medium text-[var(--cnt-accent)]">
                                {formatEventKindLabel(sp.kind)} ({sp.ratioLabel})
                              </span>
                              <span className="text-[var(--cnt-text-secondary)] tnum">
                                Data-com {formatDateBr(sp.exDate)}
                              </span>
                              <span className="text-[10px] text-[var(--cnt-text-secondary)]">
                                · {sp.source === 'manual' ? 'Manual' : sp.source === 'overridden' ? 'Ajustado' : 'Automático'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--cnt-text-secondary)] tnum mt-0.5">
                              Qtd.:{' '}
                              <CntMaskedValue
                                value={`${sp.qtyBefore.toLocaleString('pt-BR')} → ${sp.qtyAfter.toLocaleString('pt-BR')}`}
                                placeholder="•• → ••"
                              />{' '}
                              · PM:{' '}
                              <strong className="text-[var(--cnt-text-primary)]">
                                {sp.avgPriceBefore.toFixed(2)} → {sp.avgPriceAfter.toFixed(2)}
                              </strong>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {ov && onDeleteEventOverride ? (
                            <button
                              type="button"
                              onClick={() => onDeleteEventOverride(ov.id)}
                              className="min-h-[32px] px-2.5 rounded-[8px] border border-[var(--cnt-border-subtle)] text-[11px] font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restaurar</span>
                            </button>
                          ) : onSaveEventOverride ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleIgnoreMarketEvent(sp.eventKey, sp.ticker, sp.kind, sp.exDate)
                              }
                              className="min-h-[32px] px-2.5 rounded-[8px] border border-[var(--cnt-border-subtle)] text-[11px] font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-warning)] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <EyeOff className="w-3 h-3" />
                              <span>Ignorar</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CntSectionCard>
          )}

          {/* Auto-Computed Dividends Section */}
          {(eventsFilter === 'todos' || eventsFilter === 'proventos') && (
            <CntSectionCard
              title="Proventos Consolidados Automaticamente (Dividendos, JCP & Rendimentos)"
              subtitle="Cruzamento automático entre suas negociações e a base aberta de mercado. Edite ou ignore qualquer linha se desejar."
            >
              {consolidated.computedDividends.length === 0 ? (
                <div className="py-8 text-center space-y-2 text-xs text-[var(--cnt-text-secondary)]">
                  <div>
                    Nenhum provento automático calculado ainda para as transações atuais.
                  </div>
                  {onRefreshCorporateEvents && (
                    <button
                      type="button"
                      onClick={onRefreshCorporateEvents}
                      className="min-h-[36px] px-3.5 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Sincronizar proventos do mercado</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-xs">
                    <thead>
                      <tr className="border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                        <th className="text-left font-medium py-2.5 px-3">Ativo / Tipo</th>
                        <th className="text-left font-medium py-2.5 px-3">Data-com</th>
                        <th className="text-right font-medium py-2.5 px-3">Qtd. na data</th>
                        <th className="text-right font-medium py-2.5 px-3">Valor/un.</th>
                        <th className="text-right font-medium py-2.5 px-3">IR</th>
                        <th className="text-right font-medium py-2.5 px-3">Líquido (BRL)</th>
                        <th className="text-right font-medium py-2.5 px-3">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                      {consolidated.computedDividends.slice(0, 60).map((div) => {
                        const ov = overrideMap.get(div.eventKey);
                        return (
                          <tr key={div.id} className="hover:bg-[var(--cnt-elevated)]/35">
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenAsset(div.ticker)}
                                  className="font-semibold text-[var(--cnt-text-primary)] hover:text-[var(--cnt-accent)] cursor-pointer"
                                >
                                  {div.ticker}
                                </button>
                                <span className="text-[11px] text-[var(--cnt-text-secondary)]">
                                  {formatEventKindLabel(div.kind)}
                                </span>
                                {div.source !== 'auto' && (
                                  <span className="text-[10px] font-semibold text-[var(--cnt-accent)]">
                                    · {div.source === 'manual' ? 'Manual' : 'Ajustado'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-[var(--cnt-text-secondary)]">
                              {formatDateBr(div.exDate)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[var(--cnt-text-primary)]">
                              <CntMaskedValue
                                value={div.heldQuantity.toLocaleString('pt-BR', {
                                  maximumFractionDigits: 2,
                                })}
                                placeholder="•••"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right text-[var(--cnt-text-primary)]">
                              {formatCurrency(div.amountPerShare, div.currency)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[var(--cnt-text-secondary)]">
                              {div.taxRatePct > 0 ? `${div.taxRatePct}%` : 'Isento'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-[var(--cnt-positive)]">
                              <CntMaskedValue value={formatBrl(div.netBrl)} placeholder="R$ •••" />
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                {onSaveEventOverride && (
                                  <button
                                    type="button"
                                    onClick={() => openEditDividendModal(div)}
                                    title="Editar valor ou IR"
                                    className="min-h-[30px] px-2 rounded-[7px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>Editar</span>
                                  </button>
                                )}
                                {ov && onDeleteEventOverride ? (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteEventOverride(ov.id)}
                                    title="Restaurar cálculo automático"
                                    className="min-h-[30px] px-2 rounded-[7px] border border-[var(--cnt-border-subtle)] text-[var(--cnt-accent)] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                  </button>
                                ) : onSaveEventOverride ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleIgnoreMarketEvent(
                                        div.eventKey,
                                        div.ticker,
                                        div.kind,
                                        div.exDate,
                                      )
                                    }
                                    title="Ignorar este evento"
                                    className="min-h-[30px] px-2 rounded-[7px] border border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-warning)] inline-flex items-center cursor-pointer"
                                  >
                                    <EyeOff className="w-3 h-3" />
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CntSectionCard>
          )}

          {/* Manual Overrides / Ignored Events Section */}
          {eventsFilter === 'ajustados' && (
            <CntSectionCard
              title="Ajustes Manuais e Eventos Ignorados"
              subtitle="Overrides salvos na sua conta (localStorage + Firestore) que prevalecem sobre os dados automáticos de mercado."
            >
              {corporateEventOverrides.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--cnt-text-secondary)]">
                  Nenhum ajuste manual registrado. Tudo está sendo calculado automaticamente pela base de mercado.
                </div>
              ) : (
                <div className="divide-y divide-[var(--cnt-border-subtle)]">
                  {corporateEventOverrides.map((ov) => (
                    <div
                      key={ov.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--cnt-text-primary)]">
                            {ov.ticker}
                          </span>
                          <span className="text-[var(--cnt-accent)] font-medium">
                            {ov.action === 'ignore'
                              ? 'Ignorado'
                              : ov.action === 'manual'
                                ? 'Manual'
                                : 'Editado'}
                          </span>
                          {ov.kind && (
                            <span className="text-[var(--cnt-text-secondary)]">
                              · {formatEventKindLabel(ov.kind)}
                            </span>
                          )}
                          {ov.exDate && (
                            <span className="text-[var(--cnt-text-secondary)] tnum">
                              · {formatDateBr(ov.exDate)}
                            </span>
                          )}
                        </div>
                        {ov.notes && (
                          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
                            {ov.notes}
                          </div>
                        )}
                      </div>
                      {onDeleteEventOverride && (
                        <button
                          type="button"
                          onClick={() => onDeleteEventOverride(ov.id)}
                          className="min-h-[32px] px-3 rounded-[8px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-negative)] text-[11px] font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-negative)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Remover ajuste</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CntSectionCard>
          )}
        </div>
      )}

      {/* Transaction Detail Overlay */}
      <CntDetailOverlay
        open={Boolean(activeTx)}
        onClose={() => setActiveTx(null)}
        viewportMode={viewportMode}
        title={activeTx ? `${activeTx.type}${activeTx.ticker ? ` · ${activeTx.ticker}` : ''}` : ''}
        subtitle={activeTx ? `${activeTx.group} · ${formatDateBr(activeTx.date)}` : ''}
        footer={
          activeTx?.ticker ? (
            <button
              type="button"
              onClick={() => {
                const tickerToOpen = activeTx.ticker!;
                setActiveTx(null);
                onOpenAsset(tickerToOpen);
              }}
              className="w-full min-h-[44px] rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
            >
              Abrir Raio-X de {activeTx.ticker} em Meus Ativos
            </button>
          ) : undefined
        }
      >
        {activeTx && (
          <div className="space-y-4 text-sm">
            <div className="rounded-[14px] bg-[var(--cnt-elevated)]/60 border border-[var(--cnt-border-subtle)] p-4 flex items-center justify-between">
              <span className="text-xs text-[var(--cnt-text-secondary)]">Valor total</span>
              <span className="text-lg font-semibold text-[var(--cnt-text-primary)]">
                <CntMaskedValue value={formatBrl(activeTx.totalBrl)} />
              </span>
            </div>

            <div className="divide-y divide-[var(--cnt-border-subtle)] text-xs">
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--cnt-text-secondary)]">Status</span>
                <CntStatusText status={activeTx.status} />
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--cnt-text-secondary)]">Classe</span>
                <span className="font-medium text-[var(--cnt-text-primary)]">
                  {activeTx.assetClass}
                </span>
              </div>
              {activeTx.quantity !== null && (
                <div className="py-2.5 flex justify-between">
                  <span className="text-[var(--cnt-text-secondary)]">Quantidade</span>
                  <span className="font-medium text-[var(--cnt-text-primary)]">
                    <CntMaskedValue value={String(activeTx.quantity)} placeholder="••••" />
                  </span>
                </div>
              )}
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--cnt-text-secondary)]">Taxas / IR retido</span>
                <span className="font-medium text-[var(--cnt-text-primary)]">
                  <CntMaskedValue value={formatBrl(activeTx.feesBrl)} placeholder="R$ •••" />
                </span>
              </div>
            </div>

            <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] p-3.5">
              <div className="text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                Observação
              </div>
              <p className="text-xs text-[var(--cnt-text-primary)] leading-relaxed">
                {activeTx.notes}
              </p>
            </div>
          </div>
        )}
      </CntDetailOverlay>

      {/* Heatmap Cell Inspector Overlay */}
      <CntDetailOverlay
        open={Boolean(inspectedCell)}
        onClose={() => setInspectedCell(null)}
        viewportMode={viewportMode}
        title={
          inspectedCell
            ? `${inspectedCell.ticker} · ${inspectedCell.cell.month}/${year}`
            : ''
        }
        subtitle={inspectedCell?.name}
      >
        {inspectedCell && (
          <div className="space-y-4">
            <div className="rounded-[14px] bg-[var(--cnt-elevated)]/60 border border-[var(--cnt-border-subtle)] p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-[var(--cnt-text-secondary)]">
                  Provento ({inspectedCell.cell.taxBasis})
                </div>
                <div className="text-xl font-semibold text-[var(--cnt-text-primary)] mt-0.5">
                  {inspectedCell.cell.status === 'N/D' ? (
                    'N/D'
                  ) : (
                    <CntMaskedValue value={formatBrl(inspectedCell.cell.amountBrl || 0)} />
                  )}
                </div>
              </div>
              <CntStatusText status={inspectedCell.cell.status} />
            </div>

            <div className="divide-y divide-[var(--cnt-border-subtle)] text-xs">
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--cnt-text-secondary)]">Eventos no mês</span>
                <span className="tnum font-medium text-[var(--cnt-text-primary)]">
                  {inspectedCell.cell.eventsCount}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--cnt-text-secondary)]">Base tributária</span>
                <span className="font-medium text-[var(--cnt-text-primary)]">
                  {inspectedCell.cell.taxBasis}
                </span>
              </div>
            </div>

            <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] p-3.5 text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
              {inspectedCell.cell.note ||
                (inspectedCell.cell.status === 'Zero comprovado'
                  ? 'Confirmado sem distribuição de proventos neste mês para o ativo.'
                  : inspectedCell.cell.status === 'N/D'
                    ? 'Sem dados ou posição ativa nesse mês; nunca substituído por zero.'
                    : 'Valor conciliado com eventos corporativos do período.')}
            </div>
          </div>
        )}
      </CntDetailOverlay>

      {/* Edit / Add Manual Corporate Event Modal */}
      <CntDetailOverlay
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        viewportMode={viewportMode}
        title={editingOverrideId ? `Ajustar evento · ${evTicker}` : 'Novo evento corporativo manual'}
        subtitle="Proventos (Dividendo, JCP, Rendimento) ou eventos de posição (Desdobramento, Bonificação, Grupamento)."
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEventModalOpen(false)}
              className="min-h-[42px] px-4 rounded-[10px] text-xs font-medium text-[var(--cnt-text-secondary)] hover:bg-[var(--cnt-elevated)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="cnt-corp-event-form"
              className="min-h-[42px] px-5 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
            >
              Salvar ajuste
            </button>
          </div>
        }
      >
        <form id="cnt-corp-event-form" onSubmit={handleSaveEventModal} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5">
                Ticker
              </label>
              <input
                type="text"
                value={evTicker}
                disabled={Boolean(editingOverrideId)}
                onChange={(e) => setEvTicker(e.target.value.toUpperCase())}
                placeholder="Ex.: ITUB4"
                className="cnt-field-well w-full min-h-[42px] px-3 rounded-[10px] text-sm font-semibold uppercase text-[var(--cnt-text-primary)] outline-none disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5">
                Tipo de evento
              </label>
              <select
                value={evKind}
                onChange={(e) => {
                  const next = e.target.value as CorporateEventKind;
                  setEvKind(next);
                  setEvTaxRatePct(next === 'jcp' ? '15' : '0');
                }}
                className="cnt-field-well w-full min-h-[42px] px-3 rounded-[10px] text-sm text-[var(--cnt-text-primary)] outline-none"
              >
                <option value="dividend">Dividendo / Rendimento FII</option>
                <option value="jcp">JCP (15% IR)</option>
                <option value="split">Desdobramento / Grupamento</option>
                <option value="bonus">Bonificação em ações</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5">
                Data-com / Data-ex
              </label>
              <input
                type="date"
                value={evExDate}
                onChange={(e) => setEvExDate(e.target.value)}
                className="cnt-field-well w-full min-h-[42px] px-3 rounded-[10px] text-sm tnum text-[var(--cnt-text-primary)] outline-none"
              />
            </div>
            {evKind === 'dividend' || evKind === 'jcp' ? (
              <div>
                <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5">
                  Data de pagamento
                </label>
                <input
                  type="date"
                  value={evPaymentDate}
                  onChange={(e) => setEvPaymentDate(e.target.value)}
                  className="cnt-field-well w-full min-h-[42px] px-3 rounded-[10px] text-sm tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5">
                  Proporção (rótulo)
                </label>
                <input
                  type="text"
                  value={evRatioLabel}
                  onChange={(e) => setEvRatioLabel(e.target.value)}
                  placeholder="Ex.: 2:1 ou 110:100"
                  className="cnt-field-well w-full min-h-[42px] px-3 rounded-[10px] text-sm tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>
            )}
          </div>

          {evKind === 'dividend' || evKind === 'jcp' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5">
                  Valor bruto por ação/cota
                </label>
                <input
                  type="number"
                  step="0.0001"
                  min="0"
                  value={evAmountPerShare}
                  onChange={(e) => setEvAmountPerShare(e.target.value)}
                  className="cnt-field-well w-full min-h-[42px] px-3 rounded-[10px] text-sm font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5">
                  Alíquota de IR (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="40"
                  value={evTaxRatePct}
                  onChange={(e) => setEvTaxRatePct(e.target.value)}
                  className="cnt-field-well w-full min-h-[42px] px-3 rounded-[10px] text-sm font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5">
                Fator multiplicador da quantidade (ex.: 2 para 2:1, 1.10 para bonificação 10%, 0.1 para grupamento 1:10)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={evRatioFactor}
                onChange={(e) => setEvRatioFactor(e.target.value)}
                className="cnt-field-well w-full min-h-[42px] px-3 rounded-[10px] text-sm font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5">
              Observação (opcional)
            </label>
            <input
              type="text"
              value={evNotes}
              onChange={(e) => setEvNotes(e.target.value)}
              placeholder="Ex.: Ajuste conforme informe da corretora"
              className="cnt-field-well w-full min-h-[42px] px-3 rounded-[10px] text-sm text-[var(--cnt-text-primary)] outline-none"
            />
          </div>
        </form>
      </CntDetailOverlay>
    </div>
  );
}
