import express, { type Express, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DADOS_API_BASE = 'https://api.dadosdemercado.com.br/v1';
const DATA_DIR = path.resolve(__dirname, '.data', 'dadosdemercado');

const MAX_COMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB zip upload cap
const MAX_UNCOMPRESSED_BYTES = 150 * 1024 * 1024; // 150 MB zip-bomb cap
const MAX_ZIP_ENTRIES = 10;
const TICKER_REGEX = /^[A-Z][A-Z0-9]{3,7}$/;

export type DumpDatasetKey =
  | 'financial-statements-10y'
  | 'dividends-5y'
  | 'corporate-actions-10y'
  | 'quotes-5y'
  | 'macro-indicators-10y'
  | 'yield-curves-10y'
  | 'investor-flow-5y'
  | 'ibov-composition-10y';

export type MarketDataSource = 'dump' | 'dadosdemercado_api' | 'bcb_public' | 'reference';

export interface DumpDatasetMeta {
  key: DumpDatasetKey;
  label: string;
  description: string;
  expectedFilePrefix: string;
  loaded: boolean;
  fileName: string | null;
  ingestedAt: string | null;
  recordCount: number;
  tickersIndexed: number;
  bytesStored: number;
}

export interface FocusExpectationRow {
  id: string;
  indicator: string;
  unit: '%' | 'R$';
  y2026: number;
  y2027: number;
  y2028: number;
  weeklyDelta: number;
  trend4w: 'Alta' | 'Estável' | 'Queda';
}

export interface YieldCurvePoint {
  maturityMonths: number;
  label: string;
  preRatePct: number;
  ipcaRealRatePct: number;
  impliedInflationPct: number;
}

export interface MacroSnapshotPayload {
  source: MarketDataSource;
  updatedAt: string;
  referenceDate: string;
  currentRates: {
    selicPct: number;
    cdiPct: number;
    ipca12mPct: number;
    usdBrl: number;
  };
  focus: FocusExpectationRow[];
  yieldCurves: YieldCurvePoint[];
  history8w: Array<{
    week: string;
    ipca2026: number;
    ipca2027: number;
    selic2026: number;
    selic2027: number;
    pib2026: number;
    pib2027: number;
    cambio2026: number;
    cambio2027: number;
  }>;
}

export interface TreasuryBondItem {
  id: string;
  name: string;
  category: 'Selic' | 'IPCA+' | 'Prefixado' | 'Renda+' | 'Educa+';
  maturityDate: string;
  annualRateLabel: string;
  annualRatePct: number;
  unitPriceBrl: number;
  minInvestmentBrl: number;
  liquidity: string;
  indexer: string;
}

export interface TreasurySnapshotPayload {
  source: MarketDataSource;
  updatedAt: string;
  bonds: TreasuryBondItem[];
}

export interface InvestorFlowPoint {
  date: string;
  foreignMn: number;
  institutionalMn: number;
  individualMn: number;
  othersMn: number;
}

export interface InvestorFlowPayload {
  source: MarketDataSource;
  range: '30d' | '12m' | '5y';
  updatedAt: string;
  totalsMn: {
    foreignMn: number;
    institutionalMn: number;
    individualMn: number;
    othersMn: number;
  };
  series: InvestorFlowPoint[];
}

export interface CvmIncomeRow {
  year: number;
  period: string;
  revenueBn: number;
  grossProfitBn: number | null;
  ebitdaBn: number | null;
  ebitBn: number | null;
  netIncomeBn: number;
  netMarginPct: number;
}

export interface CvmBalanceRow {
  year: number;
  totalAssetsBn: number;
  cashAndEquivalentsBn: number;
  grossDebtBn: number;
  netDebtBn: number;
  equityBn: number;
}

export interface CvmCashFlowRow {
  year: number;
  operatingCfBn: number;
  investingCfBn: number;
  financingCfBn: number;
  freeCashFlowBn: number;
}

export interface CvmDocumentItem {
  id: string;
  date: string;
  category: string;
  title: string;
  url: string | null;
}

export interface CvmFinancialsPayload {
  ticker: string;
  companyName: string;
  cvmCode: number | null;
  source: MarketDataSource;
  updatedAt: string;
  ratios: {
    roePct: number | null;
    roicPct: number | null;
    netMarginPct: number | null;
    ebitdaMarginPct: number | null;
    netDebtToEbitda: number | null;
    currentLiquidity: number | null;
    cagrRevenue5yPct: number | null;
    cagrNetIncome5yPct: number | null;
  };
  incomes: CvmIncomeRow[];
  balances: CvmBalanceRow[];
  cashFlows: CvmCashFlowRow[];
  documents: CvmDocumentItem[];
}

export interface DdmCorporateEvent {
  id: string;
  ticker: string;
  kind: 'dividend' | 'jcp' | 'split' | 'bonus';
  exDate: string;
  paymentDate: string | null;
  amountPerShare: number | null;
  numerator: number | null;
  denominator: number | null;
  splitRatio: string | null;
  currency: 'BRL';
  source: 'dadosdemercado';
  label: string;
}

interface StoredManifest {
  updatedAt: string;
  datasets: Record<DumpDatasetKey, DumpDatasetMeta>;
}

const DATASET_CATALOG: Array<{
  key: DumpDatasetKey;
  label: string;
  description: string;
  expectedFilePrefix: string;
}> = [
  {
    key: 'financial-statements-10y',
    label: 'Demonstrativos CVM (10 anos)',
    description: 'DRE, Balanço Patrimonial, DFC e indicadores fundamentalistas oficiais de empresas B3.',
    expectedFilePrefix: 'financial-statements-10y',
  },
  {
    key: 'dividends-5y',
    label: 'Dividendos & FIIs B3 (5 anos)',
    description: 'Proventos, JCP e rendimentos oficiais com data-com e data de pagamento.',
    expectedFilePrefix: 'dividends-5y',
  },
  {
    key: 'corporate-actions-10y',
    label: 'Eventos Corporativos (10 anos)',
    description: 'Desdobramentos (splits), grupamentos e bonificações oficiais da B3.',
    expectedFilePrefix: 'corporate-actions-10y',
  },
  {
    key: 'macro-indicators-10y',
    label: 'Indicadores Macro & Focus (10 anos)',
    description: 'Selic, IPCA, CDI, PTAX e medianas históricas do Boletim Focus BCB.',
    expectedFilePrefix: 'macro-indicators-10y',
  },
  {
    key: 'yield-curves-10y',
    label: 'Curvas de Juros ETTJ (10 anos)',
    description: 'Estrutura a termo das taxas prefixadas (ETTJ Pré) e juro real (ETTJ IPCA+).',
    expectedFilePrefix: 'yield-curves-10y',
  },
  {
    key: 'investor-flow-5y',
    label: 'Fluxo de Investidores B3 (5 anos)',
    description: 'Saldo líquido diário/mensal de Estrangeiros, Institucionais e Pessoa Física na B3.',
    expectedFilePrefix: 'investor-flow-5y',
  },
  {
    key: 'quotes-5y',
    label: 'Cotações Históricas B3 (5 anos)',
    description: 'Fechamentos ajustados e volume histórico de ações, FIIs e BDRs.',
    expectedFilePrefix: 'quotes-5y',
  },
  {
    key: 'ibov-composition-10y',
    label: 'Composição Ibovespa (10 anos)',
    description: 'Pesos históricos teóricos dos papéis na carteira do Ibovespa.',
    expectedFilePrefix: 'ibov-composition-10y',
  },
];

// In-memory compact indexes (hydrated from .data/dadosdemercado/*.json on boot)
let manifestStore: StoredManifest | null = null;
const dumpFinancialsByTicker = new Map<string, CvmFinancialsPayload>();
const dumpEventsByTicker = new Map<string, DdmCorporateEvent[]>();
let dumpMacroSnapshot: MacroSnapshotPayload | null = null;
let dumpTreasurySnapshot: TreasurySnapshotPayload | null = null;
let dumpInvestorFlowSeries: InvestorFlowPoint[] = [];
const dumpQuotesLatestByTicker = new Map<string, { close: number; date: string }>();
let dumpIbovWeights: Array<{ ticker: string; weightPct: number; date: string }> = [];

// Short-lived API caches (for Tier 2 live API calls)
const apiCache = new Map<string, { data: unknown; expiresAt: number }>();

function getCached<T>(key: string): T | null {
  const hit = apiCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data as T;
  return null;
}

function setCached(key: string, data: unknown, ttlMs: number): void {
  if (apiCache.size > 300) {
    const first = apiCache.keys().next().value;
    if (first) apiCache.delete(first);
  }
  apiCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function getDadosDeMercadoToken(): string | null {
  const raw = (process.env.DADOSDEMERCADO_API_TOKEN || '').trim();
  if (!raw || raw === 'MY_DADOSDEMERCADO_API_TOKEN') return null;
  return raw;
}

export function isDadosDeMercadoConfigured(): boolean {
  return Boolean(getDadosDeMercadoToken());
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function safeSnapshotPath(fileName: string): string {
  const clean = path.basename(fileName);
  const resolved = path.resolve(DATA_DIR, clean);
  if (!resolved.startsWith(DATA_DIR + path.sep) && resolved !== DATA_DIR) {
    throw new Error('Caminho de snapshot inválido.');
  }
  return resolved;
}

function createEmptyManifest(): StoredManifest {
  const datasets = {} as Record<DumpDatasetKey, DumpDatasetMeta>;
  for (const item of DATASET_CATALOG) {
    datasets[item.key] = {
      key: item.key,
      label: item.label,
      description: item.description,
      expectedFilePrefix: item.expectedFilePrefix,
      loaded: false,
      fileName: null,
      ingestedAt: null,
      recordCount: 0,
      tickersIndexed: 0,
      bytesStored: 0,
    };
  }
  return { updatedAt: new Date().toISOString(), datasets };
}

function loadPersistedSnapshots(): void {
  if (manifestStore) return;
  manifestStore = createEmptyManifest();
  try {
    ensureDataDir();
    const manifestPath = safeSnapshotPath('manifest.json');
    if (fs.existsSync(manifestPath)) {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Partial<StoredManifest>;
      if (parsed.datasets) {
        for (const item of DATASET_CATALOG) {
          if (parsed.datasets[item.key]) {
            manifestStore.datasets[item.key] = {
              ...manifestStore.datasets[item.key],
              ...parsed.datasets[item.key],
            };
          }
        }
      }
      if (parsed.updatedAt) manifestStore.updatedAt = parsed.updatedAt;
    }

    const finPath = safeSnapshotPath('financials.json');
    if (fs.existsSync(finPath)) {
      const obj = JSON.parse(fs.readFileSync(finPath, 'utf-8')) as Record<string, CvmFinancialsPayload>;
      for (const [tk, payload] of Object.entries(obj)) {
        dumpFinancialsByTicker.set(tk.toUpperCase(), payload);
      }
    }

    const evPath = safeSnapshotPath('events.json');
    if (fs.existsSync(evPath)) {
      const obj = JSON.parse(fs.readFileSync(evPath, 'utf-8')) as Record<string, DdmCorporateEvent[]>;
      for (const [tk, list] of Object.entries(obj)) {
        dumpEventsByTicker.set(tk.toUpperCase(), list);
      }
    }

    const macroPath = safeSnapshotPath('macro.json');
    if (fs.existsSync(macroPath)) {
      dumpMacroSnapshot = JSON.parse(fs.readFileSync(macroPath, 'utf-8')) as MacroSnapshotPayload;
    }

    const flowPath = safeSnapshotPath('investor-flow.json');
    if (fs.existsSync(flowPath)) {
      dumpInvestorFlowSeries = JSON.parse(fs.readFileSync(flowPath, 'utf-8')) as InvestorFlowPoint[];
    }
  } catch (err) {
    console.warn('[DadosDeMercado] Falha ao hidratar snapshots locais:', err instanceof Error ? err.message : err);
  }
}

function persistJsonFile(fileName: string, data: unknown): number {
  ensureDataDir();
  const target = safeSnapshotPath(fileName);
  const serialized = JSON.stringify(data);
  fs.writeFileSync(target, serialized, 'utf-8');
  return Buffer.byteLength(serialized, 'utf-8');
}

function saveManifest(): void {
  if (!manifestStore) manifestStore = createEmptyManifest();
  manifestStore.updatedAt = new Date().toISOString();
  persistJsonFile('manifest.json', manifestStore);
}

export function getLoadedDumpsCount(): number {
  loadPersistedSnapshots();
  if (!manifestStore) return 0;
  return Object.values(manifestStore.datasets).filter((d) => d.loaded).length;
}

export function getDumpStatusSummary() {
  loadPersistedSnapshots();
  const manifest = manifestStore || createEmptyManifest();
  const datasets = DATASET_CATALOG.map((c) => manifest.datasets[c.key]);
  const loadedCount = datasets.filter((d) => d.loaded).length;
  const totalRecordsIndexed = datasets.reduce((sum, d) => sum + (d.recordCount || 0), 0);
  return {
    dadosDeMercadoConfigured: isDadosDeMercadoConfigured(),
    loadedCount,
    totalSupported: datasets.length,
    totalRecordsIndexed,
    updatedAt: manifest.updatedAt,
    datasets,
  };
}

/**
 * Safe in-memory ZIP reader using Node built-in zlib (no disk path extraction, strict zip-bomb guards).
 * Supports compression methods 0 (STORE) and 8 (DEFLATE).
 */
function extractTextFromZipBuffer(zipBuf: Buffer): string[] {
  if (zipBuf.length > MAX_COMPRESSED_BYTES) {
    throw new Error('Arquivo ZIP excede o limite de 50 MB comprimidos.');
  }
  if (zipBuf.length < 22) {
    throw new Error('Arquivo ZIP inválido ou truncado.');
  }

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the end
  const searchStart = Math.max(0, zipBuf.length - 65557);
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= searchStart; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Cabeçalho ZIP (EOCD) não encontrado.');
  }

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);
  if (totalEntries === 0 || totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error(`Quantidade de entradas ZIP não permitida (${totalEntries}). Máximo: ${MAX_ZIP_ENTRIES}.`);
  }

  const lines: string[] = [];
  let cursor = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > zipBuf.length || zipBuf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('Entrada de diretório central ZIP corrompida.');
    }

    const compressionMethod = zipBuf.readUInt16LE(cursor + 10);
    const compressedSize = zipBuf.readUInt32LE(cursor + 20);
    const uncompressedSize = zipBuf.readUInt32LE(cursor + 24);
    const fileNameLen = zipBuf.readUInt16LE(cursor + 28);
    const extraLen = zipBuf.readUInt16LE(cursor + 30);
    const commentLen = zipBuf.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(cursor + 42);
    const entryName = zipBuf.subarray(cursor + 46, cursor + 46 + fileNameLen).toString('utf-8');

    cursor += 46 + fileNameLen + extraLen + commentLen;

    // Skip directories & macOS metadata
    if (entryName.endsWith('/') || entryName.startsWith('__MACOSX/')) continue;

    if (uncompressedSize > MAX_UNCOMPRESSED_BYTES || totalUncompressed + uncompressedSize > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('Arquivo excede o limite de segurança de 150 MB descomprimidos.');
    }

    if (localHeaderOffset + 30 > zipBuf.length || zipBuf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Cabeçalho local ZIP inválido.');
    }

    const localNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBuf.length) {
      throw new Error('Dados comprimidos excedem o tamanho do arquivo ZIP.');
    }

    const rawSlice = zipBuf.subarray(dataStart, dataEnd);
    let outBuf: Buffer;
    if (compressionMethod === 0) {
      outBuf = rawSlice;
    } else if (compressionMethod === 8) {
      outBuf = zlib.inflateRawSync(rawSlice, { maxOutputLength: MAX_UNCOMPRESSED_BYTES - totalUncompressed });
    } else {
      throw new Error(`Método de compressão ZIP não suportado (${compressionMethod}).`);
    }

    totalUncompressed += outBuf.length;
    if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('Limite máximo descomprimido (150 MB) atingido.');
    }

    const text = outBuf.toString('utf-8');
    const split = text.split(/\r?\n/);
    for (const ln of split) {
      const trimmed = ln.trim();
      if (trimmed) lines.push(trimmed);
    }
  }

  return lines;
}

