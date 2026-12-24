import { apiFetch } from './apiClient';
import {
  saveCloudMarketSnapshot,
  type MarketSnapshotSource,
} from './portfolioSync';

export type MarketDataSource = MarketSnapshotSource | 'mixed' | 'unavailable' | 'tesouro_transparente';
function canPersist(source: MarketDataSource): source is MarketSnapshotSource {
  return ['dump', 'dadosdemercado_api', 'bcb_public', 'reference'].includes(source);
}

export type DumpDatasetKey =
  | 'financial-statements-10y'
  | 'dividends-5y'
  | 'corporate-actions-10y'
  | 'macro-indicators-10y'
  | 'yield-curves-10y'
  | 'investor-flow-5y'
  | 'quotes-5y'
  | 'ibov-composition-10y';

export interface Observation {source:string;referenceDate:string|null;state:string;frequency:string;collectedAt:string;publishedAt?:string|null;revision?:string|null}
export interface MacroFocusRow {
  weekly?:Record<string,{date:string;median:number}[]>;
  provenance?:Observation;
  id: string;
  indicator: string;
  unit: '%' | 'R$';
  y2026: number | null;
  y2027: number | null;
  y2028: number | null;
  y2029?: number | null;
  weeklyDelta: number | null;
  trend4w: 'Alta' | 'Estável' | 'Queda' | 'N/D';
}

export interface YieldCurvePoint {
  provenance?:Observation;
  maturityMonths: number;
  label: string;
  preRatePct: number;
  ipcaRealRatePct: number;
  impliedInflationPct: number;
}

export interface MacroHistoryPoint {
  week: string;
  ipca2026: number;
  ipca2027: number;
  selic2026: number;
  selic2027: number;
  pib2026: number;
  pib2027: number;
  cambio2026: number;
  cambio2027: number;
}

export interface MacroSnapshotPayload {
  focusYears?:number[]; rateSources?:Record<string,Observation>;
  source: MarketDataSource;
  updatedAt: string;
  referenceDate: string;
  currentRates: {
    selicPct: number | null;
    cdiPct: number | null;
    ipca12mPct: number | null;
    usdBrl: number | null;
  };
  focus: MacroFocusRow[];
  yieldCurves: YieldCurvePoint[];
  history8w: MacroHistoryPoint[];
}

export interface TreasuryBondItem {
  priceKind?:string;
  provenance?:Observation;
  id: string;
  name: string;
  category: 'Selic' | 'Prefixado' | 'IPCA+' | 'Renda+' | 'Educa+';
  maturityDate: string;
  annualRateLabel: string;
  annualRatePct: number;
  unitPriceBrl: number;
  minInvestmentBrl: number;
  liquidity: string;
  indexer: 'SELIC' | 'PRE' | 'IPCA';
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
  retained?:boolean; frequency?:string; complete?:boolean; previousTotalsMn?:InvestorFlowPayload['totalsMn'] | null;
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
  netMarginPct: number | null;
}

export interface CvmBalanceRow {
  year: number;
  totalAssetsBn: number | null;
  cashAndEquivalentsBn: number | null;
  grossDebtBn: number | null;
  netDebtBn: number | null;
  equityBn: number | null;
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
  method?: string;
  fiscalYear?: number | null;
  reasons?: Record<string,string>;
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

export interface DumpStatusSummary {
  dadosDeMercadoConfigured: boolean;
  loadedCount: number;
  totalSupported: number;
  totalRecordsIndexed: number;
  updatedAt: string;
  datasets: DumpDatasetMeta[];
}

export interface DumpIngestResponse {
  ok: boolean;
  fileName: string;
  dataset: DumpDatasetKey;
  recordCount: number;
  tickersIndexed: number;
  bytesStored: number;
  status: DumpStatusSummary;
  error?: string;
}

export function formatMarketSourceLabel(source: MarketDataSource): string {
  switch (source) {
    case 'mixed': return 'Fontes por série';
    case 'unavailable': return 'Indisponível';
    case 'tesouro_transparente': return 'Tesouro Transparente';
    case 'dump':
      return 'Snapshot Local (Dump .jsonl.zip)';
    case 'dadosdemercado_api':
      return 'Dados de Mercado API';
    case 'bcb_public':
      return 'Dados Abertos Gov.BR (BCB / Tesouro)';
    default:
      return 'Série de Referência Local';
  }
}

export async function fetchMacroSnapshot(): Promise<MacroSnapshotPayload> {
  const res = await apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + '/api/market/macro');
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Não foi possível carregar os dados macroeconômicos.');
  }
  return (await res.json()) as MacroSnapshotPayload;
}

