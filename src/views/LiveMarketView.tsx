import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch } from '../services/apiClient';
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  AlertCircle,
  ExternalLink,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { MARKET_UNIVERSE_MAP } from '../data/marketUniverse';
import {
  computeBollinger,
  computeEma,
  computeMacd,
  computeRsi,
  computeSma,
  formatCompactVolume,
  formatMarketPrice,
} from '../utils/technicalIndicators';
import { useBodyScrollLock } from '../utils/scrollLock';
import type {
  Asset,
  CandleBar,
  CandleResponsePayload,
  ChartDrawing,
  DensityMode,
  LiveQuoteEntry,
  MarketSearchItem,
  ThemeMode,
  TransactionType,
  ViewportMode,
} from '../types';

interface IndexTileSpec {
  symbol: string;
  label: string;
  shortLabel: string;
  sublabel: string;
  currency: 'BRL' | 'USD';
}

const GLOBAL_INDICES: IndexTileSpec[] = [
  { symbol: '^BVSP', label: 'IBOVESPA', shortLabel: 'IBOV', sublabel: 'B3 Brasil', currency: 'BRL' },
  { symbol: '^GSPC', label: 'S&P 500', shortLabel: 'S&P 500', sublabel: 'EUA', currency: 'USD' },
  { symbol: 'USDBRL=X', label: 'Dólar', shortLabel: 'Dólar', sublabel: 'USD / BRL', currency: 'BRL' },
  { symbol: 'IFIX', label: 'IFIX', shortLabel: 'IFIX', sublabel: 'FIIs B3', currency: 'BRL' },
  { symbol: 'BTC-USD', label: 'Bitcoin', shortLabel: 'BTC', sublabel: 'BTC / USD', currency: 'USD' },
];

interface TimeframeSpec {
  id: string;
  label: string;
  range: string;
  interval: string;
  detail: string;
}

const TIMEFRAMES: TimeframeSpec[] = [
  { id: '1D', label: '1D', range: '1d', interval: '5m', detail: '5 min' },
  { id: '5D', label: '5D', range: '5d', interval: '15m', detail: '15 min' },
  { id: '1M', label: '1M', range: '1mo', interval: '1h', detail: '1 hora' },
  { id: '3M', label: '3M', range: '3mo', interval: '1d', detail: 'Diário' },
  { id: '6M', label: '6M', range: '6mo', interval: '1d', detail: 'Diário' },
  { id: '1A', label: '1A', range: '1y', interval: '1d', detail: 'Diário' },
  { id: '5A', label: '5A', range: '5y', interval: '1wk', detail: 'Semanal' },
];

const INTERVAL_SECONDS_MAP: Record<string, number> = {
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '1d': 86400,
  '1wk': 604800,
};

function formatCandleRemainingSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}