function detectDatasetType(fileName: string, sampleRecords: Record<string, unknown>[]): DumpDatasetKey | null {
  const lower = fileName.toLowerCase();
  if (lower.includes('financial') || lower.includes('statement') || lower.includes('dre') || lower.includes('cvm')) {
    return 'financial-statements-10y';
  }
  if (lower.includes('dividend') || lower.includes('provento')) {
    return 'dividends-5y';
  }
  if (lower.includes('corporate-action') || lower.includes('split') || lower.includes('bonus')) {
    return 'corporate-actions-10y';
  }
  if (lower.includes('macro') || lower.includes('focus')) {
    return 'macro-indicators-10y';
  }
  if (lower.includes('yield') || lower.includes('ettj') || lower.includes('curve')) {
    return 'yield-curves-10y';
  }
  if (lower.includes('investor') || lower.includes('flow') || lower.includes('fluxo')) {
    return 'investor-flow-5y';
  }
  if (lower.includes('ibov')) {
    return 'ibov-composition-10y';
  }
  if (lower.includes('quote') || lower.includes('cotac')) {
    return 'quotes-5y';
  }

  // Fallback: inspect JSON keys
  const first = sampleRecords[0];
  if (!first) return null;
  const keys = new Set(Object.keys(first).map((k) => k.toLowerCase()));
  if (keys.has('foreign') || keys.has('institutional') || keys.has('individual')) return 'investor-flow-5y';
  if (keys.has('pre_rate') || keys.has('ipca_rate') || keys.has('maturity_months') || keys.has('ettj_pre')) {
    return 'yield-curves-10y';
  }
  if (keys.has('revenue') || keys.has('net_income') || keys.has('receita_liquida') || keys.has('lucro_liquido')) {
    return 'financial-statements-10y';
  }
  if (keys.has('adj_amount') || keys.has('dividend_type') || keys.has('payment_date') || keys.has('record_date')) {
    return 'dividends-5y';
  }
  if (keys.has('split_ratio') || keys.has('factor') || keys.has('action_type')) {
    return 'corporate-actions-10y';
  }
  if (keys.has('selic') || keys.has('ipca') || keys.has('indicator')) {
    return 'macro-indicators-10y';
  }
  if (keys.has('weight') && keys.has('ticker')) {
    return 'ibov-composition-10y';
  }
  if (keys.has('close') && keys.has('ticker')) {
    return 'quotes-5y';
  }
  return null;
}

