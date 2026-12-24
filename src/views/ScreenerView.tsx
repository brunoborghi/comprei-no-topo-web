import {marketReading} from '../services/marketReading';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CandlestickChart,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GitCompare,
  Globe2,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { formatCurrency, formatDateBr } from '../data/syntheticData';
import { apiFetch } from '../services/apiClient';
import {
  MARKET_UNIVERSE,
  computeFundamentalChecklist,
  computeValuation,
  getEffectivePrice,
} from '../data/marketUniverse';
import { deriveBrandIdentity, dynamicProfileToMarketSecurity } from '../utils/corporateEventsEngine';
import type {
  ActiveFilterChip,
  Asset,
  AssetClass,
  CorporateEvent,
  DensityMode,
  DynamicAssetProfile,
  LiveQuoteEntry,
  MarketSearchItem,
  TransactionType,
  ViewportMode,
} from '../types';
import { CntAssetLogo, CntDetailOverlay, CntFilterBar } from '../components/DesignSystem';

type SortField = 'score' | 'dy' | 'pl' | 'pvp' | 'roe' | 'bazin' | 'graham';
type StrategyPreset = 'bazin' | 'graham' | 'quality' | 'fiis';
type ScreenerMode = 'curated' | 'catalog';
type CatalogMarketFilter = 'todos' | 'acoes' | 'fiis' | 'etfs' | 'bdrs' | 'eua' | 'cripto';