export async function fetchTreasurySnapshot(): Promise<TreasurySnapshotPayload> {
  const res = await apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + '/api/market/treasury');
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Não foi possível carregar as taxas do Tesouro Direto.');
  }
  return (await res.json()) as TreasurySnapshotPayload;
}

export async function fetchInvestorFlow(range: '30d' | '12m' | '5y'): Promise<InvestorFlowPayload> {
  const res = await apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + `/api/market/investor-flow?range=${encodeURIComponent(range)}`);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Não foi possível carregar o fluxo de investidores da B3.');
  }
  return (await res.json()) as InvestorFlowPayload;
}

export async function fetchCvmFinancials(ticker: string): Promise<CvmFinancialsPayload | null> {
  const clean = ticker.trim().toUpperCase().replace(/\.SA$/, '');
  const res = await apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + `/api/market/financials/${encodeURIComponent(clean)}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Falha ao carregar demonstrativos CVM de ${clean}.`);
  }
  return (await res.json()) as CvmFinancialsPayload;
}

function normalizeDumpStatus(raw: unknown): DumpStatusSummary {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawDatasets = Array.isArray(obj.datasets) ? obj.datasets : [];
  const datasets: DumpDatasetMeta[] = rawDatasets.map((item) => {
    const d = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      key: String(d.key ?? '') as DumpDatasetKey,
      label: String(d.label ?? d.key ?? ''),
      description: String(d.description ?? ''),
      expectedFilePrefix: String(d.expectedFilePrefix ?? d.key ?? ''),
      loaded: Boolean(d.loaded),
      fileName: typeof d.fileName === 'string' ? d.fileName : null,
      ingestedAt: typeof d.ingestedAt === 'string' ? d.ingestedAt : null,
      recordCount: Number(d.recordCount ?? 0) || 0,
      tickersIndexed: Number(d.tickersIndexed ?? 0) || 0,
      bytesStored: Number(d.bytesStored ?? 0) || 0,
    };
  });

  const computedLoaded = datasets.filter((d) => d.loaded).length;
  const computedRecords = datasets.reduce((sum, d) => sum + d.recordCount, 0);

  return {
    dadosDeMercadoConfigured: Boolean(obj.dadosDeMercadoConfigured),
    loadedCount: Number(obj.loadedCount ?? obj.loadedDumpsCount ?? computedLoaded) || 0,
    totalSupported: Number(obj.totalSupported ?? obj.totalDatasets ?? datasets.length) || datasets.length,
    totalRecordsIndexed:
      Number(obj.totalRecordsIndexed ?? obj.totalRecords ?? computedRecords) || 0,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    datasets,
  };
}

export async function fetchDumpStatus(): Promise<DumpStatusSummary> {
  const res = await apiFetch('/api/market/dumps/status');
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Não foi possível consultar o status dos dumps locais.');
  }
  return normalizeDumpStatus(await res.json());
}

