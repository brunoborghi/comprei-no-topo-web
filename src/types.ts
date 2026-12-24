export type WorkspaceId =
  | 'visao-geral'
  | 'ativos'
  | 'proventos'
  | 'risco'
  | 'mercado'
  | 'noticias'
  | 'explorar'
  | 'fire'
  | 'ir';

export type ExplorarSubTab = 'buscador' | 'fiis' | 'comparador' | 'alertas';

export type ViewportMode = 'desktop' | 'tablet' | 'mobile';
export type TextScaleMode = 100 | 200;
export type ThemeMode = 'dark' | 'light';
export type DensityMode = 'confortavel' | 'compacta';

export type FinancialStatus =
  | 'Confirmado'
  | 'Zero comprovado'
  | 'Parcial'
  | 'Recebido'
  | 'Anunciado'
  | 'Estimado'
  | 'Referência'
  | 'N/D';

export type AssetClass =
  | 'Ações BR'
  | 'FIIs'
  | 'ETFs'
  | 'BDRs'
  | 'Stocks EUA'
  | 'Cripto'
  | 'Tesouro'
  | 'Renda Fixa'
  | 'Previdência / Outros';

export type YieldCurveType = 'prefixado' | 'pct_cdi' | 'ipca_plus' | 'cdi_plus';

export interface YieldCurveConfig {
  curveType: YieldCurveType;
  rateValue: number; // e.g., 12.5 (% a.a.), 108 (% CDI), 6.5 (IPCA+6.5%), 1.5 (CDI+1.5%)
  label?: string;
}

export type CustomProductCategory =
  | 'Previdência Privada (VGBL)'
  | 'Previdência Privada (PGBL)'
  | 'Renda Fixa Customizada'
  | 'Fundo de Investimento'
  | 'Outro';

export interface CustomProduct {
  id: string;
  code: string;
  name: string;
  category: CustomProductCategory;
  institution: string;
  taxRegime?: 'Regressivo' | 'Progressivo' | 'Isento' | 'Padrão';
  curveType: YieldCurveType;
  rateValue: number;
  notes?: string;
}

export interface Asset {
  id: string;
  ticker: string;
  name: string;
  assetClass: AssetClass;
  sector: string;
  currency: 'BRL' | 'USD';
  quantity: number;
  avgPrice: number;
  currentPrice: number;
  fxRate: number;
  fxCoverage: 'Confirmado' | 'Parcial' | 'N/D';
  balanceBrl: number;
  investedBrl: number;
  priceChangePct: number;
  personalReturnPct: number | null;
  personalReturnStatus: FinancialStatus;
  weightPct: number;
  targetPct: number;
  dy12m: number | null;
  yoc12m: number | null;
  lastQuoteLabel: string;
  brandBg: string;
  brandFg: string;
  brandCode: string;
  sparkline: number[];
  customProductId?: string | null;
  yieldCurve?: YieldCurveConfig | null;
}

export type TransactionGroup = 'Negociação' | 'Fluxo externo' | 'Renda' | 'Custo';

export type TransactionType =
  | 'Compra'
  | 'Venda'
  | 'Aporte'
  | 'Retirada'
  | 'Dividendo'
  | 'Rendimento'
  | 'JCP'
  | 'Taxa/Corretagem';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  group: TransactionGroup;
  type: TransactionType;
  ticker: string | null;
  assetClass: AssetClass | 'Conta / Caixa';
  quantity: number | null;
  unitPrice: number | null;
  totalBrl: number;
  feesBrl: number;
  status: FinancialStatus;
  notes: string;
  customProductId?: string | null;
  yieldCurve?: YieldCurveConfig | null;
}

export type DividendCellStatus =
  | 'Recebido'
  | 'Anunciado'
  | 'Estimado'
  | 'Zero comprovado'
  | 'N/D';

export interface DividendCell {
  month: string;
  monthIdx: number;
  amountBrl: number | null;
  status: DividendCellStatus;
  taxBasis: 'Líquido' | 'Bruto';
  eventsCount: number;
  note?: string;
}

export interface DividendAssetRow {
  ticker: string;
  name: string;
  assetClass: AssetClass;
  cells: DividendCell[];
  totalReceivedBrl: number;
  totalAnnouncedBrl: number;
  totalEstimatedBrl: number;
  dy12m: number | null;
  yoc12m: number | null;
}

