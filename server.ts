import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  createCorsMiddleware,
  createInvestorAuthMiddleware,
  registerAuthAndScalarRoutes,
} from './serverAuth';
import {
  getDadosDeMercadoCorporateEvents,
  getLoadedDumpsCount,
  isDadosDeMercadoConfigured,
  registerDadosDeMercadoRoutes,
} from './serverDadosDeMercado';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Strict symbol allowlist pattern (blocks URL injection, path traversal, and arbitrary hosts)
const SYMBOL_REGEX = /^[\^A-Z0-9.=_-]{1,16}$/;
const FREE_BRAPI_TICKERS = new Set(['PETR4', 'VALE3', 'ITUB4', 'MGLU3']);
const NON_EXCHANGE_PREFIXES = ['TD-', 'CDB-', 'LCI-', 'LCA-', 'LFT', 'NTN', 'LTN', 'VGBL', 'PGBL', 'PREV', 'CRI-', 'CRA-'];
const CRYPTO_BASE_TICKERS = new Set([
  'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'AVAX', 'LINK', 'LTC', 'DOT', 'MATIC', 'POL', 'TRX', 'UNI',
]);
const KNOWN_B3_ETFS = new Set([
  'BOVA11', 'IVVB11', 'SMAL11', 'HASH11', 'DIVO11', 'IMAB11', 'NASD11', 'SPXI11', 'GOLD11',
  'B5P211', 'XFIX11', 'FIXA11', 'LFTS11', 'QBTC11', 'QETH11', 'WRLD11', 'NDIV11', 'IRFM11',
  'TECK11', 'MATB11', 'FIND11', 'BRAX11', 'PIBB11', 'SMALL11', 'GOVE11', 'ECOO11', 'EURP11',
  'XINA11', 'ACWI11', 'SVAL11', 'BOVV11', 'BOVB11', 'BBSD11', 'DEFI11', 'WEB311',
]);

function getBrapiToken(): string | null {
  const token = (process.env.BRAPI_TOKEN || '').trim();
  if (!token || token === 'MY_BRAPI_TOKEN') return null;
  return token;
}

const ALLOWED_RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'ytd']);
const ALLOWED_EVENT_RANGES = new Set(['1y', '2y', '5y', '10y', 'max']);
const ALLOWED_INTERVALS = new Set(['1m', '2m', '5m', '15m', '30m', '60m', '1h', '1d', '1wk', '1mo']);
const INTRADAY_INTERVALS = new Set(['1m', '2m', '5m', '15m', '30m', '60m', '1h']);

const YAHOO_HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'] as const;

type ServerAssetClass =
  | 'Ações BR'
  | 'FIIs'
  | 'ETFs'
  | 'BDRs'
  | 'Stocks EUA'
  | 'Cripto'
  | 'Tesouro'
  | 'Renda Fixa'
  | 'Previdência / Outros';

interface LiveQuoteEntry {
  ticker: string;
  price: number;
  changePct: number | null;
  currency: 'BRL' | 'USD';
  source: 'yahoo' | 'brapi';
  updatedAt: string;
}

interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface CandleResponsePayload {
  symbol: string;
  resolvedSymbol: string;
  name: string;
  exchange: string;
  currency: string;
  regularMarketPrice: number | null;
  previousClose: number | null;
  changePct: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  range: string;
  interval: string;
  isIntraday: boolean;
  bars: CandleBar[];
  fetchedAt: string;
}

interface SearchResultItem {
  symbol: string;
  displayTicker: string;
  name: string;
  exchange: string;
  quoteType: string;
  assetClass?: ServerAssetClass;
  currency?: 'BRL' | 'USD';
  sector?: string;
  price?: number | null;
  changePct?: number | null;
  volume?: number | null;
  marketCap?: number | null;
}

interface ServerCorporateEvent {
  id: string;
  ticker: string;
  kind: 'dividend' | 'jcp' | 'split' | 'bonus';
  exDate: string; // YYYY-MM-DD
  paymentDate: string | null;
  amountPerShare: number | null;
  numerator: number | null;
  denominator: number | null;
  splitRatio: string | null;
  currency: 'BRL' | 'USD';
  source: 'yahoo' | 'brapi' | 'dadosdemercado';
  label: string;
}

interface DynamicAssetProfilePayload {
  ticker: string;
  name: string;
  assetClass: ServerAssetClass;
  sector: string;
  exchange: string;
  currency: 'BRL' | 'USD';
  price: number;
  changePct: number | null;
  sparkline: number[];
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  dy12m: number | null;
  annualDps5y: number[];
  fundamentals: {
    pl: number | null;
    pvp: number | null;
    lpa: number | null;
    vpa: number | null;
    valorMercadoBi: number | null;
    liquidezMediaM: number | null;
    roePct: number | null;
    dividendYieldPct: number | null;
  };
  events: ServerCorporateEvent[];
  source: 'yahoo' | 'brapi' | 'hybrid';
  brapiEnhanced: boolean;
  fetchedAt: string;
}

const quoteCache = new Map<string, { entry: LiveQuoteEntry; expiresAt: number }>();
const candleCache = new Map<string, { data: CandleResponsePayload; expiresAt: number }>();
const searchCache = new Map<string, { items: SearchResultItem[]; expiresAt: number }>();
const catalogCache = new Map<string, { items: SearchResultItem[]; totalCount: number; sectors: string[]; expiresAt: number }>();
const eventsCache = new Map<string, { events: ServerCorporateEvent[]; expiresAt: number }>();
const profileCache = new Map<string, { profile: DynamicAssetProfilePayload; expiresAt: number }>();

const QUOTE_CACHE_TTL_MS = 12 * 1000;
const INTRADAY_CANDLE_TTL_MS = 12 * 1000;
const DAILY_CANDLE_TTL_MS = 60 * 1000;
const SEARCH_CACHE_TTL_MS = 60 * 1000;
const CATALOG_CACHE_TTL_MS = 15 * 60 * 1000;
const EVENTS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const PROFILE_CACHE_TTL_MS = 10 * 60 * 1000;

function isSafeSymbol(symbol: string): boolean {
  return SYMBOL_REGEX.test(symbol) && !symbol.includes('..');
}

function isBrazilianExchangeTicker(ticker: string): boolean {
  return /^[A-Z][A-Z0-9]{3}(3|4|5|6|7|8|11|12|13|31|32|33|34|35|39)$/.test(ticker);
}

function classifyMarketTicker(
  ticker: string,
  meta?: { brapiType?: string | null; brapiSubType?: string | null; quoteType?: string | null; exchange?: string | null },
): { assetClass: ServerAssetClass; currency: 'BRL' | 'USD' } {
  const upper = ticker.trim().toUpperCase().replace(/\.SA$/i, '');
  const baseCrypto = upper.replace(/-(USD|BRL)$/i, '');
  if (
    meta?.quoteType === 'CRYPTOCURRENCY' ||
    upper.endsWith('-USD') ||
    upper.endsWith('-BRL') ||
    CRYPTO_BASE_TICKERS.has(baseCrypto)
  ) {
    return { assetClass: 'Cripto', currency: upper.endsWith('-BRL') ? 'BRL' : 'USD' };
  }
  if (meta?.brapiType === 'bdr' || /^[A-Z]{4}(32|33|34|35|39)$/.test(upper)) {
    return { assetClass: 'BDRs', currency: 'BRL' };
  }
  if (KNOWN_B3_ETFS.has(upper) || meta?.brapiSubType === 'etf') {
    return { assetClass: 'ETFs', currency: 'BRL' };
  }
  if (
    meta?.brapiType === 'fund' ||
    meta?.brapiSubType === 'fii' ||
    (/^[A-Z]{4}11$/.test(upper) && !KNOWN_B3_ETFS.has(upper))
  ) {
    return { assetClass: 'FIIs', currency: 'BRL' };
  }
  if (isBrazilianExchangeTicker(upper) || meta?.exchange === 'B3' || meta?.exchange === 'SAO') {
    return { assetClass: 'Ações BR', currency: 'BRL' };
  }
  if (meta?.quoteType === 'ETF') {
    return { assetClass: 'ETFs', currency: 'USD' };
  }
  return { assetClass: 'Stocks EUA', currency: 'USD' };
}

function toYahooCandidates(inputSymbol: string): string[] {
  const upper = inputSymbol.trim().toUpperCase();
  if (upper === 'IFIX' || upper === '^IFIX' || upper === 'IFIX.SA') {
    return ['XFIX11.SA', 'IFIX.SA'];
  }
  if (CRYPTO_BASE_TICKERS.has(upper)) {
    return [`${upper}-USD`, upper];
  }
  if (upper.includes('.') || upper.startsWith('^') || upper.includes('=') || upper.includes('-')) {
    return [upper];
  }
  if (isBrazilianExchangeTicker(upper)) {
    return [`${upper}.SA`, upper];
  }
  return [upper, `${upper}.SA`];
}

async function fetchWithTimeout(url: string, timeoutMs = 4200): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CompreiNoTopo/2.1)',
        Accept: 'application/json',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYahooChartJson(
  yahooSymbol: string,
  range: string,
  interval: string,
): Promise<Record<string, unknown> | null> {
  const encoded = encodeURIComponent(yahooSymbol);
  for (const host of YAHOO_HOSTS) {
    try {
      const url = `${host}/v8/finance/chart/${encoded}?interval=${encodeURIComponent(
        interval,
      )}&range=${encodeURIComponent(range)}&includePrePost=false`;
      const res = await fetchWithTimeout(url, 4000);
      if (!res.ok) continue;
      const json = (await res.json()) as Record<string, unknown>;
      const chart = json.chart as { result?: unknown[] } | undefined;
      if (chart?.result && chart.result.length > 0) {
        return json;
      }
    } catch {
      // Try next host
    }
  }
  return null;
}

async function fetchSingleLiveQuote(ticker: string): Promise<LiveQuoteEntry | null> {
  if (!isSafeSymbol(ticker)) return null;
  if (NON_EXCHANGE_PREFIXES.some((p) => ticker.startsWith(p))) return null;

  const cached = quoteCache.get(ticker);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.entry;
  }

  // 1. Try Yahoo Finance Chart API (fixed allowlisted hosts)
  const candidates = toYahooCandidates(ticker);
  for (const yahooSymbol of candidates) {
    const json = await fetchYahooChartJson(yahooSymbol, '5d', '1d');
    if (!json) continue;
    const result = (
      json.chart as {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            currency?: string;
          };
          indicators?: {
            quote?: Array<{ close?: Array<number | null> }>;
          };
        }>;
      }
    )?.result?.[0];

    const meta = result?.meta;
    const price = typeof meta?.regularMarketPrice === 'number' ? meta.regularMarketPrice : null;
    if (price && price > 0) {
      const closes = (result?.indicators?.quote?.[0]?.close || []).filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0,
      );
      const prev =
        (typeof meta?.previousClose === 'number' && meta.previousClose > 0
          ? meta.previousClose
          : null) ??
        (closes.length >= 2 ? closes[closes.length - 2] : null) ??
        (typeof meta?.chartPreviousClose === 'number' && meta.chartPreviousClose > 0
          ? meta.chartPreviousClose
          : price);
      const changePct = prev > 0 ? Number((((price - prev) / prev) * 100).toFixed(2)) : null;
      const entry: LiveQuoteEntry = {
        ticker,
        price: Number(price.toFixed(2)),
        changePct,
        currency: meta?.currency === 'USD' ? 'USD' : 'BRL',
        source: 'yahoo',
        updatedAt: new Date().toISOString(),
      };
      quoteCache.set(ticker, { entry, expiresAt: Date.now() + QUOTE_CACHE_TTL_MS });
      return entry;
    }
  }

  // 2. Fallback to brapi.dev free public endpoint for unrestricted B3 tickers
  if (FREE_BRAPI_TICKERS.has(ticker)) {
    try {
      const brapiUrl = `https://brapi.dev/api/quote/${encodeURIComponent(ticker)}`;
      const res = await fetchWithTimeout(brapiUrl, 3500);
      if (res.ok) {
        const json = (await res.json()) as {
          results?: Array<{
            regularMarketPrice?: number;
            regularMarketChangePercent?: number;
          }>;
        };
        const first = json.results?.[0];
        if (typeof first?.regularMarketPrice === 'number' && first.regularMarketPrice > 0) {
          const entry: LiveQuoteEntry = {
            ticker,
            price: Number(first.regularMarketPrice.toFixed(2)),
            changePct:
              typeof first.regularMarketChangePercent === 'number'
                ? Number(first.regularMarketChangePercent.toFixed(2))
                : null,
            currency: 'BRL',
            source: 'brapi',
            updatedAt: new Date().toISOString(),
          };
          quoteCache.set(ticker, { entry, expiresAt: Date.now() + QUOTE_CACHE_TTL_MS });
          return entry;
        }
      }
    } catch {
      // Handled gracefully by local fallback on client
    }
  }

  return null;
}