export async function uploadDumpFile(
  file: File,
  datasetType?: DumpDatasetKey | '',
): Promise<DumpIngestResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/octet-stream',
    'x-file-name': file.name,
  };
  if (datasetType) {
    headers['x-dataset-type'] = datasetType;
  }
  const buffer = await file.arrayBuffer();
  const res = await apiFetch('/api/market/dumps/ingest', {
    method: 'POST',
    headers,
    body: buffer,
  });
  const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || !raw.ok) {
    throw new Error(
      typeof raw.error === 'string' && raw.error
        ? raw.error
        : `Falha ao processar o arquivo ${file.name}.`,
    );
  }
  return {
    ok: true,
    fileName: typeof raw.fileName === 'string' ? raw.fileName : file.name,
    dataset: String(raw.dataset ?? raw.datasetType ?? datasetType ?? '') as DumpDatasetKey,
    recordCount: Number(raw.recordCount ?? 0) || 0,
    tickersIndexed: Number(raw.tickersIndexed ?? 0) || 0,
    bytesStored: Number(raw.bytesStored ?? 0) || 0,
    status: normalizeDumpStatus(raw.status),
  };
}

/** Persists compact market intelligence summaries to the user's Firestore /marketSnapshots subcollection */
export async function syncMarketSnapshotsToFirestore(
  uid: string,
  bundle: {
    macro?: MacroSnapshotPayload | null;
    treasury?: TreasurySnapshotPayload | null;
    investorFlow?: InvestorFlowPayload | null;
    dumpStatus?: DumpStatusSummary | null;
  },
): Promise<number> {
  let synced = 0;

  if (bundle.macro && canPersist(bundle.macro.source)) {
    await saveCloudMarketSnapshot(
      uid,
      'macro',
      bundle.macro.source,
      {
        referenceDate: bundle.macro.referenceDate,
        selicPct: bundle.macro.currentRates.selicPct,
        cdiPct: bundle.macro.currentRates.cdiPct,
        ipca12mPct: bundle.macro.currentRates.ipca12mPct,
        usdBrl: bundle.macro.currentRates.usdBrl,
        focusCount: bundle.macro.focus.length,
        yieldCurvePoints: bundle.macro.yieldCurves.length,
        updatedAt: bundle.macro.updatedAt,
      },
      bundle.macro.focus.length + bundle.macro.yieldCurves.length,
    );
    synced += 1;
  }

  if (bundle.treasury && canPersist(bundle.treasury.source)) {
    await saveCloudMarketSnapshot(
      uid,
      'treasury',
      bundle.treasury.source,
      {
        bondCount: bundle.treasury.bonds.length,
        updatedAt: bundle.treasury.updatedAt,
        sampleTopBond: bundle.treasury.bonds[0]?.name || '',
        sampleTopRate: bundle.treasury.bonds[0]?.annualRateLabel || '',
      },
      bundle.treasury.bonds.length,
    );
    synced += 1;
  }

  if (bundle.investorFlow && canPersist(bundle.investorFlow.source)) {
    await saveCloudMarketSnapshot(
      uid,
      'investor_flow',
      bundle.investorFlow.source,
      {
        range: bundle.investorFlow.range,
        foreignMn: bundle.investorFlow.totalsMn.foreignMn,
        institutionalMn: bundle.investorFlow.totalsMn.institutionalMn,
        individualMn: bundle.investorFlow.totalsMn.individualMn,
        othersMn: bundle.investorFlow.totalsMn.othersMn,
        pointsCount: bundle.investorFlow.series.length,
        updatedAt: bundle.investorFlow.updatedAt,
      },
      bundle.investorFlow.series.length,
    );
    synced += 1;
  }

  if (bundle.dumpStatus) {
    await saveCloudMarketSnapshot(
      uid,
      'dump_manifest',
      bundle.dumpStatus.loadedCount > 0 ? 'dump' : 'reference',
      {
        loadedCount: bundle.dumpStatus.loadedCount,
        totalSupported: bundle.dumpStatus.totalSupported,
        totalRecordsIndexed: bundle.dumpStatus.totalRecordsIndexed,
        dadosDeMercadoConfigured: bundle.dumpStatus.dadosDeMercadoConfigured,
        updatedAt: bundle.dumpStatus.updatedAt,
      },
      bundle.dumpStatus.totalRecordsIndexed,
    );
    synced += 1;
  }

  return synced;
}