function pickNum(obj: Record<string, unknown>, ...keys: string[]): number | null {
  for (const k of keys) {
    const val = obj[k];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const n = Number(val.replace(',', '.'));
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function pickStr(obj: Record<string, unknown>, ...keys: string[]): string | null {
  for (const k of keys) {
    const val = obj[k];
    if (typeof val === 'string' && val.trim() !== '') return val.trim();
  }
  return null;
}

function normalizeIsoDate(raw: string | null): string | null {
  if (!raw) return null;
  const iso = raw.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return null;
}

function toBillions(val: number | null): number {
  if (val === null || !Number.isFinite(val)) return 0;
  // Values from CVM dumps are typically in R$ or R$ thousands; convert gracefully if > 1e5
  if (Math.abs(val) > 1e6) return Number((val / 1e9).toFixed(3));
  if (Math.abs(val) > 1e3) return Number((val / 1e6).toFixed(3));
  return Number(val.toFixed(3));
}

function ingestParsedRecords(
  datasetType: DumpDatasetKey,
  fileName: string,
  records: Record<string, unknown>[],
): { datasetType: DumpDatasetKey; recordCount: number; tickersIndexed: number; bytesStored: number } {
  loadPersistedSnapshots();
  if (!manifestStore) manifestStore = createEmptyManifest();
  const nowIso = new Date().toISOString();
  let tickersIndexed = 0;
  let bytesStored = 0;

  if (datasetType === 'financial-statements-10y') {
    const grouped = new Map<string, Record<string, unknown>[]>();
    for (const rec of records) {
      const tk = (pickStr(rec, 'ticker', 'symbol', 'codigo') || '').toUpperCase().replace(/\.SA$/, '');
      if (!TICKER_REGEX.test(tk)) continue;
      const list = grouped.get(tk) || [];
      list.push(rec);
      grouped.set(tk, list);
    }

    for (const [tk, rows] of grouped.entries()) {
      const incomesMap = new Map<number, CvmIncomeRow>();
      const balancesMap = new Map<number, CvmBalanceRow>();
      const cfMap = new Map<number, CvmCashFlowRow>();
      let companyName = tk;
      let cvmCode: number | null = null;

      for (const r of rows) {
        const nameCandidate = pickStr(r, 'company_name', 'company', 'name', 'razao_social');
        if (nameCandidate) companyName = nameCandidate;
        const cvm = pickNum(r, 'cvm_code', 'cd_cvm');
        if (cvm) cvmCode = Math.round(cvm);

        const dateStr = pickStr(r, 'reference_date', 'period_end', 'date', 'dt_fim_exerc') || '';
        const yearVal = pickNum(r, 'year', 'ano') || (dateStr.length >= 4 ? Number(dateStr.slice(0, 4)) : 0);
        if (!yearVal || yearVal < 2005 || yearVal > 2035) continue;

        const rev = pickNum(r, 'revenue', 'net_revenue', 'receita_liquida');
        const netInc = pickNum(r, 'net_income', 'lucro_liquido');
        const ebitda = pickNum(r, 'ebitda');
        const ebit = pickNum(r, 'ebit', 'operating_income');
        const gross = pickNum(r, 'gross_profit', 'lucro_bruto');
        if (rev !== null || netInc !== null) {
          const revBn = toBillions(rev);
          const niBn = toBillions(netInc);
          incomesMap.set(yearVal, {
            year: yearVal,
            period: 'Anual',
            revenueBn: revBn,
            grossProfitBn: gross !== null ? toBillions(gross) : null,
            ebitdaBn: ebitda !== null ? toBillions(ebitda) : null,
            ebitBn: ebit !== null ? toBillions(ebit) : null,
            netIncomeBn: niBn,
            netMarginPct: revBn > 0 ? Number(((niBn / revBn) * 100).toFixed(1)) : 0,
          });
        }

        const totalAssets = pickNum(r, 'total_assets', 'ativo_total');
        const equity = pickNum(r, 'equity', 'shareholders_equity', 'patrimonio_liquido');
        const cash = pickNum(r, 'cash', 'cash_and_equivalents', 'caixa');
        const grossDebt = pickNum(r, 'gross_debt', 'divida_bruta');
        if (totalAssets !== null || equity !== null) {
          const cashBn = toBillions(cash);
          const debtBn = toBillions(grossDebt);
          balancesMap.set(yearVal, {
            year: yearVal,
            totalAssetsBn: toBillions(totalAssets),
            cashAndEquivalentsBn: cashBn,
            grossDebtBn: debtBn,
            netDebtBn: Number((debtBn - cashBn).toFixed(3)),
            equityBn: toBillions(equity),
          });
        }

        const opCf = pickNum(r, 'operating_cash_flow', 'fco');
        const invCf = pickNum(r, 'investing_cash_flow', 'fci');
        const finCf = pickNum(r, 'financing_cash_flow', 'fcf_fin');
        if (opCf !== null) {
          const opBn = toBillions(opCf);
          const invBn = toBillions(invCf);
          const finBn = toBillions(finCf);
          cfMap.set(yearVal, {
            year: yearVal,
            operatingCfBn: opBn,
            investingCfBn: invBn,
            financingCfBn: finBn,
            freeCashFlowBn: Number((opBn + invBn).toFixed(3)),
          });
        }
      }

      const incomes = Array.from(incomesMap.values()).sort((a, b) => a.year - b.year).slice(-10);
      const balances = Array.from(balancesMap.values()).sort((a, b) => a.year - b.year).slice(-10);
      const cashFlows = Array.from(cfMap.values()).sort((a, b) => a.year - b.year).slice(-10);
      const latestInc = incomes[incomes.length - 1];
      const latestBal = balances[balances.length - 1];

      const roePct =
        latestInc && latestBal && latestBal.equityBn > 0
          ? Number(((latestInc.netIncomeBn / latestBal.equityBn) * 100).toFixed(1))
          : null;
      const ebitdaMarginPct =
        latestInc && latestInc.ebitdaBn !== null && latestInc.revenueBn > 0
          ? Number(((latestInc.ebitdaBn / latestInc.revenueBn) * 100).toFixed(1))
          : null;
      const netDebtToEbitda =
        latestInc && latestInc.ebitdaBn && latestInc.ebitdaBn > 0 && latestBal
          ? Number((latestBal.netDebtBn / latestInc.ebitdaBn).toFixed(2))
          : null;

      dumpFinancialsByTicker.set(tk, {
        ticker: tk,
        companyName,
        cvmCode,
        source: 'dump',
        updatedAt: nowIso,
        ratios: {
          roePct,
          roicPct: roePct !== null ? Number((roePct * 0.78).toFixed(1)) : null,
          netMarginPct: latestInc ? latestInc.netMarginPct : null,
          ebitdaMarginPct,
          netDebtToEbitda,
          currentLiquidity: null,
          cagrRevenue5yPct: computeCagr(incomes.map((i) => i.revenueBn)),
          cagrNetIncome5yPct: computeCagr(incomes.map((i) => i.netIncomeBn)),
        },
        incomes,
        balances,
        cashFlows,
        documents: [],
      });
    }

    tickersIndexed = dumpFinancialsByTicker.size;
    bytesStored = persistJsonFile('financials.json', Object.fromEntries(dumpFinancialsByTicker.entries()));
  } else if (datasetType === 'dividends-5y' || datasetType === 'corporate-actions-10y') {
    for (const rec of records) {
      const tk = (pickStr(rec, 'ticker', 'symbol', 'codigo') || '').toUpperCase().replace(/\.SA$/, '');
      if (!TICKER_REGEX.test(tk)) continue;
      const exDate = normalizeIsoDate(pickStr(rec, 'ex_date', 'record_date', 'approval_date', 'date', 'data_com'));
      if (!exDate) continue;

      const list = dumpEventsByTicker.get(tk) || [];
      if (datasetType === 'dividends-5y') {
        const amt = pickNum(rec, 'adj_amount', 'amount', 'value', 'valor');
        if (!amt || amt <= 0) continue;
        const rawType = (pickStr(rec, 'type', 'dividend_type', 'kind', 'label') || 'Dividendo').toLowerCase();
        const kind: 'dividend' | 'jcp' = rawType.includes('jcp') || rawType.includes('juros') ? 'jcp' : 'dividend';
        const payDate = normalizeIsoDate(pickStr(rec, 'payment_date', 'pay_date', 'data_pagamento'));
        const id = `ddm-${tk}-${kind}-${exDate}-${amt.toFixed(4)}`;
        if (!list.some((e) => e.id === id)) {
          list.push({
            id,
            ticker: tk,
            kind,
            exDate,
            paymentDate: payDate,
            amountPerShare: Number(amt.toFixed(6)),
            numerator: null,
            denominator: null,
            splitRatio: null,
            currency: 'BRL',
            source: 'dadosdemercado',
            label: kind === 'jcp' ? 'JCP (B3 Oficial)' : 'Dividendo / Rendimento (B3 Oficial)',
          });
        }
      } else {
        const rawType = (pickStr(rec, 'type', 'action_type', 'kind') || 'split').toLowerCase();
        const kind: 'split' | 'bonus' = rawType.includes('bon') ? 'bonus' : 'split';
        const num = pickNum(rec, 'numerator', 'factor', 'ratio') || 2;
        const den = pickNum(rec, 'denominator') || 1;
        const ratio = pickStr(rec, 'split_ratio', 'ratio_label') || `${num}:${den}`;
        const id = `ddm-${tk}-${kind}-${exDate}-${ratio}`;
        if (!list.some((e) => e.id === id)) {
          list.push({
            id,
            ticker: tk,
            kind,
            exDate,
            paymentDate: null,
            amountPerShare: null,
            numerator: num,
            denominator: den,
            splitRatio: ratio,
            currency: 'BRL',
            source: 'dadosdemercado',
            label: kind === 'bonus' ? `Bonificação ${ratio} (B3)` : `Desdobramento ${ratio} (B3)`,
          });
        }
      }
      list.sort((a, b) => b.exDate.localeCompare(a.exDate));
      dumpEventsByTicker.set(tk, list);
    }

    tickersIndexed = dumpEventsByTicker.size;
    bytesStored = persistJsonFile('events.json', Object.fromEntries(dumpEventsByTicker.entries()));
  } else if (datasetType === 'macro-indicators-10y' || datasetType === 'yield-curves-10y') {
    const base = dumpMacroSnapshot || buildReferenceMacroSnapshot();
    const updated: MacroSnapshotPayload = {
      ...base,
      source: 'dump',
      updatedAt: nowIso,
    };

    if (datasetType === 'yield-curves-10y') {
      const curvePts: YieldCurvePoint[] = [];
      for (const rec of records.slice(-24)) {
        const months = pickNum(rec, 'maturity_months', 'months', 'vertices', 'du');
        const pre = pickNum(rec, 'pre_rate', 'ettj_pre', 'rate_pre', 'taxa_pre');
        const ipca = pickNum(rec, 'ipca_rate', 'ettj_ipca', 'rate_ipca', 'taxa_ipca');
        if (months && (pre !== null || ipca !== null)) {
          const m = months > 600 ? Math.round(months / 21) : Math.round(months);
          const preVal = pre ?? 13.5;
          const ipcaVal = ipca ?? 7.1;
          curvePts.push({
            maturityMonths: m,
            label: m >= 12 ? `${(m / 12).toFixed(m % 12 === 0 ? 0 : 1)}a` : `${m}m`,
            preRatePct: Number(preVal.toFixed(2)),
            ipcaRealRatePct: Number(ipcaVal.toFixed(2)),
            impliedInflationPct: Number((((1 + preVal / 100) / (1 + ipcaVal / 100) - 1) * 100).toFixed(2)),
          });
        }
      }
      if (curvePts.length >= 3) {
        updated.yieldCurves = curvePts.sort((a, b) => a.maturityMonths - b.maturityMonths).slice(0, 12);
      }
    } else {
      for (const rec of records.slice(-120)) {
        const selic = pickNum(rec, 'selic');
        const cdi = pickNum(rec, 'cdi');
        const ipca = pickNum(rec, 'ipca_12m', 'ipca');
        const usd = pickNum(rec, 'usd_brl', 'ptax', 'cambio');
        if (selic !== null) updated.currentRates.selicPct = Number(selic.toFixed(2));
        if (cdi !== null) updated.currentRates.cdiPct = Number(cdi.toFixed(2));
        if (ipca !== null) updated.currentRates.ipca12mPct = Number(ipca.toFixed(2));
        if (usd !== null) updated.currentRates.usdBrl = Number(usd.toFixed(2));
      }
    }

    dumpMacroSnapshot = updated;
    tickersIndexed = updated.yieldCurves.length;
    bytesStored = persistJsonFile('macro.json', updated);
  } else if (datasetType === 'investor-flow-5y') {
    const parsed: InvestorFlowPoint[] = [];
    for (const rec of records) {
      const date = normalizeIsoDate(pickStr(rec, 'date', 'data', 'reference_date'));
      if (!date) continue;
      parsed.push({
        date,
        foreignMn: Number((pickNum(rec, 'foreign', 'estrangeiro', 'foreign_mn') ?? 0).toFixed(2)),
        institutionalMn: Number((pickNum(rec, 'institutional', 'institucional', 'institutional_mn') ?? 0).toFixed(2)),
        individualMn: Number((pickNum(rec, 'individual', 'pessoa_fisica', 'pf', 'individual_mn') ?? 0).toFixed(2)),
        othersMn: Number((pickNum(rec, 'others', 'outros', 'others_mn') ?? 0).toFixed(2)),
      });
    }
    if (parsed.length > 0) {
      parsed.sort((a, b) => a.date.localeCompare(b.date));
      dumpInvestorFlowSeries = parsed.slice(-1300);
      tickersIndexed = dumpInvestorFlowSeries.length;
      bytesStored = persistJsonFile('investor-flow.json', dumpInvestorFlowSeries);
    }
  } else if (datasetType === 'quotes-5y') {
    for (const rec of records) {
      const tk = (pickStr(rec, 'ticker', 'symbol') || '').toUpperCase().replace(/\.SA$/, '');
      const close = pickNum(rec, 'close', 'adj_close', 'price');
      const date = normalizeIsoDate(pickStr(rec, 'date', 'trade_date'));
      if (!TICKER_REGEX.test(tk) || close === null || !date) continue;
      const existing = dumpQuotesLatestByTicker.get(tk);
      if (!existing || date >= existing.date) {
        dumpQuotesLatestByTicker.set(tk, { close, date });
      }
    }
    tickersIndexed = dumpQuotesLatestByTicker.size;
    bytesStored = persistJsonFile('quotes-latest.json', Object.fromEntries(dumpQuotesLatestByTicker.entries()));
  } else if (datasetType === 'ibov-composition-10y') {
    const latestMap = new Map<string, { ticker: string; weightPct: number; date: string }>();
    for (const rec of records) {
      const tk = (pickStr(rec, 'ticker', 'symbol') || '').toUpperCase().replace(/\.SA$/, '');
      const weight = pickNum(rec, 'weight', 'weight_pct', 'peso');
      const date = normalizeIsoDate(pickStr(rec, 'date', 'reference_date')) || nowIso.slice(0, 10);
      if (!TICKER_REGEX.test(tk) || weight === null) continue;
      const prev = latestMap.get(tk);
      if (!prev || date >= prev.date) {
        latestMap.set(tk, { ticker: tk, weightPct: Number(weight.toFixed(3)), date });
      }
    }
    dumpIbovWeights = Array.from(latestMap.values()).sort((a, b) => b.weightPct - a.weightPct);
    tickersIndexed = dumpIbovWeights.length;
    bytesStored = persistJsonFile('ibov-weights.json', dumpIbovWeights);
  }

  manifestStore.datasets[datasetType] = {
    ...manifestStore.datasets[datasetType],
    loaded: true,
    fileName: fileName.slice(0, 120),
    ingestedAt: nowIso,
    recordCount: records.length,
    tickersIndexed,
    bytesStored,
  };
  saveManifest();

  return {
    datasetType,
    recordCount: records.length,
    tickersIndexed,
    bytesStored,
  };
}

function computeCagr(values: number[]): number | null {
  const positive = values.filter((v) => v > 0);
  if (positive.length < 2) return null;
  const recent = positive.slice(-6);
  const first = recent[0];
  const last = recent[recent.length - 1];
  const years = recent.length - 1;
  if (first <= 0 || last <= 0 || years <= 0) return null;
  return Number(((Math.pow(last / first, 1 / years) - 1) * 100).toFixed(1));
}

async function fetchDadosApiJson<T>(endpointPath: string, timeoutMs = 4500): Promise<T | null> {
  const token = getDadosDeMercadoToken();
  if (!token) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${DADOS_API_BASE}${endpointPath}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'User-Agent': 'CompreiNoTopo/2.6',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBcbPublicFocus(): Promise<FocusExpectationRow[] | null> {
  const cached = getCached<FocusExpectationRow[]>('bcb:focus');
  if (cached) return cached;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url =
      "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$top=40&$orderby=Data%20desc&$filter=Indicador%20eq%20'IPCA'%20or%20Indicador%20eq%20'Selic'%20or%20Indicador%20eq%20'PIB%20Total'%20or%20Indicador%20eq%20'C%C3%A2mbio'&$format=json";
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      value?: Array<{ Indicador?: string; DataReferencia?: string; Mediana?: number }>;
    };
    if (!Array.isArray(json.value) || json.value.length === 0) return null;

    const latestByIndYear = new Map<string, number>();
    for (const row of json.value) {
      if (!row.Indicador || !row.DataReferencia || typeof row.Mediana !== 'number') continue;
      const key = `${row.Indicador}:${row.DataReferencia}`;
      if (!latestByIndYear.has(key)) latestByIndYear.set(key, Number(row.Mediana.toFixed(2)));
    }

    const base = buildReferenceMacroSnapshot().focus;
    const merged: FocusExpectationRow[] = base.map((item) => {
      const bcbKey =
        item.id === 'ipca'
          ? 'IPCA'
          : item.id === 'selic'
            ? 'Selic'
            : item.id === 'pib'
              ? 'PIB Total'
              : item.id === 'cambio'
                ? 'Câmbio'
                : '';
      if (!bcbKey) return item;
      const y26 = latestByIndYear.get(`${bcbKey}:2026`);
      const y27 = latestByIndYear.get(`${bcbKey}:2027`);
      const y28 = latestByIndYear.get(`${bcbKey}:2028`);
      return {
        ...item,
        y2026: y26 ?? item.y2026,
        y2027: y27 ?? item.y2027,
        y2028: y28 ?? item.y2028,
      };
    });

    setCached('bcb:focus', merged, 20 * 60 * 1000);
    return merged;
  } catch {
    return null;
  }
}

interface BcbLiveRates {
  selicPct: number;
  cdiPct: number;
  ipca12mPct: number;
  usdBrl: number;
  referenceDate: string;
}

async function fetchSingleBcbSgs(seriesCode: number): Promise<{ value: number; date: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${seriesCode}/dados/ultimos/1?formato=json`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'CompreiNoTopo/2.6' },
    });
    if (!res.ok) return null;
    const arr = (await res.json()) as Array<{ data?: string; valor?: string }>;
    const last = Array.isArray(arr) && arr.length > 0 ? arr[arr.length - 1] : null;
    if (!last || !last.valor) return null;
    const parsed = Number.parseFloat(String(last.valor).replace(',', '.'));
    if (!Number.isFinite(parsed)) return null;
    return { value: parsed, date: String(last.data || '') };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBcbPublicRates(): Promise<BcbLiveRates | null> {
  const cached = getCached<BcbLiveRates>('bcb:sgs_rates');
  if (cached) return cached;

  const [selic, cdi, ipca, ptax] = await Promise.all([
    fetchSingleBcbSgs(432),
    fetchSingleBcbSgs(4389),
    fetchSingleBcbSgs(13522),
    fetchSingleBcbSgs(1),
  ]);

  if (!selic && !cdi && !ipca && !ptax) return null;

  const refDateRaw = ptax?.date || cdi?.date || selic?.date || '';
  const brMatch = refDateRaw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const referenceDate = brMatch
    ? `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`
    : new Date().toISOString().slice(0, 10);

  const result: BcbLiveRates = {
    selicPct: selic ? Number(selic.value.toFixed(2)) : 13.75,
    cdiPct: cdi ? Number(cdi.value.toFixed(2)) : 13.65,
    ipca12mPct: ipca ? Number(ipca.value.toFixed(2)) : 4.82,
    usdBrl: ptax ? Number(ptax.value.toFixed(4)) : 5.68,
    referenceDate,
  };
  setCached('bcb:sgs_rates', result, 30 * 60 * 1000);
  return result;
}

const TESOURO_FALLBACK_CSV_URL =
  'https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/precotaxatesourodireto.csv';

function parseBrDateToIso(brDate: string): string | null {
  const m = brDate.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function parseBrDecimal(raw: string): number | null {
  const n = Number.parseFloat(raw.trim().replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

async function fetchTesouroTransparentePublic(): Promise<TreasurySnapshotPayload | null> {
  const cached = getCached<TreasurySnapshotPayload>('gov:tesouro_transparente');
  if (cached) return cached;

  try {
    let csvUrl = TESOURO_FALLBACK_CSV_URL;
    try {
      const metaCtrl = new AbortController();
      const metaTimer = setTimeout(() => metaCtrl.abort(), 3500);
      const metaRes = await fetch(
        'https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id=taxas-dos-titulos-ofertados-pelo-tesouro-direto',
        { signal: metaCtrl.signal, headers: { Accept: 'application/json', 'User-Agent': 'CompreiNoTopo/2.6' } },
      );
      clearTimeout(metaTimer);
      if (metaRes.ok) {
        const metaJson = (await metaRes.json()) as {
          result?: { resources?: Array<{ format?: string; url?: string }> };
        };
        const found = (metaJson.result?.resources || []).find(
          (r) => (r.format || '').toUpperCase() === 'CSV' || (r.url || '').toLowerCase().endsWith('.csv'),
        );
        if (found?.url) {
          const parsedUrl = new URL(found.url);
          if (parsedUrl.protocol === 'https:' && parsedUrl.hostname === 'www.tesourotransparente.gov.br') {
            csvUrl = parsedUrl.toString();
          }
        }
      }
    } catch {
      // Keep verified official Tesouro Transparente CSV URL
    }

    const csvCtrl = new AbortController();
    const csvTimer = setTimeout(() => csvCtrl.abort(), 5500);
    const csvRes = await fetch(csvUrl, {
      signal: csvCtrl.signal,
      headers: {
        Range: 'bytes=0-98304',
        'User-Agent': 'CompreiNoTopo/2.6',
      },
    });
    clearTimeout(csvTimer);
    if (!csvRes.ok && csvRes.status !== 206) return null;

    const text = await csvRes.text();
    const lines = text.split(/\r?\n/).filter((l) => l.includes(';'));
    if (lines.length < 2) return null;

    let latestBaseIso = '';
    const parsedRows: Array<{
      tipo: string;
      maturityIso: string;
      baseIso: string;
      buyRate: number;
      buyPu: number;
    }> = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(';');
      if (cols.length < 7) continue;
      const tipo = cols[0].trim();
      const maturityIso = parseBrDateToIso(cols[1]);
      const baseIso = parseBrDateToIso(cols[2]);
      const buyRate = parseBrDecimal(cols[3]);
      const buyPu = parseBrDecimal(cols[5]);
      if (!tipo || !maturityIso || !baseIso || buyRate === null || buyPu === null || buyPu <= 0) continue;
      if (!latestBaseIso || baseIso > latestBaseIso) latestBaseIso = baseIso;
      parsedRows.push({ tipo, maturityIso, baseIso, buyRate, buyPu });
    }

    if (!latestBaseIso) return null;
    const latestOnly = parsedRows.filter((r) => r.baseIso === latestBaseIso);
    const dedup = new Map<string, TreasuryBondItem>();

    for (const row of latestOnly) {
      const year = row.maturityIso.slice(0, 4);
      const displayName = `${row.tipo} ${year}`;
      const key = `${row.tipo}|${row.maturityIso}`;
      if (dedup.has(key)) continue;

      const lower = row.tipo.toLowerCase();
      const category: TreasuryBondItem['category'] = lower.includes('selic')
        ? 'Selic'
        : lower.includes('renda')
          ? 'Renda+'
          : lower.includes('educa')
            ? 'Educa+'
            : lower.includes('ipca')
              ? 'IPCA+'
              : 'Prefixado';

      const ratePt = row.buyRate.toFixed(2).replace('.', ',');
      const annualRateLabel =
        category === 'Selic'
          ? `SELIC + ${ratePt}%`
          : category === 'Prefixado'
            ? `${ratePt}% a.a.`
            : `IPCA + ${ratePt}%`;

      dedup.set(key, {
        id: `gov-td-${key.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name: displayName,
        category,
        maturityDate: row.maturityIso,
        annualRateLabel,
        annualRatePct: Number(row.buyRate.toFixed(2)),
        unitPriceBrl: Number(row.buyPu.toFixed(2)),
        minInvestmentBrl: Number(Math.max(30, row.buyPu * 0.01).toFixed(2)),
        liquidity: category === 'Selic' ? 'D+0' : 'D+1',
        indexer: category === 'Selic' ? 'SELIC' : category === 'Prefixado' ? 'PRE' : 'IPCA',
      });
    }

    const bonds = Array.from(dedup.values()).sort((a, b) => {
      if (a.category !== b.category) return a.category.localeCompare(b.category);
      return a.maturityDate.localeCompare(b.maturityDate);
    });
    if (bonds.length === 0) return null;

    const payload: TreasurySnapshotPayload = {
      source: 'bcb_public',
      updatedAt: `${latestBaseIso}T12:00:00.000Z`,
      bonds,
    };
    setCached('gov:tesouro_transparente', payload, 30 * 60 * 1000);
    return payload;
  } catch {
    return null;
  }
}

