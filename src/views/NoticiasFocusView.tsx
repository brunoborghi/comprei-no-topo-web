import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../services/apiClient';
import {
  AlertCircle,
  Calendar,
  CandlestickChart,
  ExternalLink,
  Loader2,
  Newspaper,
  RefreshCw,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  EVENTS_DATA,
  FOCUS_INDICATORS,
  FOCUS_WEEKLY_HISTORY,
  formatDateBr,
} from '../data/syntheticData';
import type {
  ActiveFilterChip,
  AiMarketBriefing,
  Asset,
  DensityMode,
  EventItem,
  FocusIndicator,
  MarketNewsItem,
  ViewportMode,
} from '../types';
import {
  CntDetailOverlay,
  CntFilterBar,
  CntSectionCard,
  CntTabs,
} from '../components/DesignSystem';
import {
  DumpsIngestionCenter,
  TreasuryAndFlowPanel,
  YieldCurveAndRatesSection,
} from '../components/DadosDeMercadoHub';
import {
  fetchMacroSnapshot,
  formatMarketSourceLabel,
  type InvestorFlowPayload,
  type MacroSnapshotPayload,
  type TreasurySnapshotPayload,
} from '../services/marketIntelligenceApi';
import type { TransactionType } from '../types';

type MainTab = 'noticias' | 'focus' | 'tesouro' | 'dumps' | 'calendario';
type FocusIndicatorKey = 'IPCA' | 'Selic' | 'PIB' | 'Câmbio';

function fmtFocusValue(row: FocusIndicator, value: number): string {
  const num = value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return row.unit === 'R$' ? `R$ ${num}` : `${num}%`;
}

function mapIndicatorToKey(indicator: string): FocusIndicatorKey {
  if (indicator.includes('IPCA')) return 'IPCA';
  if (indicator.includes('Selic')) return 'Selic';
  if (indicator.includes('PIB')) return 'PIB';
  return 'Câmbio';
}

function formatRelativeNewsTime(iso: string): string {
  try {
    const dt = new Date(iso);
    const diffMin = Math.max(1, Math.round((Date.now() - dt.getTime()) / 60000));
    if (diffMin < 60) return `há ${diffMin} min`;
    const diffH = Math.round(diffMin / 60);
    if (diffH < 24) return `há ${diffH}h`;
    return dt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  } catch {
    return 'Hoje';
  }
}