async function fetchCandles(
  symbol: string,
  range: string,
  interval: string,
): Promise<CandleResponsePayload | null> {
  const cacheKey = `${symbol}|${range}|${interval}`;
  const cached = candleCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const candidates = toYahooCandidates(symbol);
  for (const yahooSymbol of candidates) {
    const json = await fetchYahooChartJson(yahooSymbol, range, interval);
    if (!json) continue;

    const result = (
      json.chart as {
        result?: Array<{
          meta?: {
            symbol?: string;
            longName?: string;
            shortName?: string;
            exchangeName?: string;
            currency?: string;
            regularMarketPrice?: number;
            regularMarketDayHigh?: number;
            regularMarketDayLow?: number;
            chartPreviousClose?: number;
            previousClose?: number;
          };
          timestamp?: number[];
          indicators?: {
            quote?: Array<{
              open?: Array<number | null>;
              high?: Array<number | null>;
              low?: Array<number | null>;
              close?: Array<number | null>;
              volume?: Array<number | null>;
            }>;
          };
        }>;
      }
    )?.result?.[0];

    const timestamps = result?.timestamp || [];
    const quote = result?.indicators?.quote?.[0];
    if (!quote || timestamps.length === 0) continue;

    const opens = quote.open || [];
    const highs = quote.high || [];
    const lows = quote.low || [];
    const closes = quote.close || [];
    const volumes = quote.volume || [];

    const dedup = new Map<number, CandleBar>();
    for (let i = 0; i < timestamps.length; i++) {
      const ts = timestamps[i];
      const o = opens[i];
      const h = highs[i];
      const l = lows[i];
      const c = closes[i];
      const v = volumes[i];
      if (
        typeof ts !== 'number' ||
        typeof o !== 'number' ||
        typeof h !== 'number' ||
        typeof l !== 'number' ||
        typeof c !== 'number' ||
        !Number.isFinite(o) ||
        !Number.isFinite(h) ||
        !Number.isFinite(l) ||
        !Number.isFinite(c) ||
        o <= 0 ||
        h <= 0 ||
        l <= 0 ||
        c <= 0
      ) {
        continue;
      }
      dedup.set(ts, {
        time: ts,
        open: Number(o.toFixed(4)),
        high: Number(h.toFixed(4)),
        low: Number(l.toFixed(4)),
        close: Number(c.toFixed(4)),
        volume: typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0,
      });
    }

    const bars = Array.from(dedup.values()).sort((a, b) => a.time - b.time);
    if (bars.length === 0) continue;

    const meta = result?.meta;
    const lastClose = bars[bars.length - 1].close;
    const regularMarketPrice =
      typeof meta?.regularMarketPrice === 'number' && meta.regularMarketPrice > 0
        ? Number(meta.regularMarketPrice.toFixed(4))
        : lastClose;
    const previousClose =
      typeof meta?.previousClose === 'number' && meta.previousClose > 0
        ? meta.previousClose
        : typeof meta?.chartPreviousClose === 'number' && meta.chartPreviousClose > 0
          ? meta.chartPreviousClose
          : bars.length >= 2
            ? bars[0].open
            : lastClose;
    const changePct =
      previousClose > 0
        ? Number((((regularMarketPrice - previousClose) / previousClose) * 100).toFixed(2))
        : null;

    const payload: CandleResponsePayload = {
      symbol,
      resolvedSymbol: meta?.symbol || yahooSymbol,
      name: meta?.longName || meta?.shortName || symbol,
      exchange: meta?.exchangeName || (yahooSymbol.endsWith('.SA') ? 'B3' : 'Mercado'),
      currency: meta?.currency || (yahooSymbol.endsWith('.SA') ? 'BRL' : 'USD'),
      regularMarketPrice,
      previousClose,
      changePct,
      dayHigh: typeof meta?.regularMarketDayHigh === 'number' ? meta.regularMarketDayHigh : null,
      dayLow: typeof meta?.regularMarketDayLow === 'number' ? meta.regularMarketDayLow : null,
      range,
      interval,
      isIntraday: INTRADAY_INTERVALS.has(interval),
      bars,
      fetchedAt: new Date().toISOString(),
    };

    const ttl = INTRADAY_INTERVALS.has(interval) ? INTRADAY_CANDLE_TTL_MS : DAILY_CANDLE_TTL_MS;
    candleCache.set(cacheKey, { data: payload, expiresAt: Date.now() + ttl });
    return payload;
  }

  return null;
}

const GLOBAL_DISCOVERY_PRESETS: SearchResultItem[] = [
  { symbol: 'AAPL', displayTicker: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ', quoteType: 'EQUITY', assetClass: 'Stocks EUA', currency: 'USD', sector: 'Tecnologia' },
  { symbol: 'MSFT', displayTicker: 'MSFT', name: 'Microsoft Corporation', exchange: 'NASDAQ', quoteType: 'EQUITY', assetClass: 'Stocks EUA', currency: 'USD', sector: 'Tecnologia' },
  { symbol: 'NVDA', displayTicker: 'NVDA', name: 'NVIDIA Corporation', exchange: 'NASDAQ', quoteType: 'EQUITY', assetClass: 'Stocks EUA', currency: 'USD', sector: 'Semicondutores' },
  { symbol: 'GOOGL', displayTicker: 'GOOGL', name: 'Alphabet Inc.', exchange: 'NASDAQ', quoteType: 'EQUITY', assetClass: 'Stocks EUA', currency: 'USD', sector: 'Tecnologia' },
  { symbol: 'AMZN', displayTicker: 'AMZN', name: 'Amazon.com Inc.', exchange: 'NASDAQ', quoteType: 'EQUITY', assetClass: 'Stocks EUA', currency: 'USD', sector: 'Consumo & Cloud' },
  { symbol: 'META', displayTicker: 'META', name: 'Meta Platforms Inc.', exchange: 'NASDAQ', quoteType: 'EQUITY', assetClass: 'Stocks EUA', currency: 'USD', sector: 'Tecnologia' },
  { symbol: 'VOO', displayTicker: 'VOO', name: 'Vanguard S&P 500 ETF', exchange: 'NYSE Arca', quoteType: 'ETF', assetClass: 'ETFs', currency: 'USD', sector: 'Índice S&P 500' },
  { symbol: 'SCHD', displayTicker: 'SCHD', name: 'Schwab US Dividend Equity ETF', exchange: 'NYSE Arca', quoteType: 'ETF', assetClass: 'ETFs', currency: 'USD', sector: 'Dividendos EUA' },
  { symbol: 'QQQ', displayTicker: 'QQQ', name: 'Invesco QQQ Trust (Nasdaq-100)', exchange: 'NASDAQ', quoteType: 'ETF', assetClass: 'ETFs', currency: 'USD', sector: 'Índice Nasdaq-100' },
  { symbol: 'O', displayTicker: 'O', name: 'Realty Income Corporation', exchange: 'NYSE', quoteType: 'EQUITY', assetClass: 'Stocks EUA', currency: 'USD', sector: 'REIT Mensal' },
  { symbol: 'KO', displayTicker: 'KO', name: 'The Coca-Cola Company', exchange: 'NYSE', quoteType: 'EQUITY', assetClass: 'Stocks EUA', currency: 'USD', sector: 'Consumo Básico' },
  { symbol: 'BTC-USD', displayTicker: 'BTC', name: 'Bitcoin', exchange: 'Crypto', quoteType: 'CRYPTOCURRENCY', assetClass: 'Cripto', currency: 'USD', sector: 'Criptoativos' },
  { symbol: 'ETH-USD', displayTicker: 'ETH', name: 'Ethereum', exchange: 'Crypto', quoteType: 'CRYPTOCURRENCY', assetClass: 'Cripto', currency: 'USD', sector: 'Criptoativos' },
  { symbol: 'SOL-USD', displayTicker: 'SOL', name: 'Solana', exchange: 'Crypto', quoteType: 'CRYPTOCURRENCY', assetClass: 'Cripto', currency: 'USD', sector: 'Criptoativos' },
  { symbol: 'BNB-USD', displayTicker: 'BNB', name: 'BNB', exchange: 'Crypto', quoteType: 'CRYPTOCURRENCY', assetClass: 'Cripto', currency: 'USD', sector: 'Criptoativos' },
  { symbol: 'XRP-USD', displayTicker: 'XRP', name: 'XRP', exchange: 'Crypto', quoteType: 'CRYPTOCURRENCY', assetClass: 'Cripto', currency: 'USD', sector: 'Criptoativos' },
  { symbol: 'LINK-USD', displayTicker: 'LINK', name: 'Chainlink', exchange: 'Crypto', quoteType: 'CRYPTOCURRENCY', assetClass: 'Cripto', currency: 'USD', sector: 'Criptoativos' },
];

async function fetchBrapiCatalog(params: {
  search?: string;
  type?: 'stock' | 'fund' | 'bdr' | '';
  sector?: string;
  limit?: number;
  page?: number;
}): Promise<{ items: SearchResultItem[]; totalCount: number; sectors: string[] }> {
  const cacheKey = JSON.stringify(params);
  const cached = catalogCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { items: cached.items, totalCount: cached.totalCount, sectors: cached.sectors };
  }

  const url = new URL('https://brapi.dev/api/quote/list');
  const sortBy = params.type === 'stock' && !params.search ? 'market_cap_basic' : 'volume';
  url.searchParams.set('sortBy', sortBy);
  url.searchParams.set('sortOrder', 'desc');
  url.searchParams.set('limit', String(Math.min(Math.max(params.limit || 40, 1), 60)));
  if (params.page && params.page > 1) url.searchParams.set('page', String(params.page));
  if (params.search) url.searchParams.set('search', params.search);
  if (params.type) url.searchParams.set('type', params.type);
  if (params.sector) url.searchParams.set('sector', params.sector);
  const token = getBrapiToken();
  if (token) url.searchParams.set('token', token);

  try {
    const res = await fetchWithTimeout(url.toString(), 4500);
    if (!res.ok) return { items: [], totalCount: 0, sectors: [] };
    const json = (await res.json()) as {
      stocks?: Array<{
        stock?: string;
        name?: string;
        close?: number | null;
        change?: number | null;
        volume?: number | null;
        market_cap?: number | null;
        sector?: string | null;
        type?: string | null;
        subType?: string | null;
      }>;
      totalCount?: number;
      availableSectors?: string[];
    };

    const items: SearchResultItem[] = [];
    for (const s of json.stocks || []) {
      const sym = String(s.stock || '').trim().toUpperCase();
      if (!sym || !isSafeSymbol(sym)) continue;
      // Skip fractional-lot duplicates like PETR4F from catalog/search results
      if (/^[A-Z]{4}\d{1,2}F$/.test(sym)) continue;
      const rawName = String(s.name || sym).trim();
      const closePrice = typeof s.close === 'number' && Number.isFinite(s.close) ? Number(s.close.toFixed(2)) : null;
      // When browsing without search, hide obscure unnamed micro-funds (e.g. FNAM11 / FINOR)
      if (!params.search && rawName.toUpperCase() === sym && (closePrice === null || closePrice < 2)) {
        continue;
      }
      const cls = classifyMarketTicker(sym, {
        brapiType: s.type,
        brapiSubType: s.subType,
        exchange: 'B3',
      });
      items.push({
        symbol: sym,
        displayTicker: sym,
        name: rawName,
        exchange: 'B3',
        quoteType: s.subType === 'etf' ? 'ETF' : s.type === 'fund' ? 'FII' : s.type === 'bdr' ? 'BDR' : 'EQUITY',
        assetClass: cls.assetClass,
        currency: 'BRL',
        sector: s.sector ? String(s.sector) : cls.assetClass,
        price: closePrice,
        changePct: typeof s.change === 'number' && Number.isFinite(s.change) ? Number(s.change.toFixed(2)) : null,
        volume: typeof s.volume === 'number' && Number.isFinite(s.volume) ? s.volume : null,
        marketCap: typeof s.market_cap === 'number' && Number.isFinite(s.market_cap) ? s.market_cap : null,
      });
    }

    const result = {
      items,
      totalCount: Number(json.totalCount || items.length),
      sectors: Array.isArray(json.availableSectors) ? json.availableSectors.map(String) : [],
    };
    if (catalogCache.size > 120) {
      const firstKey = catalogCache.keys().next().value;
      if (firstKey) catalogCache.delete(firstKey);
    }
    catalogCache.set(cacheKey, { ...result, expiresAt: Date.now() + CATALOG_CACHE_TTL_MS });
    return result;
  } catch {
    return { items: [], totalCount: 0, sectors: [] };
  }
}