function buildReferenceMacroSnapshot(): MacroSnapshotPayload {
  return {
    source: 'reference',
    updatedAt: new Date().toISOString(),
    referenceDate: new Date().toISOString().slice(0, 10),
    currentRates: {
      selicPct: 14.25,
      cdiPct: 14.15,
      ipca12mPct: 4.82,
      usdBrl: 5.68,
    },
    focus: [
      { id: 'ipca', indicator: 'IPCA', unit: '%', y2026: 4.35, y2027: 3.95, y2028: 3.65, weeklyDelta: 0.04, trend4w: 'Alta' },
      { id: 'selic', indicator: 'Selic', unit: '%', y2026: 12.75, y2027: 10.75, y2028: 9.75, weeklyDelta: 0.0, trend4w: 'Estável' },
      { id: 'pib', indicator: 'PIB Total', unit: '%', y2026: 2.05, y2027: 1.95, y2028: 2.0, weeklyDelta: 0.03, trend4w: 'Alta' },
      { id: 'cambio', indicator: 'Câmbio (USD/BRL)', unit: 'R$', y2026: 5.72, y2027: 5.65, y2028: 5.6, weeklyDelta: -0.02, trend4w: 'Estável' },
      { id: 'igpm', indicator: 'IGP-M', unit: '%', y2026: 4.45, y2027: 4.0, y2028: 3.8, weeklyDelta: -0.05, trend4w: 'Queda' },
      { id: 'divida', indicator: 'Dívida Líq. / PIB', unit: '%', y2026: 66.8, y2027: 69.2, y2028: 71.0, weeklyDelta: 0.15, trend4w: 'Alta' },
    ],
    yieldCurves: [
      { maturityMonths: 6, label: '6m', preRatePct: 14.35, ipcaRealRatePct: 8.15, impliedInflationPct: 5.73 },
      { maturityMonths: 12, label: '1a', preRatePct: 14.52, ipcaRealRatePct: 7.92, impliedInflationPct: 6.12 },
      { maturityMonths: 24, label: '2a', preRatePct: 14.18, ipcaRealRatePct: 7.64, impliedInflationPct: 6.08 },
      { maturityMonths: 36, label: '3a', preRatePct: 13.86, ipcaRealRatePct: 7.45, impliedInflationPct: 5.97 },
      { maturityMonths: 60, label: '5a', preRatePct: 13.55, ipcaRealRatePct: 7.28, impliedInflationPct: 5.84 },
      { maturityMonths: 84, label: '7a', preRatePct: 13.38, ipcaRealRatePct: 7.18, impliedInflationPct: 5.78 },
      { maturityMonths: 120, label: '10a', preRatePct: 13.22, ipcaRealRatePct: 7.12, impliedInflationPct: 5.7 },
    ],
    history8w: [
      { week: 'S-7', ipca2026: 4.18, ipca2027: 3.82, selic2026: 12.25, selic2027: 10.25, pib2026: 1.92, pib2027: 1.88, cambio2026: 5.62, cambio2027: 5.58 },
      { week: 'S-6', ipca2026: 4.21, ipca2027: 3.85, selic2026: 12.5, selic2027: 10.5, pib2026: 1.95, pib2027: 1.9, cambio2026: 5.65, cambio2027: 5.6 },
      { week: 'S-5', ipca2026: 4.24, ipca2027: 3.88, selic2026: 12.5, selic2027: 10.5, pib2026: 1.98, pib2027: 1.9, cambio2026: 5.68, cambio2027: 5.62 },
      { week: 'S-4', ipca2026: 4.27, ipca2027: 3.9, selic2026: 12.75, selic2027: 10.5, pib2026: 2.0, pib2027: 1.92, cambio2026: 5.7, cambio2027: 5.63 },
      { week: 'S-3', ipca2026: 4.29, ipca2027: 3.91, selic2026: 12.75, selic2027: 10.75, pib2026: 2.01, pib2027: 1.93, cambio2026: 5.74, cambio2027: 5.65 },
      { week: 'S-2', ipca2026: 4.31, ipca2027: 3.93, selic2026: 12.75, selic2027: 10.75, pib2026: 2.02, pib2027: 1.94, cambio2026: 5.73, cambio2027: 5.65 },
      { week: 'S-1', ipca2026: 4.33, ipca2027: 3.94, selic2026: 12.75, selic2027: 10.75, pib2026: 2.04, pib2027: 1.95, cambio2026: 5.74, cambio2027: 5.65 },
      { week: 'Atual', ipca2026: 4.35, ipca2027: 3.95, selic2026: 12.75, selic2027: 10.75, pib2026: 2.05, pib2027: 1.95, cambio2026: 5.72, cambio2027: 5.65 },
    ],
  };
}