export function ScreenerView({
  assets,
  liveQuotes,
  dynamicProfiles = {},
  loadingProfileTicker = null,
  failedProfileTickers = {},
  onEnsureDynamicProfile,
  corporateEventsByTicker = {},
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
  dynamicProfiles?: Record<string, DynamicAssetProfile>;
  loadingProfileTicker?: string | null;
  failedProfileTickers?: Record<string, boolean>;
  onEnsureDynamicProfile?: (ticker: string, force?: boolean) => Promise<DynamicAssetProfile | null>;
  corporateEventsByTicker?: Record<string, CorporateEvent[]>;
  compareTickers: string[];
  onToggleCompare: (ticker: string) => void;
  onOpenSecurity: (ticker: string) => void;
  onOpenLiveChart: (ticker: string) => void;
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType }) => void;
  viewportMode: ViewportMode;
  density: DensityMode;
}) {
  const isMobile = viewportMode === 'mobile';
  const [mode, setMode] = useState<ScreenerMode>('curated');
  const [previewTicker, setPreviewTicker] = useState<string | null>(null);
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

  // Open Market Catalog state (Full B3 + US + Crypto via /api/market/catalog)
  const [catalogMarket, setCatalogMarket] = useState<CatalogMarketFilter>('todos');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogItems, setCatalogItems] = useState<MarketSearchItem[]>([]);
  const [catalogTotal, setCatalogTotal] = useState<number|null>(null);
  const [catalogAttempt,retryCatalog] = useState(0);
  const cursors = React.useRef(new Map<number,string>());
  const [catalogHasMore, setCatalogHasMore] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'catalog') return;
    if(catalogPage===1)cursors.current.clear();
    setCatalogItems([]);setCatalogTotal(null);setCatalogHasMore(false);setCatalogLoading(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setCatalogLoading(true);
      setCatalogError(null);
      const params = new URLSearchParams({
        market: catalogMarket,
        page: String(catalogPage),
        limit: '36',
      });
      const cursor=cursors.current.get(catalogPage);
      if(cursor)params.set('cursor',cursor);
      if (catalogSearch.trim()) params.set('search', catalogSearch.trim());
      apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + `/api/market/catalog?${params.toString()}`, { signal: controller.signal })
        .then(async (res) => {
          if (!res.ok) throw new Error('Falha ao consultar catálogo aberto.');
          return (await res.json()) as {
            items?: MarketSearchItem[];
            totalCount?: number;
            status?: string;
            nextCursor?: string;
            totalKnown?: boolean;
            total?: number;
            hasMore?: boolean;
          };
        })
        .then((json) => {
          if(controller.signal.aborted)return;
          if(json.status==='expired'||json.status==='interrupted')throw Error();
          if(json.nextCursor)cursors.current.set(catalogPage+1,json.nextCursor);
          const list = Array.isArray(json.items) ? json.items : [];
          const total = Number(json.totalCount ?? json.total ?? list.length);
          setCatalogItems(list);
          setCatalogTotal(json.totalKnown===true?total:null);
          setCatalogHasMore(
            typeof json.hasMore === 'boolean' ? json.hasMore : catalogPage * 36 < total,
          );
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setCatalogError('Não foi possível consultar o catálogo aberto agora.');
        })
        .finally(() => {if(!controller.signal.aborted)setCatalogLoading(false)});
    }, catalogSearch.trim() ? 240 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [mode, catalogMarket, catalogSearch, catalogPage,catalogAttempt]);

  const handlePreviewTicker = (rawTicker: string) => {
    const clean = rawTicker.trim().toUpperCase().replace(/\.SA$/i, '');
    if (!clean) return;
    setPreviewTicker(clean);
    const isCurated = MARKET_UNIVERSE.some((s) => s.ticker.toUpperCase() === clean);
    if (!isCurated && !dynamicProfiles[clean] && onEnsureDynamicProfile) {
      void onEnsureDynamicProfile(clean);
    }
  };

  const ownedSet = useMemo(() => new Set(assets.map((a) => a.ticker.toUpperCase())), [assets]);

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
      {/* Mode Switcher: Curated Fundamentalist Screener vs Universal Open Catalog */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-[12px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)]">
          <button
            type="button"
            onClick={() => setMode('curated')}
            className={`min-h-[36px] px-3.5 rounded-[9px] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'curated'
                ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
            <span>Base Fundamentalista ({MARKET_UNIVERSE.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('catalog')}
            className={`min-h-[36px] px-3.5 rounded-[9px] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'catalog'
                ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
            }`}
          >
            <Globe2 className="w-3.5 h-3.5 text-[var(--cnt-positive)]" />
            <span>Catálogo Aberto (B3 · EUA · Cripto)</span>
          </button>
        </div>

        <span className="text-xs text-[var(--cnt-text-secondary)]">
          {mode === 'catalog'
            ? 'Pesquisa ampla em toda a B3 (Ações, FIIs, ETFs, BDRs), EUA e Cripto sem pré-cadastro'
            : 'Filtros avançados de Graham, Bazin, ROE e P/VP sobre ativos curados'}
        </span>
      </div>

      {mode === 'catalog' ? (
        <div className="space-y-4">
          {/* Open Catalog Search + Market Filter Bar */}
          <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="cnt-field-well rounded-[11px] flex items-center gap-2 px-3 min-h-[42px] flex-1 min-w-[220px]">
                {catalogLoading ? (
                  <Loader2 className="w-4 h-4 text-[var(--cnt-accent)] animate-spin shrink-0" />
                ) : (
                  <Search className="w-4 h-4 text-[var(--cnt-text-secondary)] shrink-0" />
                )}
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => {
                    setCatalogSearch(e.target.value);
                    setCatalogPage(1);
                  }}
                  placeholder="Buscar qualquer ticker ou nome (ex.: MGLU3, RBRR11, IVVB11, NVDA, MELI34, BTC)..."
                  className="w-full bg-transparent text-xs sm:text-sm text-[var(--cnt-text-primary)] placeholder:text-[var(--cnt-text-secondary)] outline-none"
                />
              </div>

              <div className="text-xs text-[var(--cnt-text-secondary)] tnum shrink-0">
                {catalogTotal==null?'Total ainda desconhecido':catalogTotal.toLocaleString('pt-BR')+' ativos elegíveis'}
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'acoes', label: 'Ações BR' },
                  { id: 'fiis', label: 'FIIs' },
                  { id: 'etfs', label: 'ETFs' },
                  { id: 'bdrs', label: 'BDRs' },
                  { id: 'eua', label: 'Stocks EUA' },
                  { id: 'cripto', label: 'Cripto' },
                ] as const
              ).map((tab) => {
                const active = catalogMarket === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCatalogMarket(tab.id);
                      setCatalogPage(1);
                    }}
                    className={`min-h-[34px] px-3 rounded-[9px] text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)]'
                        : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/40 text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {catalogError && (
            <div className="rounded-[14px] border border-[var(--cnt-warning)]/40 bg-[var(--cnt-warning)]/10 px-4 py-3 text-xs text-[var(--cnt-warning)]">
              {catalogError} <button onClick={()=>{setCatalogPage(1);retryCatalog(n=>n+1)}}>Reiniciar consulta</button>
            </div>
          )}

          {catalogLoading && catalogItems.length === 0 ? (
            <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] py-14 text-center space-y-2">
              <Loader2 className="w-6 h-6 text-[var(--cnt-accent)] animate-spin mx-auto" />
              <div className="text-xs text-[var(--cnt-text-secondary)]">
                Carregando catálogo ao vivo (B3, EUA e Cripto)...
              </div>
            </div>
          ) : catalogError ? null : catalogItems.length === 0 ? (
            <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] py-12 px-4 text-center space-y-2">
              <div className="text-sm font-medium text-[var(--cnt-text-primary)]">
                {catalogHasMore?'Sem correspondência nesta página. Continue na próxima.':catalogTotal===0?'Nenhum ativo encontrado.':'Sem itens nesta página.'}
              </div>
              <p className="text-xs text-[var(--cnt-text-secondary)]">
                Tente buscar pelo código completo (ex.: PETR4, HGLG11, NVDA, BTC) ou troque o filtro de mercado.
              </p>
            </div>
          ) : isMobile ? (
            <div className="space-y-2.5">
              {catalogItems.map((item) => {
                const ticker = (item.displayTicker || item.symbol).replace(/\.SA$/i, '').toUpperCase();
                const brand = deriveBrandIdentity(ticker);
                const isOwned = ownedSet.has(ticker);
                const isCompared = compareTickers.includes(ticker);
                const change = marketReading(item,'changePct').value;
                const price = marketReading(item,'price');
                const rowKey = item.trace?.identity.match?.id ?? JSON.stringify([item.exchange,item.currency,item.quoteType,item.assetClass,item.symbol]);
                return (
                  <div
                    key={rowKey}
                    className="rounded-[15px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-3.5 space-y-3"
                  >
                    <button
                      type="button"
                      onClick={() => handlePreviewTicker(ticker)}
                      className="w-full flex items-center justify-between gap-2.5 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CntAssetLogo
                          ticker={ticker}
                          code={brand.brandCode}
                          bg={brand.brandBg}
                          fg={brand.brandFg}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                              {ticker}
                            </span>
                            {isOwned && (
                              <span className="text-[10px] font-medium text-[var(--cnt-accent)]">
                                · Carteira
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                            {item.name}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tnum">
                        <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                          {typeof price.value === 'number'
                            ? formatCurrency(price.value, item.currency || 'BRL')
                            : price.state === 'stale' ? 'Vencido' : price.state === 'illustrative' ? 'Ilustrativo' : 'Sob demanda'}
                        </div>
                        {typeof change === 'number' && (
                          <div
                            className={`text-[11px] font-semibold ${
                              change >= 0 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                            }`}
                          >
                            {change >= 0 ? '+' : ''}
                            {change.toFixed(2)}%
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center justify-between text-[11px] text-[var(--cnt-text-secondary)]">
                      <span>{item.assetClass || item.quoteType}</span>
                      <span>{item.sector || item.exchange}</span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenLiveChart(ticker)}
                        className="min-h-[38px] px-2 rounded-[9px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CandlestickChart className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
                        <span>Gráfico</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleCompare(ticker)}
                        className={`min-h-[38px] px-2 rounded-[9px] border text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
                          isCompared
                            ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)]'
                            : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-primary)]'
                        }`}
                      >
                        <GitCompare className="w-3.5 h-3.5" />
                        <span>{isCompared ? 'Na lista' : 'Comparar'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenComposer({ ticker, type: 'Compra' })}
                        className="min-h-[38px] px-2 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Lançar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs">
                <thead>
                  <tr className="border-b border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/45 text-[var(--cnt-text-secondary)]">
                    <th className="text-left font-medium py-3 px-4">Ativo</th>
                    <th className="text-left font-medium py-3 px-3">Classe / Bolsa</th>
                    <th className="text-left font-medium py-3 px-3">Setor</th>
                    <th className="text-right font-medium py-3 px-3">Cotação</th>
                    <th className="text-right font-medium py-3 px-3">Var. Dia</th>
                    <th className="text-right font-medium py-3 px-4">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                  {catalogItems.map((item) => {
                    const ticker = (item.displayTicker || item.symbol).replace(/\.SA$/i, '').toUpperCase();
                    const brand = deriveBrandIdentity(ticker);
                    const isOwned = ownedSet.has(ticker);
                    const isCompared = compareTickers.includes(ticker);
                    const change = marketReading(item,'changePct').value;
                const price = marketReading(item,'price');
                const rowKey = item.trace?.identity.match?.id ?? JSON.stringify([item.exchange,item.currency,item.quoteType,item.assetClass,item.symbol]);
                    return (
                      <tr key={rowKey} className="hover:bg-[var(--cnt-elevated)]/45 transition-colors">
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => handlePreviewTicker(ticker)}
                            className="flex items-center gap-2.5 text-left cursor-pointer group"
                          >
                            <CntAssetLogo
                              ticker={ticker}
                              code={brand.brandCode}
                              bg={brand.brandBg}
                              fg={brand.brandFg}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-[var(--cnt-text-primary)] group-hover:text-[var(--cnt-accent)]">
                                  {ticker}
                                </span>
                                {isOwned && (
                                  <span className="text-[10px] font-medium text-[var(--cnt-accent)]">
                                    · Carteira
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate max-w-[230px]">
                                {item.name}
                              </div>
                            </div>
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--cnt-text-secondary)]">
                          <span className="font-medium text-[var(--cnt-text-primary)]">
                            {item.assetClass || item.quoteType}
                          </span>
                          <span className="ml-1.5 opacity-75">· {item.exchange}</span>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--cnt-text-secondary)] truncate max-w-[180px]">
                          {item.sector || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[var(--cnt-text-primary)]">
                          {typeof price.value === 'number'
                            ? formatCurrency(price.value, item.currency || 'BRL')
                            : price.state === 'stale' ? 'Vencido' : price.state === 'illustrative' ? 'Ilustrativo' : 'Sob demanda'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          {typeof change === 'number' ? (
                            <span
                              className={
                                change >= 0
                                  ? 'text-[var(--cnt-positive)]'
                                  : 'text-[var(--cnt-negative)]'
                              }
                            >
                              {change >= 0 ? '+' : ''}
                              {change.toFixed(2)}%
                            </span>
                          ) : (
                            <span className="text-[var(--cnt-text-secondary)]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handlePreviewTicker(ticker)}
                              className="min-h-[32px] px-2.5 rounded-[7px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] text-[11px] font-medium text-[var(--cnt-text-primary)] cursor-pointer"
                            >
                              Raio-X
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenLiveChart(ticker)}
                              title={`Gráfico ao vivo de ${ticker}`}
                              className="min-h-[32px] px-2 rounded-[7px] border border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-accent)] inline-flex items-center cursor-pointer"
                            >
                              <CandlestickChart className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleCompare(ticker)}
                              title="Comparar"
                              className={`min-h-[32px] px-2 rounded-[7px] border inline-flex items-center cursor-pointer ${
                                isCompared
                                  ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/15 text-[var(--cnt-accent)]'
                                  : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                              }`}
                            >
                              <GitCompare className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenComposer({ ticker, type: 'Compra' })}
                              className="min-h-[32px] px-2.5 rounded-[7px] bg-[var(--cnt-primary)]/14 hover:bg-[var(--cnt-primary)] hover:text-white text-[var(--cnt-accent)] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Lançar</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination footer */}
          {(catalogPage > 1 || catalogHasMore) && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={catalogPage <= 1 || catalogLoading}
                onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                className="min-h-[36px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] text-xs font-medium text-[var(--cnt-text-primary)] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </button>
              <span className="text-xs text-[var(--cnt-text-secondary)] tnum">
                Página {catalogPage} · {catalogTotal==null?'Resultados parciais':catalogTotal.toLocaleString('pt-BR')+' resultados'}
              </span>
              <button
                type="button"
                disabled={!catalogHasMore || catalogLoading}
                onClick={() => setCatalogPage((p) => p + 1)}
                className="min-h-[36px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] text-xs font-medium text-[var(--cnt-text-primary)] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Próxima</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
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
            <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] py-10 px-4 text-center space-y-3">
              <div className="text-sm text-[var(--cnt-text-secondary)]">
                Nenhum ativo curado atende a essa busca ou filtro.
              </div>
              {search.trim().length >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    setCatalogSearch(search.trim());
                    setCatalogPage(1);
                    setMode('catalog');
                  }}
                  className="min-h-[38px] px-4 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe2 className="w-3.5 h-3.5" />
                  <span>Buscar &ldquo;{search.trim().toUpperCase()}&rdquo; no Catálogo Aberto</span>
                </button>
              )}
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
                    onClick={() => handlePreviewTicker(sec.ticker)}
                    className="w-full flex items-center justify-between gap-2.5 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CntAssetLogo
                        ticker={sec.ticker}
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
                        {check.evaluatedCount ? `Score ${check.score}/100` : 'Referência · sem score'}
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
                  <td colSpan={10} className="py-12 text-center space-y-3">
                    <div className="text-sm text-[var(--cnt-text-secondary)]">
                      Nenhum ativo curado atende a essa busca ou filtro.
                    </div>
                    {search.trim().length >= 2 && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCatalogSearch(search.trim());
                            setCatalogPage(1);
                            setMode('catalog');
                          }}
                          className="min-h-[38px] px-4 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Globe2 className="w-3.5 h-3.5" />
                          <span>Buscar &ldquo;{search.trim().toUpperCase()}&rdquo; no Catálogo Aberto (B3 · EUA · Cripto)</span>
                        </button>
                      </div>
                    )}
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
                          onClick={() => handlePreviewTicker(sec.ticker)}
                          className="flex items-center gap-2.5 text-left cursor-pointer group"
                        >
                          <CntAssetLogo
                            ticker={sec.ticker}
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
                          {check.evaluatedCount ? check.score : 'N/D'}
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
        </>
      )}

      {/* In-Place Raio-X Slide-Over Drawer (inspect any market asset right inside Explorar without polluting Meus Ativos) */}
      {(() => {
        const tk = previewTicker;
        const curatedSec = tk ? MARKET_UNIVERSE.find((s) => s.ticker.toUpperCase() === tk) || null : null;
        const dynProf = tk ? dynamicProfiles[tk] || null : null;
        const usdRate = liveQuotes['USDBRL=X']?.price || 5.65;
        const sec = curatedSec || (dynProf ? dynamicProfileToMarketSecurity(dynProf, usdRate) : null);
        const isLoading = Boolean(tk && !sec && !failedProfileTickers[tk] && (loadingProfileTicker === tk || true));
        const isFailed = Boolean(tk && !sec && failedProfileTickers[tk]);
        const isOwned = tk ? ownedSet.has(tk) : false;
        const eff = sec ? getEffectivePrice(sec, liveQuotes) : null;
        const val = sec && eff ? computeValuation(sec, eff.price, 6) : null;
        const evList: CorporateEvent[] = tk
          ? corporateEventsByTicker[tk] || dynProf?.events || []
          : [];
        const brand = tk ? deriveBrandIdentity(tk) : null;

        return (
          <CntDetailOverlay
            open={Boolean(tk)}
            onClose={() => setPreviewTicker(null)}
            viewportMode={viewportMode}
            title={sec ? `${sec.ticker} — ${sec.name}` : tk || ''}
            subtitle={
              sec
                ? `${sec.assetClass} · ${sec.sector}${isOwned ? ' · Na sua carteira' : ' · Consulta de mercado (fora da carteira)'}`
                : 'Consultando base de mercado...'
            }
            footer={
              tk ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewTicker(null);
                        onOpenLiveChart(tk);
                      }}
                      className="min-h-[38px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CandlestickChart className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
                      <span>Gráfico</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewTicker(null);
                        onOpenSecurity(tk);
                      }}
                      className="min-h-[38px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Raio-X completo</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewTicker(null);
                      onOpenComposer({ ticker: tk, type: 'Compra' });
                    }}
                    className="min-h-[38px] px-4 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isOwned ? 'Novo aporte' : 'Adicionar à Carteira'}</span>
                  </button>
                </div>
              ) : null
            }
          >
            {isLoading ? (
              <div className="py-14 text-center space-y-3">
                <Loader2 className="w-6 h-6 text-[var(--cnt-accent)] animate-spin mx-auto" />
                <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                  Carregando Raio-X de {tk}...
                </div>
                <p className="text-xs text-[var(--cnt-text-secondary)]">
                  Buscando cotação ao vivo, indicadores e histórico de proventos e splits.
                </p>
              </div>
            ) : isFailed || !sec || !eff ? (
              <div className="py-10 text-center space-y-3">
                <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                  Não foi possível carregar os dados de {tk}
                </div>
                <p className="text-xs text-[var(--cnt-text-secondary)]">
                  Verifique se o código está ativo em bolsa ou tente novamente.
                </p>
                {tk && onEnsureDynamicProfile && (
                  <button
                    type="button"
                    onClick={() => void onEnsureDynamicProfile(tk, true)}
                    className="min-h-[36px] px-4 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
                  >
                    Tentar novamente
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Header quote card */}
                <div className="rounded-[14px] bg-[var(--cnt-elevated)]/45 border border-[var(--cnt-border-subtle)] p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CntAssetLogo
                      ticker={sec.ticker}
                      code={brand?.brandCode || sec.brandCode}
                      bg={brand?.brandBg || sec.brandBg}
                      fg={brand?.brandFg || sec.brandFg}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-base font-semibold text-[var(--cnt-text-primary)]">
                        {sec.ticker}
                      </div>
                      <div className="text-xs text-[var(--cnt-text-secondary)] truncate">
                        {sec.name}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tnum">
                    <div className="text-lg font-bold text-[var(--cnt-text-primary)]">
                      {formatCurrency(eff.price, sec.currency)}
                    </div>
                    {typeof dynProf?.changePct === 'number' && (
                      <div
                        className={`text-xs font-semibold ${
                          dynProf.changePct >= 0
                            ? 'text-[var(--cnt-positive)]'
                            : 'text-[var(--cnt-negative)]'
                        }`}
                      >
                        {dynProf.changePct >= 0 ? '+' : ''}
                        {dynProf.changePct.toFixed(2)}% hoje
                      </div>
                    )}
                  </div>
                </div>

                {/* Key Fundamentals Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 tnum">
                  {[
                    {
                      label: 'DY 12m',
                      val: sec.fundamentals.dy12m !== null ? `${sec.fundamentals.dy12m.toFixed(2)}%` : 'N/D',
                      accent: sec.fundamentals.dy12m !== null && sec.fundamentals.dy12m >= 6,
                    },
                    {
                      label: 'P/L',
                      val: sec.fundamentals.pl !== null ? `${sec.fundamentals.pl.toFixed(2)}x` : 'N/D',
                    },
                    {
                      label: 'P/VP',
                      val: sec.fundamentals.pvp !== null ? `${sec.fundamentals.pvp.toFixed(2)}x` : 'N/D',
                    },
                    {
                      label: 'LPA',
                      val:
                        sec.fundamentals.lpa !== null
                          ? formatCurrency(sec.fundamentals.lpa, sec.currency)
                          : 'N/D',
                    },
                    {
                      label: 'ROE',
                      val: sec.fundamentals.roePct !== null ? `${sec.fundamentals.roePct.toFixed(1)}%` : 'N/D',
                    },
                    {
                      label: 'Valor de Mercado',
                      val:
                        sec.fundamentals.valorMercadoBi !== null
                          ? `${sec.currency === 'USD' ? 'US$' : 'R$'} ${sec.fundamentals.valorMercadoBi.toFixed(1)}B`
                          : 'N/D',
                    },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-[12px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-3"
                    >
                      <div className="text-[11px] text-[var(--cnt-text-secondary)]">{m.label}</div>
                      <div
                        className={`mt-0.5 text-sm font-semibold ${
                          m.accent ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-text-primary)]'
                        }`}
                      >
                        {m.val}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Valuation Summary (Bazin / Graham) when computable */}
                {val && (val.bazinPrice !== null || val.grahamPrice !== null) && (
                  <div className="rounded-[13px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] p-3.5 grid grid-cols-2 gap-3 tnum text-xs">
                    <div>
                      <div className="text-[11px] text-[var(--cnt-text-secondary)]">Teto Bazin (6%)</div>
                      <div className="font-semibold text-[var(--cnt-text-primary)] mt-0.5">
                        {val.bazinPrice !== null ? formatCurrency(val.bazinPrice, sec.currency) : 'N/D'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--cnt-text-secondary)]">Valor Graham</div>
                      <div className="font-semibold text-[var(--cnt-text-primary)] mt-0.5">
                        {val.grahamPrice !== null ? formatCurrency(val.grahamPrice, sec.currency) : 'N/D'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Recent Real Corporate Events */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                      Últimos proventos & eventos corporativos ({evList.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleCompare(sec.ticker)}
                      className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline cursor-pointer"
                    >
                      {compareTickers.includes(sec.ticker) ? 'No comparador' : '+ Comparar'}
                    </button>
                  </div>
                  {evList.length === 0 ? (
                    <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] p-4 text-center text-xs text-[var(--cnt-text-secondary)]">
                      Nenhum provento ou desdobramento recente listado para este ativo.
                    </div>
                  ) : (
                    <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] divide-y divide-[var(--cnt-border-subtle)] max-h-[220px] overflow-y-auto tnum text-xs">
                      {[...evList]
                        .sort((a, b) => b.exDate.localeCompare(a.exDate))
                        .slice(0, 8)
                        .map((ev) => {
                          const isSplit = ev.kind === 'split' || ev.kind === 'bonus';
                          return (
                            <div
                              key={ev.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                            >
                              <div>
                                <div className="font-semibold text-[var(--cnt-text-primary)]">
                                  {ev.label || (ev.kind === 'jcp' ? 'JCP' : isSplit ? 'Desdobramento' : 'Provento')}
                                </div>
                                <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                                  Data-com {formatDateBr(ev.exDate)}
                                  {ev.paymentDate ? ` · Pag. ${formatDateBr(ev.paymentDate)}` : ''}
                                </div>
                              </div>
                              <div className="font-semibold text-[var(--cnt-positive)] shrink-0">
                                {isSplit
                                  ? ev.splitRatio || `${ev.numerator}:${ev.denominator}`
                                  : formatCurrency(ev.amountPerShare || 0, ev.currency)}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </CntDetailOverlay>
        );
      })()}
    </div>
  );
}