/** Isolated 1-second candle-close countdown overlay (zero parent/chart re-renders) */
function CandleCountdownOverlay({
  interval,
  detail,
  visible,
}: {
  interval: string;
  detail: string;
  visible: boolean;
}) {
  const intervalSec = INTERVAL_SECONDS_MAP[interval] || 300;
  const [remaining, setRemaining] = useState<number>(() => {
    const nowSec = Math.floor(Date.now() / 1000);
    return intervalSec - (nowSec % intervalSec);
  });

  useEffect(() => {
    if (!visible) return;
    const tick = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      setRemaining(intervalSec - (nowSec % intervalSec));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [intervalSec, visible]);

  if (!visible) return null;

  return (
    <div
      aria-label={`Tempo restante da vela ${detail}`}
      className="pointer-events-none absolute top-2.5 right-[70px] z-[6] inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--cnt-primary)]/30 bg-[var(--cnt-card)]/90 px-2.5 py-1 text-[11px] font-semibold tnum text-[var(--cnt-accent)] backdrop-blur-sm"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-[var(--cnt-primary)]" aria-hidden="true" />
      <span>
        Vela {detail} · {formatCandleRemainingSec(remaining)}
      </span>
    </div>
  );
}

type ChartStyleMode = 'candlestick' | 'line' | 'area';
type DrawToolMode = 'cursor' | 'horizontal' | 'trendline';
type MobileSheetKind = 'indicators' | 'tools' | 'portfolio' | null;

interface IndicatorFlags {
  volume: boolean;
  ema9: boolean;
  ema21: boolean;
  sma50: boolean;
  sma200: boolean;
  bollinger: boolean;
  rsi: boolean;
  macd: boolean;
}

const INDICATOR_ITEMS: Array<{ key: keyof IndicatorFlags; label: string; dot: string }> = [
  { key: 'volume', label: 'Volume', dot: '#22C55E' },
  { key: 'ema9', label: 'EMA 9', dot: '#38BDF8' },
  { key: 'ema21', label: 'EMA 21', dot: '#F59E0B' },
  { key: 'sma50', label: 'SMA 50', dot: '#A78BFA' },
  { key: 'sma200', label: 'SMA 200', dot: '#EC4899' },
  { key: 'bollinger', label: 'Bollinger (20,2)', dot: '#6366F1' },
  { key: 'rsi', label: 'RSI (14)', dot: '#A78BFA' },
  { key: 'macd', label: 'MACD (12,26,9)', dot: '#38BDF8' },
];

const DRAWINGS_STORAGE_KEY = 'cnt_v2_market_drawings';

function loadSavedDrawings(): Record<string, ChartDrawing[]> {
  try {
    const raw = window.localStorage.getItem(DRAWINGS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ChartDrawing[]>) : {};
  } catch {
    return {};
  }
}

function formatBarTimestamp(unixSec: number, isIntraday: boolean): string {
  const d = new Date(unixSec * 1000);
  if (isIntraday) {
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function LiveMarketView({
  assets,
  initialSymbol,
  viewportMode,
  theme,
  density,
  onOpenSecurity,
  onOpenComposer,
}: {
  assets: Asset[];
  initialSymbol?: string | null;
  viewportMode: ViewportMode;
  theme: ThemeMode;
  density: DensityMode;
  onOpenSecurity: (ticker: string) => void;
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType }) => void;
}) {
  const isMobile = viewportMode === 'mobile';
  const [activeSymbol, setActiveSymbol] = useState<string>(initialSymbol || 'PETR4');
  const [timeframeId, setTimeframeId] = useState<string>('6M');
  const [chartStyle, setChartStyle] = useState<ChartStyleMode>('candlestick');
  const [indicators, setIndicators] = useState<IndicatorFlags>({
    volume: true,
    ema9: true,
    ema21: true,
    sma50: false,
    sma200: false,
    bollinger: false,
    rsi: true,
    macd: false,
  });

  // Live Auto-Refresh Controls (15s / 30s with Pause)
  const [refreshSeconds, setRefreshSeconds] = useState<15 | 30>(15);
  const [autoRefreshPaused, setAutoRefreshPaused] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(15);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [mobileSheet, setMobileSheet] = useState<MobileSheetKind>(null);

  // Market Data State
  const [indexQuotes, setIndexQuotes] = useState<Record<string, LiveQuoteEntry>>({});
  const [candleData, setCandleData] = useState<CandleResponsePayload | null>(null);
  const [loadingCandles, setLoadingCandles] = useState<boolean>(true);
  const [refreshingSilently, setRefreshingSilently] = useState<boolean>(false);
  const [candleError, setCandleError] = useState<string | null>(null);

  // Free Yahoo Finance Ticker Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MarketSearchItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  // Hover OHLCV Readout
  const [hoveredBar, setHoveredBar] = useState<CandleBar | null>(null);

  // Interactive Drawing Tools (Horizontal Support/Resistance & 2-Point Trendline)
  const [drawTool, setDrawTool] = useState<DrawToolMode>('cursor');
  const [pendingTrendStart, setPendingTrendStart] = useState<{
    time: number;
    price: number;
  } | null>(null);
  const [drawingsBySymbol, setDrawingsBySymbol] =
    useState<Record<string, ChartDrawing[]>>(loadSavedDrawings);

  const chartHostRef = useRef<HTMLDivElement>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const drawToolRef = useRef<DrawToolMode>(drawTool);
  const pendingTrendRef = useRef<{ time: number; price: number } | null>(pendingTrendStart);

  const displayTicker = useMemo(
    () => activeSymbol.replace(/\.SA$/i, ''),
    [activeSymbol],
  );
  const displayTickerRef = useRef<string>(displayTicker);

  drawToolRef.current = drawTool;
  pendingTrendRef.current = pendingTrendStart;
  displayTickerRef.current = displayTicker;

  const activeTimeframe = useMemo(
    () => TIMEFRAMES.find((t) => t.id === timeframeId) || TIMEFRAMES[4],
    [timeframeId],
  );

  const activeIndicatorsCount = useMemo(
    () => Object.values(indicators).filter(Boolean).length,
    [indicators],
  );

  const exchangeAssets = useMemo(
    () =>
      assets.filter(
        (a) =>
          !a.customProductId &&
          a.assetClass !== 'Previdência / Outros' &&
          !a.ticker.startsWith('TD-') &&
          !a.ticker.startsWith('CDB-'),
      ),
    [assets],
  );

  // Sync external initialSymbol (e.g. clicking "Gráfico ao Vivo" from Meus Ativos)
  useEffect(() => {
    if (initialSymbol) {
      setActiveSymbol(initialSymbol.trim().toUpperCase());
    }
  }, [initialSymbol]);

  // Persist drawings locally
  useEffect(() => {
    try {
      window.localStorage.setItem(DRAWINGS_STORAGE_KEY, JSON.stringify(drawingsBySymbol));
    } catch {
      // ignore quota errors
    }
  }, [drawingsBySymbol]);

  // Reference-counted body scroll lock for fullscreen & bottom sheets (never traps page scroll)
  useBodyScrollLock(isFullscreen || Boolean(mobileSheet));

  // Esc key exits fullscreen or closes sheet or cancels pending drawing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mobileSheet) {
          setMobileSheet(null);
        } else if (pendingTrendRef.current) {
          setPendingTrendStart(null);
          setDrawTool('cursor');
        } else if (isFullscreen) {
          setIsFullscreen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, mobileSheet]);

  // Close search dropdown on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Fetch Global Indices quotes
  const fetchIndices = useCallback(async () => {
    try {
      const symbols = GLOBAL_INDICES.map((i) => i.symbol).join(',');
      const res = await apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + `/api/market/quotes?tickers=${encodeURIComponent(symbols)}`);
      if (!res.ok) return;
      const json = (await res.json()) as { quotes?: Record<string, LiveQuoteEntry> };
      if (json.quotes) {
        setIndexQuotes((prev) => ({ ...prev, ...json.quotes }));
      }
    } catch {
      // keep previous quotes gracefully
    }
  }, []);

  // Fetch OHLCV candles for active symbol + timeframe (with AbortController to block stale overwrites)
  const fetchMarketCandles = useCallback(
    async (silent = false) => {
      if (!silent) {
        fetchAbortRef.current?.abort();
        const controller = new AbortController();
        fetchAbortRef.current = controller;
        setLoadingCandles(true);
        setCandleError(null);
        setCandleData(null);

        try {
          const url = 'https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + `/api/market/candles?symbol=${encodeURIComponent(
            activeSymbol,
          )}&range=${encodeURIComponent(activeTimeframe.range)}&interval=${encodeURIComponent(
            activeTimeframe.interval,
          )}`;
          const res = await apiFetch(url, { signal: controller.signal });
          const json = (await res.json()) as CandleResponsePayload & { error?: string };
          if (controller.signal.aborted) return;
          if (!res.ok || !json.bars || json.bars.length === 0) {
            throw new Error(json.error || `Sem dados de velas para ${displayTicker}.`);
          }
          setCandleData(json);
          setCandleError(null);
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setCandleData(null);
          setCandleError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os dados do Yahoo Finance.',
          );
        } finally {
          if (!controller.signal.aborted) {
            setLoadingCandles(false);
          }
        }
        return;
      }

      // Silent auto-refresh (keep existing candles visible if transient error happens)
      setRefreshingSilently(true);
      try {
        const url = 'https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + `/api/market/candles?symbol=${encodeURIComponent(
          activeSymbol,
        )}&range=${encodeURIComponent(activeTimeframe.range)}&interval=${encodeURIComponent(
          activeTimeframe.interval,
        )}`;
        const res = await apiFetch(url);
        const json = (await res.json()) as CandleResponsePayload & { error?: string };
        if (res.ok && json.bars && json.bars.length > 0) {
          setCandleData(json);
          setCandleError(null);
        }
      } catch {
        // Silent refresh failure leaves current chart intact
      } finally {
        setRefreshingSilently(false);
      }
    },
    [activeSymbol, activeTimeframe.interval, activeTimeframe.range, displayTicker],
  );

  // Initial & symbol/timeframe change load
  useEffect(() => {
    setHoveredBar(null);
    setPendingTrendStart(null);
    void fetchMarketCandles(false);
    return () => {
      fetchAbortRef.current?.abort();
    };
  }, [fetchMarketCandles]);

  // Initial indices fetch
  useEffect(() => {
    void fetchIndices();
  }, [fetchIndices]);

  // Auto-refresh timer (15s / 30s) with pause + tab visibility check
  useEffect(() => {
    setCountdown(refreshSeconds);
  }, [refreshSeconds, activeSymbol, timeframeId]);

  useEffect(() => {
    if (autoRefreshPaused) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setCountdown((prev) => {
        if (prev <= 1) {
          void fetchMarketCandles(true);
          void fetchIndices();
          return refreshSeconds;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [autoRefreshPaused, fetchIndices, fetchMarketCandles, refreshSeconds]);

  // Live Yahoo Finance Symbol Search (debounced 240ms)
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 1) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    const t = window.setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/market/search?q=${encodeURIComponent(q)}`);
        if (!res.ok) throw new Error('search failed');
        const json = (await res.json()) as { items?: MarketSearchItem[] };
        if (!cancelled) {
          setSearchResults(json.items || []);
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [searchQuery]);

  const bars = candleData?.bars || [];
  const symbolDrawings = drawingsBySymbol[displayTicker] || [];

  // Precompute technical indicators deterministically on client
  const computedIndicators = useMemo(() => {
    return {
      ema9: indicators.ema9 ? computeEma(bars, 9) : [],
      ema21: indicators.ema21 ? computeEma(bars, 21) : [],
      sma50: indicators.sma50 ? computeSma(bars, 50) : [],
      sma200: indicators.sma200 ? computeSma(bars, 200) : [],
      bollinger: indicators.bollinger
        ? computeBollinger(bars, 20, 2)
        : { upper: [], middle: [], lower: [] },
      rsi: indicators.rsi ? computeRsi(bars, 14) : [],
      macd: indicators.macd
        ? computeMacd(bars, 12, 26, 9)
        : { macd: [], signal: [], histogram: [] },
    };
  }, [bars, indicators]);

  // Mount & Render TradingView Lightweight Charts v5 Multi-Pane Canvas
  useEffect(() => {
    const host = chartHostRef.current;
    if (!host || bars.length === 0) return;

    const isDark = theme === 'dark';
    const bg = isDark ? '#12151C' : '#FFFFFF';
    const textCol = isDark ? '#9BA3B4' : '#475569';
    const gridCol = isDark ? 'rgba(255, 255, 255, 0.055)' : 'rgba(15, 23, 42, 0.06)';
    const borderCol = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.12)';
    const sepCol = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.12)';

    const extraPanes = (indicators.rsi ? 1 : 0) + (indicators.macd ? 1 : 0);
    const computeChartHeight = () => {
      if (isFullscreen) {
        return Math.max(300, host.clientHeight || window.innerHeight - (isMobile ? 165 : 210));
      }
      if (isMobile) {
        return extraPanes === 2 ? 390 : extraPanes === 1 ? 330 : 280;
      }
      return extraPanes === 2 ? 580 : extraPanes === 1 ? 490 : 410;
    };

    const initialHeight = computeChartHeight();

    const chart: IChartApi = createChart(host, {
      width: host.clientWidth || (isMobile ? 340 : 720),
      height: initialHeight,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: textCol,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: isMobile ? 10 : 11,
        panes: {
          separatorColor: sepCol,
          separatorHoverColor: '#8B5CF6',
        },
      },
      grid: {
        vertLines: { color: gridCol },
        horzLines: { color: gridCol },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isDark ? 'rgba(167, 139, 250, 0.45)' : 'rgba(109, 40, 217, 0.4)',
          width: 1,
          style: LineStyle.Dashed,
        },
        horzLine: {
          color: isDark ? 'rgba(167, 139, 250, 0.45)' : 'rgba(109, 40, 217, 0.4)',
          width: 1,
          style: LineStyle.Dashed,
        },
      },
      rightPriceScale: {
        borderColor: borderCol,
        scaleMargins: {
          top: 0.08,
          bottom: indicators.volume ? 0.24 : 0.08,
        },
      },
      timeScale: {
        borderColor: borderCol,
        timeVisible: Boolean(candleData?.isIntraday),
        secondsVisible: false,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: isFullscreen,
      },
    });

    // 1. Primary Price Series (Pane 0)
    let mainSeries: ISeriesApi<SeriesType>;
    if (chartStyle === 'candlestick') {
      const s = chart.addSeries(
        CandlestickSeries,
        {
          upColor: '#22C55E',
          downColor: '#EF4444',
          borderUpColor: '#22C55E',
          borderDownColor: '#EF4444',
          wickUpColor: '#22C55E',
          wickDownColor: '#EF4444',
        },
        0,
      );
      s.setData(
        bars.map((b) => ({
          time: b.time as UTCTimestamp,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        })),
      );
      mainSeries = s;
    } else if (chartStyle === 'line') {
      const s = chart.addSeries(
        LineSeries,
        {
          color: '#8B5CF6',
          lineWidth: 2,
        },
        0,
      );
      s.setData(bars.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })));
      mainSeries = s;
    } else {
      const s = chart.addSeries(
        AreaSeries,
        {
          lineColor: '#8B5CF6',
          topColor: 'rgba(139, 92, 246, 0.32)',
          bottomColor: 'rgba(139, 92, 246, 0.02)',
          lineWidth: 2,
        },
        0,
      );
      s.setData(bars.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })));
      mainSeries = s;
    }

    // 2. Volume Overlay on bottom of Pane 0
    if (indicators.volume) {
      const volSeries = chart.addSeries(
        HistogramSeries,
        {
          priceFormat: { type: 'volume' },
          priceScaleId: 'vol',
        },
        0,
      );
      chart.priceScale('vol').applyOptions({
        scaleMargins: { top: 0.8, bottom: 0 },
      });
      volSeries.setData(
        bars.map((b) => ({
          time: b.time as UTCTimestamp,
          value: b.volume,
          color:
            b.close >= b.open ? 'rgba(34, 197, 94, 0.34)' : 'rgba(239, 68, 68, 0.34)',
        })),
      );
    }

    // 3. Price Overlays (EMA 9, EMA 21, SMA 50, SMA 200, Bollinger)
    const addOverlayLine = (
      pts: Array<{ time: number; value: number }>,
      color: string,
      lineStyle: LineStyle = LineStyle.Solid,
      lineWidth: 1 | 2 = 1,
    ) => {
      if (pts.length === 0) return;
      const line = chart.addSeries(
        LineSeries,
        {
          color,
          lineWidth,
          lineStyle,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        },
        0,
      );
      line.setData(pts.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    };

    if (indicators.ema9) addOverlayLine(computedIndicators.ema9, '#38BDF8', LineStyle.Solid, 1);
    if (indicators.ema21) addOverlayLine(computedIndicators.ema21, '#F59E0B', LineStyle.Solid, 1);
    if (indicators.sma50) addOverlayLine(computedIndicators.sma50, '#A78BFA', LineStyle.Solid, 2);
    if (indicators.sma200) addOverlayLine(computedIndicators.sma200, '#EC4899', LineStyle.Solid, 2);
    if (indicators.bollinger) {
      addOverlayLine(computedIndicators.bollinger.upper, 'rgba(99, 102, 241, 0.65)', LineStyle.Dashed, 1);
      addOverlayLine(computedIndicators.bollinger.middle, 'rgba(99, 102, 241, 0.45)', LineStyle.Dotted, 1);
      addOverlayLine(computedIndicators.bollinger.lower, 'rgba(99, 102, 241, 0.65)', LineStyle.Dashed, 1);
    }

    // 4. User Drawings (Horizontal Support/Resistance + Trendlines)
    for (const d of symbolDrawings) {
      if (d.kind === 'horizontal') {
        mainSeries.createPriceLine({
          price: d.price,
          color: d.color,
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: d.label,
        });
      } else if (d.kind === 'trendline' && d.p1.time !== d.p2.time) {
        const pts = d.p1.time < d.p2.time ? [d.p1, d.p2] : [d.p2, d.p1];
        const trend = chart.addSeries(
          LineSeries,
          {
            color: d.color,
            lineWidth: 2,
            priceLineVisible: false,
            lastValueVisible: false,
          },
          0,
        );
        trend.setData(pts.map((p) => ({ time: p.time as UTCTimestamp, value: p.price })));
      }
    }

    // 5. Sub-Panes: RSI (14) & MACD (12, 26, 9)
    let nextPane = 1;
    if (indicators.rsi && computedIndicators.rsi.length > 0) {
      const rsiPaneIdx = nextPane++;
      const rsiSeries = chart.addSeries(
        LineSeries,
        {
          color: '#A78BFA',
          lineWidth: 2,
          priceLineVisible: false,
        },
        rsiPaneIdx,
      );
      rsiSeries.setData(
        computedIndicators.rsi.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })),
      );
      rsiSeries.createPriceLine({
        price: 70,
        color: 'rgba(239, 68, 68, 0.45)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: '70',
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: 'rgba(34, 197, 94, 0.45)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: '30',
      });
    }

    if (indicators.macd && computedIndicators.macd.macd.length > 0) {
      const macdPaneIdx = nextPane++;
      const histSeries = chart.addSeries(
        HistogramSeries,
        {
          priceLineVisible: false,
          lastValueVisible: false,
        },
        macdPaneIdx,
      );
      histSeries.setData(
        computedIndicators.macd.histogram.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
          color: p.color,
        })),
      );

      const macdLine = chart.addSeries(
        LineSeries,
        {
          color: '#38BDF8',
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
        },
        macdPaneIdx,
      );
      macdLine.setData(
        computedIndicators.macd.macd.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
        })),
      );

      const sigLine = chart.addSeries(
        LineSeries,
        {
          color: '#F59E0B',
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
        },
        macdPaneIdx,
      );
      sigLine.setData(
        computedIndicators.macd.signal.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
        })),
      );
    }

    const applyPaneBalance = (totalH: number) => {
      const panes = chart.panes();
      if (panes.length === 2) {
        panes[0].setHeight(Math.round(totalH * 0.72));
        panes[1].setHeight(Math.round(totalH * 0.28));
      } else if (panes.length >= 3) {
        panes[0].setHeight(Math.round(totalH * 0.56));
        panes[1].setHeight(Math.round(totalH * 0.22));
        panes[2].setHeight(Math.round(totalH * 0.22));
      }
    };

    applyPaneBalance(initialHeight);
    chart.timeScale().fitContent();

    // Crosshair OHLCV readout subscription
    const barByTime = new Map(bars.map((b) => [b.time, b]));
    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== 'number') {
        setHoveredBar(null);
        return;
      }
      const match = barByTime.get(param.time);
      setHoveredBar(match || null);
    });

    // Click handler for interactive horizontal support & 2-point trendline drawing
    chart.subscribeClick((param) => {
      const tool = drawToolRef.current;
      if (tool === 'cursor' || !param.point) return;

      const rawPrice = mainSeries.coordinateToPrice(param.point.y);
      if (rawPrice === null || !Number.isFinite(rawPrice)) return;
      const price = Number(rawPrice.toFixed(2));
      const sym = displayTickerRef.current;

      if (tool === 'horizontal') {
        const nextDrawing: ChartDrawing = {
          id: `hl-${Date.now()}`,
          kind: 'horizontal',
          price,
          label: `S/R ${price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
          color: '#F59E0B',
        };
        setDrawingsBySymbol((prev) => ({
          ...prev,
          [sym]: [...(prev[sym] || []), nextDrawing],
        }));
        setDrawTool('cursor');
        return;
      }

      if (tool === 'trendline') {
        const clickTime =
          typeof param.time === 'number'
            ? param.time
            : bars[bars.length - 1]?.time;
        if (!clickTime) return;

        if (!pendingTrendRef.current) {
          setPendingTrendStart({ time: clickTime, price });
        } else {
          const p1 = pendingTrendRef.current;
          if (p1.time === clickTime) return;
          const nextDrawing: ChartDrawing = {
            id: `tl-${Date.now()}`,
            kind: 'trendline',
            p1,
            p2: { time: clickTime, price },
            color: '#38BDF8',
          };
          setDrawingsBySymbol((prev) => ({
            ...prev,
            [sym]: [...(prev[sym] || []), nextDrawing],
          }));
          setPendingTrendStart(null);
          setDrawTool('cursor');
        }
      }
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextW = Math.floor(entry.contentRect.width);
        const nextH = isFullscreen ? Math.floor(entry.contentRect.height) : initialHeight;
        if (nextW > 100) {
          if (isFullscreen && nextH > 220) {
            chart.applyOptions({ width: nextW, height: nextH });
            applyPaneBalance(nextH);
          } else {
            chart.applyOptions({ width: nextW });
          }
        }
      }
    });
    ro.observe(host);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [
    bars,
    candleData?.isIntraday,
    chartStyle,
    computedIndicators,
    indicators.bollinger,
    indicators.ema9,
    indicators.ema21,
    indicators.macd,
    indicators.rsi,
    indicators.sma50,
    indicators.sma200,
    indicators.volume,
    isFullscreen,
    isMobile,
    symbolDrawings,
    theme,
  ]);

  const displayBar = hoveredBar || (bars.length > 0 ? bars[bars.length - 1] : null);
  const barChangePct =
    displayBar && displayBar.open > 0
      ? ((displayBar.close - displayBar.open) / displayBar.open) * 100
      : null;

  const latestRsi =
    computedIndicators.rsi.length > 0
      ? computedIndicators.rsi[computedIndicators.rsi.length - 1].value
      : null;

  const isInLocalCatalog = Boolean(MARKET_UNIVERSE_MAP[displayTicker]);

  // Preserve exact Yahoo Finance symbol (e.g. B3SA3.SA) so backend resolves immediately without ambiguity
  const handleSelectSymbol = (rawSymbol: string) => {
    const clean = rawSymbol.trim().toUpperCase();
    if (!clean) return;
    setActiveSymbol(clean);
    setSearchQuery('');
    setSearchOpen(false);
    setMobileSheet(null);
  };

  const handleRemoveDrawing = (id: string) => {
    setDrawingsBySymbol((prev) => ({
      ...prev,
      [displayTicker]: (prev[displayTicker] || []).filter((d) => d.id !== id),
    }));
  };

  const handleClearDrawings = () => {
    setDrawingsBySymbol((prev) => ({
      ...prev,
      [displayTicker]: [],
    }));
    setPendingTrendStart(null);
  };

  const toggleIndicator = (key: keyof IndicatorFlags) => {
    setIndicators((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const chartCanvasBlock = (
    <div
      className={`relative rounded-[14px] overflow-hidden border border-[var(--cnt-border-subtle)] bg-[var(--cnt-bg)] ${
        isFullscreen ? 'flex-1 min-h-0' : isMobile ? 'min-h-[280px]' : 'min-h-[410px]'
      }`}
    >
      {loadingCandles && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[var(--cnt-card)]/90 backdrop-blur-[2px] px-4 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--cnt-accent)]" />
          <span className="text-xs text-[var(--cnt-text-secondary)]">
            Carregando velas de <strong className="text-[var(--cnt-text-primary)]">{displayTicker}</strong> ({activeTimeframe.detail})...
          </span>
        </div>
      )}

      {candleError && !loadingCandles && bars.length === 0 ? (
        <div
          className={`${
            isFullscreen ? 'h-full' : isMobile ? 'h-[280px]' : 'h-[410px]'
          } flex flex-col items-center justify-center text-center px-6 gap-3`}
        >
          <AlertCircle className="w-6 h-6 text-[var(--cnt-warning)]" />
          <p className="text-sm text-[var(--cnt-text-primary)] font-medium max-w-sm">
            {candleError}
          </p>
          <button
            type="button"
            onClick={() => void fetchMarketCandles(false)}
            className="min-h-[40px] px-4 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      ) : (
        <>
          <CandleCountdownOverlay
            interval={activeTimeframe.interval}
            detail={activeTimeframe.detail}
            visible={chartStyle === 'candlestick' && bars.length > 0 && !loadingCandles}
          />
          <div ref={chartHostRef} className={`w-full ${isFullscreen ? 'h-full' : ''}`} />
        </>
      )}
    </div>
  );

  // Mobile Bottom Sheets (Indicadores / Desenho & Estilo / Carteira)
  const mobileBottomSheetPortal =
    mobileSheet && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-[2px] flex items-end"
            onClick={() => setMobileSheet(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[82dvh] overflow-y-auto rounded-t-[24px] bg-[var(--cnt-card)] border-t border-[var(--cnt-border-strong)] px-4 pt-2.5 pb-5 pb-safe space-y-4 shadow-2xl"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--cnt-border-strong)] mx-auto" />

              {mobileSheet === 'indicators' && (
                <>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        Indicadores técnicos
                      </h3>
                      <p className="text-[11px] text-[var(--cnt-text-secondary)]">
                        Ative overlays e osciladores no gráfico de {displayTicker}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileSheet(null)}
                      aria-label="Fechar"
                      className="w-9 h-9 rounded-[10px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] flex items-center justify-center text-[var(--cnt-text-secondary)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {INDICATOR_ITEMS.map((ind) => {
                      const on = indicators[ind.key];
                      return (
                        <button
                          key={ind.key}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleIndicator(ind.key)}
                          className={`min-h-[46px] px-3 rounded-[12px] border text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            on
                              ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-text-primary)] font-semibold'
                              : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-secondary)]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: ind.dot, opacity: on ? 1 : 0.35 }}
                            />
                            <span className="truncate">{ind.label}</span>
                          </span>
                          <span className="text-[10px] uppercase tracking-wide shrink-0">
                            {on ? 'On' : 'Off'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-[var(--cnt-border-subtle)] flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--cnt-text-secondary)]">
                      Atualização automática
                    </span>
                    <div className="flex items-center gap-1.5">
                      {([15, 30] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => {
                            setRefreshSeconds(sec);
                            setAutoRefreshPaused(false);
                          }}
                          className={`min-h-[36px] px-3 rounded-[9px] border text-xs font-semibold tnum cursor-pointer ${
                            refreshSeconds === sec && !autoRefreshPaused
                              ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)]'
                              : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-secondary)]'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setAutoRefreshPaused((v) => !v)}
                        className={`min-h-[36px] px-3 rounded-[9px] border text-xs font-semibold cursor-pointer ${
                          autoRefreshPaused
                            ? 'border-[var(--cnt-warning)] bg-[var(--cnt-warning)]/14 text-[var(--cnt-warning)]'
                            : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-secondary)]'
                        }`}
                      >
                        {autoRefreshPaused ? 'Retomar' : 'Pausar'}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {mobileSheet === 'tools' && (
                <>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        Estilo e linhas no gráfico
                      </h3>
                      <p className="text-[11px] text-[var(--cnt-text-secondary)]">
                        Escolha o tipo de série ou desenhe suportes e tendências
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileSheet(null)}
                      aria-label="Fechar"
                      className="w-9 h-9 rounded-[10px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] flex items-center justify-center text-[var(--cnt-text-secondary)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-[var(--cnt-text-secondary)]">
                      Tipo de gráfico
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'candlestick', label: 'Velas' },
                          { id: 'line', label: 'Linha' },
                          { id: 'area', label: 'Área' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setChartStyle(st.id)}
                          className={`min-h-[42px] rounded-[10px] border text-xs font-semibold cursor-pointer ${
                            chartStyle === st.id
                              ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)]'
                              : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-secondary)]'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-[var(--cnt-text-secondary)]">
                      Ferramenta de desenho
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {(
                        [
                          {
                            id: 'cursor',
                            label: 'Cursor (navegar e ler velas)',
                            icon: MousePointer2,
                          },
                          {
                            id: 'horizontal',
                            label: 'Linha de Suporte / Resistência (1 toque)',
                            icon: Minus,
                          },
                          {
                            id: 'trendline',
                            label: 'Linha de Tendência (2 toques)',
                            icon: TrendingUp,
                          },
                        ] as const
                      ).map((tool) => {
                        const Icon = tool.icon;
                        const active = drawTool === tool.id;
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => {
                              setPendingTrendStart(null);
                              setDrawTool(tool.id);
                              setMobileSheet(null);
                            }}
                            className={`min-h-[46px] px-3.5 rounded-[12px] border text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer ${
                              active
                                ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)] font-semibold'
                                : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-primary)]'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{tool.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {symbolDrawings.length > 0 && (
                    <div className="pt-2 border-t border-[var(--cnt-border-subtle)] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[var(--cnt-text-secondary)]">
                          Desenhos em {displayTicker} ({symbolDrawings.length})
                        </span>
                        <button
                          type="button"
                          onClick={handleClearDrawings}
                          className="text-xs font-semibold text-[var(--cnt-negative)] cursor-pointer"
                        >
                          Limpar todos
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {symbolDrawings.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => handleRemoveDrawing(d.id)}
                            className="min-h-[34px] pl-3 pr-2 rounded-[9px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-xs text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer tnum"
                          >
                            <span>
                              {d.kind === 'horizontal'
                                ? d.label
                                : `Tend. ${d.p1.price.toFixed(2)} → ${d.p2.price.toFixed(2)}`}
                            </span>
                            <X className="w-3.5 h-3.5 text-[var(--cnt-text-secondary)]" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {mobileSheet === 'portfolio' && (
                <>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        Ativos da sua carteira
                      </h3>
                      <p className="text-[11px] text-[var(--cnt-text-secondary)]">
                        Toque em qualquer ativo para trocar o gráfico ao vivo
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileSheet(null)}
                      aria-label="Fechar"
                      className="w-9 h-9 rounded-[10px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] flex items-center justify-center text-[var(--cnt-text-secondary)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {isInLocalCatalog && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMobileSheet(null);
                          setIsFullscreen(false);
                          onOpenSecurity(displayTicker);
                        }}
                        className="min-h-[44px] px-3 rounded-[12px] border border-[var(--cnt-border-strong)] bg-[var(--cnt-surface)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
                        Raio-X {displayTicker}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileSheet(null);
                          setIsFullscreen(false);
                          onOpenComposer({ ticker: displayTicker, type: 'Compra' });
                        }}
                        className="min-h-[44px] px-3 rounded-[12px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Lançar {displayTicker}
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    {exchangeAssets.map((a) => {
                      const active = displayTicker === a.ticker;
                      return (
                        <button
                          key={a.ticker}
                          type="button"
                          onClick={() => handleSelectSymbol(a.ticker)}
                          className={`min-h-[50px] px-3 py-2 rounded-[12px] border text-left flex flex-col justify-center cursor-pointer ${
                            active
                              ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14'
                              : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)]'
                          }`}
                        >
                          <span className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                            {a.ticker}
                          </span>
                          <span className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                            {a.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  // Fullscreen Immersive Portal (100% Solid Background, never transparent or clipped)
  if (isFullscreen && typeof document !== 'undefined') {
    return (
      <>
        {createPortal(
          <div className="fixed inset-0 z-[70] bg-[var(--cnt-bg)] text-[var(--cnt-text-primary)] flex flex-col p-3 sm:p-5 gap-2.5 overflow-hidden">
            {/* Compact Solid Top Bar */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="text-base sm:text-lg font-semibold tracking-tight text-[var(--cnt-text-primary)] shrink-0">
                  {displayTicker}
                </span>
                {candleData && (
                  <>
                    <span className="text-sm sm:text-base font-semibold tnum text-[var(--cnt-text-primary)] shrink-0">
                      {candleData.regularMarketPrice==null?'N/D':formatMarketPrice(candleData.regularMarketPrice, candleData.currency, activeSymbol)}
                    </span>
                    {candleData.changePct != null && (
                      <span
                        className={`text-xs font-semibold tnum shrink-0 ${
                          candleData.changePct >= 0
                            ? 'text-[var(--cnt-positive)]'
                            : 'text-[var(--cnt-negative)]'
                        }`}
                      >
                        {candleData.changePct > 0 ? '+' : ''}
                        {candleData.changePct.toFixed(2)}%
                      </span>
                    )}
                    <span className="hidden md:inline text-xs text-[var(--cnt-text-secondary)] truncate">
                      · {candleData.name}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAutoRefreshPaused((v) => !v)}
                  className={`min-h-[36px] px-2.5 rounded-[9px] border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer tnum ${
                    autoRefreshPaused
                      ? 'border-[var(--cnt-warning)]/60 bg-[var(--cnt-warning)]/12 text-[var(--cnt-warning)]'
                      : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {autoRefreshPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{autoRefreshPaused ? 'Pausado' : `${countdown}s`}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMobileSheet('indicators')}
                  className="min-h-[36px] px-2.5 rounded-[9px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
                  <span className="hidden sm:inline">Indicadores</span>
                  <span className="tnum text-[var(--cnt-accent)]">({activeIndicatorsCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMobileSheet('tools')}
                  className="min-h-[36px] px-2.5 rounded-[9px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
                  <span className="hidden sm:inline">Desenho</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  aria-label="Sair da tela cheia"
                  className="min-h-[36px] px-3 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Sair</span>
                </button>
              </div>
            </div>

            {/* Single-Row Timeframes + OHLC Readout */}
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="inline-flex p-0.5 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] overflow-x-auto no-scrollbar">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => setTimeframeId(tf.id)}
                    className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold tnum cursor-pointer shrink-0 ${
                      timeframeId === tf.id
                        ? 'bg-[var(--cnt-primary)] text-white'
                        : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              {displayBar && candleData && (
                <div className="flex items-center gap-3 text-[11px] tnum text-[var(--cnt-text-secondary)] overflow-x-auto no-scrollbar">
                  <span className="font-semibold text-[var(--cnt-text-primary)] shrink-0">
                    {formatBarTimestamp(displayBar.time, candleData.isIntraday)}
                  </span>
                  <span className="shrink-0">
                    A <strong className="text-[var(--cnt-text-primary)]">{displayBar.open.toFixed(2)}</strong>
                  </span>
                  <span className="shrink-0">
                    Máx <strong className="text-[var(--cnt-positive)]">{displayBar.high.toFixed(2)}</strong>
                  </span>
                  <span className="shrink-0">
                    Mín <strong className="text-[var(--cnt-negative)]">{displayBar.low.toFixed(2)}</strong>
                  </span>
                  <span className="shrink-0">
                    F <strong className="text-[var(--cnt-text-primary)]">{displayBar.close.toFixed(2)}</strong>
                  </span>
                  <span className="hidden sm:inline shrink-0">
                    Vol <strong className="text-[var(--cnt-text-primary)]">{formatCompactVolume(displayBar.volume)}</strong>
                  </span>
                </div>
              )}
            </div>

            {drawTool !== 'cursor' && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-[var(--cnt-primary)]/14 border border-[var(--cnt-primary)]/40 text-xs text-[var(--cnt-accent)] shrink-0">
                <span>
                  {drawTool === 'horizontal'
                    ? 'Toque no nível de preço no gráfico para fixar suporte/resistência.'
                    : pendingTrendStart
                      ? 'Toque no ponto final da linha de tendência.'
                      : 'Toque no ponto inicial da linha de tendência.'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDrawTool('cursor');
                    setPendingTrendStart(null);
                  }}
                  className="font-semibold underline cursor-pointer shrink-0"
                >
                  Cancelar
                </button>
              </div>
            )}

            {/* Maximized Solid Chart Canvas */}
            {chartCanvasBlock}
          </div>,
          document.body,
        )}
        {mobileBottomSheetPortal}
      </>
    );
  }

  // Reusable Search Input Block
  const searchInputBlock = (
    <div ref={searchWrapRef} className={`relative ${isMobile ? 'w-full' : 'flex-1 max-w-[460px]'}`}>
      <Search
        className="w-4 h-4 text-[var(--cnt-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        strokeWidth={1.75}
      />
      <input
        type="text"
        value={searchQuery}
        onFocus={() => setSearchOpen(true)}
        onChange={(e) => {
          setSearchQuery(e.target.value);
          setSearchOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && searchQuery.trim()) {
            e.preventDefault();
            if (searchResults[0]) {
              handleSelectSymbol(searchResults[0].symbol);
            } else {
              handleSelectSymbol(searchQuery);
            }
          }
        }}
        placeholder={
          isMobile
            ? 'Buscar ticker B3 ou EUA (ex: B3SA3, NVDA)...'
            : 'Buscar qualquer ativo B3 ou EUA no Yahoo Finance (ex: B3SA3, NVDA, MXRF11)...'
        }
        className="w-full min-h-[44px] pl-10 pr-10 rounded-[12px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] focus:border-[var(--cnt-primary)] text-xs sm:text-sm text-[var(--cnt-text-primary)] placeholder:text-[var(--cnt-text-secondary)] outline-none"
      />
      {searchLoading ? (
        <Loader2 className="w-4 h-4 animate-spin text-[var(--cnt-accent)] absolute right-3 top-1/2 -translate-y-1/2" />
      ) : searchQuery.length > 0 ? (
        <button
          type="button"
          onClick={() => {
            setSearchQuery('');
            setSearchResults([]);
            setSearchOpen(false);
          }}
          aria-label="Limpar busca"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      ) : null}

      {searchOpen && searchQuery.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-[14px] bg-[var(--cnt-card)] border border-[var(--cnt-border-strong)] shadow-2xl overflow-hidden max-h-[290px] overflow-y-auto divide-y divide-[var(--cnt-border-subtle)]">
          {searchResults.length > 0 ? (
            searchResults.map((item) => (
              <button
                key={item.symbol}
                type="button"
                onClick={() => handleSelectSymbol(item.symbol)}
                className="w-full min-h-[48px] px-3.5 py-2.5 text-left hover:bg-[var(--cnt-elevated)] flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                    {item.displayTicker}
                  </div>
                  <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                    {item.name}
                  </div>
                </div>
                <span className="text-[11px] text-[var(--cnt-text-secondary)] shrink-0">
                  {item.exchange}
                </span>
              </button>
            ))
          ) : !searchLoading ? (
            <button
              type="button"
              onClick={() => handleSelectSymbol(searchQuery)}
              className="w-full min-h-[48px] px-3.5 py-3 text-left hover:bg-[var(--cnt-elevated)] text-xs text-[var(--cnt-text-primary)] cursor-pointer"
            >
              Abrir gráfico de <strong>{searchQuery.trim().toUpperCase()}</strong> diretamente
            </button>
          ) : null}
        </div>
      )}
    </div>
  );

  // NATIVE MOBILE LAYOUT — Chart Immediately Visible Above the Fold + Bottom Sheets
  if (isMobile) {
    return (
      <div className="space-y-3">
        {/* 1. Compact Free Yahoo Finance Search */}
        {searchInputBlock}

        {/* 2. Compact 1-Line Scrollable Global Indices Tape */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {GLOBAL_INDICES.map((idx) => {
            const quote = indexQuotes[idx.symbol];
            const isSelected = activeSymbol === idx.symbol;
            const up = (quote?.changePct ?? 0) >= 0;
            return (
              <button
                key={idx.symbol}
                type="button"
                onClick={() => handleSelectSymbol(idx.symbol)}
                className={`min-h-[38px] px-3 rounded-[10px] border inline-flex items-center gap-2 shrink-0 cursor-pointer transition-colors tnum ${
                  isSelected
                    ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-text-primary)]'
                    : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] text-[var(--cnt-text-primary)]'
                }`}
              >
                <span className="text-xs font-semibold">{idx.shortLabel}</span>
                {quote?.changePct !== null && quote?.changePct !== undefined ? (
                  <span
                    className={`text-[11px] font-semibold ${
                      up ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                    }`}
                  >
                    {up ? '+' : ''}
                    {quote.changePct.toFixed(2)}%
                  </span>
                ) : (
                  <span className="text-[11px] text-[var(--cnt-text-secondary)]">...</span>
                )}
              </button>
            );
          })}
        </div>

        {/* 3. Above-the-Fold Candlestick Chart Card */}
        <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-3 space-y-2.5">
          {/* Compact 1-Row Ticker Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <h2 className="text-base font-semibold tracking-tight text-[var(--cnt-text-primary)] shrink-0">
                  {displayTicker}
                </h2>
                {candleData && (
                  <span className="text-base font-semibold tnum text-[var(--cnt-text-primary)] shrink-0">
                    {candleData.regularMarketPrice==null?'N/D':formatMarketPrice(candleData.regularMarketPrice, candleData.currency, activeSymbol)}
                  </span>
                )}
                {candleData && candleData.changePct != null && (
                  <span
                    className={`text-xs font-semibold tnum shrink-0 ${
                      candleData.changePct >= 0
                        ? 'text-[var(--cnt-positive)]'
                        : 'text-[var(--cnt-negative)]'
                    }`}
                  >
                    {candleData.changePct > 0 ? '+' : ''}
                    {candleData.changePct.toFixed(2)}%
                  </span>
                )}
              </div>
              {candleData && (
                <p className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                  {candleData.name} · {candleData.exchange}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setAutoRefreshPaused((v) => !v)}
                aria-label={autoRefreshPaused ? 'Retomar atualização ao vivo' : 'Pausar atualização ao vivo'}
                className={`min-h-[36px] px-2.5 rounded-[9px] border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer tnum ${
                  autoRefreshPaused
                    ? 'border-[var(--cnt-warning)]/60 bg-[var(--cnt-warning)]/12 text-[var(--cnt-warning)]'
                    : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-primary)]'
                }`}
              >
                {autoRefreshPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                <span>{autoRefreshPaused ? 'Pausa' : `${countdown}s`}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsFullscreen(true)}
                aria-label="Abrir gráfico em tela cheia"
                className="min-h-[36px] min-w-[36px] rounded-[9px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] flex items-center justify-center text-[var(--cnt-text-primary)] cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Drawing Helper Banner */}
          {drawTool !== 'cursor' && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] bg-[var(--cnt-primary)]/14 border border-[var(--cnt-primary)]/40 text-[11px] text-[var(--cnt-accent)]">
              <span>
                {drawTool === 'horizontal'
                  ? 'Toque no gráfico para fixar suporte/resistência.'
                  : pendingTrendStart
                    ? 'Toque no ponto final da linha de tendência.'
                    : 'Toque no ponto inicial da tendência.'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setDrawTool('cursor');
                  setPendingTrendStart(null);
                }}
                className="font-semibold underline cursor-pointer shrink-0"
              >
                Cancelar
              </button>
            </div>
          )}

          {/* Compact Single-Line OHLC Readout */}
          {displayBar && candleData && (
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar text-[11px] tnum text-[var(--cnt-text-secondary)] bg-[var(--cnt-surface)] rounded-[9px] px-2.5 py-1.5">
              <span className="font-semibold text-[var(--cnt-text-primary)] shrink-0">
                {formatBarTimestamp(displayBar.time, candleData.isIntraday)}
              </span>
              <span className="shrink-0">
                A <strong className="text-[var(--cnt-text-primary)]">{displayBar.open.toFixed(2)}</strong>
              </span>
              <span className="shrink-0">
                Máx <strong className="text-[var(--cnt-positive)]">{displayBar.high.toFixed(2)}</strong>
              </span>
              <span className="shrink-0">
                Mín <strong className="text-[var(--cnt-negative)]">{displayBar.low.toFixed(2)}</strong>
              </span>
              <span className="shrink-0">
                F <strong className="text-[var(--cnt-text-primary)]">{displayBar.close.toFixed(2)}</strong>
              </span>
              {indicators.rsi && latestRsi !== null && (
                <span className="shrink-0">
                  RSI <strong className="text-[var(--cnt-text-primary)]">{latestRsi.toFixed(0)}</strong>
                </span>
              )}
            </div>
          )}

          {/* Chart Canvas */}
          {chartCanvasBlock}

          {/* 1-Line Timeframes Bar */}
          <div className="grid grid-cols-7 gap-1 p-1 rounded-[10px] bg-[var(--cnt-surface)] border border-[var(--cnt-border-subtle)]">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTimeframeId(tf.id)}
                className={`min-h-[34px] rounded-[7px] text-xs font-semibold tnum cursor-pointer transition-colors ${
                  timeframeId === tf.id
                    ? 'bg-[var(--cnt-primary)] text-white'
                    : 'text-[var(--cnt-text-secondary)]'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* 3 Native Bottom Sheet Triggers */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setMobileSheet('indicators')}
              className="min-h-[42px] px-2 rounded-[10px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--cnt-accent)] shrink-0" />
              <span className="truncate">Indic. ({activeIndicatorsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileSheet('tools')}
              className={`min-h-[42px] px-2 rounded-[10px] border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                drawTool !== 'cursor' || symbolDrawings.length > 0
                  ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/12 text-[var(--cnt-accent)] font-semibold'
                  : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-primary)]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Desenho{symbolDrawings.length > 0 ? ` (${symbolDrawings.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileSheet('portfolio')}
              className="min-h-[42px] px-2 rounded-[10px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-[var(--cnt-accent)] shrink-0" />
              <span className="truncate">Carteira</span>
            </button>
          </div>
        </div>

        {mobileBottomSheetPortal}
      </div>
    );
  }

  // DESKTOP / TABLET WORKSPACE LAYOUT
  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-5'}>
      {/* 1. GLOBAL INDICES TAPE (IBOV, S&P 500, Dólar, IFIX, Bitcoin) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {GLOBAL_INDICES.map((idx) => {
          const quote = indexQuotes[idx.symbol];
          const isSelected = activeSymbol === idx.symbol;
          const up = (quote?.changePct ?? 0) >= 0;
          return (
            <button
              key={idx.symbol}
              type="button"
              onClick={() => handleSelectSymbol(idx.symbol)}
              className={`text-left rounded-[14px] border p-3.5 transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/10'
                  : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] hover:border-[var(--cnt-border-strong)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-[var(--cnt-text-primary)] truncate">
                  {idx.label}
                </span>
                <span className="text-[10px] text-[var(--cnt-text-secondary)] shrink-0">
                  {idx.sublabel}
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 tnum">
                <span className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                  {quote
                    ? formatMarketPrice(quote.price, quote.currency, idx.symbol)
                    : 'Carregando...'}
                </span>
                {quote?.changePct !== null && quote?.changePct !== undefined && (
                  <span
                    className={`text-[11px] font-semibold ${
                      up ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                    }`}
                  >
                    {up ? '+' : ''}
                    {quote.changePct.toFixed(2)}%
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* 2. FREE YAHOO FINANCE SEARCH + PORTFOLIO QUICK SWITCHER */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        {searchInputBlock}

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 flex-1">
          <span className="text-[11px] text-[var(--cnt-text-secondary)] whitespace-nowrap shrink-0">
            Carteira:
          </span>
          {exchangeAssets.map((a) => {
            const active = displayTicker === a.ticker;
            return (
              <button
                key={a.ticker}
                type="button"
                onClick={() => handleSelectSymbol(a.ticker)}
                className={`min-h-[34px] px-2.5 rounded-[8px] border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)]'
                    : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                }`}
              >
                {a.ticker}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. MULTI-PANE CANDLESTICK CHART WORKSPACE */}
      <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4 sm:p-5 space-y-4">
        {/* Active Asset Top Bar + Auto-Refresh Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-[var(--cnt-text-primary)]">
              {displayTicker}
            </h2>
            {candleData && (
              <>
                <span className="text-xs text-[var(--cnt-text-secondary)] truncate max-w-[260px]">
                  {candleData.name} · {candleData.exchange}
                </span>
                <span className="text-lg font-semibold tnum text-[var(--cnt-text-primary)]">
                  {candleData.regularMarketPrice==null?'N/D':formatMarketPrice(candleData.regularMarketPrice, candleData.currency, activeSymbol)}
                </span>
                {candleData.changePct != null && (
                  <span
                    className={`text-xs font-semibold tnum ${
                      candleData.changePct >= 0
                        ? 'text-[var(--cnt-positive)]'
                        : 'text-[var(--cnt-negative)]'
                    }`}
                  >
                    {candleData.changePct > 0 ? '+' : ''}
                    {candleData.changePct.toFixed(2)}%
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <div className="inline-flex p-0.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)]">
              {([15, 30] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setRefreshSeconds(sec);
                    setAutoRefreshPaused(false);
                  }}
                  className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold tnum cursor-pointer ${
                    refreshSeconds === sec && !autoRefreshPaused
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAutoRefreshPaused((v) => !v)}
              className={`min-h-[36px] px-3 rounded-[9px] border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                autoRefreshPaused
                  ? 'border-[var(--cnt-warning)]/50 bg-[var(--cnt-warning)]/12 text-[var(--cnt-warning)]'
                  : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/60 text-[var(--cnt-text-primary)] hover:border-[var(--cnt-border-strong)]'
              }`}
            >
              {autoRefreshPaused ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Retomar</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span className="tnum">Ao vivo ({countdown}s)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setCountdown(refreshSeconds);
                void fetchMarketCandles(true);
                void fetchIndices();
              }}
              disabled={refreshingSilently || loadingCandles}
              aria-label="Atualizar velas agora"
              className="min-h-[36px] min-w-[36px] rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingSilently ? 'animate-spin' : ''}`} />
            </button>

            {isInLocalCatalog && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenSecurity(displayTicker)}
                  className="min-h-[36px] px-2.5 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-primary)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
                  <span>Raio-X</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenComposer({ ticker: displayTicker, type: 'Compra' })}
                  className="min-h-[36px] px-2.5 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Lançar</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              aria-label="Expandir gráfico em tela cheia"
              className="min-h-[36px] px-2.5 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Tela cheia</span>
            </button>
          </div>
        </div>

        {/* Controls Row: Timeframe + Style + Drawing Tools */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[var(--cnt-border-subtle)]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 rounded-[9px] bg-[var(--cnt-elevated)]">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeframeId(tf.id)}
                  title={`Período ${tf.label} (${tf.detail})`}
                  className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold tnum cursor-pointer ${
                    timeframeId === tf.id
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            <div className="inline-flex p-0.5 rounded-[9px] bg-[var(--cnt-elevated)]">
              {(
                [
                  { id: 'candlestick', label: 'Velas' },
                  { id: 'line', label: 'Linha' },
                  { id: 'area', label: 'Área' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setChartStyle(st.id)}
                  className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold cursor-pointer ${
                    chartStyle === st.id
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'cursor', label: 'Cursor', icon: MousePointer2 },
                { id: 'horizontal', label: 'Suporte / Resist.', icon: Minus },
                { id: 'trendline', label: 'Tendência', icon: TrendingUp },
              ] as const
            ).map((tool) => {
              const Icon = tool.icon;
              const active = drawTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    setPendingTrendStart(null);
                    setDrawTool(tool.id);
                  }}
                  className={`min-h-[32px] px-2.5 rounded-[8px] border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)] font-semibold'
                      : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tool.label}</span>
                </button>
              );
            })}

            {symbolDrawings.length > 0 && (
              <button
                type="button"
                onClick={handleClearDrawings}
                title="Limpar desenhos deste ativo"
                className="min-h-[32px] px-2.5 rounded-[8px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-negative)]/60 text-xs text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-negative)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="tnum">({symbolDrawings.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Technical Indicators Toggle Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--cnt-text-secondary)] mr-1">Indicadores:</span>
            {INDICATOR_ITEMS.map((ind) => {
              const on = indicators[ind.key];
              return (
                <button
                  key={ind.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleIndicator(ind.key)}
                  className={`min-h-[30px] px-2.5 rounded-[8px] border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    on
                      ? 'border-[var(--cnt-border-strong)] bg-[var(--cnt-elevated)] text-[var(--cnt-text-primary)] font-semibold'
                      : 'border-transparent text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)]/50'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: ind.dot, opacity: on ? 1 : 0.3 }}
                  />
                  <span>{ind.label}</span>
                </button>
              );
            })}
          </div>

          {drawTool !== 'cursor' && (
            <span className="text-[11px] font-medium text-[var(--cnt-accent)]">
              {drawTool === 'horizontal'
                ? 'Clique no nível de preço desejado no gráfico para fixar suporte/resistência.'
                : pendingTrendStart
                  ? 'Agora clique no ponto final da linha de tendência (Esc cancela).'
                  : 'Clique no ponto inicial da linha de tendência no gráfico.'}
            </span>
          )}
        </div>

        {/* Live OHLCV Crosshair Readout Bar */}
        {displayBar && candleData && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] tnum text-[var(--cnt-text-secondary)] bg-[var(--cnt-elevated)]/40 rounded-[10px] px-3 py-2">
            <span className="font-semibold text-[var(--cnt-text-primary)]">
              {formatBarTimestamp(displayBar.time, candleData.isIntraday)}
            </span>
            <span>
              A: <strong className="text-[var(--cnt-text-primary)]">{displayBar.open.toFixed(2)}</strong>
            </span>
            <span>
              Máx: <strong className="text-[var(--cnt-positive)]">{displayBar.high.toFixed(2)}</strong>
            </span>
            <span>
              Mín: <strong className="text-[var(--cnt-negative)]">{displayBar.low.toFixed(2)}</strong>
            </span>
            <span>
              F: <strong className="text-[var(--cnt-text-primary)]">{displayBar.close.toFixed(2)}</strong>
            </span>
            {barChangePct !== null && (
              <span
                className={`font-semibold ${
                  barChangePct >= 0 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                }`}
              >
                ({barChangePct >= 0 ? '+' : ''}
                {barChangePct.toFixed(2)}%)
              </span>
            )}
            <span>
              Vol: <strong className="text-[var(--cnt-text-primary)]">{formatCompactVolume(displayBar.volume)}</strong>
            </span>
            {indicators.rsi && latestRsi !== null && (
              <span>
                RSI(14):{' '}
                <strong
                  className={
                    latestRsi >= 70
                      ? 'text-[var(--cnt-negative)]'
                      : latestRsi <= 30
                        ? 'text-[var(--cnt-positive)]'
                        : 'text-[var(--cnt-text-primary)]'
                  }
                >
                  {latestRsi.toFixed(1)}
                </strong>
              </span>
            )}
          </div>
        )}

        {/* Chart Canvas Area */}
        {chartCanvasBlock}

        {/* Active Drawings Management Row */}
        {symbolDrawings.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
            <span className="text-[11px] text-[var(--cnt-text-secondary)] mr-1">
              Linhas desenhadas em {displayTicker}:
            </span>
            {symbolDrawings.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => handleRemoveDrawing(d.id)}
                title="Clique para remover linha"
                className="min-h-[28px] pl-2.5 pr-2 rounded-[7px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/60 hover:border-[var(--cnt-negative)] text-[11px] text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer tnum"
              >
                <span>
                  {d.kind === 'horizontal'
                    ? d.label
                    : `Tendência ${d.p1.price.toFixed(2)} → ${d.p2.price.toFixed(2)}`}
                </span>
                <X className="w-3 h-3 text-[var(--cnt-text-secondary)]" />
              </button>
            ))}
          </div>
        )}
      </div>

      {mobileBottomSheetPortal}
    </div>
  );
}