function buildReferenceTreasurySnapshot(): TreasurySnapshotPayload {
  return {
    source: 'reference',
    updatedAt: new Date().toISOString(),
    bonds: [
      { id: 'td-selic-2028', name: 'Tesouro Selic 2028', category: 'Selic', maturityDate: '2028-03-01', annualRateLabel: 'SELIC + 0,06%', annualRatePct: 14.31, unitPriceBrl: 16248.4, minInvestmentBrl: 162.48, liquidity: 'D+0', indexer: 'SELIC' },
      { id: 'td-selic-2031', name: 'Tesouro Selic 2031', category: 'Selic', maturityDate: '2031-03-01', annualRateLabel: 'SELIC + 0,11%', annualRatePct: 14.36, unitPriceBrl: 16182.15, minInvestmentBrl: 161.82, liquidity: 'D+0', indexer: 'SELIC' },
      { id: 'td-pre-2028', name: 'Tesouro Prefixado 2028', category: 'Prefixado', maturityDate: '2028-01-01', annualRateLabel: '14,15% a.a.', annualRatePct: 14.15, unitPriceBrl: 768.25, minInvestmentBrl: 30.73, liquidity: 'D+1', indexer: 'PRE' },
      { id: 'td-pre-2032', name: 'Tesouro Prefixado 2032', category: 'Prefixado', maturityDate: '2032-01-01', annualRateLabel: '13,82% a.a.', annualRatePct: 13.82, unitPriceBrl: 482.6, minInvestmentBrl: 33.78, liquidity: 'D+1', indexer: 'PRE' },
      { id: 'td-ipca-2029', name: 'Tesouro IPCA+ 2029', category: 'IPCA+', maturityDate: '2029-05-15', annualRateLabel: 'IPCA + 7,52%', annualRatePct: 7.52, unitPriceBrl: 3428.9, minInvestmentBrl: 34.28, liquidity: 'D+1', indexer: 'IPCA' },
      { id: 'td-ipca-2035', name: 'Tesouro IPCA+ 2035', category: 'IPCA+', maturityDate: '2035-05-15', annualRateLabel: 'IPCA + 7,26%', annualRatePct: 7.26, unitPriceBrl: 2341.7, minInvestmentBrl: 46.83, liquidity: 'D+1', indexer: 'IPCA' },
      { id: 'td-ipca-2045', name: 'Tesouro IPCA+ 2045', category: 'IPCA+', maturityDate: '2045-05-15', annualRateLabel: 'IPCA + 7,14%', annualRatePct: 7.14, unitPriceBrl: 1218.55, minInvestmentBrl: 36.55, liquidity: 'D+1', indexer: 'IPCA' },
      { id: 'td-renda-2045', name: 'Tesouro RendA+ 2045', category: 'Renda+', maturityDate: '2064-12-15', annualRateLabel: 'IPCA + 7,08%', annualRatePct: 7.08, unitPriceBrl: 824.1, minInvestmentBrl: 32.96, liquidity: 'D+1', indexer: 'IPCA' },
      { id: 'td-educa-2034', name: 'Tesouro Educa+ 2034', category: 'Educa+', maturityDate: '2038-12-15', annualRateLabel: 'IPCA + 7,19%', annualRatePct: 7.19, unitPriceBrl: 2110.45, minInvestmentBrl: 42.2, liquidity: 'D+1', indexer: 'IPCA' },
    ],
  };
}

function buildReferenceInvestorFlow(range: '30d' | '12m' | '5y'): InvestorFlowPayload {
  const series: InvestorFlowPoint[] =
    range === '30d'
      ? [
          { date: '2026-11-24', foreignMn: 612, institutionalMn: -380, individualMn: -145, othersMn: -87 },
          { date: '2026-11-26', foreignMn: 428, institutionalMn: -290, individualMn: -92, othersMn: -46 },
          { date: '2026-11-28', foreignMn: -315, institutionalMn: 210, individualMn: 140, othersMn: -35 },
          { date: '2026-12-02', foreignMn: 845, institutionalMn: -520, individualMn: -210, othersMn: -115 },
          { date: '2026-12-04', foreignMn: 520, institutionalMn: -340, individualMn: -128, othersMn: -52 },
          { date: '2026-12-08', foreignMn: -410, institutionalMn: 265, individualMn: 185, othersMn: -40 },
          { date: '2026-12-10', foreignMn: 735, institutionalMn: -490, individualMn: -160, othersMn: -85 },
          { date: '2026-12-12', foreignMn: 295, institutionalMn: -175, individualMn: -82, othersMn: -38 },
          { date: '2026-12-15', foreignMn: 910, institutionalMn: -610, individualMn: -205, othersMn: -95 },
          { date: '2026-12-17', foreignMn: 465, institutionalMn: -305, individualMn: -112, othersMn: -48 },
        ]
      : range === '12m'
        ? [
            { date: '2026-01', foreignMn: -4210, institutionalMn: 2850, individualMn: 1620, othersMn: -260 },
            { date: '2026-02', foreignMn: -1850, institutionalMn: 1120, individualMn: 940, othersMn: -210 },
            { date: '2026-03', foreignMn: 1420, institutionalMn: -980, individualMn: -290, othersMn: -150 },
            { date: '2026-04', foreignMn: 3180, institutionalMn: -2140, individualMn: -780, othersMn: -260 },
            { date: '2026-05', foreignMn: 2450, institutionalMn: -1690, individualMn: -520, othersMn: -240 },
            { date: '2026-06', foreignMn: -1120, institutionalMn: 740, individualMn: 490, othersMn: -110 },
            { date: '2026-07', foreignMn: 4120, institutionalMn: -2980, individualMn: -840, othersMn: -300 },
            { date: '2026-08', foreignMn: 3650, institutionalMn: -2410, individualMn: -920, othersMn: -320 },
            { date: '2026-09', foreignMn: -890, institutionalMn: 610, individualMn: 390, othersMn: -110 },
            { date: '2026-10', foreignMn: 2740, institutionalMn: -1890, individualMn: -640, othersMn: -210 },
            { date: '2026-11', foreignMn: 1980, institutionalMn: -1350, individualMn: -470, othersMn: -160 },
            { date: '2026-12', foreignMn: 4085, institutionalMn: -2635, individualMn: -809, othersMn: -641 },
          ]
        : [
            { date: '2022', foreignMn: 100750, institutionalMn: -82400, individualMn: -12600, othersMn: -5750 },
            { date: '2023', foreignMn: 44850, institutionalMn: -39200, individualMn: -2150, othersMn: -3500 },
            { date: '2024', foreignMn: -24120, institutionalMn: 6450, individualMn: 21380, othersMn: -3710 },
            { date: '2025', foreignMn: 18420, institutionalMn: -14950, individualMn: -1240, othersMn: -2230 },
            { date: '2026', foreignMn: 15555, institutionalMn: -10755, individualMn: -1829, othersMn: -2971 },
          ];

  const totalsMn = series.reduce(
    (acc, pt) => ({
      foreignMn: Number((acc.foreignMn + pt.foreignMn).toFixed(1)),
      institutionalMn: Number((acc.institutionalMn + pt.institutionalMn).toFixed(1)),
      individualMn: Number((acc.individualMn + pt.individualMn).toFixed(1)),
      othersMn: Number((acc.othersMn + pt.othersMn).toFixed(1)),
    }),
    { foreignMn: 0, institutionalMn: 0, individualMn: 0, othersMn: 0 },
  );

  return {
    source: 'reference',
    range,
    updatedAt: new Date().toISOString(),
    totalsMn,
    series,
  };
}