async function searchYahooSymbols(query: string): Promise<SearchResultItem[]> {
  const key = query.toLowerCase();
  const cached = searchCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  for (const host of YAHOO_HOSTS) {
    try {
      const url = `${host}/v1/finance/search?q=${encodeURIComponent(
        query,
      )}&quotesCount=12&newsCount=0&listsCount=0`;
      const res = await fetchWithTimeout(url, 3800);
      if (!res.ok) continue;
      const json = (await res.json()) as {
        quotes?: Array<{
          symbol?: string;
          shortname?: string;
          longname?: string;
          exchDisp?: string;
          exchange?: string;
          quoteType?: string;
          sector?: string;
        }>;
      };
      const allowedTypes = new Set(['EQUITY', 'ETF', 'INDEX', 'CURRENCY', 'CRYPTOCURRENCY', 'MUTUALFUND']);
      const seenSymbols = new Set<string>();
      const items: SearchResultItem[] = [];
      for (const q of json.quotes || []) {
        if (typeof q.symbol !== 'string') continue;
        const sym = q.symbol.toUpperCase();
        if (!isSafeSymbol(sym) || seenSymbols.has(sym)) continue;
        if (q.quoteType && !allowedTypes.has(q.quoteType)) continue;
        seenSymbols.add(sym);
        const displayTicker = sym.endsWith('.SA')
          ? sym.slice(0, -3)
          : q.quoteType === 'CRYPTOCURRENCY' && sym.endsWith('-USD')
            ? sym.slice(0, -4)
            : sym;
        const exchange = q.exchDisp || q.exchange || (sym.endsWith('.SA') ? 'B3' : 'Global');
        const cls = classifyMarketTicker(sym, { quoteType: q.quoteType, exchange });
        items.push({
          symbol: sym,
          displayTicker,
          name: q.longname || q.shortname || displayTicker,
          exchange,
          quoteType: q.quoteType || 'EQUITY',
          assetClass: cls.assetClass,
          currency: cls.currency,
          sector: q.sector || cls.assetClass,
        });
        if (items.length >= 10) break;
      }
      searchCache.set(key, { items, expiresAt: Date.now() + SEARCH_CACHE_TTL_MS });
      return items;
    } catch {
      // Try next host
    }
  }
  return [];
}

async function fetchUnifiedSearch(query: string, marketFilter = ''): Promise<SearchResultItem[]> {
  const qUpper = query.trim().toUpperCase();
  const wantB3 = !marketFilter || ['todos', 'b3', 'acoes', 'fiis', 'etfs', 'bdrs'].includes(marketFilter);
  const wantGlobal = !marketFilter || ['todos', 'eua', 'etfs', 'cripto'].includes(marketFilter);

  const brapiType: '' | 'stock' | 'fund' | 'bdr' =
    marketFilter === 'acoes' ? 'stock' : marketFilter === 'fiis' ? 'fund' : marketFilter === 'bdrs' ? 'bdr' : '';

  const [brapiRes, yahooRes] = await Promise.all([
    wantB3 ? fetchBrapiCatalog({ search: query, type: brapiType, limit: 12 }) : Promise.resolve({ items: [], totalCount: 0, sectors: [] }),
    wantGlobal ? searchYahooSymbols(query) : Promise.resolve([]),
  ]);

  const merged = new Map<string, SearchResultItem>();

  // Priority 1: Exact B3 catalog matches (real price, sector, B3 classification)
  for (const item of brapiRes.items) {
    merged.set(item.displayTicker, item);
  }
  // Priority 2: Yahoo Global matches (US stocks, ETFs, Crypto, and B3 tickers not in top Brapi page)
  for (const item of yahooRes) {
    if (!merged.has(item.displayTicker)) {
      merged.set(item.displayTicker, item);
    }
  }
  // Priority 3: Curated US/Crypto presets if matching query
  for (const preset of GLOBAL_DISCOVERY_PRESETS) {
    if (
      !merged.has(preset.displayTicker) &&
      (preset.displayTicker.includes(qUpper) || preset.name.toUpperCase().includes(qUpper))
    ) {
      merged.set(preset.displayTicker, preset);
    }
  }

  let list = Array.from(merged.values());
  if (marketFilter === 'fiis') list = list.filter((i) => i.assetClass === 'FIIs');
  else if (marketFilter === 'etfs') list = list.filter((i) => i.assetClass === 'ETFs');
  else if (marketFilter === 'bdrs') list = list.filter((i) => i.assetClass === 'BDRs');
  else if (marketFilter === 'acoes') list = list.filter((i) => i.assetClass === 'Ações BR');
  else if (marketFilter === 'eua') list = list.filter((i) => i.assetClass === 'Stocks EUA' || (i.assetClass === 'ETFs' && i.currency === 'USD'));
  else if (marketFilter === 'cripto') list = list.filter((i) => i.assetClass === 'Cripto');

  // Rank exact ticker match first, then prefix match, then B3/volume
  list.sort((a, b) => {
    const aExact = a.displayTicker === qUpper ? 1 : 0;
    const bExact = b.displayTicker === qUpper ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    const aPref = a.displayTicker.startsWith(qUpper) ? 1 : 0;
    const bPref = b.displayTicker.startsWith(qUpper) ? 1 : 0;
    if (aPref !== bPref) return bPref - aPref;
    return (b.volume || 0) - (a.volume || 0);
  });

  return list.slice(0, 16);
}

function unixToIsoDate(sec: number): string {
  return new Date(sec * 1000).toISOString().slice(0, 10);
}

async function fetchYahooEventsAndMeta(
  ticker: string,
  range = '5y',
): Promise<{
  events: ServerCorporateEvent[];
  meta: Record<string, unknown> | null;
  sparkline: number[];
}> {
  const candidates = toYahooCandidates(ticker);
  const cleanTicker = ticker.trim().toUpperCase().replace(/\.SA$/i, '');

  for (const yahooSymbol of candidates) {
    for (const host of YAHOO_HOSTS) {
      try {
        const url = `${host}/v8/finance/chart/${encodeURIComponent(
          yahooSymbol,
        )}?range=${encodeURIComponent(range)}&interval=1mo&events=div,split&includePrePost=false`;
        const res = await fetchWithTimeout(url, 4800);
        if (!res.ok) continue;
        const json = (await res.json()) as {
          chart?: {
            result?: Array<{
              meta?: Record<string, unknown>;
              indicators?: { quote?: Array<{ close?: Array<number | null> }> };
              events?: {
                dividends?: Record<string, { amount?: number; date?: number }>;
                splits?: Record<string, { date?: number; numerator?: number; denominator?: number; splitRatio?: string }>;
              };
            }>;
          };
        };

        const result = json.chart?.result?.[0];
        if (!result) continue;

        const currency: 'BRL' | 'USD' = result.meta?.currency === 'USD' ? 'USD' : 'BRL';
        const events: ServerCorporateEvent[] = [];

        const rawDivs = result.events?.dividends || {};
        for (const d of Object.values(rawDivs)) {
          if (typeof d.amount !== 'number' || !Number.isFinite(d.amount) || d.amount <= 0) continue;
          if (typeof d.date !== 'number' || !Number.isFinite(d.date)) continue;
          const exDate = unixToIsoDate(d.date);
          events.push({
            id: `${cleanTicker}_dividend_${exDate}_${d.amount.toFixed(4)}`,
            ticker: cleanTicker,
            kind: 'dividend',
            exDate,
            paymentDate: null,
            amountPerShare: Number(d.amount.toFixed(6)),
            numerator: null,
            denominator: null,
            splitRatio: null,
            currency,
            source: 'yahoo',
            label: `Provento ${cleanTicker}`,
          });
        }

        const rawSplits = result.events?.splits || {};
        for (const sp of Object.values(rawSplits)) {
          if (typeof sp.date !== 'number' || !Number.isFinite(sp.date)) continue;
          const num = Number(sp.numerator || 0);
          const den = Number(sp.denominator || 0);
          if (!Number.isFinite(num) || !Number.isFinite(den) || num <= 0 || den <= 0 || num === den) continue;
          const exDate = unixToIsoDate(sp.date);
          const ratio = sp.splitRatio || `${num}:${den}`;
          const isSmallBonus = num > den && num / den < 1.5;
          const kind: ServerCorporateEvent['kind'] = isSmallBonus ? 'bonus' : 'split';
          const label =
            kind === 'bonus'
              ? `Bonificação ${Math.round(((num / den) - 1) * 100)}% (${ratio})`
              : num > den
                ? `Desdobramento ${ratio}`
                : `Agrupamento ${ratio}`;
          events.push({
            id: `${cleanTicker}_${kind}_${exDate}_${ratio.replace(/[^0-9]/g, '_')}`,
            ticker: cleanTicker,
            kind,
            exDate,
            paymentDate: exDate,
            amountPerShare: null,
            numerator: num,
            denominator: den,
            splitRatio: ratio,
            currency,
            source: 'yahoo',
            label,
          });
        }

        const closes = (result.indicators?.quote?.[0]?.close || []).filter(
          (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0,
        );
        const sparkline = closes.slice(-12).map((v) => Number(v.toFixed(2)));
        events.sort((a, b) => a.exDate.localeCompare(b.exDate));
        return { events, meta: result.meta || null, sparkline };
      } catch {
        // try next host
      }
    }
  }
  return { events: [], meta: null, sparkline: [] };
}

async function fetchBrapiDetailedQuote(ticker: string): Promise<Record<string, unknown> | null> {
  const clean = ticker.trim().toUpperCase().replace(/\.SA$/i, '');
  const token = getBrapiToken();
  if (!token && !FREE_BRAPI_TICKERS.has(clean)) return null;
  if (!isBrazilianExchangeTicker(clean)) return null;

  const attempts: Array<{ fundamental: boolean; dividends: boolean; modules?: string }> = token
    ? [
        {
          fundamental: true,
          dividends: true,
          modules: 'summaryProfile,defaultKeyStatistics,financialData',
        },
        { fundamental: true, dividends: true },
        { fundamental: false, dividends: false },
      ]
    : [{ fundamental: true, dividends: true }];

  for (const cfg of attempts) {
    const url = new URL(`https://brapi.dev/api/quote/${encodeURIComponent(clean)}`);
    if (cfg.fundamental) url.searchParams.set('fundamental', 'true');
    if (cfg.dividends) url.searchParams.set('dividends', 'true');
    if (cfg.modules) url.searchParams.set('modules', cfg.modules);
    if (token) url.searchParams.set('token', token);

    try {
      const res = await fetchWithTimeout(url.toString(), 4500);
      if (!res.ok) continue;
      const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
      if (json.results?.[0]) return json.results[0];
    } catch {
      // try next fallback tier
    }
  }
  return null;
}

async function fetchCorporateEventsForTicker(
  ticker: string,
  range = '5y',
): Promise<ServerCorporateEvent[]> {
  const clean = ticker.trim().toUpperCase().replace(/\.SA$/i, '');
  if (!isSafeSymbol(clean) || NON_EXCHANGE_PREFIXES.some((p) => clean.startsWith(p))) {
    return [];
  }
  const cacheKey = `${clean}|${range}`;
  const cached = eventsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.events;
  }

  const [yahooData, brapiDetail] = await Promise.all([
    fetchYahooEventsAndMeta(clean, range),
    fetchBrapiDetailedQuote(clean),
  ]);

  const merged = new Map<string, ServerCorporateEvent>();
  for (const ev of yahooData.events) {
    merged.set(`${ev.kind === 'jcp' ? 'dividend' : ev.kind}_${ev.exDate}`, ev);
  }

  // Enrich with Brapi cashDividends (adds exact JCP vs Dividendo label & paymentDate when available)
  const divData = brapiDetail?.dividendsData as
    | {
        cashDividends?: Array<{
          paymentDate?: string | null;
          lastDatePrior?: string | null;
          rate?: number | null;
          label?: string | null;
        }>;
      }
    | undefined;

  if (Array.isArray(divData?.cashDividends)) {
    for (const cd of divData.cashDividends) {
      const rate = typeof cd.rate === 'number' && Number.isFinite(cd.rate) ? cd.rate : null;
      const exRaw = cd.lastDatePrior || cd.paymentDate;
      if (!rate || rate <= 0 || !exRaw) continue;
      const exDate = String(exRaw).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(exDate)) continue;
      const payDate = cd.paymentDate ? String(cd.paymentDate).slice(0, 10) : null;
      const labelUpper = String(cd.label || '').toUpperCase();
      const kind: ServerCorporateEvent['kind'] = labelUpper.includes('JCP') || labelUpper.includes('JRS') ? 'jcp' : 'dividend';
      const dedupKey = `dividend_${exDate}`;
      merged.set(dedupKey, {
        id: `${clean}_${kind}_${exDate}_${rate.toFixed(4)}`,
        ticker: clean,
        kind,
        exDate,
        paymentDate: payDate && /^\d{4}-\d{2}-\d{2}$/.test(payDate) ? payDate : null,
        amountPerShare: Number(rate.toFixed(6)),
        numerator: null,
        denominator: null,
        splitRatio: null,
        currency: 'BRL',
        source: 'brapi',
        label: cd.label ? String(cd.label) : kind === 'jcp' ? 'JCP' : 'Dividendo',
      });
    }
  }

  const events = Array.from(merged.values()).sort((a, b) => a.exDate.localeCompare(b.exDate));
  if (eventsCache.size > 300) {
    const firstKey = eventsCache.keys().next().value;
    if (firstKey) eventsCache.delete(firstKey);
  }
  eventsCache.set(cacheKey, { events, expiresAt: Date.now() + EVENTS_CACHE_TTL_MS });
  return events;
}