export interface EventItem {
  id: string;
  tab: 'Agenda' | 'Documentos' | 'Notícias';
  date: string;
  ticker: string | null;
  title: string;
  source: string;
  impact: 'Alto' | 'Médio' | 'Informativo';
  category: string;
  summary: string;
  details: string;
  watchlisted?: boolean;
}

export interface FocusIndicator {
  id: string;
  indicator: string;
  unit: string;
  daily2026: number;
  daily2027: number;
  daily2028: number;
  weekly2026: number;
  weekly2027: number;
  weekly2028: number;
  trend4w: 'Alta' | 'Estável' | 'Queda';
}

export interface FocusWeeklyPoint {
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

export interface MarketNewsItem {
  id: string;
  title: string;
  publisher: string;
  link: string|null;
  canonicalUrl?:string|null;
  language?:string|null;
  collectedAt?:string;
  publishedAt: string|null;
  category: 'Carteira' | 'Brasil / B3' | 'Global / EUA' | 'FIIs' | 'Macro';
  relatedTickers: string[];
  summary?: string;
  source: 'yahoo' | 'rss' | 'local';
}

export interface AiMarketBriefing {
  headline: string;
  summary: string;
  sentiment: 'Construtivo' | 'Neutro' | 'Cauteloso' | 'Volátil';
  macroHighlights: string[];
  portfolioImpact: string;
  watchToday: string[];
  generatedAt: string;
  model: string;
  usedFallback?: boolean;
  cached?: boolean;
}

export type BackupMode = 'merge' | 'replace' | 'restore';
export type CollectionPolicy = 'Mesclar' | 'Substituir' | 'Preservar';

export interface BackupCollectionPreview {
  collection: string;
  policy: CollectionPolicy;
  incomingCount: number;
  duplicatesSkipped: number;
  conflictsCount: number;
  currentCount: number;
}

export interface LocalUserProfile {
  name: string;
  email: string;
  initials: string;
  signedIn: boolean;
  uid?: string | null;
  photoUrl?: string | null;
  syncMode?: 'local' | 'cloud';
}

/* ============================================================================
 * Financial Platform & Fundamentalist Intelligence Types
 * ============================================================================ */

export interface DreYearEntry {
  year: number;
  revenueBn: number;
  ebitdaBn: number | null;
  netIncomeBn: number;
  netMarginPct: number;
}

export interface FiiMetrics {
  tipoFii: 'Tijolo' | 'Papel' | 'Híbrido' | 'FOF';
  segmentoFii: 'Logística' | 'Papel / CRI' | 'Shoppings' | 'Lajes Corporativas';
  vacanciaFisicaPct: number | null;
  capRatePct: number | null;
  liquidezDiariaM: number;
  patrimonioLiquidoBi: number;
  cotistasMil: number;
  ultimoRendimento: number;
  vpPorCota: number;
  taxaAdmPct: number;
  imoveisCount: number | null;
}

export interface FundamentalMetrics {
  pl: number | null;
  pvp: number | null;
  evEbitda: number | null;
  psr: number | null;
  lpa: number | null;
  vpa: number | null;
  dy12m: number | null;
  payoutPct: number | null;
  roePct: number | null;
  roicPct: number | null;
  roaPct: number | null;
  margemBrutaPct: number | null;
  margemEbitdaPct: number | null;
  margemLiquidaPct: number | null;
  divLiqEbitda: number | null;
  divLiqPl: number | null;
  liquidezCorrente: number | null;
  cagrReceita5aPct: number | null;
  cagrLucro5aPct: number | null;
  valorMercadoBi: number | null;
  liquidezMediaM: number | null;
}

export interface MarketSecurity {
  id: string;
  ticker: string;
  name: string;
  assetClass: AssetClass;
  sector: string;
  currency: 'BRL' | 'USD';
  referencePrice: number;
  fxRate: number;
  brandBg: string;
  brandFg: string;
  brandCode: string;
  sparkline: number[];
  fundamentals: FundamentalMetrics;
  annualDps5y: number[];
  dre5y: DreYearEntry[];
  fiiMetrics?: FiiMetrics;
  beta: number | null;
  annualVolatilityPct: number | null;
  correlationGroup:
    | 'bancos'
    | 'industria'
    | 'commodities'
    | 'utilities'
    | 'fii_tijolo'
    | 'fii_papel'
    | 'us_tech'
    | 'us_broad'
    | 'rf_br';
}

export interface MarketClock {
  tradedAt: string | null;
  timeZone: string | null;
  session: string;
  source: string;
  collectedAt: string;
  previousClose: number | null;
  operational: boolean;
}
export interface LiveQuoteEntry {
  clock?: MarketClock;
  ticker: string;
  price: number;
  changePct: number | null;
  currency: 'BRL' | 'USD';
  source: 'yahoo' | 'brapi';
  updatedAt: string;
}

export interface ValuationResult {
  grahamPrice: number | null;
  grahamMarginPct: number | null;
  bazinPrice: number | null;
  bazinMarginPct: number | null;
  avgDps5y: number | null;
  desiredDyPct: number;
  pvpDiscountPct: number | null;
}

export interface ChecklistItem {
  id: string;
  label: string;
  rule: string;
  actualLabel: string;
  status: 'pass' | 'fail' | 'nd';
  weight: number;
}

export interface ChecklistResult {
  score: number;
  passedCount: number;
  evaluatedCount: number;
  label: 'Excelente' | 'Sólido' | 'Atenção' | 'Defensivo';
  items: ChecklistItem[];
}

export type AlertRuleType =
  | 'below_price'
  | 'above_price'
  | 'below_bazin'
  | 'below_graham'
  | 'pvp_below';

export interface PriceAlert {
  id: string;
  ticker: string;
  ruleType: AlertRuleType;
  targetValue: number;
  note: string;
  active: boolean;
  createdAt: string;
}

export interface AiAssetAnalysis {
  summary: string;
  strengths: string[];
  risks: string[];
  valuationRead: string;
  dividendRead: string;
  verdictLabel: string;
  generatedAt: string;
  model: string;
  usedFallback?: boolean;
  cached?: boolean;
}

/* ============================================================================
 * Unified Filter Bar & Live Market (Yahoo Finance Candlestick) Types
 * ============================================================================ */

export interface ActiveFilterChip {
  id: string;
  label: string;
  onRemove: () => void;
}

export interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface CandleResponsePayload {
  clock?: MarketClock;
  seriesChangePct?: number | null;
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

export interface MarketSearchItem {
  source?: string;
  trace?: {
    identity: {status:string; match?: {id:string}|null; candidates:{id:string}[]};
    currency:string; source:string; collectedAt:string; revision:string;
    fields:Record<string,{value:number|null; unit:string; nature:string; asOf?:string|null;
      validUntil?:string|null; coverage:string}>;
  };
  symbol: string;
  displayTicker: string;
  name: string;
  exchange: string;
  quoteType: string;
  assetClass?: AssetClass;
  currency?: 'BRL' | 'USD';
  sector?: string;
  price?: number | null;
  changePct?: number | null;
  volume?: number | null;
  marketCap?: number | null;
}

export type CorporateEventKind = 'dividend' | 'jcp' | 'split' | 'bonus';

export interface CorporateEvent {
  id: string;
  ticker: string;
  kind: CorporateEventKind;
  exDate: string; // YYYY-MM-DD
  paymentDate: string | null;
  amountPerShare: number | null;
  numerator: number | null;
  denominator: number | null;
  splitRatio: string | null;
  currency: 'BRL' | 'USD';
  source: 'yahoo' | 'brapi';
  label: string;
}

export type CorporateEventOverrideAction = 'override' | 'ignore' | 'manual';

export interface CorporateEventOverride {
  id: string;
  eventKey: string;
  ticker: string;
  kind: CorporateEventKind;
  action: CorporateEventOverrideAction;
  exDate: string; // YYYY-MM-DD
  paymentDate?: string | null;
  amountPerShare?: number | null;
  totalOverrideBrl?: number | null;
  numerator?: number | null;
  denominator?: number | null;
  taxRatePct?: number | null;
  notes: string;
}

export interface DynamicAssetProfile {
  ticker: string;
  name: string;
  assetClass: AssetClass;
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
    sessionVolumeUnits?: number | null;
    liquidezMediaM: number | null;
    roePct: number | null;
    dividendYieldPct: number | null;
  };
  events: CorporateEvent[];
  source: 'yahoo' | 'brapi' | 'hybrid';
  brapiEnhanced: boolean;
  fetchedAt: string;
}

export interface AppliedSplitRecord {
  id: string;
  eventKey: string;
  ticker: string;
  kind: 'split' | 'bonus';
  exDate: string;
  ratioLabel: string;
  numerator: number;
  denominator: number;
  qtyBefore: number;
  qtyAfter: number;
  avgPriceBefore: number;
  avgPriceAfter: number;
  source: 'auto' | 'overridden' | 'manual';
  notes: string;
}

export interface ComputedDividendRecord {
  id: string;
  eventKey: string;
  ticker: string;
  assetName: string;
  assetClass: AssetClass;
  kind: 'dividend' | 'jcp';
  exDate: string;
  paymentDate: string | null;
  heldQuantity: number;
  amountPerShare: number;
  grossBrl: number;
  taxRatePct: number;
  netBrl: number;
  currency: 'BRL' | 'USD';
  source: 'auto' | 'overridden' | 'manual';
  notes: string;
}

export interface ConsolidatedEventsResult {
  appliedSplits: AppliedSplitRecord[];
  computedDividends: ComputedDividendRecord[];
  dividendMatrix: DividendAssetRow[];
  splitAdjustedPositions: Record<
    string,
    {
      quantity: number;
      avgPrice: number;
      appliedSplitsCount: number;
    }
  >;
  autoDividendsCount: number;
  autoSplitsCount: number;
  overriddenCount: number;
}

export interface HorizontalDrawing {
  id: string;
  kind: 'horizontal';
  price: number;
  label: string;
  color: string;
}

export interface TrendlineDrawing {
  id: string;
  kind: 'trendline';
  p1: { time: number; price: number };
  p2: { time: number; price: number };
  color: string;
}

export type ChartDrawing = HorizontalDrawing | TrendlineDrawing;

/* ============================================================================
 * Smart AI Portfolio Importer & Multi-Format Exporter Types
 * ============================================================================ */

export type ImportSheetCategory =
  | 'transactions'
  | 'positions'
  | 'dividends'
  | 'custom_products'
  | 'ignore';

export interface ImportColumnMap {
  date: string | null;
  ticker: string | null;
  name: string | null;
  type: string | null;
  assetClass: string | null;
  quantity: string | null;
  unitPrice: string | null;
  totalValue: string | null;
  fees: string | null;
  institution: string | null;
  yieldCurve: string | null;
  taxRegime: string | null;
  notes: string | null;
}

export interface ImportSheetProposal {
  sheetName: string;
  category: ImportSheetCategory;
  confidence: 'alta' | 'media' | 'baixa';
  notes: string;
  currency: 'BRL' | 'USD';
  defaultAssetClass: AssetClass | 'auto';
  defaultTransactionType: TransactionType | 'auto';
  columnMap: ImportColumnMap;
}

export interface ImportAnalysisProposal {
  detectedSource: string;
  summary: string;
  sheets: ImportSheetProposal[];
}

export interface ParsedRawSheet {
  sheetName: string;
  headers: string[];
  rows: Record<string, string>[];
}

export interface NativeBackupPayload {
  app?: string;
  exportedAt?: string;
  profile?: Partial<LocalUserProfile>;
  classTargets?: Partial<Record<AssetClass, number>>;
  cerradoNotes?: Record<string, number>;
  priceAlerts?: PriceAlert[];
  compareTickers?: string[];
  customProducts?: CustomProduct[];
  assets?: Asset[];
  transactions?: Transaction[];
  watchlistIds?: string[];
}

export interface ParsedImportFile {
  fileName: string;
  fileSizeBytes: number;
  fileType: 'json' | 'csv' | 'xlsx';
  sheets: ParsedRawSheet[];
  nativeBackup?: NativeBackupPayload | null;
}

export type ImportRowStatus = 'novo' | 'duplicado' | 'conflito';
export type ImportRowAction = 'importar' | 'mesclar' | 'ignorar';

export interface ImportPreviewRow {
  id: string;
  sheetName: string;
  sourceRowIndex: number;
  category: Exclude<ImportSheetCategory, 'ignore'>;
  status: ImportRowStatus;
  statusReason: string;
  action: ImportRowAction;
  // Normalized editable fields
  date: string;
  ticker: string;
  name: string;
  transactionType: TransactionType;
  assetClass: AssetClass;
  currency: 'BRL' | 'USD';
  quantity: number;
  unitPrice: number;
  totalBrl: number;
  feesBrl: number;
  institution: string;
  taxRegime: NonNullable<CustomProduct['taxRegime']>;
  curveType: YieldCurveType | null;
  curveRate: number | null;
  notes: string;
  existingAssetId?: string | null;
  existingCustomProductId?: string | null;
}

export interface SmartImportCommitPayload {
  rows: ImportPreviewRow[];
  consolidateWithMarket?: boolean;
  nativeBackup?: {
    data: NativeBackupPayload;
    mode: 'merge' | 'replace';
  } | null;
}