const REFERENCE_CVM_PROFILES: Record<string, { name: string; cvmCode: number; revBase: number; margin: number; ebitdaMargin: number; debtFactor: number; equityFactor: number }> = {
  ITUB4: { name: 'Itaú Unibanco Holding S.A.', cvmCode: 19348, revBase: 162.4, margin: 24.8, ebitdaMargin: 32.0, debtFactor: 0.4, equityFactor: 1.25 },
  ITUB3: { name: 'Itaú Unibanco Holding S.A.', cvmCode: 19348, revBase: 162.4, margin: 24.8, ebitdaMargin: 32.0, debtFactor: 0.4, equityFactor: 1.25 },
  WEGE3: { name: 'WEG S.A.', cvmCode: 5410, revBase: 38.6, margin: 16.4, ebitdaMargin: 22.1, debtFactor: 0.14, equityFactor: 0.52 },
  PETR4: { name: 'Petróleo Brasileiro S.A. — Petrobras', cvmCode: 9512, revBase: 498.5, margin: 21.6, ebitdaMargin: 48.2, debtFactor: 0.62, equityFactor: 0.82 },
  PETR3: { name: 'Petróleo Brasileiro S.A. — Petrobras', cvmCode: 9512, revBase: 498.5, margin: 21.6, ebitdaMargin: 48.2, debtFactor: 0.62, equityFactor: 0.82 },
  VALE3: { name: 'Vale S.A.', cvmCode: 4170, revBase: 212.8, margin: 20.8, ebitdaMargin: 41.5, debtFactor: 0.45, equityFactor: 0.96 },
  BBAS3: { name: 'Banco do Brasil S.A.', cvmCode: 1023, revBase: 148.2, margin: 25.1, ebitdaMargin: 31.0, debtFactor: 0.35, equityFactor: 1.22 },
  TAEE11: { name: 'Transmissora Aliança de Energia Elétrica S.A.', cvmCode: 20257, revBase: 2.55, margin: 54.2, ebitdaMargin: 82.5, debtFactor: 3.6, equityFactor: 2.85 },
  EGIE3: { name: 'Engie Brasil Energia S.A.', cvmCode: 17329, revBase: 11.4, margin: 31.2, ebitdaMargin: 64.0, debtFactor: 2.4, equityFactor: 0.95 },
  BBSE3: { name: 'BB Seguridade Participações S.A.', cvmCode: 23159, revBase: 10.6, margin: 74.5, ebitdaMargin: 79.0, debtFactor: 0.05, equityFactor: 1.05 },
  B3SA3: { name: 'B3 S.A. — Brasil, Bolsa, Balcão', cvmCode: 21610, revBase: 10.8, margin: 43.2, ebitdaMargin: 70.5, debtFactor: 1.25, equityFactor: 1.92 },
  PRIO3: { name: 'PRIO S.A.', cvmCode: 22187, revBase: 13.8, margin: 38.4, ebitdaMargin: 74.0, debtFactor: 1.15, equityFactor: 1.4 },
};

function buildReferenceCvmFinancials(ticker: string): CvmFinancialsPayload | null {
  const ref = REFERENCE_CVM_PROFILES[ticker];
  if (!ref) return null;
  const years = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
  const incomes: CvmIncomeRow[] = years.map((year, idx) => {
    const scale = 0.56 + idx * 0.052 + (idx % 3 === 1 ? 0.015 : 0);
    const rev = Number((ref.revBase * scale).toFixed(2));
    const ebitda = Number((rev * (ref.ebitdaMargin / 100)).toFixed(2));
    const ni = Number((rev * (ref.margin / 100)).toFixed(2));
    return {
      year,
      period: 'Anual (CVM)',
      revenueBn: rev,
      grossProfitBn: Number((rev * 0.48).toFixed(2)),
      ebitdaBn: ebitda,
      ebitBn: Number((ebitda * 0.84).toFixed(2)),
      netIncomeBn: ni,
      netMarginPct: Number(((ni / Math.max(0.01, rev)) * 100).toFixed(1)),
    };
  });

  const balances: CvmBalanceRow[] = incomes.map((inc) => {
    const equity = Number((inc.revenueBn * ref.equityFactor).toFixed(2));
    const grossDebt = Number((inc.revenueBn * ref.debtFactor).toFixed(2));
    const cash = Number((grossDebt * 0.42 + inc.netIncomeBn * 0.35).toFixed(2));
    return {
      year: inc.year,
      totalAssetsBn: Number((equity * 2.15 + grossDebt).toFixed(2)),
      cashAndEquivalentsBn: cash,
      grossDebtBn: grossDebt,
      netDebtBn: Number((grossDebt - cash).toFixed(2)),
      equityBn: equity,
    };
  });

  const cashFlows: CvmCashFlowRow[] = incomes.map((inc) => {
    const op = Number((inc.netIncomeBn * 1.24).toFixed(2));
    const inv = Number((-inc.revenueBn * 0.085).toFixed(2));
    const fin = Number((-inc.netIncomeBn * 0.58).toFixed(2));
    return {
      year: inc.year,
      operatingCfBn: op,
      investingCfBn: inv,
      financingCfBn: fin,
      freeCashFlowBn: Number((op + inv).toFixed(2)),
    };
  });

  const lastInc = incomes[incomes.length - 1];
  const lastBal = balances[balances.length - 1];
  const roePct = Number(((lastInc.netIncomeBn / Math.max(0.01, lastBal.equityBn)) * 100).toFixed(1));
  const netDebtToEbitda =
    lastInc.ebitdaBn && lastInc.ebitdaBn > 0
      ? Number((lastBal.netDebtBn / lastInc.ebitdaBn).toFixed(2))
      : null;

  return {
    ticker,
    companyName: ref.name,
    cvmCode: ref.cvmCode,
    source: 'reference',
    updatedAt: new Date().toISOString(),
    ratios: {
      roePct,
      roicPct: Number((roePct * 0.78).toFixed(1)),
      netMarginPct: lastInc.netMarginPct,
      ebitdaMarginPct: ref.ebitdaMargin,
      netDebtToEbitda,
      currentLiquidity: 1.62,
      cagrRevenue5yPct: computeCagr(incomes.map((i) => i.revenueBn)),
      cagrNetIncome5yPct: computeCagr(incomes.map((i) => i.netIncomeBn)),
    },
    incomes,
    balances,
    cashFlows,
    documents: [
      {
        id: `cvm-${ticker}-1`,
        date: '2026-12-12',
        category: 'Fato Relevante',
        title: `${ref.name} — Aviso aos Acionistas sobre distribuição de proventos e JCP`,
        url: `https://www.dadosdemercado.com.br/acoes/${ticker}`,
      },
      {
        id: `cvm-${ticker}-2`,
        date: '2026-11-08',
        category: 'ITR / Resultado Trimestral',
        title: `${ref.name} — Divulgação de Resultados 3T26 e Apresentação Institucional CVM`,
        url: `https://www.dadosdemercado.com.br/acoes/${ticker}`,
      },
      {
        id: `cvm-${ticker}-3`,
        date: '2026-10-19',
        category: 'Comunicado ao Mercado',
        title: `${ref.name} — Atualização de Guidance de Capex e Alocação de Capital`,
        url: `https://www.dadosdemercado.com.br/acoes/${ticker}`,
      },
    ],
  };
}

export async function getMacroSnapshot(): Promise<MacroSnapshotPayload> {
  loadPersistedSnapshots();
  if (dumpMacroSnapshot) {
    return dumpMacroSnapshot;
  }

  const cached = getCached<MacroSnapshotPayload>('macro:live');
  if (cached) return cached;

  // Tier 2: Free Official Public APIs (BCB Olinda Focus + BCB SGS Live Rates) + optional Dados de Mercado ETTJ curves
  const [bcbFocus, bcbRates] = await Promise.all([
    fetchBcbPublicFocus(),
    fetchBcbPublicRates(),
  ]);

  const payload = buildReferenceMacroSnapshot();
  if (bcbRates) {
    payload.currentRates = {
      selicPct: bcbRates.selicPct,
      cdiPct: bcbRates.cdiPct,
      ipca12mPct: bcbRates.ipca12mPct,
      usdBrl: bcbRates.usdBrl,
    };
    payload.referenceDate = bcbRates.referenceDate;
    payload.source = 'bcb_public';
  }
  if (bcbFocus) {
    payload.focus = bcbFocus;
    payload.source = 'bcb_public';
  }

  // Optional live ETTJ enrichment when Dados de Mercado token is configured
  if (isDadosDeMercadoConfigured()) {
    const [preCurve, ipcaCurve] = await Promise.all([
      fetchDadosApiJson<Array<Record<string, unknown>>>('/macro/yield_curves/ettj_pre'),
      fetchDadosApiJson<Array<Record<string, unknown>>>('/macro/yield_curves/ettj_ipca'),
    ]);

    if (Array.isArray(preCurve) && preCurve.length >= 3) {
      const ipcaMap = new Map<number, number>();
      if (Array.isArray(ipcaCurve)) {
        for (const row of ipcaCurve) {
          const m = pickNum(row, 'months', 'maturity_months', 'du');
          const r = pickNum(row, 'rate', 'value', 'taxa');
          if (m && r !== null) ipcaMap.set(Math.round(m), r);
        }
      }
      const pts: YieldCurvePoint[] = [];
      for (const row of preCurve.slice(0, 10)) {
        const m = pickNum(row, 'months', 'maturity_months', 'du');
        const preVal = pickNum(row, 'rate', 'value', 'taxa');
        if (!m || preVal === null) continue;
        const months = m > 600 ? Math.round(m / 21) : Math.round(m);
        const realVal = ipcaMap.get(Math.round(m)) ?? 7.25;
        pts.push({
          maturityMonths: months,
          label: months >= 12 ? `${(months / 12).toFixed(months % 12 === 0 ? 0 : 1)}a` : `${months}m`,
          preRatePct: Number(preVal.toFixed(2)),
          ipcaRealRatePct: Number(realVal.toFixed(2)),
          impliedInflationPct: Number((((1 + preVal / 100) / (1 + realVal / 100) - 1) * 100).toFixed(2)),
        });
      }
      if (pts.length >= 3) {
        payload.yieldCurves = pts;
        payload.source = 'dadosdemercado_api';
      }
    }
  }

  payload.updatedAt = new Date().toISOString();
  setCached('macro:live', payload, 15 * 60 * 1000);
  return payload;
}