async function fetchDynamicAssetProfile(ticker: string): Promise<DynamicAssetProfilePayload | null> {
  const clean = ticker.trim().toUpperCase().replace(/\.SA$/i, '');
  if (!isSafeSymbol(clean) || NON_EXCHANGE_PREFIXES.some((p) => clean.startsWith(p))) {
    return null;
  }

  const cached = profileCache.get(clean);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.profile;
  }

  const [yahooData, brapiDetail, brapiListMatch] = await Promise.all([
    fetchYahooEventsAndMeta(clean, '5y'),
    fetchBrapiDetailedQuote(clean),
    isBrazilianExchangeTicker(clean)
      ? fetchBrapiCatalog({ search: clean, limit: 5 })
      : Promise.resolve({ items: [], totalCount: 0, sectors: [] }),
  ]);

  const listHit = brapiListMatch.items.find((i) => i.displayTicker === clean) || null;
  const meta = yahooData.meta;
  const price =
    (typeof brapiDetail?.regularMarketPrice === 'number' && brapiDetail.regularMarketPrice > 0
      ? brapiDetail.regularMarketPrice
      : null) ??
    (typeof meta?.regularMarketPrice === 'number' && meta.regularMarketPrice > 0
      ? meta.regularMarketPrice
      : null) ??
    listHit?.price ??
    (yahooData.sparkline.length > 0 ? yahooData.sparkline[yahooData.sparkline.length - 1] : null);

  if (!price || price <= 0) return null;

  const prevClose =
    (typeof meta?.previousClose === 'number' && meta.previousClose > 0 ? meta.previousClose : null) ??
    (typeof meta?.chartPreviousClose === 'number' && meta.chartPreviousClose > 0 ? meta.chartPreviousClose : null);
  const changePct =
    typeof brapiDetail?.regularMarketChangePercent === 'number'
      ? Number(brapiDetail.regularMarketChangePercent.toFixed(2))
      : listHit?.changePct ??
        (prevClose ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : null);

  const cls = classifyMarketTicker(clean, {
    quoteType: typeof meta?.instrumentType === 'string' ? meta.instrumentType : listHit?.quoteType,
    exchange: typeof meta?.exchangeName === 'string' ? meta.exchangeName : listHit?.exchange,
  });

  // Compute trailing 12m real dividend yield & 5-year annual DPS array from real corporate events
  const events = await fetchCorporateEventsForTicker(clean, '5y');
  const nowMs = Date.now();
  const oneYearAgoMs = nowMs - 365 * 24 * 60 * 60 * 1000;
  let div12mSum = 0;
  const byYear = new Map<number, number>();
  for (const ev of events) {
    if ((ev.kind === 'dividend' || ev.kind === 'jcp') && ev.amountPerShare && ev.amountPerShare > 0) {
      const ts = Date.parse(`${ev.exDate}T12:00:00Z`);
      if (Number.isFinite(ts) && ts >= oneYearAgoMs && ts <= nowMs) {
        div12mSum += ev.amountPerShare;
      }
      const yr = Number(ev.exDate.slice(0, 4));
      if (yr >= 2020) {
        byYear.set(yr, (byYear.get(yr) || 0) + ev.amountPerShare);
      }
    }
  }
  const currentYear = new Date().getFullYear();
  const annualDps5y = [currentYear - 4, currentYear - 3, currentYear - 2, currentYear - 1, currentYear].map((y) =>
    Number((byYear.get(y) || 0).toFixed(4)),
  );
  const dy12m = div12mSum > 0 ? Number(((div12mSum / price) * 100).toFixed(2)) : null;

  const keyStats = (brapiDetail?.defaultKeyStatistics as Record<string, unknown> | undefined) || undefined;
  const finData = (brapiDetail?.financialData as Record<string, unknown> | undefined) || undefined;
  const summaryProfile = (brapiDetail?.summaryProfile as Record<string, unknown> | undefined) || undefined;

  const pl = typeof brapiDetail?.priceEarnings === 'number' && Number.isFinite(brapiDetail.priceEarnings)
    ? Number(brapiDetail.priceEarnings.toFixed(2))
    : null;
  const lpa = typeof brapiDetail?.earningsPerShare === 'number' && Number.isFinite(brapiDetail.earningsPerShare)
    ? Number(brapiDetail.earningsPerShare.toFixed(2))
    : null;
  const pvp = typeof keyStats?.priceToBook === 'number' && Number.isFinite(keyStats.priceToBook) && keyStats.priceToBook > 0
    ? Number(keyStats.priceToBook.toFixed(2))
    : null;
  const vpa = typeof keyStats?.bookValue === 'number' && Number.isFinite(keyStats.bookValue) && keyStats.bookValue > 0
    ? Number(keyStats.bookValue.toFixed(2))
    : null;
  const roePct = typeof finData?.returnOnEquity === 'number' && Number.isFinite(finData.returnOnEquity)
    ? Number((finData.returnOnEquity * 100).toFixed(2))
    : null;
  const mcapRaw =
    (typeof brapiDetail?.marketCap === 'number' && brapiDetail.marketCap > 0 ? brapiDetail.marketCap : null) ??
    listHit?.marketCap ??
    null;
  const valorMercadoBi = mcapRaw ? Number((mcapRaw / 1e9).toFixed(2)) : null;
  const volRaw =
    (typeof brapiDetail?.regularMarketVolume === 'number' ? brapiDetail.regularMarketVolume : null) ??
    (typeof meta?.regularMarketVolume === 'number' ? meta.regularMarketVolume : null) ??
    listHit?.volume ??
    null;
  const liquidezMediaM = volRaw && price ? Number(((volRaw * price) / 1e6).toFixed(2)) : null;

  const profile: DynamicAssetProfilePayload = {
    ticker: clean,
    name: String(brapiDetail?.longName || brapiDetail?.shortName || meta?.longName || meta?.shortName || listHit?.name || clean),
    assetClass: listHit?.assetClass || cls.assetClass,
    sector: String(summaryProfile?.sector || listHit?.sector || cls.assetClass),
    exchange: String(meta?.fullExchangeName || meta?.exchangeName || listHit?.exchange || (cls.currency === 'BRL' ? 'B3' : 'Global')),
    currency: cls.currency,
    price: Number(price.toFixed(2)),
    changePct,
    sparkline: yahooData.sparkline.length >= 2 ? yahooData.sparkline : [price * 0.96, price * 0.99, price],
    fiftyTwoWeekHigh: typeof meta?.fiftyTwoWeekHigh === 'number' ? Number(meta.fiftyTwoWeekHigh.toFixed(2)) : null,
    fiftyTwoWeekLow: typeof meta?.fiftyTwoWeekLow === 'number' ? Number(meta.fiftyTwoWeekLow.toFixed(2)) : null,
    dy12m,
    annualDps5y,
    fundamentals: {
      pl,
      pvp,
      lpa,
      vpa,
      valorMercadoBi,
      liquidezMediaM,
      roePct,
      dividendYieldPct: dy12m,
    },
    events,
    source: brapiDetail ? 'hybrid' : 'yahoo',
    brapiEnhanced: Boolean(brapiDetail),
    fetchedAt: new Date().toISOString(),
  };

  if (profileCache.size > 200) {
    const firstKey = profileCache.keys().next().value;
    if (firstKey) profileCache.delete(firstKey);
  }
  profileCache.set(clean, { profile, expiresAt: Date.now() + PROFILE_CACHE_TTL_MS });
  return profile;
}

const AI_PRIMARY_MODEL = 'gemini-4-hydrogen';
const AI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const AI_PRIMARY_TIMEOUT_MS = 7000;
const AI_FALLBACK_TIMEOUT_MS = 14000;
const AI_PRIMARY_COOLDOWN_MS = 5 * 60 * 1000;

let primaryModelCooldownUntil = 0;

interface AiCacheEntry {
  data: unknown;
  model: string;
  usedFallback: boolean;
  generatedAt: string;
  expiresAt: number;
}

const aiResponseCache = new Map<string, AiCacheEntry>();

