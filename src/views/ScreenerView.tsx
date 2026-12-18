import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CandlestickChart,
  GitCompare,
  Plus,
} from 'lucide-react';
import { formatCurrency } from '../data/syntheticData';
import {
  MARKET_UNIVERSE,
  computeFundamentalChecklist,
  computeValuation,
  getEffectivePrice,
} from '../data/marketUniverse';
import type {
  ActiveFilterChip,
  Asset,
  AssetClass,
  DensityMode,
  LiveQuoteEntry,
  TransactionType,
  ViewportMode,
} from '../types';
import { CntAssetLogo, CntFilterBar } from '../components/DesignSystem';

type SortField = 'score' | 'dy' | 'pl' | 'pvp' | 'roe' | 'bazin' | 'graham';
type StrategyPreset = 'bazin' | 'graham' | 'quality' | 'fiis';

export function ScreenerView({
  assets,
  liveQuotes,
  compareTickers,
  onToggleCompare,
  onOpenSecurity,
  onOpenLiveChart,
  onOpenComposer,
  viewportMode,
  density,
}: {
  assets: Asset[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  compareTickers: string[];
  onToggleCompare: (ticker: string) => void;
  onOpenSecurity: (ticker: string) => void;
  onOpenLiveChart: (ticker: string) => void;
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType }) => void;
  viewportMode: ViewportMode;
  density: DensityMode;
}) {
  const isMobile = viewportMode === 'mobile';
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'Todos' | AssetClass>('Todos');
  const [maxPl, setMaxPl] = useState<string>('');
  const [maxPvp, setMaxPvp] = useState<string>('');
  const [minDy, setMinDy] = useState<string>('');
  const [minRoe, setMinRoe] = useState<string>('');
  const [minScore, setMinScore] = useState<string>('');
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);
  const [activePreset, setActivePreset] = useState<StrategyPreset | null>(null);
  const [sortBy, setSortBy] = useState<SortField>('score');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  const ownedSet = useMemo(() => new Set(assets.map((a) => a.ticker)), [assets]);

  const clearAllFilters = () => {
    setSearch('');
    setClassFilter('Todos');
    setMaxPl('');
    setMaxPvp('');
    setMinDy('');
    setMinRoe('');
    setMinScore('');
    setOnlyDiscounted(false);
    setActivePreset(null);
  };

  const applyPreset = (preset: StrategyPreset) => {
    if (activePreset === preset) {
      clearAllFilters();
      return;
    }
    setSearch('');
    setMaxPl('');
    setMaxPvp('');
    setMinDy('');
    setMinRoe('');
    setMinScore('');
    setOnlyDiscounted(false);
    setClassFilter('Todos');
    setActivePreset(preset);

    if (preset === 'bazin') {
      setClassFilter('Ações BR');
      setMinDy('6');
      setOnlyDiscounted(true);
      setSortBy('bazin');
      setSortDir('desc');
    } else if (preset === 'graham') {
      setMaxPl('12');
      setMaxPvp('2');
      setOnlyDiscounted(true);
      setSortBy('graham');
      setSortDir('desc');
    } else if (preset === 'quality') {
      setMinRoe('18');
      setMinScore('75');
      setSortBy('score');
      setSortDir('desc');
    } else if (preset === 'fiis') {
      setClassFilter('FIIs');
      setMaxPvp('1.02');
      setMinDy('8.5');
      setSortBy('dy');
      setSortDir('desc');
    }
  };

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const list: ActiveFilterChip[] = [];
    if (classFilter !== 'Todos') {
      list.push({
        id: 'class',
        label: `Classe: ${classFilter}`,
        onRemove: () => {
          setClassFilter('Todos');
          setActivePreset(null);
        },
      });
    }
    if (maxPl) {
      list.push({
        id: 'pl',
        label: `P/L ≤ ${maxPl}x`,
        onRemove: () => {
          setMaxPl('');
          setActivePreset(null);
        },
      });
    }
    if (maxPvp) {
      list.push({
        id: 'pvp',
        label: `P/VP ≤ ${maxPvp}`,
        onRemove: () => {
          setMaxPvp('');
          setActivePreset(null);
        },
      });
    }
    if (minDy) {
      list.push({
        id: 'dy',
        label: `DY ≥ ${minDy}%`,
        onRemove: () => {
          setMinDy('');
          setActivePreset(null);
        },
      });
    }
    if (minRoe) {
      list.push({
        id: 'roe',
        label: `ROE ≥ ${minRoe}%`,
        onRemove: () => {
          setMinRoe('');
          setActivePreset(null);
        },
      });
    }
    if (minScore && Number(minScore) > 0) {
      list.push({
        id: 'score',
        label: `Score ≥ ${minScore}`,
        onRemove: () => {
          setMinScore('');
          setActivePreset(null);
        },
      });
    }
    if (onlyDiscounted) {
      list.push({
        id: 'discount',
        label: 'Com margem de segurança',
        onRemove: () => {
          setOnlyDiscounted(false);
          setActivePreset(null);
        },
      });
    }
    return list;
  }, [classFilter, maxPl, maxPvp, minDy, minRoe, minScore, onlyDiscounted]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const plCap = maxPl ? Number(maxPl) : null;
    const pvpCap = maxPvp ? Number(maxPvp) : null;
    const dyFloor = minDy ? Number(minDy) : null;
    const roeFloor = minRoe ? Number(minRoe) : null;
    const scoreFloor = minScore ? Number(minScore) : 0;

    const enriched = MARKET_UNIVERSE.filter(
      (s) => s.assetClass !== 'Tesouro' && s.assetClass !== 'Renda Fixa',
    ).map((sec) => {
      const eff = getEffectivePrice(sec, liveQuotes);
      const val = computeValuation(sec, eff.price, 6);
      const check = computeFundamentalChecklist(sec, eff.price, 6);
      const effectivePvp =
        sec.fiiMetrics && sec.fiiMetrics.vpPorCota > 0
          ? Number((eff.price / sec.fiiMetrics.vpPorCota).toFixed(2))
          : sec.fundamentals.pvp;
      return { sec, eff, val, check, effectivePvp };
    });

    const filtered = enriched.filter(({ sec, val, check, effectivePvp }) => {
      if (classFilter !== 'Todos' && sec.assetClass !== classFilter) return false;
      if (
        q &&
        !sec.ticker.toLowerCase().includes(q) &&
        !sec.name.toLowerCase().includes(q) &&
        !sec.sector.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (plCap !== null && (sec.fundamentals.pl === null || sec.fundamentals.pl > plCap)) {
        return false;
      }
      if (pvpCap !== null && (effectivePvp === null || effectivePvp > pvpCap)) {
        return false;
      }
      if (dyFloor !== null && (sec.fundamentals.dy12m === null || sec.fundamentals.dy12m < dyFloor)) {
        return false;
      }
      if (roeFloor !== null && (sec.fundamentals.roePct === null || sec.fundamentals.roePct < roeFloor)) {
        return false;
      }
      if (check.score < scoreFloor) return false;
      if (onlyDiscounted) {
        const hasDiscount =
          (val.bazinMarginPct !== null && val.bazinMarginPct > 0) ||
          (val.grahamMarginPct !== null && val.grahamMarginPct > 0) ||
          (effectivePvp !== null && sec.assetClass === 'FIIs' && effectivePvp < 1);
        if (!hasDiscount) return false;
      }
      return true;
    });

    const getVal = (item: (typeof filtered)[number]): number => {
      if (sortBy === 'score') return item.check.score;
      if (sortBy === 'dy') return item.sec.fundamentals.dy12m ?? -999;
      if (sortBy === 'pl') return item.sec.fundamentals.pl ?? 9999;
      if (sortBy === 'pvp') return item.effectivePvp ?? 9999;
      if (sortBy === 'roe') return item.sec.fundamentals.roePct ?? -999;
      if (sortBy === 'bazin') return item.val.bazinMarginPct ?? -999;
      return item.val.grahamMarginPct ?? -999;
    };

    return filtered.sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      return sortDir === 'desc' ? bv - av : av - bv;
    });
  }, [classFilter, liveQuotes, maxPl, maxPvp, minDy, minRoe, minScore, onlyDiscounted, search, sortBy, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'pl' || field === 'pvp' ? 'asc' : 'desc');
    }
  };

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-5'}>
      {/* Unified Lean Filter Bar + On-Demand Panel + Active Chips */}
      <CntFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Buscar por ticker, empresa ou setor..."
        chips={activeChips}
        onClearAll={clearAllFilters}
        resultLabel={`${rows.length} ${rows.length === 1 ? 'ativo encontrado' : 'ativos encontrados'}`}
        panelTitle="Filtros fundamentalistas"
        primarySlot={
          <div className="inline-flex items-center gap-1 p-1 rounded-[10px] bg-[var(--cnt-elevated)] overflow-x-auto max-w-full">
            {(
              [
                { id: 'bazin', label: 'Bazin' },
                { id: 'graham', label: 'Graham' },
                { id: 'quality', label: 'Qualidade' },
                { id: 'fiis', label: 'FIIs' },
              ] as const
            ).map((p) => {
              const active = activePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-accent)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        }
        panelContent={
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                  Classe de ativo
                </label>
                <select
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value as 'Todos' | AssetClass);
                    setActivePreset(null);
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                >
                  <option value="Todos">Todas</option>
                  <option value="Ações BR">Ações BR</option>
                  <option value="FIIs">FIIs</option>
                  <option value="Stocks EUA">Stocks EUA</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                  P/L Máx
                </label>
                <input
                  type="number"
                  step="1"
                  placeholder="Ex: 15"
                  value={maxPl}
                  onChange={(e) => {
                    setMaxPl(e.target.value);
                    setActivePreset(null);
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                  P/VP Máx
                </label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="Ex: 1.5"
                  value={maxPvp}
                  onChange={(e) => {
                    setMaxPvp(e.target.value);
                    setActivePreset(null);
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                  DY Mín (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  placeholder="Ex: 6"
                  value={minDy}
                  onChange={(e) => {
                    setMinDy(e.target.value);
                    setActivePreset(null);
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                  ROE Mín (%)
                </label>
                <input
                  type="number"
                  step="1"
                  placeholder="Ex: 15"
                  value={minRoe}
                  onChange={(e) => {
                    setMinRoe(e.target.value);
                    setActivePreset(null);
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                  Score Mín (0–100)
                </label>
                <input
                  type="number"
                  step="5"
                  min="0"
                  max="100"
                  placeholder="Ex: 70"
                  value={minScore}
                  onChange={(e) => {
                    setMinScore(e.target.value);
                    setActivePreset(null);
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--cnt-text-primary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyDiscounted}
                onChange={(e) => {
                  setOnlyDiscounted(e.target.checked);
                  setActivePreset(null);
                }}
                className="accent-[var(--cnt-primary)] w-4 h-4"
              />
              <span>Apenas ativos com margem de segurança (Bazin, Graham ou P/VP &lt; 1,00)</span>
            </label>
          </div>
        }
      />

      {/* Results — Native Mobile Cards vs Desktop High-Density Table */}
      {isMobile ? (
        <div className="space-y-3">
          {/* Mobile Sort Bar */}
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-[11px] font-medium text-[var(--cnt-text-secondary)]">
              Ordenar por
            </span>
            <select
              value={sortBy}
              onChange={(e) => {
                const next = e.target.value as SortField;
                setSortBy(next);
                setSortDir(next === 'pl' || next === 'pvp' ? 'asc' : 'desc');
              }}
              className="min-h-[36px] px-3 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs font-semibold text-[var(--cnt-text-primary)] outline-none"
            >
              <option value="score">Score (maior)</option>
              <option value="dy">DY 12m (maior)</option>
              <option value="bazin">Margem Bazin</option>
              <option value="graham">Margem Graham</option>
              <option value="roe">ROE (maior)</option>
              <option value="pl">P/L (menor)</option>
              <option value="pvp">P/VP (menor)</option>
            </select>
          </div>

          {rows.length === 0 ? (
            <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] py-10 px-4 text-center text-sm text-[var(--cnt-text-secondary)]">
              Nenhum ativo atende a essa combinação de filtros.
            </div>
          ) : (
            rows.map(({ sec, eff, val, check, effectivePvp }) => {
              const isCompared = compareTickers.includes(sec.ticker);
              const isOwned = ownedSet.has(sec.ticker);
              const bestMargin =
                val.bazinMarginPct !== null
                  ? { label: 'Bazin', pct: val.bazinMarginPct }
                  : val.grahamMarginPct !== null
                    ? { label: 'Graham', pct: val.grahamMarginPct }
                    : null;
              return (
                <div
                  key={sec.ticker}
                  className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-3.5 space-y-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenSecurity(sec.ticker)}
                    className="w-full flex items-center justify-between gap-2.5 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CntAssetLogo
                        code={sec.brandCode}
                        bg={sec.brandBg}
                        fg={sec.brandFg}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                            {sec.ticker}
                          </span>
                          {isOwned && (
                            <span className="text-[10px] font-medium text-[var(--cnt-accent)]">
                              · Carteira
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                          {sec.sector}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tnum">
                      <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        {formatCurrency(eff.price, sec.currency)}
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          check.score >= 82
                            ? 'text-[var(--cnt-positive)]'
                            : check.score >= 62
                              ? 'text-[var(--cnt-info)]'
                              : 'text-[var(--cnt-warning)]'
                        }`}
                      >
                        Score {check.score}/100
                      </div>
                    </div>
                  </button>

                  {/* 2x2 Key Fundamental Metrics */}
                  <div className="grid grid-cols-2 gap-2 rounded-[12px] bg-[var(--cnt-surface)] border border-[var(--cnt-border-subtle)] p-2.5 text-xs tnum">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[var(--cnt-text-secondary)]">P/L</span>
                      <span className="font-semibold text-[var(--cnt-text-primary)]">
                        {sec.fundamentals.pl !== null ? `${sec.fundamentals.pl.toFixed(1)}x` : 'N/D'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[var(--cnt-text-secondary)]">P/VP</span>
                      <span className="font-semibold text-[var(--cnt-text-primary)]">
                        {effectivePvp !== null ? effectivePvp.toFixed(2) : 'N/D'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[var(--cnt-text-secondary)]">DY 12m</span>
                      <span className="font-semibold text-[var(--cnt-positive)]">
                        {sec.fundamentals.dy12m !== null
                          ? `${sec.fundamentals.dy12m.toFixed(2)}%`
                          : 'N/D'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[var(--cnt-text-secondary)]">
                        {bestMargin ? bestMargin.label : 'ROE'}
                      </span>
                      <span
                        className={`font-semibold ${
                          bestMargin
                            ? bestMargin.pct > 0
                              ? 'text-[var(--cnt-positive)]'
                              : 'text-[var(--cnt-text-secondary)]'
                            : 'text-[var(--cnt-text-primary)]'
                        }`}
                      >
                        {bestMargin
                          ? `${bestMargin.pct > 0 ? '+' : ''}${bestMargin.pct}%`
                          : sec.fundamentals.roePct !== null
                            ? `${sec.fundamentals.roePct.toFixed(1)}%`
                            : 'N/D'}
                      </span>
                    </div>
                  </div>

                  {/* Native 3-Button Action Footer */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenLiveChart(sec.ticker)}
                      className="min-h-[40px] px-2 rounded-[10px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CandlestickChart className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
                      <span>Gráfico</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleCompare(sec.ticker)}
                      className={`min-h-[40px] px-2 rounded-[10px] border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        isCompared
                          ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)] font-semibold'
                          : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-primary)]'
                      }`}
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                      <span>{isCompared ? 'Na lista' : 'Comparar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenComposer({ ticker: sec.ticker, type: 'Compra' })}
                      className="min-h-[40px] px-2 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Lançar</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] overflow-x-auto">
          <table className="w-full min-w-[980px] text-xs">
            <thead>
              <tr className="border-b border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/45 text-[var(--cnt-text-secondary)]">
                <th className="text-left font-medium py-3 px-4">Ativo</th>
                <th className="text-right font-medium py-3 px-2.5">Cotação</th>
                {(
                  [
                    ['score', 'Score'],
                    ['pl', 'P/L'],
                    ['pvp', 'P/VP'],
                    ['dy', 'DY 12m'],
                    ['roe', 'ROE'],
                    ['bazin', 'Marg. Bazin'],
                    ['graham', 'Marg. Graham'],
                  ] as [SortField, string][]
                ).map(([field, label]) => (
                  <th key={field} className="text-right font-medium py-3 px-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSort(field)}
                      className={`inline-flex items-center gap-1 cursor-pointer hover:text-[var(--cnt-text-primary)] ${
                        sortBy === field ? 'text-[var(--cnt-accent)] font-semibold' : ''
                      }`}
                    >
                      <span>{label}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                ))}
                <th className="text-right font-medium py-3 px-4">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-sm text-[var(--cnt-text-secondary)]">
                    Nenhum ativo atende a essa combinação de filtros.
                  </td>
                </tr>
              ) : (
                rows.map(({ sec, eff, val, check, effectivePvp }) => {
                  const isCompared = compareTickers.includes(sec.ticker);
                  const isOwned = ownedSet.has(sec.ticker);
                  return (
                    <tr
                      key={sec.ticker}
                      className="hover:bg-[var(--cnt-elevated)]/45 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenSecurity(sec.ticker)}
                          className="flex items-center gap-2.5 text-left cursor-pointer group"
                        >
                          <CntAssetLogo
                            code={sec.brandCode}
                            bg={sec.brandBg}
                            fg={sec.brandFg}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-[var(--cnt-text-primary)] group-hover:text-[var(--cnt-accent)]">
                                {sec.ticker}
                              </span>
                              {isOwned && (
                                <span className="text-[10px] font-medium text-[var(--cnt-accent)]">
                                  · Carteira
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate max-w-[170px]">
                              {sec.sector}
                            </div>
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-semibold text-[var(--cnt-text-primary)]">
                        {formatCurrency(eff.price, sec.currency)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-semibold">
                        <span
                          className={
                            check.score >= 82
                              ? 'text-[var(--cnt-positive)]'
                              : check.score >= 62
                                ? 'text-[var(--cnt-info)]'
                                : 'text-[var(--cnt-warning)]'
                          }
                        >
                          {check.score}
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-[var(--cnt-text-primary)]">
                        {sec.fundamentals.pl !== null ? `${sec.fundamentals.pl.toFixed(1)}x` : 'N/D'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-[var(--cnt-text-primary)]">
                        {effectivePvp !== null ? effectivePvp.toFixed(2) : 'N/D'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-medium text-[var(--cnt-text-primary)]">
                        {sec.fundamentals.dy12m !== null
                          ? `${sec.fundamentals.dy12m.toFixed(2)}%`
                          : 'N/D'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-[var(--cnt-text-primary)]">
                        {sec.fundamentals.roePct !== null
                          ? `${sec.fundamentals.roePct.toFixed(1)}%`
                          : 'N/D'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-semibold">
                        {val.bazinMarginPct !== null ? (
                          <span
                            className={
                              val.bazinMarginPct > 0
                                ? 'text-[var(--cnt-positive)]'
                                : 'text-[var(--cnt-text-secondary)]'
                            }
                          >
                            {val.bazinMarginPct > 0 ? '+' : ''}
                            {val.bazinMarginPct}%
                          </span>
                        ) : (
                          <span className="text-[var(--cnt-text-secondary)]">N/D</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-semibold">
                        {val.grahamMarginPct !== null ? (
                          <span
                            className={
                              val.grahamMarginPct > 0
                                ? 'text-[var(--cnt-positive)]'
                                : 'text-[var(--cnt-text-secondary)]'
                            }
                          >
                            {val.grahamMarginPct > 0 ? '+' : ''}
                            {val.grahamMarginPct}%
                          </span>
                        ) : (
                          <span className="text-[var(--cnt-text-secondary)]">N/D</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenLiveChart(sec.ticker)}
                            title={`Abrir gráfico ao vivo de ${sec.ticker}`}
                            className="min-h-[32px] px-2 rounded-[7px] border border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-accent)] hover:border-[var(--cnt-border-strong)] inline-flex items-center cursor-pointer"
                          >
                            <CandlestickChart className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleCompare(sec.ticker)}
                            title="Adicionar ao comparador"
                            className={`min-h-[32px] px-2 rounded-[7px] border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                              isCompared
                                ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/15 text-[var(--cnt-accent)]'
                                : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                            }`}
                          >
                            <GitCompare className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenComposer({ ticker: sec.ticker, type: 'Compra' })}
                            title="Comprar / lançar na carteira"
                            className="min-h-[32px] px-2.5 rounded-[7px] bg-[var(--cnt-primary)]/14 hover:bg-[var(--cnt-primary)] hover:text-white text-[var(--cnt-accent)] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Lançar</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