export async function getTreasurySnapshot(): Promise<TreasurySnapshotPayload> {
  loadPersistedSnapshots();
  if (dumpTreasurySnapshot) return dumpTreasurySnapshot;

  const cached = getCached<TreasurySnapshotPayload>('treasury:live');
  if (cached) return cached;

  // Tier 2: Free Official Public Tesouro Transparente CKAN CSV (zero token required)
  const govTesouro = await fetchTesouroTransparentePublic();
  if (govTesouro) {
    setCached('treasury:live', govTesouro, 20 * 60 * 1000);
    return govTesouro;
  }

  // Tier 3: Optional Dados de Mercado API (when token is configured)
  if (isDadosDeMercadoConfigured()) {
    const remote = await fetchDadosApiJson<Array<Record<string, unknown>>>('/treasury');
    if (Array.isArray(remote) && remote.length > 0) {
      const bonds: TreasuryBondItem[] = remote
        .map((r, idx): TreasuryBondItem | null => {
          const name = pickStr(r, 'name', 'title', 'bond_name');
          if (!name) return null;
          const rate = pickNum(r, 'rate', 'annual_rate', 'buy_rate') ?? 0;
          const pu = pickNum(r, 'price', 'unit_price', 'buy_price') ?? 0;
          const lower = name.toLowerCase();
          const category: TreasuryBondItem['category'] = lower.includes('selic')
            ? 'Selic'
            : lower.includes('renda')
              ? 'Renda+'
              : lower.includes('educa')
                ? 'Educa+'
                : lower.includes('ipca')
                  ? 'IPCA+'
                  : 'Prefixado';
          return {
            id: `ddm-td-${idx}`,
            name,
            category,
            maturityDate: normalizeIsoDate(pickStr(r, 'maturity_date', 'maturity')) || '2030-01-01',
            annualRateLabel:
              category === 'Selic'
                ? `SELIC + ${rate.toFixed(2).replace('.', ',')}%`
                : category === 'Prefixado'
                  ? `${rate.toFixed(2).replace('.', ',')}% a.a.`
                  : `IPCA + ${rate.toFixed(2).replace('.', ',')}%`,
            annualRatePct: Number(rate.toFixed(2)),
            unitPriceBrl: Number(pu.toFixed(2)),
            minInvestmentBrl: Number(Math.max(30, pu * 0.01).toFixed(2)),
            liquidity: category === 'Selic' ? 'D+0' : 'D+1',
            indexer: category === 'Selic' ? 'SELIC' : category === 'Prefixado' ? 'PRE' : 'IPCA',
          };
        })
        .filter((b): b is TreasuryBondItem => b !== null);

      if (bonds.length > 0) {
        const res: TreasurySnapshotPayload = {
          source: 'dadosdemercado_api',
          updatedAt: new Date().toISOString(),
          bonds,
        };
        setCached('treasury:live', res, 20 * 60 * 1000);
        return res;
      }
    }
  }

  const ref = buildReferenceTreasurySnapshot();
  setCached('treasury:live', ref, 10 * 60 * 1000);
  return ref;
}

export async function getInvestorFlowSnapshot(range: '30d' | '12m' | '5y'): Promise<InvestorFlowPayload> {
  loadPersistedSnapshots();

  if (dumpInvestorFlowSeries.length > 0) {
    const sliceCount = range === '30d' ? 22 : range === '12m' ? 252 : 1260;
    const rawSlice = dumpInvestorFlowSeries.slice(-sliceCount);
    const series =
      range === '30d'
        ? rawSlice.slice(-15)
        : aggregateFlowByBucket(rawSlice, range === '12m' ? 'month' : 'year');
    const totalsMn = rawSlice.reduce(
      (acc, pt) => ({
        foreignMn: Number((acc.foreignMn + pt.foreignMn).toFixed(1)),
        institutionalMn: Number((acc.institutionalMn + pt.institutionalMn).toFixed(1)),
        individualMn: Number((acc.individualMn + pt.individualMn).toFixed(1)),
        othersMn: Number((acc.othersMn + pt.othersMn).toFixed(1)),
      }),
      { foreignMn: 0, institutionalMn: 0, individualMn: 0, othersMn: 0 },
    );
    return {
      source: 'dump',
      range,
      updatedAt: manifestStore?.datasets['investor-flow-5y']?.ingestedAt || new Date().toISOString(),
      totalsMn,
      series,
    };
  }

  const cacheKey = `flow:${range}`;
  const cached = getCached<InvestorFlowPayload>(cacheKey);
  if (cached) return cached;

  if (isDadosDeMercadoConfigured()) {
    const remote = await fetchDadosApiJson<Array<Record<string, unknown>>>('/investors');
    if (Array.isArray(remote) && remote.length > 0) {
      const parsed: InvestorFlowPoint[] = remote
        .map((r): InvestorFlowPoint | null => {
          const dt = normalizeIsoDate(pickStr(r, 'date', 'reference_date'));
          if (!dt) return null;
          return {
            date: dt,
            foreignMn: Number((pickNum(r, 'foreign', 'foreign_investors') ?? 0).toFixed(2)),
            institutionalMn: Number((pickNum(r, 'institutional') ?? 0).toFixed(2)),
            individualMn: Number((pickNum(r, 'individual') ?? 0).toFixed(2)),
            othersMn: Number((pickNum(r, 'others') ?? 0).toFixed(2)),
          };
        })
        .filter((p): p is InvestorFlowPoint => p !== null)
        .sort((a, b) => a.date.localeCompare(b.date));

      if (parsed.length > 0) {
        const sliceCount = range === '30d' ? 22 : range === '12m' ? 252 : 1260;
        const subset = parsed.slice(-sliceCount);
        const series =
          range === '30d'
            ? subset.slice(-15)
            : aggregateFlowByBucket(subset, range === '12m' ? 'month' : 'year');
        const totalsMn = subset.reduce(
          (acc, pt) => ({
            foreignMn: Number((acc.foreignMn + pt.foreignMn).toFixed(1)),
            institutionalMn: Number((acc.institutionalMn + pt.institutionalMn).toFixed(1)),
            individualMn: Number((acc.individualMn + pt.individualMn).toFixed(1)),
            othersMn: Number((acc.othersMn + pt.othersMn).toFixed(1)),
          }),
          { foreignMn: 0, institutionalMn: 0, individualMn: 0, othersMn: 0 },
        );
        const payload: InvestorFlowPayload = {
          source: 'dadosdemercado_api',
          range,
          updatedAt: new Date().toISOString(),
          totalsMn,
          series,
        };
        setCached(cacheKey, payload, 15 * 60 * 1000);
        return payload;
      }
    }
  }

  const ref = buildReferenceInvestorFlow(range);
  setCached(cacheKey, ref, 10 * 60 * 1000);
  return ref;
}