function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY;
  return Boolean(apiKey && apiKey.trim().length > 10 && apiKey !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(timeoutMs = AI_FALLBACK_TIMEOUT_MS): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new Error(
      'Chave GEMINI_API_KEY não configurada no servidor. Verifique Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      timeout: timeoutMs,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`TIMEOUT: ${label} excedeu ${Math.round(ms / 1000)}s`));
    }, ms);
    promise.then(
      (val) => {
        if (timer) clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (timer) clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function isTransientAiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /503|429|500|502|504|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|timeout|aborted|ECONNRESET|ETIMEDOUT|fetch failed/i.test(
    msg,
  );
}

function formatFriendlyAiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 503, message: raw };
  }
  if (/PERMISSION_DENIED|API_KEY_INVALID|403|401/i.test(raw)) {
    return {
      status: 403,
      message:
        'Chave da API Gemini inválida ou sem permissão. Verifique a chave selecionada em Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        'Limite temporário de requisições da cota gratuita atingido. Aguarde alguns segundos e tente novamente (ou selecione uma chave com billing em Settings > Secrets).',
    };
  }
  if (/503|high demand|UNAVAILABLE|overloaded/i.test(raw)) {
    return {
      status: 503,
      message:
        'Os modelos gratuitos da IA estão com pico momentâneo de demanda (503). Tente novamente em alguns instantes.',
    };
  }
  return {
    status: 502,
    message: raw.slice(0, 260) || 'Erro ao processar resposta da IA no servidor.',
  };
}

