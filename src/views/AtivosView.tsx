import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../services/apiClient';
import { CvmFinancialsPanel } from '../components/DadosDeMercadoHub';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  CandlestickChart,
  CheckCircle2,
  FileSpreadsheet,
  GitCompare,
  Landmark,
  Loader2,
  MinusCircle,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  ASSET_CLASSES,
  DIVIDEND_MATRIX,
  formatBrl,
  formatCurrency,
  formatDateBr,
  formatPct,
} from '../data/syntheticData';
import {
  MARKET_UNIVERSE,
  computeFundamentalChecklist,
  computeValuation,
  getEffectivePrice,
} from '../data/marketUniverse';
import { deriveBrandIdentity, dynamicProfileToMarketSecurity } from '../utils/corporateEventsEngine';
import { computeEffectiveAnnualRatePct, formatYieldCurveLabel } from '../utils/yieldCurve';
import type {
  ActiveFilterChip,
  AiAssetAnalysis,
  Asset,
  AssetClass,
  CorporateEvent,
  DensityMode,
  DynamicAssetProfile,
  LiveQuoteEntry,
  MarketSearchItem,
  MarketSecurity,
  Transaction,
  TransactionType,
  ViewportMode,
} from '../types';
import {
  CntAssetLogo,
  CntFilterBar,
  CntInfoHint,
  CntMaskedValue,
  CntSparkline,
  CntStatusText,
  CntTabs,
} from '../components/DesignSystem';

type ClassFilter = 'Todos' | AssetClass;
type ListScope = 'carteira' | 'mercado';
type RaioXTab = 'valuation' | 'indicadores' | 'proventos';

function fmtMetric(val: number | null, suffix = '', decimals = 2): string {
  if (val === null || Number.isNaN(val)) return 'N/D';
  return `${val.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}${suffix}`;
}