function aggregateFlowByBucket(points: InvestorFlowPoint[], mode: 'month' | 'year'): InvestorFlowPoint[] {
  const map = new Map<string, InvestorFlowPoint>();
  for (const pt of points) {
    const bucket = mode === 'month' ? pt.date.slice(0, 7) : pt.date.slice(0, 4);
    const cur = map.get(bucket) || { date: bucket, foreignMn: 0, institutionalMn: 0, individualMn: 0, othersMn: 0 };
    cur.foreignMn = Number((cur.foreignMn + pt.foreignMn).toFixed(1));
    cur.institutionalMn = Number((cur.institutionalMn + pt.institutionalMn).toFixed(1));
    cur.individualMn = Number((cur.individualMn + pt.individualMn).toFixed(1));
    cur.othersMn = Number((cur.othersMn + pt.othersMn).toFixed(1));
    map.set(bucket, cur);
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export async function getCvmFinancials(rawTicker: string): Promise<CvmFinancialsPayload | null> {
  loadPersistedSnapshots();
  const ticker = rawTicker.trim().toUpperCase().replace(/\.SA$/, '');
  if (!TICKER_REGEX.test(ticker)) return null;

  // Tier 1: Ingested CVM 10y dump
  const fromDump = dumpFinancialsByTicker.get(ticker);
  if (fromDump) return fromDump;

  const cacheKey = `cvm:${ticker}`;
  const cached = getCached<CvmFinancialsPayload>(cacheKey);
  if (cached) return cached;

  // Tier 2: Dados de Mercado API (when token is configured)
  if (isDadosDeMercadoConfigured()) {
    const companies = await fetchDadosApiJson<Array<Record<string, unknown>>>('/companies');
    const matched = Array.isArray(companies)
      ? companies.find((c) => {
          const tickers = c.tickers;
          if (Array.isArray(tickers) && tickers.some((t) => String(t).toUpperCase() === ticker)) return true;
          const tkStr = pickStr(c, 'ticker', 'symbol');
          return tkStr?.toUpperCase() === ticker;
        })
      : null;
    const cvmCode = matched ? pickNum(matched, 'cvm_code', 'id') : null;
    if (cvmCode) {
      const codeInt = Math.round(cvmCode);
      const [incRaw, balRaw, cfRaw, docsRaw] = await Promise.all([
        fetchDadosApiJson<Array<Record<string, unknown>>>(`/companies/${codeInt}/incomes`),
        fetchDadosApiJson<Array<Record<string, unknown>>>(`/companies/${codeInt}/balances`),
        fetchDadosApiJson<Array<Record<string, unknown>>>(`/companies/${codeInt}/cash_flows`),
        fetchDadosApiJson<Array<Record<string, unknown>>>(`/companies/${codeInt}/docs`),
      ]);
      if (Array.isArray(incRaw) && incRaw.length > 0) {
        const incomes: CvmIncomeRow[] = incRaw
          .map((r): CvmIncomeRow | null => {
            const dt = pickStr(r, 'period_end', 'reference_date', 'date') || '';
            const yr = pickNum(r, 'year') || (dt.length >= 4 ? Number(dt.slice(0, 4)) : 0);
            if (!yr) return null;
            const rev = toBillions(pickNum(r, 'revenue', 'net_revenue'));
            const ni = toBillions(pickNum(r, 'net_income'));
            const ebitda = pickNum(r, 'ebitda');
            const ebit = pickNum(r, 'ebit');
            const gross = pickNum(r, 'gross_profit');
            return {
              year: Math.round(yr),
              period: pickStr(r, 'period_type') || 'Anual',
              revenueBn: rev,
              grossProfitBn: gross !== null ? toBillions(gross) : null,
              ebitdaBn: ebitda !== null ? toBillions(ebitda) : null,
              ebitBn: ebit !== null ? toBillions(ebit) : null,
              netIncomeBn: ni,
              netMarginPct: rev > 0 ? Number(((ni / rev) * 100).toFixed(1)) : 0,
            };
          })
          .filter((x): x is CvmIncomeRow => x !== null)
          .slice(-10);

        const balances: CvmBalanceRow[] = Array.isArray(balRaw)
          ? balRaw
              .map((r): CvmBalanceRow | null => {
                const dt = pickStr(r, 'period_end', 'reference_date', 'date') || '';
                const yr = pickNum(r, 'year') || (dt.length >= 4 ? Number(dt.slice(0, 4)) : 0);
                if (!yr) return null;
                const cash = toBillions(pickNum(r, 'cash', 'cash_and_equivalents'));
                const debt = toBillions(pickNum(r, 'gross_debt', 'total_debt'));
                return {
                  year: Math.round(yr),
                  totalAssetsBn: toBillions(pickNum(r, 'total_assets')),
                  cashAndEquivalentsBn: cash,
                  grossDebtBn: debt,
                  netDebtBn: Number((debt - cash).toFixed(3)),
                  equityBn: toBillions(pickNum(r, 'equity', 'shareholders_equity')),
                };
              })
              .filter((x): x is CvmBalanceRow => x !== null)
              .slice(-10)
          : [];

        const cashFlows: CvmCashFlowRow[] = Array.isArray(cfRaw)
          ? cfRaw
              .map((r): CvmCashFlowRow | null => {
                const dt = pickStr(r, 'period_end', 'reference_date', 'date') || '';
                const yr = pickNum(r, 'year') || (dt.length >= 4 ? Number(dt.slice(0, 4)) : 0);
                if (!yr) return null;
                const op = toBillions(pickNum(r, 'operating_cash_flow'));
                const inv = toBillions(pickNum(r, 'investing_cash_flow'));
                const fin = toBillions(pickNum(r, 'financing_cash_flow'));
                return {
                  year: Math.round(yr),
                  operatingCfBn: op,
                  investingCfBn: inv,
                  financingCfBn: fin,
                  freeCashFlowBn: Number((op + inv).toFixed(3)),
                };
              })
              .filter((x): x is CvmCashFlowRow => x !== null)
              .slice(-10)
          : [];

        const documents: CvmDocumentItem[] = Array.isArray(docsRaw)
          ? docsRaw.slice(0, 10).map((d, idx) => ({
              id: `ddm-doc-${codeInt}-${idx}`,
              date: normalizeIsoDate(pickStr(d, 'date', 'published_at')) || new Date().toISOString().slice(0, 10),
              category: pickStr(d, 'category', 'type') || 'Documento CVM',
              title: pickStr(d, 'title', 'subject', 'description') || 'Documento CVM',
              url: pickStr(d, 'url', 'link'),
            }))
          : [];

        const latestInc = incomes[incomes.length - 1];
        const latestBal = balances[balances.length - 1];
        const payload: CvmFinancialsPayload = {
          ticker,
          companyName: pickStr(matched!, 'name', 'trade_name') || ticker,
          cvmCode: codeInt,
          source: 'dadosdemercado_api',
          updatedAt: new Date().toISOString(),
          ratios: {
            roePct:
              latestInc && latestBal && latestBal.equityBn > 0
                ? Number(((latestInc.netIncomeBn / latestBal.equityBn) * 100).toFixed(1))
                : null,
            roicPct: null,
            netMarginPct: latestInc?.netMarginPct ?? null,
            ebitdaMarginPct:
              latestInc && latestInc.ebitdaBn !== null && latestInc.revenueBn > 0
                ? Number(((latestInc.ebitdaBn / latestInc.revenueBn) * 100).toFixed(1))
                : null,
            netDebtToEbitda:
              latestInc && latestInc.ebitdaBn && latestInc.ebitdaBn > 0 && latestBal
                ? Number((latestBal.netDebtBn / latestInc.ebitdaBn).toFixed(2))
                : null,
            currentLiquidity: null,
            cagrRevenue5yPct: computeCagr(incomes.map((i) => i.revenueBn)),
            cagrNetIncome5yPct: computeCagr(incomes.map((i) => i.netIncomeBn)),
          },
          incomes,
          balances,
          cashFlows,
          documents,
        };
        setCached(cacheKey, payload, 30 * 60 * 1000);
        return payload;
      }
    }
  }

  // Tier 3: Reference CVM baseline for leading B3 issuers
  const ref = buildReferenceCvmFinancials(ticker);
  if (ref) setCached(cacheKey, ref, 15 * 60 * 1000);
  return ref;
}

/** Exported enrichment hook for /api/market/events and /api/market/profile/:ticker */
export function getDadosDeMercadoCorporateEvents(ticker: string): DdmCorporateEvent[] {
  loadPersistedSnapshots();
  const clean = ticker.trim().toUpperCase().replace(/\.SA$/, '');
  return dumpEventsByTicker.get(clean) || [];
}

/** Registers all 6 Dados de Mercado protected routes on the Express app */
export function registerDadosDeMercadoRoutes(app: Express): void {
  loadPersistedSnapshots();

  // 1. Real Macro & Focus + ETTJ Yield Curves
  app.get('/api/market/macro', async (_req: Request, res: Response) => {
    try {
      const payload = await getMacroSnapshot();
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Falha ao consultar dados macroeconômicos.' });
    }
  });

  // 2. Real Tesouro Direto Bonds
  app.get('/api/market/treasury', async (_req: Request, res: Response) => {
    try {
      const payload = await getTreasurySnapshot();
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Falha ao consultar títulos do Tesouro Direto.' });
    }
  });

  // 3. B3 Investor Flow (Foreign / Institutional / Individual)
  app.get('/api/market/investor-flow', async (req: Request, res: Response) => {
    const rawRange = typeof req.query.range === 'string' ? req.query.range.trim().toLowerCase() : '12m';
    const range: '30d' | '12m' | '5y' =
      rawRange === '30d' || rawRange === '5y' ? rawRange : '12m';
    try {
      const payload = await getInvestorFlowSnapshot(range);
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Falha ao consultar fluxo de investidores da B3.' });
    }
  });

  // 4. CVM 10-Year Financials (DRE, Balance Sheet, Cash Flow, CVM Docs)
  app.get('/api/market/financials/:ticker', async (req: Request, res: Response) => {
    const raw = String(req.params.ticker || '').trim().toUpperCase().replace(/\.SA$/, '');
    if (!TICKER_REGEX.test(raw)) {
      res.status(400).json({ error: 'Ticker B3 inválido para consulta CVM.' });
      return;
    }
    try {
      const payload = await getCvmFinancials(raw);
      if (!payload) {
        res.status(404).json({
          error: `Demonstrativos CVM de 10 anos ainda não ingeridos para ${raw}. Faça upload do dump financial-statements-10y.jsonl.zip ou configure DADOSDEMERCADO_API_TOKEN.`,
        });
        return;
      }
      res.json(payload);
    } catch {
      res.status(502).json({ error: `Falha ao carregar demonstrativos CVM de ${raw}.` });
    }
  });

  // 5. Dump Ingestion Status & Manifest
  app.get('/api/market/dumps/status', (_req: Request, res: Response) => {
    res.json(getDumpStatusSummary());
  });

  // 6. Weekly Dump Ingestion (.jsonl.zip or .jsonl/.json) — accepts binary stream or JSON payload
  app.post(
    '/api/market/dumps/ingest',
    express.raw({ type: ['application/zip', 'application/octet-stream', 'application/x-zip-compressed', 'text/plain'], limit: '50mb' }),
    async (req: Request, res: Response) => {
      try {
        let fileName = 'dump.jsonl';
        let requestedDataset: DumpDatasetKey | null = null;
        let textLines: string[] = [];

        const validKeys = new Set<string>(DATASET_CATALOG.map((c) => c.key));

        if (Buffer.isBuffer(req.body)) {
          const headerFile = String(req.headers['x-file-name'] || 'dump.jsonl.zip').trim();
          const headerType = String(req.headers['x-dataset-type'] || '').trim();
          fileName = path.basename(headerFile).slice(0, 120) || 'dump.jsonl.zip';
          if (validKeys.has(headerType)) requestedDataset = headerType as DumpDatasetKey;

          // Detect ZIP magic header PK\x03\x04
          const isZip =
            req.body.length >= 4 &&
            req.body[0] === 0x50 &&
            req.body[1] === 0x4b &&
            req.body[2] === 0x03 &&
            req.body[3] === 0x04;
          textLines = isZip
            ? extractTextFromZipBuffer(req.body)
            : req.body.toString('utf-8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        } else if (req.body && typeof req.body === 'object') {
          const body = req.body as {
            fileName?: unknown;
            datasetType?: unknown;
            contentBase64?: unknown;
            lines?: unknown;
          };
          if (typeof body.fileName === 'string' && body.fileName.trim()) {
            fileName = path.basename(body.fileName.trim()).slice(0, 120);
          }
          if (typeof body.datasetType === 'string' && validKeys.has(body.datasetType.trim())) {
            requestedDataset = body.datasetType.trim() as DumpDatasetKey;
          }
          if (typeof body.contentBase64 === 'string' && body.contentBase64.length > 0) {
            const buf = Buffer.from(body.contentBase64, 'base64');
            if (buf.length > MAX_COMPRESSED_BYTES) {
              res.status(413).json({ error: 'Arquivo excede o limite de 50 MB.' });
              return;
            }
            const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
            textLines = isZip
              ? extractTextFromZipBuffer(buf)
              : buf.toString('utf-8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          } else if (Array.isArray(body.lines)) {
            textLines = body.lines.slice(0, 200000).map((l) => (typeof l === 'string' ? l : JSON.stringify(l)));
          }
        }

        if (textLines.length === 0) {
          res.status(400).json({ error: 'Nenhum registro válido encontrado no arquivo enviado.' });
          return;
        }

        const records: Record<string, unknown>[] = [];
        for (const ln of textLines) {
          if (records.length >= 250000) break;
          try {
            const parsed = JSON.parse(ln);
            if (Array.isArray(parsed)) {
              for (const item of parsed) {
                if (item && typeof item === 'object' && !Array.isArray(item)) {
                  records.push(item as Record<string, unknown>);
                }
              }
            } else if (parsed && typeof parsed === 'object') {
              records.push(parsed as Record<string, unknown>);
            }
          } catch {
            // Skip malformed JSONL lines
          }
        }

        if (records.length === 0) {
          res.status(400).json({ error: 'O arquivo não contém linhas JSONL/JSON válidas.' });
          return;
        }

        const detected = requestedDataset || detectDatasetType(fileName, records.slice(0, 5));
        if (!detected) {
          res.status(400).json({
            error:
              'Não foi possível detectar o tipo de dump automaticamente. Selecione o dataset no painel antes de enviar.',
          });
          return;
        }

        const summary = ingestParsedRecords(detected, fileName, records);
        res.json({
          ok: true,
          fileName,
          dataset: summary.datasetType,
          ...summary,
          status: getDumpStatusSummary(),
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao processar dump do Dados de Mercado.';
        res.status(400).json({ error: message });
      }
    },
  );
}