function extractCleanJson(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function runResilientGeminiJson<T>({
  prompt,
  systemInstruction,
  schema,
  cacheKey,
  cacheTtlMs,
  forceRefresh = false,
}: {
  prompt: string;
  systemInstruction: string;
  schema: Record<string, unknown>;
  cacheKey?: string;
  cacheTtlMs?: number;
  forceRefresh?: boolean;
}): Promise<{ data: T; model: string; usedFallback: boolean; cached: boolean; generatedAt: string }> {
  if (cacheKey && !forceRefresh) {
    const hit = aiResponseCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return {
        data: hit.data as T,
        model: hit.model,
        usedFallback: hit.usedFallback,
        cached: true,
        generatedAt: hit.generatedAt,
      };
    }
  }

  const now = Date.now();
  const skipPrimary = primaryModelCooldownUntil > now;

  const plan: Array<{
    model: string;
    thinkingLevel: 'low' | 'minimal';
    retries: number;
    timeoutMs: number;
    isPrimary: boolean;
  }> = [
    ...(!skipPrimary
      ? [
          {
            model: AI_PRIMARY_MODEL,
            thinkingLevel: 'low' as const,
            retries: 1,
            timeoutMs: AI_PRIMARY_TIMEOUT_MS,
            isPrimary: true,
          },
        ]
      : []),
    {
      model: AI_FALLBACK_MODEL,
      thinkingLevel: 'minimal',
      retries: 2,
      timeoutMs: AI_FALLBACK_TIMEOUT_MS,
      isPrimary: false,
    },
  ];

  let lastError: unknown = null;

  for (const step of plan) {
    const ai = getGeminiClient(step.timeoutMs);
    for (let attempt = 1; attempt <= step.retries; attempt++) {
      try {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: step.model,
            input: prompt,
            system_instruction: systemInstruction,
            generation_config: {
              thinking_level: step.thinkingLevel,
            },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema,
            },
          }),
          step.timeoutMs + 500,
          step.model,
        );

        const rawText = interaction.output_text?.trim();
        if (!rawText) {
          throw new Error('A IA retornou uma resposta vazia.');
        }

        const parsed = extractCleanJson(rawText) as T;
        const generatedAt = new Date().toISOString();
        const usedFallback = !step.isPrimary;

        if (step.isPrimary) {
          primaryModelCooldownUntil = 0;
        }

        if (cacheKey && cacheTtlMs && cacheTtlMs > 0) {
          if (aiResponseCache.size > 120) {
            const firstKey = aiResponseCache.keys().next().value;
            if (firstKey) aiResponseCache.delete(firstKey);
          }
          aiResponseCache.set(cacheKey, {
            data: parsed,
            model: step.model,
            usedFallback,
            generatedAt,
            expiresAt: Date.now() + cacheTtlMs,
          });
        }

        return {
          data: parsed,
          model: step.model,
          usedFallback,
          cached: false,
          generatedAt,
        };
      } catch (err) {
        lastError = err;
        const transient = isTransientAiError(err);
        if (step.isPrimary && transient) {
          // Trip 5-minute circuit breaker so subsequent requests hit fast fallback immediately
          primaryModelCooldownUntil = Date.now() + AI_PRIMARY_COOLDOWN_MS;
          break;
        }
        if (!transient) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!/404|NOT_FOUND/i.test(msg)) {
            throw err;
          }
          break;
        }
        if (attempt < step.retries) {
          await sleep(500 * attempt);
        }
      }
    }
  }

  throw lastError || new Error('Não foi possível obter resposta dos modelos de IA no momento.');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));

  // Strict CORS (no wildcard with Authorization) + OAuth 2.0 PKCE & Firebase JWT Gatekeeper
  app.use('/api', createCorsMiddleware());
  app.use('/api', createInvestorAuthMiddleware());

  // OAuth 2.0 PKCE endpoints, OpenAPI 3.1 (/openapi.json) and Scalar Sandbox (/scalar)
  registerAuthAndScalarRoutes(app);

  // Cloud Run / Flutter client health check (public, non-sensitive metadata only)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'comprei-no-topo-api',
      version: '2.6.0',
      authMode: 'oauth2-pkce+firebase-oidc-allowlist',
      scalarUrl: '/scalar',
      aiConfigured: isGeminiConfigured(),
      brapiTokenConfigured: Boolean(getBrapiToken()),
      dadosDeMercadoConfigured: isDadosDeMercadoConfigured(),
      loadedDumpsCount: getLoadedDumpsCount(),
      timestamp: new Date().toISOString(),
    });
  });

  // Dados de Mercado Hybrid Engine (CVM 10y, Focus, ETTJ, Tesouro, Investor Flow & Weekly Dumps)
  registerDadosDeMercadoRoutes(app);

  // Live Market Quotes Proxy (GET /api/market/quotes?tickers=ITUB4,^BVSP,USDBRL=X,BTC-USD)
  app.get('/api/market/quotes', async (req, res) => {
    const raw = typeof req.query.tickers === 'string' ? req.query.tickers : '';
    const tickers = Array.from(
      new Set(
        raw
          .split(',')
          .map((t) => t.trim().toUpperCase())
          .filter((t) => isSafeSymbol(t)),
      ),
    ).slice(0, 35);

    if (tickers.length === 0) {
      res.status(400).json({ error: 'Informe ao menos um ticker válido.' });
      return;
    }

    const settled = await Promise.all(tickers.map((t) => fetchSingleLiveQuote(t)));
    const quotes: Record<string, LiveQuoteEntry> = {};
    for (const item of settled) {
      if (item) {
        quotes[item.ticker] = item;
      }
    }

    res.json({
      quotes,
      liveCount: Object.keys(quotes).length,
      requestedCount: tickers.length,
      fetchedAt: new Date().toISOString(),
    });
  });

  // Live Market OHLCV Candles Proxy (GET /api/market/candles?symbol=PETR4&range=6mo&interval=1d)
  app.get('/api/market/candles', async (req, res) => {
    const symbol =
      typeof req.query.symbol === 'string' ? req.query.symbol.trim().toUpperCase() : '';
    const range =
      typeof req.query.range === 'string' ? req.query.range.trim().toLowerCase() : '6mo';
    const interval =
      typeof req.query.interval === 'string' ? req.query.interval.trim().toLowerCase() : '1d';

    if (!isSafeSymbol(symbol)) {
      res.status(400).json({ error: 'Símbolo inválido para consulta de velas.' });
      return;
    }
    if (!ALLOWED_RANGES.has(range) || !ALLOWED_INTERVALS.has(interval)) {
      res.status(400).json({ error: 'Período ou intervalo não suportado.' });
      return;
    }

    const data = await fetchCandles(symbol, range, interval);
    if (!data) {
      res.status(502).json({
        error: `Não foi possível carregar velas de ${symbol} no Yahoo Finance neste momento.`,
      });
      return;
    }

    res.json(data);
  });

  // Unified Universal Search Proxy (B3 Brapi + Yahoo Global US/ETFs/Crypto)
  // GET /api/market/search?q=PETR&market=todos|acoes|fiis|etfs|bdrs|eua|cripto
  app.get('/api/market/search', async (req, res) => {
    const raw = typeof req.query.q === 'string' ? req.query.q : '';
    const market =
      typeof req.query.market === 'string' ? req.query.market.trim().toLowerCase().slice(0, 20) : '';
    const cleaned = raw.replace(/[^\p{L}\p{N}\s.^=-]/gu, '').trim().slice(0, 40);
    if (cleaned.length < 1) {
      res.json({ items: [] });
      return;
    }

    const items = await fetchUnifiedSearch(cleaned, market);
    res.json({ items, brapiTokenConfigured: Boolean(getBrapiToken()) });
  });

  // Universal Market Catalog Proxy (B3 complete via Brapi + US/Crypto discovery)
  // GET /api/market/catalog?market=todos|acoes|fiis|etfs|bdrs|eua|cripto&search=...&sector=...&limit=40&page=1
  app.get('/api/market/catalog', async (req, res) => {
    const market =
      typeof req.query.market === 'string' ? req.query.market.trim().toLowerCase().slice(0, 20) : 'todos';
    const rawSearch = typeof req.query.search === 'string' ? req.query.search : '';
    const search = rawSearch.replace(/[^\p{L}\p{N}\s.^=-]/gu, '').trim().slice(0, 40);
    const sector =
      typeof req.query.sector === 'string' ? req.query.sector.replace(/[^\p{L}\p{N}\s&/-]/gu, '').trim().slice(0, 60) : '';
    const limitNum = Math.min(Math.max(Number(req.query.limit) || 40, 1), 60);
    const pageNum = Math.min(Math.max(Number(req.query.page) || 1, 1), 25);

    if (market === 'eua' || market === 'cripto') {
      let items = GLOBAL_DISCOVERY_PRESETS.filter((p) =>
        market === 'cripto' ? p.assetClass === 'Cripto' : p.assetClass === 'Stocks EUA' || (p.assetClass === 'ETFs' && p.currency === 'USD'),
      );
      if (search) {
        const sLower = search.toLowerCase();
        items = items.filter(
          (i) => i.displayTicker.toLowerCase().includes(sLower) || i.name.toLowerCase().includes(sLower),
        );
        if (items.length < 4) {
          const yahooExtras = await fetchUnifiedSearch(search, market);
          const seen = new Set(items.map((i) => i.displayTicker));
          for (const y of yahooExtras) {
            if (!seen.has(y.displayTicker)) items.push(y);
          }
        }
      }
      res.json({
        items: items.slice(0, limitNum),
        totalCount: items.length,
        sectors: Array.from(new Set(items.map((i) => i.sector || 'Global'))),
        brapiTokenConfigured: Boolean(getBrapiToken()),
        fetchedAt: new Date().toISOString(),
      });
      return;
    }

    const brapiType: '' | 'stock' | 'fund' | 'bdr' =
      market === 'acoes'
        ? 'stock'
        : market === 'fiis' || market === 'etfs'
          ? 'fund'
          : market === 'bdrs'
            ? 'bdr'
            : !search && !sector && pageNum === 1
              ? 'stock'
              : '';

    const brapiRes = await fetchBrapiCatalog({
      search: search || undefined,
      type: brapiType,
      sector: sector || undefined,
      limit: limitNum,
      page: pageNum,
    });

    let items = brapiRes.items;
    if (market === 'fiis') {
      items = items.filter((i) => i.assetClass === 'FIIs');
    } else if (market === 'etfs') {
      items = [
        ...items.filter((i) => i.assetClass === 'ETFs'),
        ...GLOBAL_DISCOVERY_PRESETS.filter((p) => p.assetClass === 'ETFs'),
      ];
    } else if (market === 'todos' && pageNum === 1 && !search && !sector) {
      // Blend top B3 blue-chip equities with leading global US/Crypto discovery items
      const seen = new Set(items.map((i) => i.displayTicker));
      for (const preset of GLOBAL_DISCOVERY_PRESETS.slice(0, 10)) {
        if (!seen.has(preset.displayTicker)) items.push(preset);
      }
    }

    const totalCount = brapiRes.totalCount || items.length;
    res.json({
      items,
      totalCount,
      hasMore: pageNum * limitNum < totalCount,
      sectors: brapiRes.sectors,
      brapiTokenConfigured: Boolean(getBrapiToken()),
      fetchedAt: new Date().toISOString(),
    });
  });

  // Dynamic On-Demand Asset Profile Proxy (GET /api/market/profile/:ticker)
  app.get('/api/market/profile/:ticker', async (req, res) => {
    const ticker = String(req.params.ticker || '').trim().toUpperCase();
    if (!isSafeSymbol(ticker)) {
      res.status(400).json({ error: 'Ticker inválido para consulta de perfil.' });
      return;
    }

    const profile = await fetchDynamicAssetProfile(ticker);
    if (!profile) {
      res.status(404).json({ error: `Não foi possível localizar dados de mercado para ${ticker}.` });
      return;
    }

    res.json(profile);
  });

  // Batch Real Corporate Events Proxy: Dividends + Splits/Bonuses
  // GET /api/market/events?tickers=ITUB4,HGLG11,AAPL&range=5y
  app.get('/api/market/events', async (req, res) => {
    const raw = typeof req.query.tickers === 'string' ? req.query.tickers : '';
    const range =
      typeof req.query.range === 'string' && ALLOWED_EVENT_RANGES.has(req.query.range.trim().toLowerCase())
        ? req.query.range.trim().toLowerCase()
        : '5y';

    const tickers = Array.from(
      new Set(
        raw
          .split(',')
          .map((t) => t.trim().toUpperCase().replace(/\.SA$/i, ''))
          .filter((t) => isSafeSymbol(t) && !NON_EXCHANGE_PREFIXES.some((p) => t.startsWith(p))),
      ),
    ).slice(0, 35);

    if (tickers.length === 0) {
      res.status(400).json({ error: 'Informe ao menos um ticker de bolsa válido.' });
      return;
    }

    const settled = await Promise.all(
      tickers.map(async (t) => {
        const remoteEvents = await fetchCorporateEventsForTicker(t, range);
        const dumpEvents = getDadosDeMercadoCorporateEvents(t);
        if (dumpEvents.length === 0) {
          return { ticker: t, events: remoteEvents };
        }
        // Deduplicate by kind + exDate, prioritizing official B3 Dados de Mercado dump events
        const mergedMap = new Map<string, ServerCorporateEvent>();
        for (const ev of remoteEvents) {
          mergedMap.set(`${ev.kind}:${ev.exDate}`, ev);
        }
        for (const dev of dumpEvents) {
          mergedMap.set(`${dev.kind}:${dev.exDate}`, dev);
        }
        const merged = Array.from(mergedMap.values()).sort((a, b) => b.exDate.localeCompare(a.exDate));
        return { ticker: t, events: merged };
      }),
    );

    const eventsByTicker: Record<string, ServerCorporateEvent[]> = {};
    let totalEvents = 0;
    for (const item of settled) {
      eventsByTicker[item.ticker] = item.events;
      totalEvents += item.events.length;
    }

    res.json({
      eventsByTicker,
      tickersCount: tickers.length,
      totalEvents,
      range,
      brapiTokenConfigured: Boolean(getBrapiToken()),
      dadosDeMercadoConfigured: isDadosDeMercadoConfigured(),
      loadedDumpsCount: getLoadedDumpsCount(),
      fetchedAt: new Date().toISOString(),
    });
  });

  // AI Service Operational Status (no secrets exposed)
  app.get('/api/ai/status', (_req, res) => {
    res.json({
      configured: isGeminiConfigured(),
      primaryModel: AI_PRIMARY_MODEL,
      fallbackModel: AI_FALLBACK_MODEL,
      primaryInCooldown: primaryModelCooldownUntil > Date.now(),
      tier: 'free',
      cacheEntries: aiResponseCache.size,
    });
  });

  // Server-Side Gemini Fundamentalist Analysis (POST /api/ai/analyze-asset)
  app.post('/api/ai/analyze-asset', async (req, res) => {
    const body = req.body as {
      ticker?: unknown;
      name?: unknown;
      assetClass?: unknown;
      sector?: unknown;
      price?: unknown;
      currency?: unknown;
      fundamentals?: Record<string, unknown>;
      valuation?: Record<string, unknown>;
      score?: unknown;
      dreSummary?: unknown;
      forceRefresh?: unknown;
    };

    const ticker = typeof body.ticker === 'string' ? body.ticker.trim().toUpperCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const assetClass =
      typeof body.assetClass === 'string' ? body.assetClass.trim().slice(0, 40) : '';

    if (!isSafeSymbol(ticker) || !name) {
      res.status(400).json({ error: 'Parâmetros do ativo inválidos para análise.' });
      return;
    }

    try {
      const prompt = [
        `Analise os indicadores fundamentalistas do ativo ${ticker} (${name}, classe ${assetClass}, setor ${String(body.sector || 'N/D')}).`,
        `Cotação atual: ${String(body.currency || 'BRL')} ${String(body.price ?? 'N/D')}.`,
        `Score do checklist local: ${String(body.score ?? 'N/D')}/100.`,
        `Indicadores fundamentalistas: ${JSON.stringify(body.fundamentals || {})}.`,
        `Valuation (Graham e Bazin): ${JSON.stringify(body.valuation || {})}.`,
        `Resumo DRE 5 anos: ${JSON.stringify(body.dreSummary || [])}.`,
        'Responda em português brasileiro claro, objetivo e técnico, sem recomendação direta de compra ou venda, focando em leitura de múltiplos, qualidade operacional, sustentabilidade de proventos e principais riscos.',
      ].join('\n');

      const priceTag =
        typeof body.price === 'number' && Number.isFinite(body.price)
          ? body.price.toFixed(1)
          : 'na';

      const result = await runResilientGeminiJson<Record<string, unknown>>({
        prompt,
        systemInstruction:
          'Você é um analista CNPI educacional de uma plataforma financeira brasileira. Produza análises concisas, rigorosas e imparciais baseadas estritamente nos indicadores fornecidos. Nunca invente números que não foram informados; quando um indicador for null/N/D, reconheça a ausência.',
        cacheKey: `analyze-asset:${ticker}:${priceTag}`,
        cacheTtlMs: 15 * 60 * 1000,
        forceRefresh: Boolean(body.forceRefresh),
        schema: {
          type: 'object',
          properties: {
            summary: {
              type: 'string',
              description: 'Resumo executivo da tese e momento do ativo em 2 a 3 frases.',
            },
            strengths: {
              type: 'array',
              items: { type: 'string' },
              description: 'Lista de 3 pontos fortes objetivos baseados nos indicadores.',
            },
            risks: {
              type: 'array',
              items: { type: 'string' },
              description: 'Lista de 3 riscos ou pontos de atenção objetivos.',
            },
            valuationRead: {
              type: 'string',
              description: 'Leitura direta de preço justo (Graham/Bazin) e múltiplos atuais.',
            },
            dividendRead: {
              type: 'string',
              description: 'Leitura sobre consistência e sustentabilidade de proventos.',
            },
            verdictLabel: {
              type: 'string',
              description:
                'Classificação educacional curta (ex: Qualidade com Desconto, Qualidade a Preço Justo, Foco em Renda, Atenção ao Valuation).',
            },
          },
          required: [
            'summary',
            'strengths',
            'risks',
            'valuationRead',
            'dividendRead',
            'verdictLabel',
          ],
        },
      });

      res.json({
        analysis: result.data,
        generatedAt: result.generatedAt,
        model: result.model,
        usedFallback: result.usedFallback,
        cached: result.cached,
      });
    } catch (err) {
      const friendly = formatFriendlyAiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  // Real Market & Portfolio News Feed (GET /api/market/news?tickers=ITUB4,WEGE3,HGLG11)
  interface NewsItemServer {
    id: string;
    title: string;
    publisher: string;
    link: string;
    publishedAt: string;
    category: 'Carteira' | 'Brasil / B3' | 'Global / EUA' | 'FIIs' | 'Macro';
    relatedTickers: string[];
    summary?: string;
    source: 'yahoo' | 'rss' | 'local';
  }

  const newsCache = new Map<string, { items: NewsItemServer[]; expiresAt: number }>();
  const NEWS_CACHE_TTL_MS = 5 * 60 * 1000;

  function decodeXmlEntities(text: string): string {
    return text
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/<[^>]+>/g, '')
      .trim();
  }

  function isSafeHttpsUrl(raw: string): boolean {
    try {
      const u = new URL(raw);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  }

  function classifyNewsCategory(
    title: string,
    tickers: string[],
    portfolioSet: Set<string>,
  ): NewsItemServer['category'] {
    const upper = title.toUpperCase();
    for (const t of tickers) {
      if (portfolioSet.has(t)) return 'Carteira';
    }
    for (const p of portfolioSet) {
      if (p.length >= 4 && upper.includes(p)) return 'Carteira';
    }
    if (/FII|IFIX|FUNDOS? IMOBILI|DIVIDENDO DE FII|CRI\b|HGLG|MXRF|KNCR|XPML/.test(upper)) {
      return 'FIIs';
    }
    if (/SELIC|COPOM|IPCA|FOCUS|BANCO CENTRAL|FED\b|FOMC|JUROS|INFLAÇ|DÓLAR|CÂMBIO|PIB/.test(upper)) {
      return 'Macro';
    }
    if (/S&P|NASDAQ|WALL STREET|APPLE|NVIDIA|MICROSOFT|TESLA|EUA|FED\b|TREASURY/.test(upper)) {
      return 'Global / EUA';
    }
    return 'Brasil / B3';
  }

  async function fetchYahooNewsForQuery(
    q: string,
    portfolioSet: Set<string>,
  ): Promise<NewsItemServer[]> {
    for (const host of YAHOO_HOSTS) {
      try {
        const url = `${host}/v1/finance/search?q=${encodeURIComponent(
          q,
        )}&quotesCount=0&newsCount=8&listsCount=0`;
        const res = await fetchWithTimeout(url, 3800);
        if (!res.ok) continue;
        const json = (await res.json()) as {
          news?: Array<{
            uuid?: string;
            title?: string;
            publisher?: string;
            link?: string;
            providerPublishTime?: number;
            relatedTickers?: string[];
          }>;
        };
        return (json.news || [])
          .filter((n) => n.title && n.link && isSafeHttpsUrl(n.link))
          .map((n, idx) => {
            const rel = Array.from(
              new Set(
                (n.relatedTickers || [])
                  .map((t) => t.replace(/\.SA$/i, '').toUpperCase())
                  .filter((t) => isSafeSymbol(t)),
              ),
            ).slice(0, 4);
            const title = String(n.title).trim();
            return {
              id: n.uuid || `yf-${q}-${idx}`,
              title,
              publisher: String(n.publisher || 'Yahoo Finance').trim(),
              link: String(n.link),
              publishedAt: n.providerPublishTime
                ? new Date(n.providerPublishTime * 1000).toISOString()
                : new Date().toISOString(),
              category: classifyNewsCategory(title, rel, portfolioSet),
              relatedTickers: rel,
              source: 'yahoo' as const,
            };
          });
      } catch {
        // try next host
      }
    }
    return [];
  }

  async function fetchGoogleNewsBrRss(
    queryStr: string,
    portfolioSet: Set<string>,
  ): Promise<NewsItemServer[]> {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
        queryStr,
      )}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; CompreiNoTopo/2.2)',
          Accept: 'application/rss+xml, application/xml, text/xml',
        },
      }).finally(() => clearTimeout(timer));

      if (!res.ok) return [];
      const xml = await res.text();
      const items: NewsItemServer[] = [];
      const itemRegex = /<item>([\s\S]*?)<\/item>/g;
      let match: RegExpExecArray | null;
      let count = 0;
      while ((match = itemRegex.exec(xml)) !== null && count < 10) {
        const block = match[1];
        const titleMatch = /<title>([\s\S]*?)<\/title>/.exec(block);
        const linkMatch = /<link>([\s\S]*?)<\/link>/.exec(block);
        const pubMatch = /<pubDate>([\s\S]*?)<\/pubDate>/.exec(block);
        const sourceMatch = /<source[^>]*>([\s\S]*?)<\/source>/.exec(block);

        const rawTitle = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
        const link = linkMatch ? decodeXmlEntities(linkMatch[1]) : '';
        if (!rawTitle || !link || !isSafeHttpsUrl(link)) continue;

        const publisher = sourceMatch ? decodeXmlEntities(sourceMatch[1]) : 'Mercado Financeiro';
        const cleanTitle = rawTitle.replace(/\s+-\s+[^-]+$/, '').trim();
        const publishedAt = pubMatch
          ? new Date(pubMatch[1]).toISOString()
          : new Date().toISOString();

        const matchedTickers: string[] = [];
        const upperTitle = cleanTitle.toUpperCase();
        for (const t of portfolioSet) {
          if (t.length >= 4 && upperTitle.includes(t)) matchedTickers.push(t);
        }

        items.push({
          id: `rss-${count}-${Buffer.from(cleanTitle.slice(0, 24)).toString('base64').replace(/[^a-zA-Z0-9]/g, '')}`,
          title: cleanTitle,
          publisher,
          link,
          publishedAt: Number.isNaN(Date.parse(publishedAt))
            ? new Date().toISOString()
            : publishedAt,
          category: classifyNewsCategory(cleanTitle, matchedTickers, portfolioSet),
          relatedTickers: matchedTickers,
          source: 'rss',
        });
        count += 1;
      }
      return items;
    } catch {
      return [];
    }
  }

  app.get('/api/market/news', async (req, res) => {
    const rawTickers = typeof req.query.tickers === 'string' ? req.query.tickers : '';
    const tickers = Array.from(
      new Set(
        rawTickers
          .split(',')
          .map((t) => t.trim().toUpperCase())
          .filter((t) => isSafeSymbol(t) && !NON_EXCHANGE_PREFIXES.some((p) => t.startsWith(p))),
      ),
    ).slice(0, 8);

    const cacheKey = tickers.sort().join(',') || 'default';
    const cached = newsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ items: cached.items, cached: true, fetchedAt: new Date().toISOString() });
      return;
    }

    const portfolioSet = new Set(tickers);
    const portfolioQueryTickers = tickers.slice(0, 3);

    const tasks: Promise<NewsItemServer[]>[] = [
      fetchGoogleNewsBrRss('Ibovespa OR Selic OR Boletim Focus OR dividendos B3', portfolioSet),
      fetchGoogleNewsBrRss('Fundos Imobiliarios FII IFIX OR Copom', portfolioSet),
      fetchYahooNewsForQuery('^BVSP', portfolioSet),
      fetchYahooNewsForQuery('AAPL', portfolioSet),
      ...portfolioQueryTickers.map((t) =>
        fetchYahooNewsForQuery(isBrazilianExchangeTicker(t) ? `${t}.SA` : t, portfolioSet),
      ),
    ];

    const results = await Promise.all(tasks);
    const seenTitles = new Set<string>();
    const seenIds = new Set<string>();
    const merged: NewsItemServer[] = [];

    for (const list of results) {
      for (const item of list) {
        const key = item.title.toLowerCase().slice(0, 64);
        if (seenTitles.has(key)) continue;
        seenTitles.add(key);
        let uniqueId = item.id;
        if (seenIds.has(uniqueId)) {
          uniqueId = `${item.id}-${merged.length}`;
        }
        seenIds.add(uniqueId);
        merged.push({ ...item, id: uniqueId });
      }
    }

    merged.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const finalItems = merged.slice(0, 28);

    if (finalItems.length > 0) {
      newsCache.set(cacheKey, { items: finalItems, expiresAt: Date.now() + NEWS_CACHE_TTL_MS });
    }

    res.json({
      items: finalItems,
      cached: false,
      fetchedAt: new Date().toISOString(),
    });
  });

  // Real Company / Asset Logo Proxy with 24h Cache & Safe Monogram Fallback (GET /api/market/logo/:ticker)
  interface LogoCacheEntry {
    body: Buffer | null;
    contentType: string;
    expiresAt: number;
  }

  const logoCache = new Map<string, LogoCacheEntry>();
  const LOGO_HIT_TTL_MS = 24 * 60 * 60 * 1000;
  const LOGO_MISS_TTL_MS = 60 * 60 * 1000;
  const LOGO_MAX_BYTES = 256 * 1024;
  const LOGO_ALLOWED_TYPES = new Set([
    'image/svg+xml',
    'image/png',
    'image/jpeg',
    'image/webp',
  ]);

  const KNOWN_SHORT_TICKERS = new Set([
    'O', 'KO', 'PG', 'V', 'MA', 'GE', 'GM', 'HD', 'BA', 'GS', 'F', 'T', 'MU', 'NU', 'XP',
  ]);

  const CURATED_LOGO_DOMAINS: Record<string, string> = {
    ITUB: 'itau.com.br',
    ITSA: 'itausa.com.br',
    WEGE: 'weg.net',
    PETR: 'petrobras.com.br',
    VALE: 'vale.com',
    BBAS: 'bb.com.br',
    BBDC: 'bradesco.com.br',
    BBSE: 'bbseguridade.com.br',
    SANB: 'santander.com.br',
    BPAC: 'btgpactual.com',
    BTLG: 'btgpactual.com',
    HGLG: 'patria.com',
    HGRU: 'patria.com',
    XPML: 'xp.com.br',
    MXRF: 'xp.com.br',
    XPLG: 'xp.com.br',
    KNCR: 'kinea.com.br',
    KNRI: 'kinea.com.br',
    KNIP: 'kinea.com.br',
    VISC: 'vincipartners.com',
    VILG: 'vincipartners.com',
    TAEE: 'taesa.com.br',
    EGIE: 'engie.com.br',
    SAPR: 'sanepar.com.br',
    ELET: 'eletrobras.com',
    SBSP: 'sabesp.com.br',
    ABEV: 'ambev.com.br',
    SUZB: 'suzano.com.br',
    PRIO: 'prio3.com.br',
    RADL: 'rd.com.br',
    LREN: 'lojasrenner.com.br',
    RENT: 'localiza.com',
    KLBN: 'klabin.com.br',
    CPLE: 'copel.com',
    CMIG: 'cemig.com.br',
    B3SA: 'b3.com.br',
    ROXO: 'nubank.com.br',
    NU: 'nubank.com.br',
    XP: 'xp.com.br',
    INBR: 'inter.co',
    IVVB: 'blackrock.com',
    BOVA: 'blackrock.com',
    HASH: 'hashdex.com',
    NVDA: 'nvidia.com',
    AAPL: 'apple.com',
    MSFT: 'microsoft.com',
    GOOGL: 'google.com',
    GOOG: 'google.com',
    AMZN: 'amazon.com',
    META: 'meta.com',
    TSLA: 'tesla.com',
    NFLX: 'netflix.com',
    VOO: 'vanguard.com',
    VNQ: 'vanguard.com',
    VTI: 'vanguard.com',
    SCHD: 'schwab.com',
    QQQ: 'invesco.com',
    IVV: 'blackrock.com',
    SPY: 'ssga.com',
    KO: 'coca-colacompany.com',
    JNJ: 'jnj.com',
    PG: 'pg.com',
    O: 'realtyincome.com',
    V: 'visa.com',
    MA: 'mastercard.com',
  };

  function sanitizeSvgBuffer(raw: Buffer): Buffer | null {
    const text = raw.toString('utf8');
    if (!/<svg[\s>]/i.test(text)) return null;
    let cleaned = text
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(?:href|xlink:href)\s*=\s*["']\s*(?:javascript:|data:text\/html)[^"']*["']/gi, '');

    // Ensure crisp proportional scaling at any avatar size when upstream omits viewBox
    cleaned = cleaned.replace(/<svg\b([^>]*)>/i, (full, attrs: string) => {
      if (/viewBox\s*=/i.test(attrs)) return full;
      const wMatch = attrs.match(/\bwidth\s*=\s*["'](\d+(?:\.\d+)?)["']/i);
      const hMatch = attrs.match(/\bheight\s*=\s*["'](\d+(?:\.\d+)?)["']/i);
      if (wMatch && hMatch) {
        return `<svg${attrs} viewBox="0 0 ${wMatch[1]} ${hMatch[1]}">`;
      }
      return full;
    });
    return Buffer.from(cleaned, 'utf8');
  }

  function buildAllowlistedLogoCandidates(ticker: string): string[] {
    const urls: string[] = [];
    const baseCrypto = ticker.replace(/-(USD|BRL)$/i, '');
    if (['BTC', 'ETH', 'SOL', 'ADA', 'XRP', 'BNB', 'LTC', 'LINK', 'MATIC', 'AVAX'].includes(baseCrypto)) {
      urls.push(`https://assets.coincap.io/assets/icons/${baseCrypto.toLowerCase()}@2x.png`);
    }

    const isB3 = /^[A-Z]{4}\d{1,2}$/.test(ticker);
    const root4 = ticker.slice(0, 4);
    if (isB3) {
      urls.push(`https://icons.brapi.dev/icons/${encodeURIComponent(ticker)}.svg`);
      urls.push(`https://icons.brapi.dev/icons/${encodeURIComponent(root4)}.svg`);
    } else if (/^[A-Z]{1,6}$/.test(ticker)) {
      if (ticker.length >= 3 && ticker.length <= 5) {
        urls.push(`https://icons.brapi.dev/icons/${encodeURIComponent(ticker)}.svg`);
      }
      urls.push(`https://images.financialmodelingprep.com/symbol/${encodeURIComponent(ticker)}.png`);
    }

    const domain = CURATED_LOGO_DOMAINS[ticker] || CURATED_LOGO_DOMAINS[root4];
    if (domain) {
      urls.push(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`);
    }
    return urls;
  }

  app.get('/api/market/logo/:ticker', async (req, res) => {
    const rawTicker = String(req.params.ticker || '').trim().toUpperCase().replace(/\.SA$/i, '');
    if (!/^[A-Z0-9.-]{1,14}$/.test(rawTicker)) {
      res.status(400).json({ error: 'Ticker inválido.' });
      return;
    }

    if (
      NON_EXCHANGE_PREFIXES.some((p) => rawTicker.startsWith(p)) ||
      (rawTicker.length <= 2 && !KNOWN_SHORT_TICKERS.has(rawTicker))
    ) {
      res.status(404).end();
      return;
    }

    const now = Date.now();
    const cached = logoCache.get(rawTicker);
    if (cached && cached.expiresAt > now) {
      if (!cached.body) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      if (cached.contentType === 'image/svg+xml') {
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
      }
      res.send(cached.body);
      return;
    }

    const candidates = buildAllowlistedLogoCandidates(rawTicker);
    for (const url of candidates) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const upstream = await fetch(url, {
          signal: controller.signal,
          redirect: 'follow',
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; CompreiNoTopo/2.3)',
            Accept: 'image/svg+xml,image/png,image/webp,image/jpeg,*/*;q=0.5',
          },
        }).finally(() => clearTimeout(timer));

        if (!upstream.ok) continue;
        const ctHeader = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!LOGO_ALLOWED_TYPES.has(ctHeader)) continue;

        const arrayBuf = await upstream.arrayBuffer();
        if (arrayBuf.byteLength < 64 || arrayBuf.byteLength > LOGO_MAX_BYTES) continue;

        let payload: Buffer | null = Buffer.from(arrayBuf);
        if (ctHeader === 'image/svg+xml') {
          payload = sanitizeSvgBuffer(payload);
          if (!payload) continue;
        }

        if (logoCache.size >= 400) {
          const firstKey = logoCache.keys().next().value;
          if (firstKey) logoCache.delete(firstKey);
        }
        logoCache.set(rawTicker, {
          body: payload,
          contentType: ctHeader,
          expiresAt: now + LOGO_HIT_TTL_MS,
        });

        res.setHeader('Content-Type', ctHeader);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        if (ctHeader === 'image/svg+xml') {
          res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        }
        res.send(payload);
        return;
      } catch {
        // try next allowlisted source
      }
    }

    if (logoCache.size >= 400) {
      const firstKey = logoCache.keys().next().value;
      if (firstKey) logoCache.delete(firstKey);
    }
    logoCache.set(rawTicker, {
      body: null,
      contentType: 'application/octet-stream',
      expiresAt: now + LOGO_MISS_TTL_MS,
    });
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(404).end();
  });

  // Server-Side Daily Market AI Briefing (POST /api/ai/market-briefing)
  app.post('/api/ai/market-briefing', async (req, res) => {
    const body = req.body as {
      headlines?: unknown;
      indices?: unknown;
      focus?: unknown;
      focusSummary?: unknown;
      portfolioTickers?: unknown;
      allocationSummary?: unknown;
      forceRefresh?: unknown;
    };

    const headlines = Array.isArray(body.headlines)
      ? body.headlines
          .slice(0, 12)
          .map((h) => {
            if (typeof h === 'string') return h.slice(0, 180);
            if (h && typeof h === 'object') {
              const obj = h as { title?: unknown; publisher?: unknown };
              const t = typeof obj.title === 'string' ? obj.title : '';
              const p = typeof obj.publisher === 'string' ? ` (${obj.publisher})` : '';
              return `${t}${p}`.trim().slice(0, 180);
            }
            return '';
          })
          .filter(Boolean)
      : [];
    const portfolioTickers = Array.isArray(body.portfolioTickers)
      ? body.portfolioTickers.slice(0, 20).map((t) => String(t).slice(0, 20))
      : [];
    const focusData = body.focus ?? body.focusSummary ?? [];

    try {
      const prompt = [
        'Elabore o Resumo Diário Inteligente do Mercado para um investidor brasileiro.',
        `Manchetes recentes do mercado: ${JSON.stringify(headlines)}.`,
        `Índices globais atuais: ${JSON.stringify(body.indices || {})}.`,
        `Expectativas Boletim Focus BCB: ${JSON.stringify(focusData)}.`,
        `Ativos na carteira do investidor: ${portfolioTickers.join(', ') || 'Carteira diversificada'}.`,
        `Alocação aproximada por classe: ${JSON.stringify(body.allocationSummary || {})}.`,
        'Responda em português brasileiro claro, analítico, direto e educacional, sem recomendações diretas de compra ou venda. Conecte o cenário macro (juros, inflação, câmbio, bolsa global) com o perfil da carteira informada.',
      ].join('\n');

      const cacheSig = `${portfolioTickers.slice(0, 6).join(',')}|${(headlines[0] || '').slice(0, 40)}`;
      const result = await runResilientGeminiJson<Record<string, unknown>>({
        prompt,
        systemInstruction:
          'Você é o estrategista-chefe educacional de uma plataforma brasileira de investimentos. Produza um briefing diário conciso, realista e objetivo baseado exclusivamente nos dados recebidos.',
        cacheKey: `market-briefing:${cacheSig}`,
        cacheTtlMs: 10 * 60 * 1000,
        forceRefresh: Boolean(body.forceRefresh),
        schema: {
          type: 'object',
          properties: {
            headline: {
              type: 'string',
              description: 'Manchete curta de 1 frase sintetizando o dia de mercado.',
            },
            summary: {
              type: 'string',
              description: 'Resumo executivo de 2 a 3 frases conectando Brasil, EUA e juros.',
            },
            sentiment: {
              type: 'string',
              enum: ['Construtivo', 'Neutro', 'Cauteloso', 'Volátil'],
              description: 'Termômetro de humor do mercado hoje.',
            },
            macroHighlights: {
              type: 'array',
              items: { type: 'string' },
              description: '3 pontos-chave objetivos sobre macroeconomia, bolsa e juros.',
            },
            portfolioImpact: {
              type: 'string',
              description:
                'Leitura prática de como o cenário de hoje conversa com os ativos e classes da carteira do investidor.',
            },
            watchToday: {
              type: 'array',
              items: { type: 'string' },
              description: '3 pontos de atenção ou gatilhos para acompanhar nos próximos pregões.',
            },
          },
          required: [
            'headline',
            'summary',
            'sentiment',
            'macroHighlights',
            'portfolioImpact',
            'watchToday',
          ],
        },
      });

      res.json({
        briefing: {
          ...result.data,
          generatedAt: result.generatedAt,
          model: result.model,
          usedFallback: result.usedFallback,
          cached: result.cached,
        },
      });
    } catch (err) {
      const friendly = formatFriendlyAiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  // Server-Side Smart Import Schema Analyzer (POST /api/ai/analyze-import)
  app.post('/api/ai/analyze-import', async (req, res) => {
    const body = req.body as {
      fileName?: unknown;
      fileType?: unknown;
      sheets?: Array<{
        sheetName?: unknown;
        headers?: unknown;
        rowCount?: unknown;
        sampleRows?: unknown;
      }>;
    };

    const fileName =
      typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 120) : 'arquivo';
    const fileType =
      typeof body.fileType === 'string' ? body.fileType.trim().slice(0, 20) : 'csv';

    if (!Array.isArray(body.sheets) || body.sheets.length === 0) {
      res.status(400).json({ error: 'Envie ao menos uma aba ou tabela com amostras para análise.' });
      return;
    }

    const sanitizedSheets = body.sheets.slice(0, 8).map((s, idx) => {
      const sheetName =
        typeof s.sheetName === 'string' && s.sheetName.trim()
          ? s.sheetName.trim().slice(0, 60)
          : `Planilha ${idx + 1}`;
      const headers = Array.isArray(s.headers)
        ? s.headers.slice(0, 40).map((h) => String(h ?? '').trim().slice(0, 80))
        : [];
      const rowCount = typeof s.rowCount === 'number' ? Math.max(0, Math.round(s.rowCount)) : 0;
      const sampleRows = Array.isArray(s.sampleRows)
        ? s.sampleRows.slice(0, 12).map((row) => {
            if (!row || typeof row !== 'object') return {};
            const out: Record<string, string> = {};
            for (const h of headers.slice(0, 24)) {
              const val = (row as Record<string, unknown>)[h];
              if (val !== undefined && val !== null && String(val).trim() !== '') {
                out[h] = String(val).trim().slice(0, 100);
              }
            }
            return out;
          })
        : [];
      return { sheetName, headers, rowCount, sampleRows };
    });

    try {
      const prompt = [
        `Você recebeu a estrutura e amostras do arquivo "${fileName}" (tipo: ${fileType}) exportado pelo investidor.`,
        `Abas / tabelas encontradas: ${JSON.stringify(sanitizedSheets)}`,
        'Identifique a provável origem do arquivo (ex: B3 / Área do Investidor, Investidor10, Kinvo, StatusInvest, nota de corretora ou planilha pessoal) e, para CADA aba, determine:',
        '1) category: "transactions" (negociações/compras/vendas/aportes), "positions" (posição consolidada de carteira/saldos), "dividends" (proventos/dividendos/JCP/rendimentos), "custom_products" (previdência privada VGBL/PGBL, fundos ou renda fixa customizada com curva de juros), ou "ignore" (se for capa/resumo vazio/metadados).',
        '2) columnMap: mapeie cada campo normalizado para o NOME EXATO de uma das colunas presentes em "headers" daquela aba, ou null se a coluna não existir. Nunca invente nomes de colunas que não estejam em headers.',
        '3) defaultAssetClass, defaultTransactionType e currency ("BRL" ou "USD") conforme o conteúdo das amostras.',
        '4) notes: observação curta e prática em português explicando o mapeamento proposto.',
      ].join('\n');

      const result = await runResilientGeminiJson<Record<string, unknown>>({
        prompt,
        systemInstruction:
          'Você é um especialista em integração de dados financeiros brasileiros (B3, CEI/Área do Investidor, Investidor10, StatusInvest, Kinvo, corretoras e previdência privada). Mapeie colunas rigorosamente usando apenas os nomes exatos existentes em headers.',
        schema: {
          type: 'object',
          properties: {
            detectedSource: {
              type: 'string',
              description: 'Origem provável do arquivo (ex: Investidor10, B3, Planilha Pessoal).',
            },
            summary: {
              type: 'string',
              description: 'Resumo curto em 1 a 2 frases do que a IA identificou no arquivo.',
            },
            sheets: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  sheetName: { type: 'string' },
                  category: {
                    type: 'string',
                    enum: ['transactions', 'positions', 'dividends', 'custom_products', 'ignore'],
                  },
                  confidence: {
                    type: 'string',
                    enum: ['alta', 'media', 'baixa'],
                  },
                  notes: { type: 'string' },
                  currency: {
                    type: 'string',
                    enum: ['BRL', 'USD'],
                  },
                  defaultAssetClass: {
                    type: 'string',
                    enum: [
                      'Ações BR',
                      'FIIs',
                      'Stocks EUA',
                      'Tesouro',
                      'Renda Fixa',
                      'Previdência / Outros',
                      'auto',
                    ],
                  },
                  defaultTransactionType: {
                    type: 'string',
                    enum: [
                      'Compra',
                      'Venda',
                      'Aporte',
                      'Retirada',
                      'Dividendo',
                      'Rendimento',
                      'JCP',
                      'Taxa/Corretagem',
                      'auto',
                    ],
                  },
                  columnMap: {
                    type: 'object',
                    properties: {
                      date: { type: ['string', 'null'] },
                      ticker: { type: ['string', 'null'] },
                      name: { type: ['string', 'null'] },
                      type: { type: ['string', 'null'] },
                      assetClass: { type: ['string', 'null'] },
                      quantity: { type: ['string', 'null'] },
                      unitPrice: { type: ['string', 'null'] },
                      totalValue: { type: ['string', 'null'] },
                      fees: { type: ['string', 'null'] },
                      institution: { type: ['string', 'null'] },
                      yieldCurve: { type: ['string', 'null'] },
                      taxRegime: { type: ['string', 'null'] },
                      notes: { type: ['string', 'null'] },
                    },
                    required: [
                      'date',
                      'ticker',
                      'name',
                      'type',
                      'assetClass',
                      'quantity',
                      'unitPrice',
                      'totalValue',
                      'fees',
                      'institution',
                      'yieldCurve',
                      'taxRegime',
                      'notes',
                    ],
                  },
                },
                required: [
                  'sheetName',
                  'category',
                  'confidence',
                  'notes',
                  'currency',
                  'defaultAssetClass',
                  'defaultTransactionType',
                  'columnMap',
                ],
              },
            },
          },
          required: ['detectedSource', 'summary', 'sheets'],
        },
      });

      res.json({
        proposal: result.data,
        model: result.model,
        usedFallback: result.usedFallback,
        generatedAt: result.generatedAt,
      });
    } catch (err) {
      const friendly = formatFriendlyAiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Comprei no Topo server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