export function AtivosView({
  assets,
  transactions,
  liveQuotes,
  dynamicProfiles = {},
  loadingProfileTicker = null,
  failedProfileTickers = {},
  onEnsureDynamicProfile,
  corporateEventsByTicker = {},
  selectedTicker,
  onSelectTicker,
  compareTickers,
  onToggleCompare,
  onQuickCreateAlert,
  onOpenLiveChart,
  onOpenCustomProductsManager,
  onOpenImportExport,
  viewportMode,
  density,
  onOpenComposer,
}: {
  assets: Asset[];
  transactions: Transaction[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  dynamicProfiles?: Record<string, DynamicAssetProfile>;
  loadingProfileTicker?: string | null;
  failedProfileTickers?: Record<string, boolean>;
  onEnsureDynamicProfile?: (ticker: string, force?: boolean) => Promise<DynamicAssetProfile | null>;
  corporateEventsByTicker?: Record<string, CorporateEvent[]>;
  selectedTicker: string | null;
  onSelectTicker: (ticker: string | null) => void;
  compareTickers: string[];
  onToggleCompare: (ticker: string) => void;
  onQuickCreateAlert: (ticker: string) => void;
  onOpenLiveChart: (ticker: string) => void;
  onOpenCustomProductsManager?: () => void;
  onOpenImportExport?: () => void;
  viewportMode: ViewportMode;
  density: DensityMode;
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType; customProductId?: string }) => void;
}) {
  const [listScope, setListScope] = useState<ListScope>('carteira');
  const [classFilter, setClassFilter] = useState<ClassFilter>('Todos');
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);
  const [search, setSearch] = useState('');
  const [remoteSearchItems, setRemoteSearchItems] = useState<MarketSearchItem[]>([]);
  const [remoteSearchLoading, setRemoteSearchLoading] = useState(false);
  const isMobile = viewportMode === 'mobile';

  const ownedMap = useMemo(
    () => Object.fromEntries(assets.map((a) => [a.ticker.toUpperCase(), a])),
    [assets],
  );

  const normalizedSelectedTicker = selectedTicker
    ? selectedTicker.trim().toUpperCase().replace(/\.SA$/i, '')
    : null;

  // Trigger on-demand profile fetch when selecting a ticker outside the curated universe
  React.useEffect(() => {
    if (!normalizedSelectedTicker) return;
    const isKnown = MARKET_UNIVERSE.some((s) => s.ticker.toUpperCase() === normalizedSelectedTicker);
    const isCustom = Boolean(
      ownedMap[normalizedSelectedTicker]?.customProductId ||
        ownedMap[normalizedSelectedTicker]?.assetClass === 'Previdência / Outros',
    );
    if (
      !isKnown &&
      !isCustom &&
      !dynamicProfiles[normalizedSelectedTicker] &&
      !failedProfileTickers[normalizedSelectedTicker] &&
      onEnsureDynamicProfile
    ) {
      void onEnsureDynamicProfile(normalizedSelectedTicker);
    }
  }, [normalizedSelectedTicker, ownedMap, dynamicProfiles, failedProfileTickers, onEnsureDynamicProfile]);

  // Live universal search in sidebar when typing >= 2 chars
  React.useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setRemoteSearchItems([]);
      setRemoteSearchLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setRemoteSearchLoading(true);
      apiFetch(`/api/market/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { items?: MarketSearchItem[]; results?: MarketSearchItem[] } | null) => {
          const list = Array.isArray(json?.items)
            ? json.items
            : Array.isArray(json?.results)
              ? json.results
              : [];
          setRemoteSearchItems(list.slice(0, 8));
        })
        .catch(() => {})
        .finally(() => setRemoteSearchLoading(false));
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search]);

  const clearFilters = () => {
    setSearch('');
    setClassFilter('Todos');
    setOnlyDiscounted(false);
  };

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const list: ActiveFilterChip[] = [];
    if (classFilter !== 'Todos') {
      list.push({
        id: 'class',
        label: `Classe: ${classFilter}`,
        onRemove: () => setClassFilter('Todos'),
      });
    }
    if (onlyDiscounted) {
      list.push({
        id: 'discount',
        label: 'Com margem',
        onRemove: () => setOnlyDiscounted(false),
      });
    }
    return list;
  }, [classFilter, onlyDiscounted]);

  // Sidebar securities strictly include curated universe + user's owned assets (never polluted by random market previews)
  const sidebarSecurities = useMemo<MarketSecurity[]>(() => {
    const usdRate = liveQuotes['USDBRL=X']?.price || 5.65;
    const byTicker = new Map<string, MarketSecurity>();
    for (const s of MARKET_UNIVERSE) {
      byTicker.set(s.ticker.toUpperCase(), s);
    }
    for (const a of assets) {
      const upper = a.ticker.toUpperCase();
      if (!byTicker.has(upper)) {
        const dyn = dynamicProfiles[upper];
        if (dyn) {
          byTicker.set(upper, dynamicProfileToMarketSecurity(dyn, usdRate));
        } else {
          byTicker.set(upper, {
            id: a.id,
            ticker: upper,
            name: a.name,
            assetClass: a.assetClass,
            sector: a.sector,
            currency: a.currency,
            referencePrice: a.currentPrice,
            fxRate: a.fxRate,
            brandCode: a.brandCode,
            brandBg: a.brandBg,
            brandFg: a.brandFg,
            sparkline: a.sparkline,
            beta: a.assetClass === 'Previdência / Outros' ? 0.2 : 1.0,
            annualVolatilityPct: a.assetClass === 'Previdência / Outros' ? 3.2 : 24,
            correlationGroup:
              a.assetClass === 'Previdência / Outros'
                ? 'rf_br'
                : a.currency === 'USD'
                  ? 'us_broad'
                  : 'industria',
            fundamentals: {
              pl: null,
              pvp: null,
              evEbitda: null,
              psr: null,
              lpa: null,
              vpa: null,
              dy12m: a.dy12m,
              payoutPct: null,
              roePct: null,
              roicPct: null,
              roaPct: null,
              margemBrutaPct: null,
              margemEbitdaPct: null,
              margemLiquidaPct: null,
              divLiqEbitda: null,
              divLiqPl: null,
              liquidezCorrente: null,
              cagrReceita5aPct: null,
              cagrLucro5aPct: null,
              valorMercadoBi: null,
              liquidezMediaM: null,
            },
            dre5y: [],
            annualDps5y: [],
          });
        }
      }
    }
    return Array.from(byTicker.values());
  }, [assets, dynamicProfiles, liveQuotes]);

  const listItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const pool =
      listScope === 'carteira'
        ? sidebarSecurities.filter((s) => Boolean(ownedMap[s.ticker.toUpperCase()]))
        : sidebarSecurities;

    return pool.filter((s) => {
      if (classFilter !== 'Todos' && s.assetClass !== classFilter) return false;
      if (onlyDiscounted) {
        const eff = getEffectivePrice(s, liveQuotes);
        const val = computeValuation(s, eff.price, 6);
        const fiiDiscount = s.fiiMetrics ? eff.price < s.fiiMetrics.vpPorCota : false;
        const hasMargin =
          (val.bazinMarginPct !== null && val.bazinMarginPct > 0) ||
          (val.grahamMarginPct !== null && val.grahamMarginPct > 0) ||
          fiiDiscount;
        if (!hasMargin) return false;
      }
      if (!q) return true;
      return (
        s.ticker.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.sector.toLowerCase().includes(q)
      );
    });
  }, [sidebarSecurities, classFilter, listScope, liveQuotes, onlyDiscounted, ownedMap, search]);

  const activeSecurity = useMemo<MarketSecurity | null>(() => {
    const usdRate = liveQuotes['USDBRL=X']?.price || 5.65;
    if (normalizedSelectedTicker) {
      const fromSidebar = sidebarSecurities.find(
        (s) => s.ticker.toUpperCase() === normalizedSelectedTicker,
      );
      if (fromSidebar) return fromSidebar;
      const fromDynamic = dynamicProfiles[normalizedSelectedTicker];
      if (fromDynamic) return dynamicProfileToMarketSecurity(fromDynamic, usdRate);
      // NEVER silently fall back to listItems[0] when a specific ticker was requested
      return null;
    }
    if (!isMobile) {
      return listItems[0] || sidebarSecurities[0] || null;
    }
    return null;
  }, [dynamicProfiles, isMobile, listItems, liveQuotes, normalizedSelectedTicker, sidebarSecurities]);

  const isSelectedFailed =
    Boolean(normalizedSelectedTicker) &&
    !activeSecurity &&
    Boolean(failedProfileTickers[normalizedSelectedTicker!]);

  const isSelectedLoading =
    Boolean(normalizedSelectedTicker) &&
    !activeSecurity &&
    !isSelectedFailed &&
    (loadingProfileTicker?.toUpperCase() === normalizedSelectedTicker || true);

  const remoteSuggestions = useMemo(() => {
    if (search.trim().length < 2) return [];
    const localSet = new Set(listItems.map((s) => s.ticker.toUpperCase()));
    return remoteSearchItems
      .filter((r) => {
        const cleanTk = (r.displayTicker || r.symbol).replace(/\.SA$/i, '').toUpperCase();
        return !localSet.has(cleanTk);
      })
      .slice(0, 6);
  }, [listItems, remoteSearchItems, search]);

  // Mobile Drill-In Mode
  if (isMobile && activeSecurity) {
    return (
      <div className="space-y-4 pb-20">
        <button
          type="button"
          onClick={() => onSelectTicker(null)}
          className="min-h-[42px] px-2 -ml-2 rounded-[10px] inline-flex items-center gap-2 text-sm font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar à lista</span>
        </button>

        <SecurityRaioXPane
          security={activeSecurity}
          ownedAsset={ownedMap[activeSecurity.ticker.toUpperCase()] || null}
          transactions={transactions.filter((tx) => tx.ticker === activeSecurity.ticker)}
          liveQuotes={liveQuotes}
          corporateEvents={
            corporateEventsByTicker[activeSecurity.ticker.toUpperCase()] ||
            dynamicProfiles[activeSecurity.ticker.toUpperCase()]?.events ||
            []
          }
          isOnDemand={Boolean(dynamicProfiles[activeSecurity.ticker.toUpperCase()])}
          isCompared={compareTickers.includes(activeSecurity.ticker)}
          onToggleCompare={() => onToggleCompare(activeSecurity.ticker)}
          onQuickCreateAlert={() => onQuickCreateAlert(activeSecurity.ticker)}
          onOpenLiveChart={() => onOpenLiveChart(activeSecurity.ticker)}
          onOpenComposer={onOpenComposer}
        />

        <div className="fixed bottom-[72px] left-1/2 -translate-x-1/2 w-[358px] max-w-[calc(100%-32px)] z-30">
          <button
            type="button"
            onClick={() => onOpenComposer({ ticker: activeSecurity.ticker, type: 'Compra' })}
            className="w-full min-h-[48px] rounded-[14px] bg-[var(--cnt-primary)] text-white text-sm font-semibold shadow-xl flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Lançar em {activeSecurity.ticker}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        isMobile
          ? 'space-y-4'
          : 'grid grid-cols-1 lg:grid-cols-[340px_1fr] xl:grid-cols-[370px_1fr] gap-5 items-start'
      }
    >
      {/* LEFT MASTER LIST */}
      <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] overflow-hidden flex flex-col">
        <div className="p-3.5 space-y-3 border-b border-[var(--cnt-border-subtle)]">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-[10px] bg-[var(--cnt-elevated)]">
            <button
              type="button"
              onClick={() => setListScope('carteira')}
              className={`min-h-[34px] rounded-[7px] text-xs font-semibold transition-colors cursor-pointer ${
                listScope === 'carteira'
                  ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                  : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
              }`}
            >
              Carteira ({assets.length})
            </button>
            <button
              type="button"
              onClick={() => setListScope('mercado')}
              className={`min-h-[34px] rounded-[7px] text-xs font-semibold transition-colors cursor-pointer ${
                listScope === 'mercado'
                  ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                  : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
              }`}
            >
              Mercado ({sidebarSecurities.length}+)
            </button>
          </div>

          {(onOpenCustomProductsManager || onOpenImportExport) && (
            <div className="space-y-1.5">
              {onOpenCustomProductsManager && (
                <button
                  type="button"
                  onClick={onOpenCustomProductsManager}
                  className="w-full min-h-[38px] px-3 rounded-[10px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-primary)] bg-[var(--cnt-elevated)]/40 text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Landmark className="w-3.5 h-3.5 text-[var(--cnt-accent)] shrink-0" />
                    <span className="truncate">Previdência / Produtos customizados</span>
                  </span>
                  <Plus className="w-3.5 h-3.5 text-[var(--cnt-accent)] shrink-0" />
                </button>
              )}
              {onOpenImportExport && (
                <button
                  type="button"
                  onClick={onOpenImportExport}
                  className="w-full min-h-[38px] px-3 rounded-[10px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-primary)] bg-[var(--cnt-elevated)]/25 text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--cnt-info)] shrink-0" />
                    <span className="truncate">Importar / Exportar (XLSX, CSV, JSON)</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--cnt-text-secondary)] shrink-0" />
                </button>
              )}
            </div>
          )}

          <CntFilterBar
            compact
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Ticker, empresa ou setor..."
            chips={activeChips}
            onClearAll={clearFilters}
            panelTitle="Filtrar lista de ativos"
            panelContent={
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                    Classe de ativo
                  </label>
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value as ClassFilter)}
                    className="w-full min-h-[38px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                  >
                    <option value="Todos">Todas as classes</option>
                    {ASSET_CLASSES.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[var(--cnt-text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyDiscounted}
                    onChange={(e) => setOnlyDiscounted(e.target.checked)}
                    className="accent-[var(--cnt-primary)] w-4 h-4"
                  />
                  <span>Apenas com margem de segurança</span>
                </label>
              </div>
            }
          />
        </div>

        <div className="divide-y divide-[var(--cnt-border-subtle)] max-h-[calc(100vh-290px)] overflow-y-auto">
          {listItems.length === 0 && remoteSuggestions.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-[var(--cnt-text-secondary)] space-y-2">
              {remoteSearchLoading ? (
                <div className="inline-flex items-center gap-2 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--cnt-accent)]" />
                  <span>Buscando &ldquo;{search.trim()}&rdquo; na B3, EUA e Cripto...</span>
                </div>
              ) : (
                <div>Nenhum ativo encontrado.</div>
              )}
            </div>
          ) : (
            listItems.map((sec) => {
              const owned = ownedMap[sec.ticker];
              const eff = getEffectivePrice(sec, liveQuotes);
              const check = computeFundamentalChecklist(sec, eff.price);
              const isSelected = !isMobile && activeSecurity?.ticker === sec.ticker;
              const trendPos =
                owned
                  ? owned.priceChangePct >= 0
                  : sec.sparkline[sec.sparkline.length - 1] >= sec.sparkline[0];

              return (
                <button
                  key={sec.ticker}
                  type="button"
                  onClick={() => onSelectTicker(sec.ticker)}
                  className={`w-full text-left px-3.5 ${
                    density === 'compacta' ? 'py-2.5' : 'py-3'
                  } flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--cnt-primary)]/10'
                      : 'hover:bg-[var(--cnt-elevated)]/60'
                  }`}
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
                        <span className="text-sm font-semibold text-[var(--cnt-text-primary)] truncate">
                          {sec.ticker}
                        </span>
                        <span className="text-[11px] tnum text-[var(--cnt-text-secondary)]">
                          {check.evaluatedCount ? check.score + ' pts' : '· Sem score'}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--cnt-text-secondary)] truncate">
                        {sec.name}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="hidden sm:block">
                      <CntSparkline
                        data={sec.sparkline}
                        positive={trendPos}
                        width={44}
                        height={20}
                      />
                    </div>
                    <div className="text-right">
                      {owned ? (
                        <>
                          <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                            <CntMaskedValue
                              value={formatBrl(owned.balanceBrl)}
                              placeholder="R$ •••••"
                            />
                          </div>
                          <div
                            className={`text-[11px] font-medium tnum ${
                              owned.priceChangePct >= 0
                                ? 'text-[var(--cnt-positive)]'
                                : 'text-[var(--cnt-negative)]'
                            }`}
                          >
                            {formatPct(owned.priceChangePct)}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-xs font-semibold tnum text-[var(--cnt-text-primary)]">
                            {formatCurrency(eff.price, sec.currency)}
                          </div>
                          <div className="text-[11px] tnum text-[var(--cnt-text-secondary)]">
                            {sec.fundamentals.dy12m !== null
                              ? `DY ${sec.fundamentals.dy12m.toFixed(1)}%`
                              : sec.assetClass}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}

          {/* Live universal market results when searching */}
          {remoteSuggestions.length > 0 && (
            <div className="bg-[var(--cnt-elevated)]/25">
              <div className="px-3.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--cnt-text-secondary)] flex items-center justify-between">
                <span>Busca Global (B3 · EUA · Cripto)</span>
                {remoteSearchLoading && <Loader2 className="w-3 h-3 animate-spin" />}
              </div>
              {remoteSuggestions.map((item) => {
                const sym = (item.displayTicker || item.symbol).replace(/\.SA$/i, '').toUpperCase();
                const brand = deriveBrandIdentity(sym);
                return (
                  <button
                    key={`rem-${sym}`}
                    type="button"
                    onClick={() => onSelectTicker(sym)}
                    className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2.5 hover:bg-[var(--cnt-elevated)]/70 transition-colors cursor-pointer border-t border-[var(--cnt-border-subtle)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CntAssetLogo
                        ticker={sym}
                        code={brand.brandCode}
                        bg={brand.brandBg}
                        fg={brand.brandFg}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--cnt-text-primary)] truncate">
                          {sym}
                        </div>
                        <div className="text-xs text-[var(--cnt-text-secondary)] truncate">
                          {item.name}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] font-semibold text-[var(--cnt-accent)]">
                        Abrir Raio-X
                      </div>
                      <div className="text-[10px] text-[var(--cnt-text-secondary)]">
                        {item.assetClass || item.exchange}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT PANE: FULL RAIO-X FUNDAMENTALISTA OR ON-DEMAND LOADER / RETRY */}
      {!isMobile && isSelectedFailed && normalizedSelectedTicker ? (
        <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-10 text-center space-y-3">
          <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
            Não foi possível carregar o Raio-X de {normalizedSelectedTicker}
          </div>
          <p className="text-xs text-[var(--cnt-text-secondary)] max-w-md mx-auto">
            O provedor de mercado não retornou cotações suficientes para este código agora. Você pode tentar novamente ou abrir diretamente o gráfico ao vivo.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {onEnsureDynamicProfile && (
              <button
                type="button"
                onClick={() => void onEnsureDynamicProfile(normalizedSelectedTicker, true)}
                className="min-h-[38px] px-4 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
              >
                Tentar novamente
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenLiveChart(normalizedSelectedTicker)}
              className="min-h-[38px] px-4 rounded-[10px] border border-[var(--cnt-border-subtle)] text-xs font-semibold text-[var(--cnt-text-primary)] cursor-pointer"
            >
              Abrir Gráfico ao Vivo
            </button>
          </div>
        </div>
      ) : !isMobile && isSelectedLoading ? (
        <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-10 text-center space-y-3">
          <Loader2 className="w-7 h-7 text-[var(--cnt-accent)] animate-spin mx-auto" />
          <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
            Montando Raio-X sob demanda de {normalizedSelectedTicker}...
          </div>
          <p className="text-xs text-[var(--cnt-text-secondary)] max-w-md mx-auto">
            Consultando cotação ao vivo, histórico de 5 anos de proventos, desdobramentos e indicadores disponíveis no mercado.
          </p>
        </div>
      ) : !isMobile && activeSecurity ? (
        <SecurityRaioXPane
          security={activeSecurity}
          ownedAsset={ownedMap[activeSecurity.ticker.toUpperCase()] || null}
          transactions={transactions.filter((tx) => tx.ticker === activeSecurity.ticker)}
          liveQuotes={liveQuotes}
          corporateEvents={
            corporateEventsByTicker[activeSecurity.ticker.toUpperCase()] ||
            dynamicProfiles[activeSecurity.ticker.toUpperCase()]?.events ||
            []
          }
          isOnDemand={Boolean(dynamicProfiles[activeSecurity.ticker.toUpperCase()])}
          isCompared={compareTickers.includes(activeSecurity.ticker)}
          onToggleCompare={() => onToggleCompare(activeSecurity.ticker)}
          onQuickCreateAlert={() => onQuickCreateAlert(activeSecurity.ticker)}
          onOpenLiveChart={() => onOpenLiveChart(activeSecurity.ticker)}
          onOpenComposer={onOpenComposer}
        />
      ) : null}
    </div>
  );
}

function SecurityRaioXPane({
  security,
  ownedAsset,
  transactions,
  liveQuotes,
  corporateEvents = [],
  isOnDemand = false,
  isCompared,
  onToggleCompare,
  onQuickCreateAlert,
  onOpenLiveChart,
  onOpenComposer,
}: {
  security: MarketSecurity;
  ownedAsset: Asset | null;
  transactions: Transaction[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  corporateEvents?: CorporateEvent[];
  isOnDemand?: boolean;
  isCompared: boolean;
  onToggleCompare: () => void;
  onQuickCreateAlert: () => void;
  onOpenLiveChart: () => void;
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType }) => void;
}) {
  const [subTab, setSubTab] = useState<RaioXTab>('valuation');
  const [desiredDyPct, setDesiredDyPct] = useState<number>(6);
  const [currentAnalysis, setAnalysis] = useState<AiAssetAnalysis | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Reset AI error when changing ticker
  React.useEffect(() => {
    setAiError(null);
  }, [security.ticker]);

  const eff = getEffectivePrice(security, liveQuotes);
  const valuation = useMemo(
    () => computeValuation(security, eff.price, desiredDyPct),
    [security, eff.price, desiredDyPct],
  );
  const checklist = useMemo(
    () => computeFundamentalChecklist(security, eff.price, desiredDyPct),
    [security, eff.price, desiredDyPct],
  );

  const dividendRow = useMemo(
    () => DIVIDEND_MATRIX.find((r) => r.ticker === security.ticker) || null,
    [security.ticker],
  );

  const analysisGeneration = React.useRef(0);
  const contextKey = JSON.stringify([security, eff.price, valuation, checklist.score]);
  React.useLayoutEffect(() => {
    setAnalysis(null);
    setAiLoading(false);
    setAiError(null);
    return () => { analysisGeneration.current++; };
  }, [contextKey]);

  const handleGenerateAiAnalysis = async (forceRefresh = false) => {
    const generation = ++analysisGeneration.current;
    setAnalysis(null);
    setAiLoading(true);
    setAiError(null);
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 25000);
      const res = await apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + '/api/ai/analyze-asset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          ticker: security.ticker,
          name: security.name,
          assetClass: security.assetClass,
          sector: security.sector,
          price: eff.isLive ? eff.price : null,
          currency: security.currency,
          score: null, fundamentals: null, valuation: null, dreSummary: null,
          forceRefresh,
        }),
      }).finally(() => window.clearTimeout(timeoutId));
      const json = (await res.json()) as {
        insufficientData?: boolean;
        analysis?: Omit<AiAssetAnalysis, 'generatedAt' | 'model'>;
        generatedAt?: string;
        model?: string;
        usedFallback?: boolean;
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !json.analysis) {
        throw new Error(json.error || 'Falha ao gerar análise com IA.');
      }
      if (generation !== analysisGeneration.current) return;
      setAnalysis({
        ...json.analysis,
        summary: json.insufficientData ? 'DRE insuficiente para análise histórica. ' + json.analysis.summary : json.analysis.summary,
        generatedAt: json.generatedAt || new Date().toISOString(),
        model: json.model || 'IA',
        usedFallback: json.usedFallback,
        cached: false,
      });
    } catch (err) {
      if (generation !== analysisGeneration.current) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        setAiError('Tempo limite excedido ao consultar a IA. Tente novamente.');
      } else {
        setAiError(
          err instanceof Error
            ? err.message
            : 'Não foi possível concluir a análise de IA neste momento.',
        );
      }
    } finally {
      if (generation === analysisGeneration.current) setAiLoading(false);
    }
  };

  const scoreTone =
    checklist.score >= 82
      ? 'text-[var(--cnt-positive)]'
      : checklist.score >= 62
        ? 'text-[var(--cnt-info)]'
        : 'text-[var(--cnt-warning)]';

  const f = security.fundamentals;
  const fm = security.fiiMetrics;
  const maxDreRev = Math.max(1, ...security.dre5y.map((d) => d.revenueBn));
  const maxDps = Math.max(0.01, ...security.annualDps5y);

  return (
    <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-5 sm:p-6 space-y-6">
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <CntAssetLogo
            ticker={security.ticker}
            code={security.brandCode}
            bg={security.brandBg}
            fg={security.brandFg}
            size="lg"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="text-xl font-semibold tracking-tight text-[var(--cnt-text-primary)]">
                {security.ticker}
              </h2>
              <span className="text-xs text-[var(--cnt-text-secondary)]">
                · {security.assetClass} · {security.sector}
              </span>
              <span className="text-xs text-[var(--cnt-text-secondary)]">·</span>
              <span
                className={`text-xs font-medium ${
                  eff.isLive ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-text-secondary)]'
                }`}
              >
                {eff.sourceLabel}
              </span>
            </div>
            <p className="text-sm text-[var(--cnt-text-secondary)] truncate">{security.name}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-xs">
              <span className="text-base font-semibold tnum text-[var(--cnt-text-primary)]">
                {formatCurrency(eff.price, security.currency)}
              </span>
              <span className="text-[var(--cnt-text-secondary)]">·</span>
              <span className={`font-semibold tnum ${scoreTone}`}>
                {checklist.evaluatedCount ? checklist.score + '/100' : 'Sem score observado'}
              </span>
              {f.dy12m !== null && (
                <>
                  <span className="text-[var(--cnt-text-secondary)]">·</span>
                  <span className="tnum text-[var(--cnt-text-secondary)]">
                    DY 12m: <strong className="text-[var(--cnt-text-primary)]">{f.dy12m.toFixed(2)}%</strong>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {security.assetClass !== 'Tesouro' && security.assetClass !== 'Renda Fixa' && (
            <button
              type="button"
              onClick={onOpenLiveChart}
              className="min-h-[38px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-accent)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <CandlestickChart className="w-3.5 h-3.5" />
              <span>Gráfico ao Vivo</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleCompare}
            className={`min-h-[38px] px-3 rounded-[9px] border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              isCompared
                ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)] font-semibold'
                : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:border-[var(--cnt-border-strong)]'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>{isCompared ? 'No Comparador' : 'Comparar'}</span>
          </button>

          <button
            type="button"
            onClick={onQuickCreateAlert}
            className="min-h-[38px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Alerta</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComposer({ ticker: security.ticker, type: 'Compra' })}
            className="min-h-[38px] px-3.5 rounded-[9px] bg-[var(--cnt-primary)] hover:opacity-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{ownedAsset ? 'Lançar' : 'Adicionar à carteira'}</span>
          </button>
        </div>
      </div>

      {/* OWNED POSITION STRIP (Inline Privacy Safe) */}
      {ownedAsset ? (
        <div className="rounded-[14px] bg-[var(--cnt-elevated)]/55 border border-[var(--cnt-border-subtle)] p-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="text-[11px] text-[var(--cnt-text-secondary)]">Posição na carteira</div>
            <div className="text-base font-semibold text-[var(--cnt-text-primary)] mt-0.5">
              <CntMaskedValue value={formatBrl(ownedAsset.balanceBrl)} />
            </div>
            <div className="text-[11px] text-[var(--cnt-text-secondary)] tnum">
              Peso {ownedAsset.weightPct.toFixed(1)}% · Qtd.{' '}
              <CntMaskedValue
                value={ownedAsset.quantity.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}
                placeholder="•••"
              />
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[var(--cnt-text-secondary)]">Preço médio vs Atual</div>
            <div className="text-sm font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
              {formatCurrency(ownedAsset.avgPrice, ownedAsset.currency)}{' '}
              <span className="text-[var(--cnt-text-secondary)] font-normal">→</span>{' '}
              {formatCurrency(eff.price, ownedAsset.currency)}
            </div>
            <div
              className={`text-[11px] font-semibold tnum inline-flex items-center gap-1 ${
                ownedAsset.priceChangePct >= 0
                  ? 'text-[var(--cnt-positive)]'
                  : 'text-[var(--cnt-negative)]'
              }`}
            >
              {ownedAsset.priceChangePct >= 0 ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              {formatPct(ownedAsset.priceChangePct)}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1 text-[11px] text-[var(--cnt-text-secondary)]">
              <span>Retorno pessoal</span>
              {ownedAsset.personalReturnStatus !== 'Confirmado' && (
                <CntInfoHint text="Ativos sem histórico integral de fluxos ou câmbio exibem status Parcial ou N/D em vez de 0,00%." />
              )}
            </div>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-sm font-semibold tnum text-[var(--cnt-text-primary)]">
                {ownedAsset.personalReturnPct !== null
                  ? formatPct(ownedAsset.personalReturnPct)
                  : 'N/D'}
              </span>
              <CntStatusText status={ownedAsset.personalReturnStatus} className="!text-[11px]" />
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[var(--cnt-text-secondary)]">Yield on Cost (YoC)</div>
            <div className="text-sm font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
              {ownedAsset.yoc12m !== null ? `${ownedAsset.yoc12m.toFixed(2)}%` : 'N/D'}
            </div>
            <div className="text-[11px] text-[var(--cnt-text-secondary)]">
              Custo: <CntMaskedValue value={formatBrl(ownedAsset.investedBrl)} placeholder="R$ •••" />
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-[12px] border border-dashed border-[var(--cnt-border-strong)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--cnt-text-secondary)]">
          <span>
            {isOnDemand
              ? 'Raio-X sob demanda carregado da base aberta de mercado (cotação, proventos e eventos corporativos reais). Indicadores não publicados na fonte grátis aparecem como N/D.'
              : 'Ativo em radar de mercado (ainda não está na sua carteira). Todos os indicadores fundamentalistas e preços-teto estão ativos.'}
          </span>
        </div>
      )}

      {/* SUB-NAVIGATION TABS */}
      <CntTabs
        ariaLabel="Seções do Raio-X Fundamentalista"
        active={subTab}
        onChange={setSubTab}
        variant="underline"
        tabs={[
          { id: 'valuation', label: 'Valuation, Checklist & IA' },
          { id: 'indicadores', label: fm ? 'Raio-X FII' : 'Múltiplos & CVM 10 Anos' },
          { id: 'proventos', label: 'Proventos & Extrato', count: transactions.length },
        ]}
      />

      {/* TAB 1: VALUATION (GRAHAM + BAZIN), CHECKLIST 0-100 & AI ANALYST */}
      {subTab === 'valuation' && (
        <div className="space-y-6">
          {/* Graham & Bazin Fair Price Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Décio Bazin */}
            <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/35 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                    Preço Teto — Método Décio Bazin
                  </div>
                  <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                    Média DPA 5a ({valuation.avgDps5y !== null ? formatCurrency(valuation.avgDps5y, security.currency) : 'N/D'}) ÷ DY desejado
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-[var(--cnt-card)] p-0.5 rounded-[8px] border border-[var(--cnt-border-subtle)]">
                  {[6, 7, 8, 10].map((dy) => (
                    <button
                      key={dy}
                      type="button"
                      onClick={() => setDesiredDyPct(dy)}
                      className={`px-2 py-1 rounded-[6px] text-[11px] font-semibold tnum cursor-pointer ${
                        desiredDyPct === dy
                          ? 'bg-[var(--cnt-primary)] text-white'
                          : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                      }`}
                    >
                      {dy}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-baseline justify-between gap-2 pt-1">
                <div className="text-2xl font-semibold tnum text-[var(--cnt-text-primary)]">
                  {valuation.bazinPrice !== null
                    ? formatCurrency(valuation.bazinPrice, security.currency)
                    : 'N/D'}
                </div>
                {valuation.bazinMarginPct !== null ? (
                  <span
                    className={`text-xs font-semibold tnum ${
                      valuation.bazinMarginPct > 0
                        ? 'text-[var(--cnt-positive)]'
                        : 'text-[var(--cnt-warning)]'
                    }`}
                  >
                    {valuation.bazinMarginPct > 0
                      ? `Margem +${valuation.bazinMarginPct}% (Abaixo do teto)`
                      : `${valuation.bazinMarginPct}% (Acima do teto)`}
                  </span>
                ) : (
                  <span className="text-xs text-[var(--cnt-text-secondary)]">Sem histórico DPA</span>
                )}
              </div>
            </div>

            {/* Benjamin Graham OR FII P/VP Fair Value */}
            <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/35 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                    {fm ? 'Valor Patrimonial (P/VP Justo 1,00)' : 'Valor Intrínseco — Benjamin Graham'}
                  </div>
                  <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                    {fm
                      ? `VP por cota: ${formatCurrency(fm.vpPorCota, 'BRL')} · P/VP atual ${(eff.price / fm.vpPorCota).toFixed(2)}`
                      : `√(22,5 × LPA ${fmtMetric(f.lpa)} × VPA ${fmtMetric(f.vpa)})`}
                  </div>
                </div>
              </div>

              <div className="flex items-baseline justify-between gap-2 pt-1">
                <div className="text-2xl font-semibold tnum text-[var(--cnt-text-primary)]">
                  {fm
                    ? formatCurrency(fm.vpPorCota, 'BRL')
                    : valuation.grahamPrice !== null
                      ? formatCurrency(valuation.grahamPrice, security.currency)
                      : 'N/D'}
                </div>
                {fm ? (
                  <span
                    className={`text-xs font-semibold tnum ${
                      eff.price <= fm.vpPorCota
                        ? 'text-[var(--cnt-positive)]'
                        : 'text-[var(--cnt-warning)]'
                    }`}
                  >
                    {eff.price <= fm.vpPorCota
                      ? `Desconto de ${(((fm.vpPorCota - eff.price) / fm.vpPorCota) * 100).toFixed(1)}% sobre VP`
                      : `Ágio de ${(((eff.price - fm.vpPorCota) / fm.vpPorCota) * 100).toFixed(1)}% sobre VP`}
                  </span>
                ) : valuation.grahamMarginPct !== null ? (
                  <span
                    className={`text-xs font-semibold tnum ${
                      valuation.grahamMarginPct > 0
                        ? 'text-[var(--cnt-positive)]'
                        : 'text-[var(--cnt-warning)]'
                    }`}
                  >
                    {valuation.grahamMarginPct > 0
                      ? `Margem +${valuation.grahamMarginPct}%`
                      : `${valuation.grahamMarginPct}% sobre valor justo`}
                  </span>
                ) : (
                  <span className="text-xs text-[var(--cnt-text-secondary)]">Não aplicável</span>
                )}
              </div>
            </div>
          </div>

          {/* Checklist Fundamentalista (0-100) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                  Checklist Fundamentalista Automático
                </h3>
                <p className="text-xs text-[var(--cnt-text-secondary)]">
                  {checklist.passedCount} de {checklist.evaluatedCount} critérios aplicáveis aprovados
                </p>
              </div>
              <div className={`text-lg font-semibold tnum ${scoreTone}`}>
                {checklist.evaluatedCount ? checklist.score + '/100' : 'N/D'}
              </div>
            </div>

            <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] divide-y divide-[var(--cnt-border-subtle)]">
              {checklist.items.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.status === 'pass' ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--cnt-positive)] shrink-0" />
                    ) : item.status === 'fail' ? (
                      <XCircle className="w-4 h-4 text-[var(--cnt-negative)] shrink-0" />
                    ) : (
                      <MinusCircle className="w-4 h-4 text-[var(--cnt-text-secondary)] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <span className="font-medium text-[var(--cnt-text-primary)]">
                        {item.label}
                      </span>
                      <span className="text-[var(--cnt-text-secondary)] ml-2">({item.rule})</span>
                    </div>
                  </div>
                  <span className="tnum font-semibold text-[var(--cnt-text-primary)] shrink-0">
                    {item.actualLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* ON-DEMAND AI FUNDAMENTALIST ANALYST (Server-Side Gemini) */}
          <div className="rounded-[16px] border border-[var(--cnt-border-strong)] bg-[var(--cnt-elevated)]/40 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-[10px] bg-[var(--cnt-primary)]/15 text-[var(--cnt-accent)] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                    Resumo Analítico com IA ({security.ticker})
                  </h3>
                  <p className="text-xs text-[var(--cnt-text-secondary)]">
                    Síntese educacional dos múltiplos, DRE 5 anos e valuation de Graham/Bazin
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleGenerateAiAnalysis(Boolean(currentAnalysis))}
                disabled={aiLoading}
                className="min-h-[40px] px-4 rounded-[10px] bg-[var(--cnt-primary)] hover:opacity-95 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer shrink-0"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analisando...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{currentAnalysis ? 'Atualizar análise' : 'Gerar análise com IA'}</span>
                  </>
                )}
              </button>
            </div>

            {aiError && (
              <div className="rounded-[12px] bg-[var(--cnt-negative)]/10 border border-[var(--cnt-negative)]/30 px-3.5 py-3 flex items-start gap-2.5 text-xs text-[var(--cnt-negative)]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{aiError}</span>
              </div>
            )}

            {currentAnalysis && (
              <div className="space-y-4 pt-2 border-t border-[var(--cnt-border-subtle)]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--cnt-accent)]">
                    Leitura educacional: {currentAnalysis.verdictLabel}
                  </span>
                  <span className="text-[11px] text-[var(--cnt-text-secondary)]">
                    {currentAnalysis.model}
                    {currentAnalysis.usedFallback ? ' (fallback)' : ''}
                    {currentAnalysis.cached ? ' · cache' : ''} · Conteúdo informativo
                  </span>
                </div>

                <p className="text-sm text-[var(--cnt-text-primary)] leading-relaxed">
                  {currentAnalysis.summary}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[var(--cnt-positive)]">Pontos fortes</div>
                    <ul className="space-y-1.5 text-[var(--cnt-text-secondary)] list-disc pl-4">
                      {currentAnalysis.strengths.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[var(--cnt-warning)]">
                      Riscos e pontos de atenção
                    </div>
                    <ul className="space-y-1.5 text-[var(--cnt-text-secondary)] list-disc pl-4">
                      {currentAnalysis.risks.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-[var(--cnt-border-subtle)]">
                  <div>
                    <div className="font-semibold text-[var(--cnt-text-primary)] mb-1">
                      Leitura de Valuation
                    </div>
                    <p className="text-[var(--cnt-text-secondary)] leading-relaxed">
                      {currentAnalysis.valuationRead}
                    </p>
                  </div>
                  <div>
                    <div className="font-semibold text-[var(--cnt-text-primary)] mb-1">
                      Sustentabilidade de Proventos
                    </div>
                    <p className="text-[var(--cnt-text-secondary)] leading-relaxed">
                      {currentAnalysis.dividendRead}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FULL MULTIPLES & 5-YEAR DRE (OR FII REAL ESTATE METRICS) */}
      {subTab === 'indicadores' && (
        <div className="space-y-6">
          {fm ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {[
                { label: 'Tipo / Segmento', value: `${fm.tipoFii} · ${fm.segmentoFii}` },
                { label: 'P/VP Atual', value: (eff.price / fm.vpPorCota).toFixed(2) },
                { label: 'Valor Patrimonial / Cota', value: formatCurrency(fm.vpPorCota, 'BRL') },
                { label: 'Dividend Yield (12m)', value: fmtMetric(f.dy12m, '%') },
                { label: 'Último Rendimento', value: formatCurrency(fm.ultimoRendimento, 'BRL') },
                { label: 'Vacância Física', value: fm.vacanciaFisicaPct !== null ? `${fm.vacanciaFisicaPct.toFixed(1)}%` : 'N/D (Papel)' },
                { label: 'Cap Rate', value: fm.capRatePct !== null ? `${fm.capRatePct.toFixed(1)}%` : 'N/D' },
                { label: 'Liquidez Diária', value: `R$ ${fm.liquidezDiariaM.toFixed(1)}M` },
                { label: 'Patrimônio Líquido', value: `R$ ${fm.patrimonioLiquidoBi.toFixed(2)} Bi` },
                { label: 'Nº de Cotistas', value: `${fm.cotistasMil.toLocaleString('pt-BR')} mil` },
                { label: 'Taxa de Administração', value: `${fm.taxaAdmPct.toFixed(2)}% a.a.` },
                { label: 'Imóveis na Carteira', value: fm.imoveisCount !== null ? `${fm.imoveisCount} ativos` : 'Carteira CRI' },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-[12px] border border-[var(--cnt-border-subtle)] p-3"
                >
                  <div className="text-[11px] text-[var(--cnt-text-secondary)]">{m.label}</div>
                  <div className="text-sm font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  {
                    group: 'Valuation',
                    rows: [
                      ['P/L', fmtMetric(f.pl, 'x', 1)],
                      ['P/VP', fmtMetric(f.pvp, 'x', 2)],
                      ['EV / EBITDA', fmtMetric(f.evEbitda, 'x', 1)],
                      ['PSR (P/Receita)', fmtMetric(f.psr, 'x', 2)],
                      ['LPA (Lucro/Ação)', fmtMetric(f.lpa)],
                      ['VPA (Valor Patrim./Ação)', fmtMetric(f.vpa)],
                    ],
                  },
                  {
                    group: 'Rentabilidade & Eficiência',
                    rows: [
                      ['ROE', fmtMetric(f.roePct, '%', 1)],
                      ['ROIC', fmtMetric(f.roicPct, '%', 1)],
                      ['ROA', fmtMetric(f.roaPct, '%', 1)],
                      ['Margem Bruta', fmtMetric(f.margemBrutaPct, '%', 1)],
                      ['Margem EBITDA', fmtMetric(f.margemEbitdaPct, '%', 1)],
                      ['Margem Líquida', fmtMetric(f.margemLiquidaPct, '%', 1)],
                    ],
                  },
                  {
                    group: 'Endividamento & Liquidez',
                    rows: [
                      ['Dívida Líq. / EBITDA', fmtMetric(f.divLiqEbitda, 'x', 2)],
                      ['Dívida Líq. / PL', fmtMetric(f.divLiqPl, 'x', 2)],
                      ['Liquidez Corrente', fmtMetric(f.liquidezCorrente, 'x', 2)],
                      ['Liquidez Média Diária', f.liquidezMediaM != null ? `${security.currency === 'USD' ? 'US$' : 'R$'} ${f.liquidezMediaM.toLocaleString('pt-BR')}M` : 'N/D'],
                    ],
                  },
                  {
                    group: 'Crescimento & Proventos',
                    rows: [
                      ['CAGR Receitas (5a)', fmtMetric(f.cagrReceita5aPct, '%', 1)],
                      ['CAGR Lucros (5a)', fmtMetric(f.cagrLucro5aPct, '%', 1)],
                      ['Dividend Yield (12m)', fmtMetric(f.dy12m, '%', 2)],
                      ['Payout', fmtMetric(f.payoutPct, '%', 1)],
                    ],
                  },
                ].map((block) => (
                  <div
                    key={block.group}
                    className="rounded-[14px] border border-[var(--cnt-border-subtle)] overflow-hidden"
                  >
                    <div className="px-3.5 py-2.5 bg-[var(--cnt-elevated)]/60 border-b border-[var(--cnt-border-subtle)] text-xs font-semibold text-[var(--cnt-text-primary)]">
                      {block.group}
                    </div>
                    <div className="divide-y divide-[var(--cnt-border-subtle)]">
                      {block.rows.map(([label, val]) => (
                        <div
                          key={label}
                          className="px-3.5 py-2 flex items-center justify-between text-xs"
                        >
                          <span className="text-[var(--cnt-text-secondary)]">{label}</span>
                          <span className="tnum font-semibold text-[var(--cnt-text-primary)]">
                            {val}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* 5-YEAR DRE CHART & TABLE */}
              {security.dre5y.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                      Evolução de DRE — 5 Anos ({security.currency} Bilhões)
                    </h3>
                    <div className="flex items-center gap-3 text-[11px] text-[var(--cnt-text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--cnt-primary)]/50" />
                        Receita
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--cnt-positive)]" />
                        Lucro Líquido
                      </span>
                    </div>
                  </div>

                  <div className="h-[190px] w-full rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/25 p-3 touch-pan-y">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={security.dre5y}
                        margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                        barGap={6}
                      >
                        <CartesianGrid
                          strokeDasharray="3 4"
                          vertical={false}
                          stroke="var(--cnt-border-subtle)"
                        />
                        <XAxis
                          dataKey="year"
                          tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tickFormatter={(v: number) => `${v}B`}
                          tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(139, 92, 246, 0.08)' }}
                          contentStyle={{
                            backgroundColor: 'var(--cnt-elevated)',
                            borderColor: 'var(--cnt-border-strong)',
                            borderRadius: 10,
                            fontSize: 12,
                            color: 'var(--cnt-text-primary)',
                          }}
                          formatter={(val: unknown, name: unknown) => [
                            `${Number(val || 0).toFixed(2)} Bi`,
                            name === 'revenueBn' ? 'Receita' : 'Lucro Líquido',
                          ]}
                        />
                        <Bar
                          dataKey="revenueBn"
                          fill="#8B5CF6"
                          fillOpacity={0.62}
                          radius={[5, 5, 0, 0]}
                          maxBarSize={28}
                        />
                        <Bar
                          dataKey="netIncomeBn"
                          fill="#22C55E"
                          radius={[5, 5, 0, 0]}
                          maxBarSize={28}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-[var(--cnt-elevated)]/50 border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                          <th className="text-left font-medium py-2 px-3">Ano</th>
                          <th className="text-right font-medium py-2 px-3">Receita</th>
                          <th className="text-right font-medium py-2 px-3">EBITDA</th>
                          <th className="text-right font-medium py-2 px-3">Lucro Líq.</th>
                          <th className="text-right font-medium py-2 px-3">Margem Líq.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                        {security.dre5y.map((d) => (
                          <tr key={d.year}>
                            <td className="py-2 px-3 font-semibold text-[var(--cnt-text-primary)]">
                              {d.year}
                            </td>
                            <td className="py-2 px-3 text-right text-[var(--cnt-text-primary)]">
                              {d.revenueBn.toFixed(1)} Bi
                            </td>
                            <td className="py-2 px-3 text-right text-[var(--cnt-text-secondary)]">
                              {d.ebitdaBn !== null ? `${d.ebitdaBn.toFixed(1)} Bi` : 'N/D'}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-[var(--cnt-positive)]">
                              {d.netIncomeBn.toFixed(2)} Bi
                            </td>
                            <td className="py-2 px-3 text-right text-[var(--cnt-text-secondary)]">
                              {d.netMarginPct.toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* CVM 10-YEAR FINANCIAL STATEMENTS (DRE, BALANÇO, DFC & DOCS CVM) */}
              <CvmFinancialsPanel ticker={security.ticker} />
            </>
          )}
        </div>
      )}

      {/* TAB 3: 5Y DPS HISTORY + ASSET LEDGER */}
      {subTab === 'proventos' && (
        <div className="space-y-6">
          {security.annualDps5y.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <h3 className="font-semibold text-[var(--cnt-text-primary)]">
                  Histórico de Proventos por Ação/Cota (2022–2026)
                </h3>
                <span className="text-[var(--cnt-text-secondary)] tnum">
                  Média 5 anos:{' '}
                  <strong className="text-[var(--cnt-text-primary)]">
                    {valuation.avgDps5y !== null
                      ? formatCurrency(valuation.avgDps5y, security.currency)
                      : 'N/D'}
                  </strong>
                </span>
              </div>
              <div className="h-[180px] w-full rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/25 p-3 touch-pan-y">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={security.annualDps5y.map((dps, i) => ({
                      year: String(2022 + i),
                      dps,
                    }))}
                    margin={{ top: 10, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 4"
                      vertical={false}
                      stroke="var(--cnt-border-subtle)"
                    />
                    <XAxis
                      dataKey="year"
                      tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(139, 92, 246, 0.08)' }}
                      contentStyle={{
                        backgroundColor: 'var(--cnt-elevated)',
                        borderColor: 'var(--cnt-border-strong)',
                        borderRadius: 10,
                        fontSize: 12,
                        color: 'var(--cnt-text-primary)',
                      }}
                      formatter={(val: unknown) => [
                        formatCurrency(Number(val || 0), security.currency),
                        'Provento por unidade',
                      ]}
                    />
                    <Bar dataKey="dps" fill="#8B5CF6" radius={[6, 6, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : (
            <div className="rounded-[12px] border border-dashed border-[var(--cnt-border-subtle)] p-4 text-xs text-[var(--cnt-text-secondary)]">
              Este ativo acumula rendimento na curva e não distribui proventos periódicos.
            </div>
          )}

          {dividendRow && (
            <div className="text-xs text-[var(--cnt-text-secondary)] flex items-center justify-between rounded-[12px] bg-[var(--cnt-elevated)]/45 px-4 py-3">
              <span>Total recebido em 2026 nesta posição:</span>
              <strong className="text-sm text-[var(--cnt-positive)]">
                <CntMaskedValue value={formatBrl(dividendRow.totalReceivedBrl)} placeholder="R$ •••" />
              </strong>
            </div>
          )}

          {corporateEvents.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[var(--cnt-text-secondary)]">
                  Eventos corporativos de mercado (Proventos & Splits · {corporateEvents.length})
                </h3>
                <span className="text-[11px] text-[var(--cnt-text-secondary)]">
                  Sincronizado automaticamente
                </span>
              </div>
              <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] divide-y divide-[var(--cnt-border-subtle)] max-h-[260px] overflow-y-auto">
                {corporateEvents.slice(0, 12).map((ev) => {
                  const isSplitLike = ev.kind === 'split' || ev.kind === 'bonus';
                  const kindLabel =
                    ev.label ||
                    (ev.kind === 'jcp'
                      ? 'JCP'
                      : ev.kind === 'split'
                        ? 'Desdobramento'
                        : ev.kind === 'bonus'
                          ? 'Bonificação'
                          : 'Provento');
                  const ratioDisplay =
                    ev.splitRatio ||
                    (ev.numerator && ev.denominator ? `${ev.numerator}:${ev.denominator}` : '—');
                  return (
                    <div
                      key={ev.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-semibold ${
                              isSplitLike
                                ? 'text-[var(--cnt-accent)]'
                                : 'text-[var(--cnt-text-primary)]'
                            }`}
                          >
                            {kindLabel}
                          </span>
                          <span className="text-[var(--cnt-text-secondary)] tnum">
                            Data-com {formatDateBr(ev.exDate)}
                          </span>
                        </div>
                        {ev.paymentDate && (
                          <div className="text-[11px] text-[var(--cnt-text-secondary)] tnum">
                            Pagamento: {formatDateBr(ev.paymentDate)}
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0 tnum font-semibold text-[var(--cnt-text-primary)]">
                        {isSplitLike
                          ? ratioDisplay
                          : formatCurrency(ev.amountPerShare || 0, ev.currency)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--cnt-text-secondary)]">
                Lançamentos registrados em {security.ticker} ({transactions.length})
              </h3>
              <button
                type="button"
                onClick={() => onOpenComposer({ ticker: security.ticker, type: 'Dividendo' })}
                className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline cursor-pointer"
              >
                + Lançar provento
              </button>
            </div>
            {transactions.length === 0 ? (
              <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] px-4 py-4 text-xs text-[var(--cnt-text-secondary)]">
                Nenhum lançamento registrado para {security.ticker} ainda.
              </div>
            ) : (
              <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] divide-y divide-[var(--cnt-border-subtle)]">
                {transactions.slice(0, 8).map((tx) => (
                  <div
                    key={tx.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--cnt-text-primary)]">{tx.type}</span>
                        <span className="text-[var(--cnt-text-secondary)] tnum">
                          {formatDateBr(tx.date)}
                        </span>
                        <CntStatusText status={tx.status} className="!text-[11px]" />
                      </div>
                      <p className="text-[11px] text-[var(--cnt-text-secondary)] truncate mt-0.5">
                        {tx.notes}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-semibold text-[var(--cnt-text-primary)]">
                        <CntMaskedValue value={formatBrl(tx.totalBrl)} placeholder="R$ •••" />
                      </div>
                      {tx.quantity !== null && (
                        <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                          <CntMaskedValue value={`${tx.quantity} un.`} placeholder="•• un." />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