export function NoticiasFocusView({
  assets,
  viewportMode,
  density,
  onOpenSecurity,
  onOpenLiveChart,
  onOpenComposer,
}: {
  assets: Asset[];
  viewportMode: ViewportMode;
  density: DensityMode;
  onOpenSecurity: (ticker: string) => void;
  onOpenLiveChart: (ticker: string) => void;
  onOpenComposer?: (opts?: { ticker?: string; type?: TransactionType }) => void;
}) {
  const isMobile = viewportMode === 'mobile';
  const [tab, setTab] = useState<MainTab>('noticias');

  // News state
  const [newsItems, setNewsItems] = useState<MarketNewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [newsSearch, setNewsSearch] = useState('');
  const [newsCategory, setNewsCategory] = useState<'Todas' | MarketNewsItem['category']>('Todas');
  const [onlyMyPortfolioNews, setOnlyMyPortfolioNews] = useState(false);

  // AI Daily Briefing state
  const [briefing, setBriefing] = useState<AiMarketBriefing | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  // Live Macro & Focus BCB state
  const [macroSnapshot, setMacroSnapshot] = useState<MacroSnapshotPayload | null>(null);
  const [macroLoading, setMacroLoading] = useState(true);
  const [macroError, setMacroError] = useState<string | null>(null);
  const [treasuryCache, setTreasuryCache] = useState<TreasurySnapshotPayload | null>(null);
  const [flowCache, setFlowCache] = useState<InvestorFlowPayload | null>(null);
  const [focusView, setFocusView] = useState<'semanal' | 'diaria'>('semanal');
  const [selectedFocusKey, setSelectedFocusKey] = useState<FocusIndicatorKey>('IPCA');

  // Market Calendar state
  const [calSearch, setCalSearch] = useState('');
  const [calKind, setCalKind] = useState<'Todos' | EventItem['tab']>('Todos');
  const [onlyWatchlist, setOnlyWatchlist] = useState(false);
  const [watchlist, setWatchlist] = useState<string[]>(['ITUB4', 'HGLG11', 'WEGE3', 'VOO']);
  const [activeEvent, setActiveEvent] = useState<EventItem | null>(null);

  const loadMacro = useCallback(async () => {
    setMacroLoading(true);
    setMacroError(null);
    try {
      const data = await fetchMacroSnapshot();
      setMacroSnapshot(data);
    } catch (err) {
      setMacroError(err instanceof Error ? err.message : 'Erro ao consultar dados macroeconômicos.');
    } finally {
      setMacroLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMacro();
  }, [loadMacro]);

  const effectiveFocusIndicators = useMemo<FocusIndicator[]>(() => {
    if (!macroSnapshot || macroSnapshot.focus.length === 0) return FOCUS_INDICATORS;
    return macroSnapshot.focus.map((row) => ({
      id: row.id,
      indicator: row.indicator,
      unit: row.unit,
      weekly2026: row.y2026,
      weekly2027: row.y2027,
      weekly2028: row.y2028,
      daily2026: Number((row.y2026 + row.weeklyDelta * 0.25).toFixed(2)),
      daily2027: Number((row.y2027 + row.weeklyDelta * 0.2).toFixed(2)),
      daily2028: row.y2028,
      trend4w: row.trend4w,
    }));
  }, [macroSnapshot]);

  const portfolioTickers = useMemo(
    () =>
      assets
        .filter((a) => !a.customProductId && a.assetClass !== 'Previdência / Outros')
        .map((a) => a.ticker),
    [assets],
  );
  const portfolioTickerSet = useMemo(() => new Set(portfolioTickers), [portfolioTickers]);

  const fetchNews = useCallback(async () => {
    setNewsLoading(true);
    setNewsError(null);
    try {
      const qs = portfolioTickers.slice(0, 8).join(',');
      const res = await apiFetch(`/api/market/news?tickers=${encodeURIComponent(qs)}`);
      if (!res.ok) throw new Error('Falha ao buscar notícias em tempo real.');
      const json = (await res.json()) as { items?: MarketNewsItem[] };
      if (json.items && json.items.length > 0) {
        setNewsItems(json.items);
      } else {
        setNewsItems([]);
      }
    } catch (err) {
      setNewsError(err instanceof Error ? err.message : 'Erro ao consultar feed de notícias.');
    } finally {
      setNewsLoading(false);
    }
  }, [portfolioTickers]);

  useEffect(() => {
    void fetchNews();
  }, [fetchNews]);

  const handleGenerateBriefing = async (forceRefresh = false) => {
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const totalBrl = Math.max(
        1,
        assets.reduce((s, a) => s + a.balanceBrl, 0),
      );
      const allocationSummary: Record<string, string> = {};
      for (const a of assets) {
        const cur = Number.parseFloat(allocationSummary[a.assetClass] || '0');
        allocationSummary[a.assetClass] = `${(cur + (a.balanceBrl / totalBrl) * 100).toFixed(1)}%`;
      }

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 25000);
      const res = await apiFetch('/api/ai/market-briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          portfolioTickers: portfolioTickers.slice(0, 10),
          allocationSummary,
          headlines: newsItems.slice(0, 8).map((n) => ({
            title: n.title,
            publisher: n.publisher,
          })),
          focus: effectiveFocusIndicators.map((f) => ({
            indicator: f.indicator,
            y2026: fmtFocusValue(f, f.weekly2026),
            y2027: fmtFocusValue(f, f.weekly2027),
            trend: f.trend4w,
          })),
          forceRefresh,
        }),
      }).finally(() => window.clearTimeout(timeoutId));
      const json = (await res.json()) as { briefing?: AiMarketBriefing; error?: string };
      if (!res.ok || !json.briefing) {
        throw new Error(json.error || 'Não foi possível gerar o resumo de mercado.');
      }
      setBriefing(json.briefing);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setBriefingError(
          'A solicitação demorou mais do que o esperado. Clique em "Gerar resumo" novamente.',
        );
      } else {
        setBriefingError(
          err instanceof Error ? err.message : 'Erro ao gerar resumo diário com IA.',
        );
      }
    } finally {
      setBriefingLoading(false);
    }
  };

  // Filtered News
  const filteredNews = useMemo(() => {
    const q = newsSearch.trim().toLowerCase();
    return newsItems.filter((item) => {
      if (newsCategory !== 'Todas' && item.category !== newsCategory) return false;
      if (onlyMyPortfolioNews) {
        const matches = item.relatedTickers.some((t) => portfolioTickerSet.has(t));
        if (!matches) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.publisher.toLowerCase().includes(q) ||
        item.relatedTickers.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [newsCategory, newsItems, newsSearch, onlyMyPortfolioNews, portfolioTickerSet]);

  const newsChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (newsCategory !== 'Todas') {
      chips.push({
        id: 'cat',
        label: `Categoria: ${newsCategory}`,
        onRemove: () => setNewsCategory('Todas'),
      });
    }
    if (onlyMyPortfolioNews) {
      chips.push({
        id: 'mine',
        label: 'Somente minha carteira',
        onRemove: () => setOnlyMyPortfolioNews(false),
      });
    }
    return chips;
  }, [newsCategory, onlyMyPortfolioNews]);

  // Filtered Calendar
  const filteredEvents = useMemo(() => {
    const q = calSearch.trim().toLowerCase();
    return EVENTS_DATA.filter((ev) => {
      if (calKind !== 'Todos' && ev.tab !== calKind) return false;
      if (onlyWatchlist && (!ev.ticker || !watchlist.includes(ev.ticker))) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q) ||
        (ev.ticker || '').toLowerCase().includes(q) ||
        ev.source.toLowerCase().includes(q)
      );
    });
  }, [calKind, calSearch, onlyWatchlist, watchlist]);

  const calendarChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (calKind !== 'Todos') {
      chips.push({
        id: 'kind',
        label: `Tipo: ${calKind}`,
        onRemove: () => setCalKind('Todos'),
      });
    }
    if (onlyWatchlist) {
      chips.push({
        id: 'watch',
        label: 'Apenas Watchlist',
        onRemove: () => setOnlyWatchlist(false),
      });
    }
    return chips;
  }, [calKind, onlyWatchlist]);

  const toggleWatch = (ticker: string) => {
    setWatchlist((prev) =>
      prev.includes(ticker) ? prev.filter((t) => t !== ticker) : [...prev, ticker],
    );
  };

  // Focus Chart Data for selected indicator
  const focusChartSeries = useMemo(() => {
    const srcHistory =
      macroSnapshot && macroSnapshot.history8w.length > 0
        ? macroSnapshot.history8w
        : FOCUS_WEEKLY_HISTORY;
    return srcHistory.map((pt) => {
      if (selectedFocusKey === 'IPCA') {
        return { week: pt.week, y2026: pt.ipca2026, y2027: pt.ipca2027, unit: '%' };
      }
      if (selectedFocusKey === 'Selic') {
        return { week: pt.week, y2026: pt.selic2026, y2027: pt.selic2027, unit: '%' };
      }
      if (selectedFocusKey === 'PIB') {
        return { week: pt.week, y2026: pt.pib2026, y2027: pt.pib2027, unit: '%' };
      }
      return { week: pt.week, y2026: pt.cambio2026, y2027: pt.cambio2027, unit: 'R$' };
    });
  }, [macroSnapshot, selectedFocusKey]);

  const focusUnit = selectedFocusKey === 'Câmbio' ? 'R$ ' : '';
  const focusSuffix = selectedFocusKey === 'Câmbio' ? '' : '%';

  const handleTreasuryOrFlowLoaded = useCallback(
    (data: { treasury?: TreasurySnapshotPayload; flow?: InvestorFlowPayload }) => {
      if (data.treasury) setTreasuryCache(data.treasury);
      if (data.flow) setFlowCache(data.flow);
    },
    [],
  );

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-6'}>
      {/* TOP SUB-TAB SWITCHER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CntTabs
          ariaLabel="Seções de Notícias, Macro e Dados Abertos"
          active={tab}
          onChange={setTab}
          variant="underline"
          tabs={[
            { id: 'noticias', label: 'Notícias & Resumo IA', count: newsItems.length },
            { id: 'focus', label: 'Macro, Focus & Curva ETTJ', count: effectiveFocusIndicators.length },
            { id: 'tesouro', label: 'Tesouro & Fluxo B3' },
            { id: 'dumps', label: 'Central de Dumps' },
            { id: 'calendario', label: 'Calendário', count: EVENTS_DATA.length },
          ]}
        />

        {tab === 'noticias' && (
          <button
            type="button"
            disabled={newsLoading}
            onClick={() => void fetchNews()}
            className="min-h-[38px] px-3.5 rounded-[10px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] bg-[var(--cnt-card)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${newsLoading ? 'animate-spin' : ''}`} />
            <span>Atualizar feed</span>
          </button>
        )}
      </div>

      {/* TAB 1: REAL NEWS FEED + AI DAILY MARKET BRIEFING */}
      {tab === 'noticias' && (
        <div className="space-y-5">
          {/* AI Daily Briefing Card */}
          <CntSectionCard
            title="Resumo Diário Inteligente do Mercado"
            subtitle="Síntese contextual cruzando manchetes do dia, Boletim Focus BCB e os ativos da sua carteira."
            action={
              <button
                type="button"
                disabled={briefingLoading}
                onClick={() => void handleGenerateBriefing(Boolean(briefing))}
                className="min-h-[38px] px-4 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {briefingLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Gerando resumo...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{briefing ? 'Atualizar resumo IA' : 'Gerar resumo do dia'}</span>
                  </>
                )}
              </button>
            }
          >
            {briefingError && (
              <div className="rounded-[12px] border border-[var(--cnt-negative)]/40 bg-[var(--cnt-negative)]/10 px-4 py-3 text-xs text-[var(--cnt-negative)] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{briefingError}</span>
              </div>
            )}

            {briefing ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-base font-semibold text-[var(--cnt-text-primary)]">
                    {briefing.headline}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        briefing.sentiment === 'Construtivo'
                          ? 'text-[var(--cnt-positive)]'
                          : briefing.sentiment === 'Cauteloso'
                            ? 'text-[var(--cnt-warning)]'
                            : 'text-[var(--cnt-info)]'
                      }`}
                    >
                      Tom do dia: {briefing.sentiment}
                    </span>
                    <span className="text-[var(--cnt-text-secondary)]">·</span>
                    <span className="text-[11px] text-[var(--cnt-text-secondary)]">
                      {briefing.model}
                      {briefing.usedFallback ? ' (fallback)' : ''}
                      {briefing.cached ? ' · cache' : ''}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-[var(--cnt-text-secondary)] leading-relaxed">
                  {briefing.summary}
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                  <div className="rounded-[12px] bg-[var(--cnt-elevated)]/40 border border-[var(--cnt-border-subtle)] p-3.5 space-y-2">
                    <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                      Destaques Macro & Focus
                    </div>
                    <ul className="space-y-1.5 text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
                      {briefing.macroHighlights.map((m, i) => (
                        <li key={i}>• {m}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-[12px] bg-[var(--cnt-elevated)]/40 border border-[var(--cnt-border-subtle)] p-3.5 space-y-2">
                    <div className="text-xs font-semibold text-[var(--cnt-accent)]">
                      Impacto na sua Carteira
                    </div>
                    <p className="text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
                      {briefing.portfolioImpact}
                    </p>
                  </div>

                  <div className="rounded-[12px] bg-[var(--cnt-elevated)]/40 border border-[var(--cnt-border-subtle)] p-3.5 space-y-2">
                    <div className="text-xs font-semibold text-[var(--cnt-info)]">
                      O que monitorar hoje
                    </div>
                    <ul className="space-y-1.5 text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
                      {briefing.watchToday.map((w, i) => (
                        <li key={i}>• {w}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : !briefingError ? (
              <p className="text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
                Clique em <strong className="text-[var(--cnt-text-primary)]">Gerar resumo do dia</strong> para consolidar automaticamente as notícias mais recentes do Yahoo Finance, as expectativas do Focus BCB e os possíveis reflexos em{' '}
                <strong className="text-[var(--cnt-text-primary)]">
                  {portfolioTickers.slice(0, 5).join(', ')}
                </strong>
                .
              </p>
            ) : null}
          </CntSectionCard>

          {/* Filter Bar */}
          <CntFilterBar
            search={newsSearch}
            onSearchChange={setNewsSearch}
            searchPlaceholder="Buscar manchetes por tema, ativo ou fonte (ex: Selic, ITUB4, FIIs)..."
            chips={newsChips}
            onClearAll={() => {
              setNewsSearch('');
              setNewsCategory('Todas');
              setOnlyMyPortfolioNews(false);
            }}
            resultLabel={`${filteredNews.length} notícia(s)`}
            panelTitle="Filtrar notícias"
            panelContent={
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                    Categoria
                  </label>
                  <select
                    value={newsCategory}
                    onChange={(e) =>
                      setNewsCategory(e.target.value as 'Todas' | MarketNewsItem['category'])
                    }
                    className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                  >
                    <option value="Todas">Todas as categorias</option>
                    <option value="Carteira">Carteira</option>
                    <option value="Brasil / B3">Brasil / B3</option>
                    <option value="Global / EUA">Global / EUA</option>
                    <option value="FIIs">Fundos Imobiliários</option>
                    <option value="Macro">Macro / Economia</option>
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--cnt-text-primary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyMyPortfolioNews}
                      onChange={(e) => setOnlyMyPortfolioNews(e.target.checked)}
                      className="accent-[var(--cnt-primary)] w-4 h-4"
                    />
                    <span>Somente notícias ligadas à minha carteira</span>
                  </label>
                </div>
              </div>
            }
          />

          {/* News Grid */}
          {newsLoading && newsItems.length === 0 ? (
            <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] py-14 flex flex-col items-center justify-center gap-2 text-xs text-[var(--cnt-text-secondary)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--cnt-accent)]" />
              <span>Carregando notícias em tempo real do mercado...</span>
            </div>
          ) : newsError && newsItems.length === 0 ? (
            <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] py-10 px-4 text-center space-y-2">
              <p className="text-sm text-[var(--cnt-text-primary)]">{newsError}</p>
              <button
                type="button"
                onClick={() => void fetchNews()}
                className="min-h-[38px] px-4 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : filteredNews.length === 0 ? (
            <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] py-10 px-4 text-center text-sm text-[var(--cnt-text-secondary)]">
              Nenhuma manchete encontrada para os filtros selecionados.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5">
              {filteredNews.map((item) => (
                <article
                  key={item.id}
                  className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] p-4 flex flex-col justify-between gap-3 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--cnt-text-secondary)]">
                      <span className="font-semibold text-[var(--cnt-accent)] truncate">
                        {item.category} · {item.publisher}
                      </span>
                      <span className="tnum shrink-0">
                        {formatRelativeNewsTime(item.publishedAt)}
                      </span>
                    </div>

                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-sm font-semibold text-[var(--cnt-text-primary)] hover:text-[var(--cnt-accent)] leading-snug transition-colors"
                    >
                      {item.title}
                    </a>
                  </div>

                  <div className="pt-2.5 border-t border-[var(--cnt-border-subtle)] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {Array.from(new Set(item.relatedTickers))
                        .slice(0, 3)
                        .map((tk) => (
                          <button
                            key={`${item.id}-${tk}`}
                            type="button"
                            onClick={() => onOpenLiveChart(tk)}
                            className="text-[11px] font-semibold text-[var(--cnt-text-primary)] hover:text-[var(--cnt-accent)] bg-[var(--cnt-elevated)] px-2 py-0.5 rounded-[6px] cursor-pointer"
                          >
                            {tk}
                          </button>
                        ))}
                    </div>
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center gap-1 ml-auto"
                    >
                      <span>Ler matéria</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LIVE BCB RATES + ETTJ YIELD CURVE + BOLETIM FOCUS BCB */}
      {tab === 'focus' && (
        <div className="space-y-5">
          <YieldCurveAndRatesSection
            macro={macroSnapshot}
            loading={macroLoading}
            error={macroError}
            onRefresh={() => void loadMacro()}
            viewportMode={viewportMode}
          />

          {/* 4 Interactive Headline Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {effectiveFocusIndicators.slice(0, 4).map((row) => {
              const key = mapIndicatorToKey(row.indicator);
              const active = selectedFocusKey === key;
              const v2026 = focusView === 'semanal' ? row.weekly2026 : row.daily2026;
              const v2027 = focusView === 'semanal' ? row.weekly2027 : row.daily2027;
              const v2028 = focusView === 'semanal' ? row.weekly2028 : row.daily2028;
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedFocusKey(key)}
                  className={`text-left rounded-[16px] border p-4 transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/10'
                      : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] hover:border-[var(--cnt-border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-[var(--cnt-text-secondary)]">
                    <span className="font-semibold text-[var(--cnt-text-primary)]">
                      {row.indicator} ({row.unit})
                    </span>
                    <span
                      className={`tnum font-semibold ${
                        row.trend4w === 'Alta'
                          ? 'text-[var(--cnt-warning)]'
                          : row.trend4w === 'Queda'
                            ? 'text-[var(--cnt-positive)]'
                            : 'text-[var(--cnt-text-secondary)]'
                      }`}
                    >
                      4 sem.: {row.trend4w}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2.5 tnum">
                    <span className="text-2xl font-semibold text-[var(--cnt-text-primary)]">
                      {fmtFocusValue(row, v2026)}
                    </span>
                    <span className="text-xs text-[var(--cnt-text-secondary)]">
                      2027:{' '}
                      <strong className="text-[var(--cnt-text-primary)]">
                        {fmtFocusValue(row, v2027)}
                      </strong>
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--cnt-text-secondary)] tnum">
                    2028: {fmtFocusValue(row, v2028)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 8-Week Trend Chart */}
          <CntSectionCard
            title={`Tendência das Expectativas — ${selectedFocusKey} (Últimas 8 Semanas)`}
            subtitle="Acompanhe a revisão semanal das medianas do mercado (Banco Central do Brasil) para 2026 e 2027."
            action={
              <div className="inline-flex p-0.5 rounded-[9px] bg-[var(--cnt-elevated)]">
                {(
                  [
                    { id: 'semanal', label: 'Var. Semanal' },
                    { id: 'diaria', label: 'Var. Diária' },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setFocusView(v.id)}
                    className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold cursor-pointer ${
                      focusView === v.id
                        ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                        : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            }
          >
            <div className="w-full touch-pan-y" style={{ height: isMobile ? 220 : 270 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={focusChartSeries}
                  margin={{ top: 10, right: 14, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 4"
                    vertical={false}
                    stroke="var(--cnt-border-subtle)"
                  />
                  <XAxis
                    dataKey="week"
                    tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={['auto', 'auto']}
                    tickFormatter={(v: number) => `${focusUnit}${v.toFixed(2)}${focusSuffix}`}
                    tick={{ fill: 'var(--cnt-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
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
                      `${focusUnit}${Number(val || 0).toFixed(2)}${focusSuffix}`,
                      name === 'y2026' ? `${selectedFocusKey} 2026` : `${selectedFocusKey} 2027`,
                    ]}
                  />
                  <Line
                    type="monotone"
                    dataKey="y2026"
                    stroke="#8B5CF6"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#8B5CF6' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="y2027"
                    stroke="#38BDF8"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    dot={{ r: 3, fill: '#38BDF8' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 pt-3 border-t border-[var(--cnt-border-subtle)] flex flex-wrap items-center gap-4 text-[11px] text-[var(--cnt-text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#8B5CF6]" />
                Mediana Focus 2026
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t border-dashed border-[#38BDF8]" />
                Mediana Focus 2027
              </span>
            </div>
          </CntSectionCard>

          {/* Complete Focus Table + Portfolio Impact */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <CntSectionCard
              title="Quadro Completo — Boletim Focus BCB"
              subtitle={
                macroSnapshot
                  ? `Fonte: ${formatMarketSourceLabel(macroSnapshot.source)} · Medianas consolidadas para 2026, 2027 e 2028.`
                  : 'Medianas consolidadas para 2026, 2027 e 2028.'
              }
              className="xl:col-span-8"
            >
              {isMobile ? (
                <div className="space-y-2.5">
                  {effectiveFocusIndicators.map((row) => {
                    const v2026 = focusView === 'semanal' ? row.weekly2026 : row.daily2026;
                    const v2027 = focusView === 'semanal' ? row.weekly2027 : row.daily2027;
                    const v2028 = focusView === 'semanal' ? row.weekly2028 : row.daily2028;
                    return (
                      <div
                        key={row.id}
                        className="rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[var(--cnt-text-primary)]">
                            {row.indicator} ({row.unit})
                          </span>
                          <span className="tnum font-semibold text-[var(--cnt-accent)]">
                            {row.trend4w}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 tnum text-[11px]">
                          <div>
                            2026:{' '}
                            <strong className="text-[var(--cnt-text-primary)]">
                              {fmtFocusValue(row, v2026)}
                            </strong>
                          </div>
                          <div>
                            2027:{' '}
                            <strong className="text-[var(--cnt-text-primary)]">
                              {fmtFocusValue(row, v2027)}
                            </strong>
                          </div>
                          <div>
                            2028:{' '}
                            <strong className="text-[var(--cnt-text-primary)]">
                              {fmtFocusValue(row, v2028)}
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]">
                        <th className="text-left font-medium py-2.5 px-3">Indicador</th>
                        <th className="text-right font-medium py-2.5 px-3">2026</th>
                        <th className="text-right font-medium py-2.5 px-3">2027</th>
                        <th className="text-right font-medium py-2.5 px-3">2028</th>
                        <th className="text-right font-medium py-2.5 px-3">Tendência 4 sem.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                      {effectiveFocusIndicators.map((row) => {
                        const v2026 = focusView === 'semanal' ? row.weekly2026 : row.daily2026;
                        const v2027 = focusView === 'semanal' ? row.weekly2027 : row.daily2027;
                        const v2028 = focusView === 'semanal' ? row.weekly2028 : row.daily2028;
                        return (
                          <tr key={row.id} className="hover:bg-[var(--cnt-elevated)]/35">
                            <td className="py-2.5 px-3 font-semibold text-[var(--cnt-text-primary)]">
                              {row.indicator}{' '}
                              <span className="font-normal text-[var(--cnt-text-secondary)]">
                                ({row.unit})
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-[var(--cnt-text-primary)]">
                              {fmtFocusValue(row, v2026)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[var(--cnt-text-primary)]">
                              {fmtFocusValue(row, v2027)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[var(--cnt-text-secondary)]">
                              {fmtFocusValue(row, v2028)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-[var(--cnt-accent)]">
                              {row.trend4w}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CntSectionCard>

            <CntSectionCard
              title="Leitura Prática para sua Carteira"
              subtitle="Como o cenário Focus atual conversa com suas classes de ativos."
              className="xl:col-span-4"
            >
              <div className="space-y-3 text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
                <div className="rounded-[12px] bg-[var(--cnt-elevated)]/40 p-3 space-y-1">
                  <div className="font-semibold text-[var(--cnt-text-primary)]">
                    Juros e Renda Fixa / Previdência
                  </div>
                  <p>
                    Com Selic projetada em 12,75% (2026) e IPCA em 4,25%, títulos pós-fixados (CDI)
                    e híbridos IPCA+ mantêm carrego real elevado para reserva e previdência.
                  </p>
                </div>
                <div className="rounded-[12px] bg-[var(--cnt-elevated)]/40 p-3 space-y-1">
                  <div className="font-semibold text-[var(--cnt-text-primary)]">
                    FIIs e Ações de Dividendos
                  </div>
                  <p>
                    A expectativa de fechamento gradual da curva até 2028 (Selic 10,00%) tende a
                    beneficiar FIIs de tijolo negociados abaixo do P/VP e utilities.
                  </p>
                </div>
                <div className="rounded-[12px] bg-[var(--cnt-elevated)]/40 p-3 space-y-1">
                  <div className="font-semibold text-[var(--cnt-text-primary)]">
                    Exposição Internacional
                  </div>
                  <p>
                    Câmbio ancorado perto de R$ 5,65 mantém o ETF VOO e ativos em dólar como
                    proteção cambial estrutural.
                  </p>
                </div>
              </div>
            </CntSectionCard>
          </div>
        </div>
      )}

      {/* TAB 2B: REAL TESOURO DIRETO (GOV.BR) + B3 INVESTOR FLOW */}
      {tab === 'tesouro' && (
        <TreasuryAndFlowPanel
          viewportMode={viewportMode}
          onOpenComposer={onOpenComposer}
          onDataLoaded={handleTreasuryOrFlowLoaded}
        />
      )}

      {/* TAB 2C: WEEKLY DUMPS (.jsonl.zip) INGESTION CENTER & FIRESTORE SYNC */}
      {tab === 'dumps' && (
        <DumpsIngestionCenter
          macro={macroSnapshot}
          treasury={treasuryCache}
          investorFlow={flowCache}
          onDumpsUpdated={() => void loadMacro()}
        />
      )}

      {/* TAB 3: MARKET CALENDAR (COPOM, FED, EARNINGS, DATA-COM, CVM) */}
      {tab === 'calendario' && (
        <div className="space-y-4">
          <CntFilterBar
            search={calSearch}
            onSearchChange={setCalSearch}
            searchPlaceholder="Buscar por Copom, Fed, balanços, data-com ou ticker..."
            chips={calendarChips}
            onClearAll={() => {
              setCalSearch('');
              setCalKind('Todos');
              setOnlyWatchlist(false);
            }}
            resultLabel={`${filteredEvents.length} evento(s)`}
            panelTitle="Filtrar calendário de mercado"
            panelContent={
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                    Tipo de evento
                  </label>
                  <select
                    value={calKind}
                    onChange={(e) => setCalKind(e.target.value as 'Todos' | EventItem['tab'])}
                    className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                  >
                    <option value="Todos">Todos os tipos</option>
                    <option value="Agenda">Agenda (Copom, Fed, Balanços, Data-Com)</option>
                    <option value="Documentos">Documentos CVM / Fatos Relevantes</option>
                    <option value="Notícias">Notícias Corporativas</option>
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--cnt-text-primary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyWatchlist}
                      onChange={(e) => setOnlyWatchlist(e.target.checked)}
                      className="accent-[var(--cnt-primary)] w-4 h-4"
                    />
                    <span>Somente ativos da minha Watchlist ({watchlist.length})</span>
                  </label>
                </div>
              </div>
            }
          />

          <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] divide-y divide-[var(--cnt-border-subtle)] overflow-hidden">
            {filteredEvents.length === 0 ? (
              <div className="py-10 px-4 text-center text-sm text-[var(--cnt-text-secondary)]">
                Nenhum evento encontrado para os filtros aplicados.
              </div>
            ) : (
              filteredEvents.map((ev) => {
                const isWatched = ev.ticker ? watchlist.includes(ev.ticker) : false;
                return (
                  <div
                    key={ev.id}
                    className="px-4 sm:px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-[var(--cnt-elevated)]/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveEvent(ev)}
                      className="text-left flex-1 min-w-0 space-y-1 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--cnt-text-secondary)]">
                        <span className="font-semibold text-[var(--cnt-accent)]">
                          {ev.category}
                        </span>
                        <span>·</span>
                        <span className="tnum">{formatDateBr(ev.date)}</span>
                        <span>·</span>
                        <span>{ev.source}</span>
                        {ev.ticker && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-[var(--cnt-text-primary)]">
                              {ev.ticker}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        {ev.title}
                      </div>
                      <p className="text-xs text-[var(--cnt-text-secondary)] line-clamp-2">
                        {ev.summary}
                      </p>
                    </button>

                    {ev.ticker && (
                      <button
                        type="button"
                        onClick={() => toggleWatch(ev.ticker!)}
                        aria-label={`Favoritar ${ev.ticker}`}
                        className={`min-h-[38px] min-w-[38px] rounded-[9px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          isWatched
                            ? 'border-[var(--cnt-warning)]/60 bg-[var(--cnt-warning)]/12 text-[var(--cnt-warning)]'
                            : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                        }`}
                      >
                        <Star
                          className="w-4 h-4"
                          fill={isWatched ? 'currentColor' : 'none'}
                        />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Event Detail Drawer */}
      <CntDetailOverlay
        open={Boolean(activeEvent)}
        onClose={() => setActiveEvent(null)}
        viewportMode={viewportMode}
        title={activeEvent?.title || ''}
        subtitle={
          activeEvent
            ? `${activeEvent.category} · ${formatDateBr(activeEvent.date)} · ${activeEvent.source}`
            : ''
        }
        footer={
          activeEvent?.ticker ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const tk = activeEvent.ticker!;
                  setActiveEvent(null);
                  onOpenSecurity(tk);
                }}
                className="min-h-[42px] rounded-[10px] border border-[var(--cnt-border-strong)] text-xs font-semibold text-[var(--cnt-text-primary)] cursor-pointer"
              >
                Raio-X {activeEvent.ticker}
              </button>
              <button
                type="button"
                onClick={() => {
                  const tk = activeEvent.ticker!;
                  setActiveEvent(null);
                  onOpenLiveChart(tk);
                }}
                className="min-h-[42px] rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CandlestickChart className="w-3.5 h-3.5" />
                <span>Gráfico ao Vivo</span>
              </button>
            </div>
          ) : undefined
        }
      >
        {activeEvent && (
          <div className="space-y-4">
            <div className="rounded-[12px] bg-[var(--cnt-elevated)]/50 border border-[var(--cnt-border-subtle)] p-4 text-xs text-[var(--cnt-text-primary)] leading-relaxed space-y-2">
              <p className="font-medium">{activeEvent.summary}</p>
              {activeEvent.details && (
                <p className="text-[var(--cnt-text-secondary)]">{activeEvent.details}</p>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-[var(--cnt-text-secondary)]">
              <Calendar className="w-4 h-4 text-[var(--cnt-accent)]" />
              <span>Data programada: {formatDateBr(activeEvent.date)}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-[var(--cnt-text-secondary)]">
              <Newspaper className="w-4 h-4 text-[var(--cnt-accent)]" />
              <span>Fonte oficial: {activeEvent.source}</span>
            </div>
          </div>
        )}
      </CntDetailOverlay>
    </div>
  );
}
