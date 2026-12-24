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
import {auth} from '../firebase';
import {marketFeed} from '../services/marketFeed';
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

  // Market Calendar state
  const [calSearch, setCalSearch] = useState('');
  const [calKind, setCalKind] = useState<string>('Todos');
  const [onlyWatchlist, setOnlyWatchlist] = useState(false);
  const [watchlist, setWatchlist] = useState<string[]>([]);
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

  const effectiveFocusIndicators = macroSnapshot?.focus ?? [];

  const portfolioTickers = useMemo(
    () =>
      assets
        .filter((a) => !a.customProductId && a.assetClass !== 'Previdência / Outros')
        .map((a) => a.ticker),
    [assets],
  );
  const portfolioTickerSet = useMemo(() => new Set(portfolioTickers), [portfolioTickers]);

  const [events,setEvents]=useState<EventItem[]>([]);
  const [calendarStatus,setCalendarStatus]=useState('loading');
  const [newsPartial,setNewsPartial]=useState(false);
  const [attempt,retry]=React.useReducer(n=>n+1,0);
  const [calAttempt,retryCalendar]=React.useReducer(n=>n+1,0);
  const fetchNews=useCallback(()=>retry(),[]);
  const symbols=portfolioTickers.join(',');
  useEffect(()=>{
    const request=new AbortController();
    setNewsItems([]);setNewsLoading(true);setNewsError(null);setNewsPartial(false);
    marketFeed<MarketNewsItem>('news',symbols.split(','),request.signal,apiFetch,()=>auth.currentUser,import.meta.env.VITE_FEED_V2!=='false')
      .then(data=>{if(!request.signal.aborted){setNewsItems(data.items);setNewsPartial(data.partial);}})
      .catch(()=>{if(!request.signal.aborted)setNewsError('Fontes de notícias indisponíveis.');})
      .finally(()=>{if(!request.signal.aborted)setNewsLoading(false);});
    return ()=>request.abort();
  },[symbols,attempt]);
  useEffect(()=>{setEvents([]);setWatchlist([]);setActiveEvent(null);},[symbols]);
  useEffect(()=>{
    if(tab!=='calendario')return;
    const request=new AbortController();
    setCalendarStatus('loading');
    type Row=Pick<EventItem,'id'|'ticker'|'title'|'category'|'source'|'date'> & {
      recordDate?:string;exDate?:string;paymentDate?:string;confirmation?:string
    };
    marketFeed<Row>('calendar',symbols.split(','),request.signal,apiFetch,()=>auth.currentUser,import.meta.env.VITE_FEED_V2!=='false').then(data=>{
      if(request.signal.aborted)return;
      setEvents(data.items.map(e=>({...e,tab:'Agenda',impact:'Informativo',
        summary:e.confirmation==='estimated'?'Estimativa':e.confirmation==='scheduled'?'Agendado':'Confirmação pendente',
        details:[['Direito',e.recordDate],['Data ex',e.exDate],['Pagamento',e.paymentDate]]
          .filter(([,date])=>date).map(([label,date])=>label+' · '+formatDateBr(date!)).join(' • ')})));
      setCalendarStatus(data.partial?'partial':'ready');
    }).catch(()=>{if(!request.signal.aborted)setCalendarStatus('error');});
    return ()=>request.abort();
  },[symbols,tab,calAttempt]);

  const briefingGeneration = React.useRef(0);
  const briefingContext = JSON.stringify([assets.map(a => [a.assetClass, a.balanceBrl]), portfolioTickers.slice(0, 10),
    newsItems.slice(0, 8).map(n => [n.title, n.publisher]), effectiveFocusIndicators]);
  React.useLayoutEffect(() => {
    setBriefing(null);
    setBriefingError(null);
    setBriefingLoading(false);
    return () => { briefingGeneration.current++; };
  }, [briefingContext]);

  const handleGenerateBriefing = async (forceRefresh = false) => {
    const generation = ++briefingGeneration.current;
    setBriefing(null);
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
          focus: effectiveFocusIndicators.map(({indicator,unit,weekly,provenance})=>({indicator,unit,weekly,provenance})),
          forceRefresh,
        }),
      }).finally(() => window.clearTimeout(timeoutId));
      const json = (await res.json()) as { briefing?: AiMarketBriefing; error?: string };
      if (!res.ok || !json.briefing) {
        throw new Error(json.error || 'Não foi possível gerar o resumo de mercado.');
      }
      if (generation === briefingGeneration.current) setBriefing(json.briefing);
    } catch (err) {
      if (generation !== briefingGeneration.current) return;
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
      if (generation === briefingGeneration.current) setBriefingLoading(false);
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
    return events.filter((ev) => {
      if (calKind !== 'Todos' && ev.category !== calKind) return false;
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
  }, [events, calKind, calSearch, onlyWatchlist, watchlist]);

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
            { id: 'calendario', label: 'Calendário', count: events.length },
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
          {newsPartial&&<p>Cobertura parcial · manchetes disponíveis nas fontes consultadas.</p>}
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
                        {item.publishedAt?formatRelativeNewsTime(item.publishedAt):'Publicação não informada'}
                      </span>
                    </div>

                    {item.link?<a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-sm font-semibold text-[var(--cnt-text-primary)] hover:text-[var(--cnt-accent)] leading-snug transition-colors"
                    >
                      {item.title}
                    </a>:<strong>{item.title}</strong>}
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
                    {item.link?<a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center gap-1 ml-auto"
                    >
                      <span>Ler matéria</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>:null}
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

          {!macroLoading && !effectiveFocusIndicators.length && <p>Sem medianas publicadas disponíveis.</p>}
          {effectiveFocusIndicators.map(row=><CntSectionCard key={row.id} title={row.indicator}
            subtitle={row.provenance?.state==='retained'?'Última leitura preservada':'Medianas semanais por ano de referência'}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {!Object.keys(row.weekly??{}).length && Object.entries(row)
              .filter(([key,value])=>/^y\d{4}$/.test(key) && typeof value==='number')
              .map(([key,value])=><span key={key}>{key.slice(1)} · {Number(value).toLocaleString('pt-BR')} {row.unit} · sem histórico semanal</span>)}
            {Object.entries(row.weekly??{}).map(([year,points])=>{
              const last=points.at(-1);
              if(!last)return null;
              return <details key={year} className="rounded-xl border p-3">
                <summary className="cursor-pointer">{year} · {last.median.toLocaleString('pt-BR')} {row.unit} · {last.date}</summary>
                <ol>{points.slice().reverse().map(p=><li key={p.date} className="flex justify-between py-1">
                  <time>{p.date}</time><span>{p.median.toLocaleString('pt-BR')} {row.unit}</span>
                </li>)}</ol>
              </details>
            })}
            </div>
          </CntSectionCard>)}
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
                    onChange={(e) => setCalKind(e.target.value as string)}
                    className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                  >
                    <option value="Todos">Todos os tipos</option>
                    {[...new Set(events.map(e=>e.category))].map(c=><option key={c}>{c}</option>)}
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
            {calendarStatus==='partial'&&<p className="p-3">Cobertura parcial. Algumas fontes ou datas estão indisponíveis.</p>}
            {calendarStatus==='error'?<button className="p-4" onClick={retryCalendar}>Fontes indisponíveis · Tentar novamente</button>
              :calendarStatus==='loading'?<p className="p-4">Carregando calendário…</p>:filteredEvents.length === 0 ? (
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
                        <span className="tnum">{(ev.date?formatDateBr(ev.date):'Data a confirmar')}</span>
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
            ? `${activeEvent.category} · ${(activeEvent.date?formatDateBr(activeEvent.date):'Data a confirmar')} · ${activeEvent.source}`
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
              <span>Data programada: {(activeEvent.date?formatDateBr(activeEvent.date):'Data a confirmar')}</span>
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
