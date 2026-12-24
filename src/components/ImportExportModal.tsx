import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { ASSET_CLASSES, formatBrl } from '../data/syntheticData';
import { apiFetch } from '../services/apiClient';
import {
  buildHeuristicProposal,
  buildPreviewRowsFromProposal,
  exportPortfolioCsv,
  exportPortfolioJson,
  exportPortfolioXlsx,
  parseUploadedPortfolioFile,
} from '../utils/portfolioImportExport';
import { YIELD_CURVE_LABELS } from '../utils/yieldCurve';
import { useBodyScrollLock } from '../utils/scrollLock';
import type {
  Asset,
  AssetClass,
  CustomProduct,
  ImportAnalysisProposal,
  ImportColumnMap,
  ImportPreviewRow,
  ImportRowAction,
  ImportRowStatus,
  ImportSheetCategory,
  LocalUserProfile,
  ParsedImportFile,
  PriceAlert,
  SmartImportCommitPayload,
  Transaction,
  TransactionType,
  ViewportMode,
  YieldCurveType,
} from '../types';

interface ImportExportModalProps {
  open: boolean;
  initialTab?: 'import' | 'export';
  onClose: () => void;
  viewportMode: ViewportMode;
  assets: Asset[];
  transactions: Transaction[];
  customProducts: CustomProduct[];
  classTargets: Record<AssetClass, number>;
  cerradoNotes: Record<string, number>;
  priceAlerts: PriceAlert[];
  compareTickers: string[];
  watchlistIds: string[];
  profile: LocalUserProfile;
  onCommitImport: (payload: SmartImportCommitPayload) => void;
  onNotify?: (message: string) => void;
}

const ALL_ASSET_CLASSES: AssetClass[] = [...ASSET_CLASSES];

const ALL_TX_TYPES: TransactionType[] = [
  'Compra',
  'Venda',
  'Aporte',
  'Retirada',
  'Dividendo',
  'Rendimento',
  'JCP',
  'Taxa/Corretagem',
];

const CATEGORY_LABELS: Record<ImportSheetCategory, string> = {
  transactions: 'Transações',
  positions: 'Posições',
  dividends: 'Proventos',
  custom_products: 'Prev. / Outros',
  ignore: 'Ignorar aba',
};

const COLUMN_MAP_FIELDS: { key: keyof ImportColumnMap; label: string }[] = [
  { key: 'ticker', label: 'Ticker / Código' },
  { key: 'name', label: 'Nome / Produto' },
  { key: 'date', label: 'Data' },
  { key: 'type', label: 'Tipo / Operação' },
  { key: 'assetClass', label: 'Classe' },
  { key: 'quantity', label: 'Quantidade' },
  { key: 'unitPrice', label: 'Preço Unitário' },
  { key: 'totalValue', label: 'Valor Total / Saldo' },
  { key: 'fees', label: 'Taxas / IR' },
  { key: 'yieldCurve', label: 'Curva de Juros' },
  { key: 'institution', label: 'Instituição' },
  { key: 'notes', label: 'Observações' },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadSampleCsvTemplate() {
  const lines = [
    'Data;Tipo;Ticker;Nome;Classe;Quantidade;Preco_Unitario;Total_BRL;Taxas_BRL;Curva_Juros;Observacoes',
    '2026-11-10;Compra;ITUB4;Itaú Unibanco;Ações BR;100;36,40;3640,00;0,00;;Aporte mensal',
    '2026-11-15;Dividendo;HGLG11;CSHG Logística;FIIs;40;1,10;44,00;0,00;;Rendimento mensal',
    '2026-11-20;Compra;PREV-BTG;VGBL BTG IPCA+;Previdência / Outros;1;1500,00;1500,00;0,00;IPCA + 6,2%;Aporte previdência',
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modelo-importacao-comprei-no-topo.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportExportModal({
  open,
  initialTab = 'import',
  onClose,
  viewportMode,
  assets,
  transactions,
  customProducts,
  classTargets,
  cerradoNotes,
  priceAlerts,
  compareTickers,
  watchlistIds,
  profile,
  onCommitImport,
  onNotify,
}: ImportExportModalProps) {
  const [activeTab, setActiveTab] = useState<'import' | 'export'>(initialTab);

  // Import state
  const [dragOver, setDragOver] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [parsedFile, setParsedFile] = useState<ParsedImportFile | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  // Native JSON backup mode
  const [nativeMode, setNativeMode] = useState<'merge' | 'replace'>('merge');

  // AI analysis state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiMeta, setAiMeta] = useState<{
    model: string;
    usedFallback?: boolean;
    cached?: boolean;
    mode: 'ai' | 'local';
  } | null>(null);
  const [proposal, setProposal] = useState<ImportAnalysisProposal | null>(null);
  const [showColumnMapper, setShowColumnMapper] = useState(false);

  // Preview rows & filters
  const [previewRows, setPreviewRows] = useState<ImportPreviewRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | ImportRowStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | Exclude<ImportSheetCategory, 'ignore'>
  >('all');
  const [rowSearch, setRowSearch] = useState('');
  const [consolidateWithMarket, setConsolidateWithMarket] = useState(true);

  // Export state
  const [csvScope, setCsvScope] = useState<'posicoes' | 'extrato' | 'proventos'>('posicoes');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const generation = useRef(0);
  const resetImportState = useCallback(() => {
    generation.current++;
    setAiLoading(false);
    setParsingFile(false);
    setParsedFile(null);
    setParseError(null);
    setAiError(null);
    setAiMeta(null);
    setProposal(null);
    setPreviewRows([]);
    setShowColumnMapper(false);
    setStatusFilter('all');
    setCategoryFilter('all');
    setRowSearch('');
    setNativeMode('merge');
    setConsolidateWithMarket(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  useEffect(() => {
    if (!open) resetImportState();
    return () => { generation.current++; };
  }, [open, resetImportState]);

  const applyProposalToPreview = useCallback(
    (file: ParsedImportFile, nextProposal: ImportAnalysisProposal) => {
      setProposal(nextProposal);
      const rows = buildPreviewRowsFromProposal(
        file,
        nextProposal,
        assets,
        transactions,
        customProducts,
      );
      setPreviewRows(rows);
    },
    [assets, transactions, customProducts],
  );

  const runAiMapping = useCallback(
    async (file: ParsedImportFile, forceRefresh = false) => {
      const id = ++generation.current;
      setAiLoading(true);
      setAiError(null);
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 25000);
      try {
        const res = await apiFetch('/api/ai/analyze-import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            fileName: 'arquivo',
            fileType: file.fileType,
            forceRefresh,
            sheets: file.sheets.slice(0, 8).map((s, index) => ({
              sheetName: 'Planilha ' + (index + 1),
              headers: s.headers.slice(0, 40).filter(h => h && h.length <= 80 && !/[@\x00-\x1f]|\d{5}/.test(h)),
              rowCount: s.rows.length,
              sampleRows: [],
            })),
          }),
        }).finally(() => window.clearTimeout(timeoutId));
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Falha ao analisar arquivo com IA.');
        }
        if (id !== generation.current) return;
        const rawProposal = data.proposal ?? data;
        const aiProposal: ImportAnalysisProposal = {
          detectedSource: rawProposal.detectedSource || 'Arquivo importado',
          summary: rawProposal.summary || 'Mapeamento concluído pela IA.',
          sheets: rawProposal.sheets.map((mapping: ImportAnalysisProposal['sheets'][number]) => {
            const index = file.sheets.slice(0, 8).findIndex((_, i) => 'Planilha ' + (i + 1) === mapping.sheetName);
            if (index < 0) throw new Error('Aba desconhecida.');
            return { ...mapping, sheetName: file.sheets[index].sheetName };
          }),
        };
        setAiMeta({
          model: data.model || 'gemini-4-hydrogen',
          usedFallback: Boolean(data.usedFallback),
          cached: Boolean(data.cached),
          mode: 'ai',
        });
        applyProposalToPreview(file, aiProposal);
      } catch (err) {
        if (id !== generation.current) return;
        if (err instanceof DOMException && err.name === 'AbortError') {
          setAiError(
            'A análise por IA excedeu o tempo limite. Você pode tentar novamente ou usar o mapeamento local abaixo.',
          );
        } else {
          setAiError(
            err instanceof Error
              ? err.message
              : 'Não foi possível concluir a análise inteligente agora.',
          );
        }
      } finally {
        if (id === generation.current) setAiLoading(false);
      }
    },
    [applyProposalToPreview],
  );

  const useLocalFallbackMapping = useCallback(() => {
    if (!parsedFile) return;
    generation.current++;
    setAiLoading(false);
    const localProposal = buildHeuristicProposal(parsedFile);
    setAiError(null);
    setAiMeta({
      model: 'Mapeamento local por cabeçalhos',
      mode: 'local',
    });
    setShowColumnMapper(true);
    applyProposalToPreview(parsedFile, localProposal);
  }, [parsedFile, applyProposalToPreview]);

  const handleSelectedFile = useCallback(
    async (file: File) => {
      resetImportState();
      const id = generation.current;
      setParsingFile(true);
      try {
        const parsed = await parseUploadedPortfolioFile(file);
        if (id !== generation.current) return;
        setParsedFile(parsed);
        setParsingFile(false);

        if (parsed.nativeBackup) {
          return;
        }
        await runAiMapping(parsed, false);
      } catch (err) {
        if (id !== generation.current) return;
        setParsingFile(false);
        setParseError(
          err instanceof Error ? err.message : 'Erro ao ler o arquivo selecionado.',
        );
      }
    },
    [resetImportState, runAiMapping],
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleSelectedFile(file);
  };

  const handleSheetCategoryChange = (sheetName: string, category: ImportSheetCategory) => {
    if (!parsedFile || !proposal) return;
    const next: ImportAnalysisProposal = {
      ...proposal,
      sheets: proposal.sheets.map((s) =>
        s.sheetName === sheetName
          ? {
              ...s,
              category,
              defaultAssetClass:
                category === 'custom_products' ? 'Previdência / Outros' : s.defaultAssetClass,
              defaultTransactionType:
                category === 'dividends' ? 'Dividendo' : s.defaultTransactionType,
            }
          : s,
      ),
    };
    applyProposalToPreview(parsedFile, next);
  };

  const handleSheetCurrencyChange = (sheetName: string, currency: 'BRL' | 'USD') => {
    if (!parsedFile || !proposal) return;
    const next: ImportAnalysisProposal = {
      ...proposal,
      sheets: proposal.sheets.map((s) =>
        s.sheetName === sheetName ? { ...s, currency } : s,
      ),
    };
    applyProposalToPreview(parsedFile, next);
  };

  const handleColumnMapChange = (
    sheetName: string,
    field: keyof ImportColumnMap,
    headerName: string,
  ) => {
    if (!parsedFile || !proposal) return;
    const next: ImportAnalysisProposal = {
      ...proposal,
      sheets: proposal.sheets.map((s) =>
        s.sheetName === sheetName
          ? {
              ...s,
              columnMap: {
                ...s.columnMap,
                [field]: headerName || null,
              },
            }
          : s,
      ),
    };
    applyProposalToPreview(parsedFile, next);
  };

  const updateRow = useCallback(
    (rowId: string, patch: Partial<ImportPreviewRow>) => {
      setPreviewRows((prev) =>
        prev.map((row) => {
          if (row.id !== rowId) return row;
          const updated = { ...row, ...patch };
          if (
            (patch.quantity !== undefined || patch.unitPrice !== undefined) &&
            patch.totalBrl === undefined &&
            updated.quantity > 0 &&
            updated.unitPrice > 0
          ) {
            const fx = updated.currency === 'USD' ? 5.65 : 1;
            updated.totalBrl = Number((updated.quantity * updated.unitPrice * fx).toFixed(2));
          }
          if (
            patch.assetClass === 'Previdência / Outros' &&
            !updated.curveType
          ) {
            updated.curveType = 'pct_cdi';
            updated.curveRate = 100;
          }
          return updated;
        }),
      );
    },
    [],
  );

  const applyBulkAction = (
    targetStatus: ImportRowStatus,
    action: ImportRowAction,
  ) => {
    setPreviewRows((prev) =>
      prev.map((row) => (row.status === targetStatus ? { ...row, action } : row)),
    );
  };

  const counts = useMemo(() => {
    let novos = 0;
    let duplicados = 0;
    let conflitos = 0;
    let selected = 0;
    for (const r of previewRows) {
      if (r.status === 'novo') novos++;
      else if (r.status === 'duplicado') duplicados++;
      else if (r.status === 'conflito') conflitos++;
      if (r.action !== 'ignorar') selected++;
    }
    return { total: previewRows.length, novos, duplicados, conflitos, selected };
  }, [previewRows]);

  const filteredRows = useMemo(() => {
    const q = rowSearch.trim().toLowerCase();
    return previewRows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (
        q &&
        !r.ticker.toLowerCase().includes(q) &&
        !r.name.toLowerCase().includes(q) &&
        !r.assetClass.toLowerCase().includes(q) &&
        !r.notes.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [previewRows, statusFilter, categoryFilter, rowSearch]);

  const handleConfirmCommit = () => {
    if (parsedFile?.nativeBackup) {
      onCommitImport({
        rows: [],
        nativeBackup: {
          data: parsedFile.nativeBackup,
          mode: nativeMode,
        },
      });
      resetImportState();
      onClose();
      return;
    }

    const activeRows = previewRows.filter((r) => r.action !== 'ignorar');
    if (activeRows.length === 0) return;
    onCommitImport({
      rows: activeRows,
      nativeBackup: null,
      consolidateWithMarket,
    });
    resetImportState();
    onClose();
  };

  const handleExportXlsxClick = () => {
    exportPortfolioXlsx({ assets, transactions, customProducts, classTargets });
    onNotify?.('Planilha Excel (.xlsx) multi-abas baixada com sucesso.');
  };

  const handleExportCsvClick = () => {
    exportPortfolioCsv(csvScope, assets, transactions);
    onNotify?.(`Arquivo CSV (${csvScope}) exportado em padrão PT-BR.`);
  };

  const handleExportJsonClick = () => {
    exportPortfolioJson({
      profile,
      classTargets,
      cerradoNotes,
      priceAlerts,
      compareTickers,
      customProducts,
      assets,
      transactions,
      watchlistIds,
    });
    onNotify?.('Backup completo JSON baixado com sucesso.');
  };

  if (!open) return null;

  const isMobile = viewportMode === 'mobile';
  const dividendCount = transactions.filter(
    (t) =>
      t.group === 'Renda' ||
      t.type === 'Dividendo' ||
      t.type === 'JCP' ||
      t.type === 'Rendimento',
  ).length;

  const statusMeta = (status: ImportRowStatus) => {
    if (status === 'novo') {
      return {
        label: 'Novo',
        className: 'text-[var(--cnt-positive)]',
        dotClass: 'bg-[var(--cnt-positive)]',
      };
    }
    if (status === 'conflito') {
      return {
        label: 'Conflito',
        className: 'text-[var(--cnt-warning)]',
        dotClass: 'bg-[var(--cnt-warning)]',
      };
    }
    return {
      label: 'Duplicado',
      className: 'text-[var(--cnt-text-secondary)]',
      dotClass: 'bg-[var(--cnt-text-secondary)]',
    };
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-6 bg-black/65 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label="Importar e Exportar Carteira"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full bg-[var(--cnt-card)] border border-[var(--cnt-border-strong)] shadow-2xl flex flex-col overflow-hidden ${
          isMobile
            ? 'h-[94dvh] rounded-t-[20px]'
            : 'max-w-[1180px] max-h-[90vh] rounded-[18px]'
        }`}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[var(--cnt-border-subtle)] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base md:text-lg font-semibold text-[var(--cnt-text-primary)] tracking-tight">
              Central de Importação Inteligente e Exportação
            </h2>
            <p className="text-xs text-[var(--cnt-text-secondary)] mt-0.5">
              Leia arquivos XLSX, CSV ou JSON de corretoras e consolidadores com revisão anti-duplicidade, ou exporte sua carteira completa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar central de importação e exportação"
            className="min-h-[40px] min-w-[40px] rounded-[10px] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 py-3 border-b border-[var(--cnt-border-subtle)] flex flex-wrap items-center justify-between gap-3 shrink-0 bg-[var(--cnt-bg)]/40">
          <div className="inline-flex p-1 rounded-[11px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)]">
            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className={`min-h-[38px] px-4 rounded-[8px] text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                activeTab === 'import'
                  ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                  : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
              <span>Importar com IA</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('export')}
              className={`min-h-[38px] px-4 rounded-[8px] text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                activeTab === 'export'
                  ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                  : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
              }`}
            >
              <Download className="w-3.5 h-3.5 text-[var(--cnt-positive)]" />
              <span>Exportar Carteira</span>
            </button>
          </div>

          {activeTab === 'import' && parsedFile && (
            <button
              type="button"
              onClick={resetImportState}
              className="min-h-[36px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Enviar outro arquivo</span>
            </button>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {activeTab === 'import' ? (
            <>
              {/* STEP 1: Dropzone */}
              {!parsedFile && (
                <div className="space-y-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.json"
                    onChange={handleFileInputChange}
                    className="hidden"
                  />
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`rounded-[16px] border-2 border-dashed p-8 md:p-12 text-center transition-colors cursor-pointer ${
                      dragOver
                        ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/10'
                        : 'border-[var(--cnt-border-strong)] bg-[var(--cnt-elevated)]/30 hover:border-[var(--cnt-primary)]/70'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-[14px] bg-[var(--cnt-primary)]/15 text-[var(--cnt-accent)] mx-auto flex items-center justify-center mb-3">
                      {parsingFile ? (
                        <Loader2 className="w-6 h-6 animate-spin" />
                      ) : (
                        <Upload className="w-6 h-6" />
                      )}
                    </div>
                    <div className="text-sm md:text-base font-semibold text-[var(--cnt-text-primary)]">
                      {parsingFile
                        ? 'Lendo estrutura do arquivo...'
                        : 'Arraste seu arquivo aqui ou clique para selecionar'}
                    </div>
                    <p className="text-xs text-[var(--cnt-text-secondary)] mt-1.5 max-w-xl mx-auto leading-relaxed">
                      Aceita <strong className="text-[var(--cnt-text-primary)]">.xlsx</strong>,{' '}
                      <strong className="text-[var(--cnt-text-primary)]">.xls</strong>,{' '}
                      <strong className="text-[var(--cnt-text-primary)]">.csv</strong> e{' '}
                      <strong className="text-[var(--cnt-text-primary)]">.json</strong> — extratos da Área do Investidor B3, Investidor10, StatusInvest, Kinvo, corretoras, planilhas pessoais ou backup do Comprei no Topo.
                    </p>
                    <div className="mt-4 inline-flex items-center gap-2 px-4 min-h-[40px] rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold">
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Selecionar arquivo</span>
                    </div>
                  </div>

                  {parseError && (
                    <div className="rounded-[12px] border border-[var(--cnt-negative)]/40 bg-[var(--cnt-negative)]/10 px-4 py-3 text-xs text-[var(--cnt-negative)] flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{parseError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] p-3.5 space-y-1">
                      <div className="font-semibold text-[var(--cnt-text-primary)]">
                        1. Leitura híbrida segura
                      </div>
                      <p className="text-[var(--cnt-text-secondary)] leading-relaxed">
                        Seu arquivo é lido no navegador. A IA recebe até 40 cabeçalhos e a contagem de linhas de até 8 abas. Os valores ficam no navegador.
                      </p>
                    </div>
                    <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] p-3.5 space-y-1">
                      <div className="font-semibold text-[var(--cnt-text-primary)]">
                        2. Proteção anti-duplicidade
                      </div>
                      <p className="text-[var(--cnt-text-secondary)] leading-relaxed">
                        Cada linha é comparada com sua carteira atual e marcada como Novo, Duplicado ou Conflito antes de gravar.
                      </p>
                    </div>
                    <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] p-3.5 flex flex-col justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[var(--cnt-text-primary)]">
                          3. Precisa de um modelo?
                        </div>
                        <p className="text-[var(--cnt-text-secondary)] leading-relaxed mt-0.5">
                          Baixe um CSV pronto com ações, FIIs, proventos e previdência com curva de juros.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={downloadSampleCsvTemplate}
                        className="self-start text-xs font-semibold text-[var(--cnt-accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar CSV de exemplo</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2A: Native Backup JSON Fast Path */}
              {parsedFile && parsedFile.nativeBackup && (
                <div className="space-y-4">
                  <div className="rounded-[14px] border border-[var(--cnt-positive)]/35 bg-[var(--cnt-positive)]/8 p-4 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-[var(--cnt-positive)] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        Backup nativo do Comprei no Topo reconhecido
                      </div>
                      <div className="text-xs text-[var(--cnt-text-secondary)] mt-0.5">
                        Arquivo <span className="font-mono text-[var(--cnt-text-primary)]">{parsedFile.fileName}</span> ({formatFileSize(parsedFile.fileSizeBytes)}) · restauração direta sem gastar cota de IA.
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      {
                        label: 'Posições',
                        incoming: parsedFile.nativeBackup.assets?.length ?? 0,
                        current: assets.length,
                      },
                      {
                        label: 'Lançamentos',
                        incoming: parsedFile.nativeBackup.transactions?.length ?? 0,
                        current: transactions.length,
                      },
                      {
                        label: 'Prev. / Outros',
                        incoming: parsedFile.nativeBackup.customProducts?.length ?? 0,
                        current: customProducts.length,
                      },
                      {
                        label: 'Alertas',
                        incoming: parsedFile.nativeBackup.priceAlerts?.length ?? 0,
                        current: priceAlerts.length,
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-[12px] border border-[var(--cnt-border-subtle)] p-3.5"
                      >
                        <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                          {item.label}
                        </div>
                        <div className="text-lg font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
                          {item.incoming}
                        </div>
                        <div className="text-[11px] text-[var(--cnt-text-secondary)] tnum">
                          Atual: {item.current}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[var(--cnt-text-secondary)]">
                      Modo de restauração
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setNativeMode('merge')}
                        className={`p-3.5 rounded-[12px] border text-left transition-colors cursor-pointer ${
                          nativeMode === 'merge'
                            ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/10'
                            : 'border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                          Mesclar sem duplicar (recomendado)
                        </div>
                        <p className="text-[11px] text-[var(--cnt-text-secondary)] mt-1">
                          Preserva seus registros atuais e adiciona apenas o que ainda não existe.
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNativeMode('replace')}
                        className={`p-3.5 rounded-[12px] border text-left transition-colors cursor-pointer ${
                          nativeMode === 'replace'
                            ? 'border-[var(--cnt-warning)] bg-[var(--cnt-warning)]/10'
                            : 'border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                          Substituir carteira atual
                        </div>
                        <p className="text-[11px] text-[var(--cnt-text-secondary)] mt-1">
                          Restaura o estado exato do arquivo (você ainda poderá desfazer pelo aviso na tela).
                        </p>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2B & 3: External File AI Analysis + Editable Reconciliation */}
              {parsedFile && !parsedFile.nativeBackup && (
                <div className="space-y-4">
                  {/* File Banner */}
                  <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileSpreadsheet className="w-5 h-5 text-[var(--cnt-accent)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--cnt-text-primary)] truncate">
                          {parsedFile.fileName}
                        </div>
                        <div className="text-[11px] text-[var(--cnt-text-secondary)] tnum">
                          {parsedFile.fileType.toUpperCase()} · {formatFileSize(parsedFile.fileSizeBytes)} ·{' '}
                          {parsedFile.sheets.length} aba(s) ·{' '}
                          {parsedFile.sheets.reduce((s, sh) => s + sh.rows.length, 0)} linha(s) brutas
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {aiMeta && (
                        <span className="text-[11px] font-mono text-[var(--cnt-text-secondary)]">
                          {aiMeta.model}
                          {aiMeta.usedFallback ? ' · fallback' : ''}
                          {aiMeta.cached ? ' · cache' : ''}
                        </span>
                      )}
                      {!aiLoading && (
                        <button
                          type="button"
                          onClick={() => void runAiMapping(parsedFile, true)}
                          className="min-h-[34px] px-3 rounded-[8px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-primary)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Reanalisar IA</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Loading state */}
                  {aiLoading && (
                    <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] p-8 text-center space-y-2.5">
                      <Loader2 className="w-7 h-7 text-[var(--cnt-accent)] animate-spin mx-auto" />
                      <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        Mapeando colunas e detectando ativos com IA...
                      </div>
                      <p className="text-xs text-[var(--cnt-text-secondary)]">
                        Analisando cabeçalhos de {Math.min(8, parsedFile.sheets.length)} aba(s) para propor preenchimento automático.
                      </p>
                    </div>
                  )}

                  {/* AI Error state (real failure — never masked, offers retry + explicit local tool) */}
                  {!aiLoading && aiError && (
                    <div className="rounded-[14px] border border-[var(--cnt-warning)]/45 bg-[var(--cnt-warning)]/8 p-4 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-[var(--cnt-warning)] shrink-0 mt-0.5" />
                        <div className="text-xs text-[var(--cnt-text-primary)] leading-relaxed">
                          <div className="font-semibold">A análise por IA falhou nesta tentativa</div>
                          <div className="text-[var(--cnt-text-secondary)] mt-0.5">{aiError}</div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void runAiMapping(parsedFile, true)}
                          className="min-h-[38px] px-3.5 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Tentar novamente com IA</span>
                        </button>
                        <button
                          type="button"
                          onClick={useLocalFallbackMapping}
                          className="min-h-[38px] px-3.5 rounded-[9px] border border-[var(--cnt-border-strong)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Usar mapeamento local por cabeçalhos</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Proposal summary + collapsible Column Mapper */}
                  {!aiLoading && proposal && (
                    <div className="space-y-4">
                      <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                            Origem identificada: {proposal.detectedSource}
                          </div>
                          <p className="text-xs text-[var(--cnt-text-secondary)] mt-0.5">
                            {proposal.summary}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowColumnMapper((v) => !v)}
                          className="min-h-[36px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
                          <span>Ajustar colunas</span>
                          {showColumnMapper ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      {showColumnMapper && (
                        <div className="space-y-3 rounded-[12px] border border-[var(--cnt-border-strong)] bg-[var(--cnt-elevated)]/25 p-4">
                          {proposal.sheets.map((sp) => {
                            const rawSheet = parsedFile.sheets.find(
                              (s) => s.sheetName === sp.sheetName,
                            );
                            if (!rawSheet) return null;
                            return (
                              <div
                                key={sp.sheetName}
                                className="space-y-3 pb-3 last:pb-0 border-b last:border-b-0 border-[var(--cnt-border-subtle)]"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <span className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                                      Aba: {sp.sheetName}
                                    </span>
                                    <span className="text-[11px] text-[var(--cnt-text-secondary)] ml-2">
                                      ({rawSheet.rows.length} linhas · confiança {sp.confidence})
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <select
                                      value={sp.category}
                                      onChange={(e) =>
                                        handleSheetCategoryChange(
                                          sp.sheetName,
                                          e.target.value as ImportSheetCategory,
                                        )
                                      }
                                      className="min-h-[34px] px-2.5 rounded-[8px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                                    >
                                      {(
                                        Object.keys(CATEGORY_LABELS) as ImportSheetCategory[]
                                      ).map((cat) => (
                                        <option key={cat} value={cat}>
                                          {CATEGORY_LABELS[cat]}
                                        </option>
                                      ))}
                                    </select>
                                    <select
                                      value={sp.currency}
                                      onChange={(e) =>
                                        handleSheetCurrencyChange(
                                          sp.sheetName,
                                          e.target.value as 'BRL' | 'USD',
                                        )
                                      }
                                      className="min-h-[34px] px-2.5 rounded-[8px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                                    >
                                      <option value="BRL">BRL (R$)</option>
                                      <option value="USD">USD (US$)</option>
                                    </select>
                                  </div>
                                </div>

                                {sp.category !== 'ignore' && (
                                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                                    {COLUMN_MAP_FIELDS.map((field) => (
                                      <label
                                        key={field.key}
                                        className="block text-[11px] text-[var(--cnt-text-secondary)]"
                                      >
                                        <span className="block mb-1">{field.label}</span>
                                        <select
                                          value={sp.columnMap[field.key] ?? ''}
                                          onChange={(e) =>
                                            handleColumnMapChange(
                                              sp.sheetName,
                                              field.key,
                                              e.target.value,
                                            )
                                          }
                                          className="w-full min-h-[32px] px-2 rounded-[7px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                                        >
                                          <option value="">— Não mapeado —</option>
                                          {rawSheet.headers.map((h) => (
                                            <option key={h} value={h}>
                                              {h}
                                            </option>
                                          ))}
                                        </select>
                                      </label>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Auto-consolidation with Market Data Toggle (Transaction-Only Workflow) */}
                      <div className="rounded-[12px] border border-[var(--cnt-primary)]/35 bg-[var(--cnt-primary)]/8 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                            Consolidar automaticamente com a base de mercado (Apenas transações)
                          </div>
                          <p className="text-[11px] text-[var(--cnt-text-secondary)] leading-relaxed">
                            Você só precisa subir compras e vendas: o Comprei no Topo busca cotações, logos, desdobramentos/bonificações e proventos de toda a B3, EUA e Cripto automaticamente.
                          </p>
                        </div>
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--cnt-text-primary)] cursor-pointer select-none shrink-0">
                          <input
                            type="checkbox"
                            checked={consolidateWithMarket}
                            onChange={(e) => setConsolidateWithMarket(e.target.checked)}
                            className="accent-[var(--cnt-primary)] w-4 h-4 cursor-pointer"
                          />
                          <span>{consolidateWithMarket ? 'Ativado' : 'Desativado'}</span>
                        </label>
                      </div>

                      {/* Summary Counters & Filters */}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        <div className="rounded-[11px] border border-[var(--cnt-border-subtle)] px-3 py-2.5">
                          <div className="text-[11px] text-[var(--cnt-text-secondary)]">Detectados</div>
                          <div className="text-base font-semibold tnum text-[var(--cnt-text-primary)]">
                            {counts.total}
                          </div>
                        </div>
                        <div className="rounded-[11px] border border-[var(--cnt-border-subtle)] px-3 py-2.5">
                          <div className="text-[11px] text-[var(--cnt-positive)]">Novos</div>
                          <div className="text-base font-semibold tnum text-[var(--cnt-positive)]">
                            {counts.novos}
                          </div>
                        </div>
                        <div className="rounded-[11px] border border-[var(--cnt-border-subtle)] px-3 py-2.5">
                          <div className="text-[11px] text-[var(--cnt-warning)]">Conflitos</div>
                          <div className="text-base font-semibold tnum text-[var(--cnt-warning)]">
                            {counts.conflitos}
                          </div>
                        </div>
                        <div className="rounded-[11px] border border-[var(--cnt-border-subtle)] px-3 py-2.5">
                          <div className="text-[11px] text-[var(--cnt-text-secondary)]">Duplicados</div>
                          <div className="text-base font-semibold tnum text-[var(--cnt-text-secondary)]">
                            {counts.duplicados}
                          </div>
                        </div>
                        <div className="col-span-2 sm:col-span-1 rounded-[11px] border border-[var(--cnt-primary)]/40 bg-[var(--cnt-primary)]/8 px-3 py-2.5">
                          <div className="text-[11px] text-[var(--cnt-accent)]">Serão gravados</div>
                          <div className="text-base font-semibold tnum text-[var(--cnt-text-primary)]">
                            {counts.selected}
                          </div>
                        </div>
                      </div>

                      {/* Filter & Bulk Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: 'all', label: `Todos (${counts.total})` },
                              { id: 'novo', label: `Novos (${counts.novos})` },
                              { id: 'conflito', label: `Conflitos (${counts.conflitos})` },
                              { id: 'duplicado', label: `Duplicados (${counts.duplicados})` },
                            ] as const
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setStatusFilter(tab.id)}
                              className={`min-h-[34px] px-3 rounded-[8px] text-xs font-medium border cursor-pointer transition-colors ${
                                statusFilter === tab.id
                                  ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/12 text-[var(--cnt-text-primary)]'
                                  : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={categoryFilter}
                            onChange={(e) =>
                              setCategoryFilter(
                                e.target.value as
                                  | 'all'
                                  | Exclude<ImportSheetCategory, 'ignore'>,
                              )
                            }
                            aria-label="Filtrar por tipo de registro"
                            className="min-h-[34px] px-2.5 rounded-[8px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                          >
                            <option value="all">Todas categorias</option>
                            <option value="transactions">Transações</option>
                            <option value="positions">Posições</option>
                            <option value="dividends">Proventos</option>
                            <option value="custom_products">Prev. / Outros</option>
                          </select>

                          <input
                            type="text"
                            value={rowSearch}
                            onChange={(e) => setRowSearch(e.target.value)}
                            placeholder="Filtrar ticker ou nome..."
                            className="min-h-[34px] w-44 px-2.5 rounded-[8px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none focus:border-[var(--cnt-primary)]"
                          />
                        </div>
                      </div>

                      {/* Bulk Action Shortcuts */}
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-[var(--cnt-text-secondary)]">Ações em lote:</span>
                        <button
                          type="button"
                          onClick={() => applyBulkAction('novo', 'importar')}
                          className="px-2.5 py-1 rounded-[7px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-positive)] text-[var(--cnt-positive)] font-medium cursor-pointer"
                        >
                          Importar todos Novos
                        </button>
                        {counts.conflitos > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => applyBulkAction('conflito', 'mesclar')}
                              className="px-2.5 py-1 rounded-[7px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-warning)] text-[var(--cnt-warning)] font-medium cursor-pointer"
                            >
                              Mesclar Conflitos
                            </button>
                            <button
                              type="button"
                              onClick={() => applyBulkAction('conflito', 'ignorar')}
                              className="px-2.5 py-1 rounded-[7px] border border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] font-medium cursor-pointer"
                            >
                              Ignorar Conflitos
                            </button>
                          </>
                        )}
                        {counts.duplicados > 0 && (
                          <button
                            type="button"
                            onClick={() => applyBulkAction('duplicado', 'ignorar')}
                            className="px-2.5 py-1 rounded-[7px] border border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] font-medium cursor-pointer"
                          >
                            Ignorar Duplicados
                          </button>
                        )}
                      </div>

                      {/* Editable Preview: Desktop Dense Grid + Mobile Native Cards */}
                      {filteredRows.length === 0 ? (
                        <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] p-8 text-center text-xs text-[var(--cnt-text-secondary)]">
                          Nenhum registro encontrado com os filtros atuais. Se necessário, abra &ldquo;Ajustar colunas&rdquo; acima para conferir o mapeamento.
                        </div>
                      ) : (
                        <>
                          {/* Desktop Dense Editable Table */}
                          <div className="hidden md:block rounded-[12px] border border-[var(--cnt-border-subtle)] overflow-x-auto">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="border-b border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/50 text-[var(--cnt-text-secondary)] text-left">
                                  <th className="py-2.5 px-2.5 font-medium">Status</th>
                                  <th className="py-2.5 px-2 font-medium">Ação</th>
                                  <th className="py-2.5 px-2 font-medium">Ativo / Produto</th>
                                  <th className="py-2.5 px-2 font-medium">Data</th>
                                  <th className="py-2.5 px-2 font-medium">Tipo / Cat.</th>
                                  <th className="py-2.5 px-2 font-medium">Classe</th>
                                  <th className="py-2.5 px-2 font-medium text-right">Qtd.</th>
                                  <th className="py-2.5 px-2 font-medium text-right">Preço</th>
                                  <th className="py-2.5 px-2.5 font-medium text-right">Total (BRL)</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--cnt-border-subtle)]">
                                {filteredRows.map((row) => {
                                  const sm = statusMeta(row.status);
                                  const isIgnored = row.action === 'ignorar';
                                  const needsCurve =
                                    row.category === 'custom_products' ||
                                    row.assetClass === 'Previdência / Outros';

                                  return (
                                    <tr
                                      key={row.id}
                                      className={`transition-opacity ${
                                        isIgnored ? 'opacity-45' : 'hover:bg-[var(--cnt-elevated)]/25'
                                      }`}
                                    >
                                      <td className="py-2 px-2.5 align-top whitespace-nowrap">
                                        <div
                                          className={`inline-flex items-center gap-1.5 font-semibold ${sm.className}`}
                                          title={row.statusReason}
                                        >
                                          <span className={`w-1.5 h-1.5 rounded-full ${sm.dotClass}`} />
                                          <span>{sm.label}</span>
                                        </div>
                                        <div
                                          className="text-[10px] text-[var(--cnt-text-secondary)] max-w-[140px] truncate mt-0.5"
                                          title={row.statusReason}
                                        >
                                          {row.statusReason}
                                        </div>
                                      </td>

                                      <td className="py-2 px-2 align-top">
                                        <select
                                          value={row.action}
                                          onChange={(e) =>
                                            updateRow(row.id, {
                                              action: e.target.value as ImportRowAction,
                                            })
                                          }
                                          className="h-[32px] px-2 rounded-[7px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                                        >
                                          <option value="importar">Importar</option>
                                          {(row.existingAssetId ||
                                            row.existingCustomProductId ||
                                            row.status === 'conflito') && (
                                            <option value="mesclar">Mesclar</option>
                                          )}
                                          <option value="ignorar">Ignorar</option>
                                        </select>
                                      </td>

                                      <td className="py-2 px-2 align-top min-w-[165px]">
                                        <input
                                          type="text"
                                          value={row.ticker}
                                          onChange={(e) =>
                                            updateRow(row.id, {
                                              ticker: e.target.value.toUpperCase(),
                                            })
                                          }
                                          className="w-full h-[30px] px-2 rounded-[6px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] font-semibold text-xs text-[var(--cnt-text-primary)] outline-none focus:border-[var(--cnt-primary)]"
                                        />
                                        <input
                                          type="text"
                                          value={row.name}
                                          onChange={(e) =>
                                            updateRow(row.id, { name: e.target.value })
                                          }
                                          placeholder="Nome do ativo"
                                          className="w-full mt-1 h-[26px] px-2 rounded-[6px] bg-transparent border border-transparent hover:border-[var(--cnt-border-subtle)] focus:border-[var(--cnt-primary)] text-[11px] text-[var(--cnt-text-secondary)] outline-none"
                                        />
                                        {needsCurve && (
                                          <div className="mt-1.5 flex items-center gap-1">
                                            <select
                                              value={row.curveType || 'pct_cdi'}
                                              onChange={(e) =>
                                                updateRow(row.id, {
                                                  curveType: e.target.value as YieldCurveType,
                                                  curveRate: row.curveRate ?? 100,
                                                })
                                              }
                                              className="h-[26px] px-1.5 rounded-[6px] bg-[var(--cnt-primary)]/10 border border-[var(--cnt-primary)]/35 text-[10px] text-[var(--cnt-text-primary)] outline-none"
                                            >
                                              {(
                                                Object.keys(YIELD_CURVE_LABELS) as YieldCurveType[]
                                              ).map((ct) => (
                                                <option key={ct} value={ct}>
                                                  {YIELD_CURVE_LABELS[ct]}
                                                </option>
                                              ))}
                                            </select>
                                            <input
                                              type="number"
                                              step="0.1"
                                              value={row.curveRate ?? 100}
                                              onChange={(e) =>
                                                updateRow(row.id, {
                                                  curveRate: Math.max(0, Number(e.target.value) || 0),
                                                })
                                              }
                                              className="w-16 h-[26px] px-1.5 rounded-[6px] bg-[var(--cnt-bg)] border border-[var(--cnt-primary)]/35 text-[11px] tnum text-right text-[var(--cnt-text-primary)] outline-none"
                                            />
                                          </div>
                                        )}
                                      </td>

                                      <td className="py-2 px-2 align-top">
                                        <input
                                          type="date"
                                          value={row.date}
                                          onChange={(e) =>
                                            updateRow(row.id, { date: e.target.value })
                                          }
                                          className="h-[32px] px-2 rounded-[7px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs tnum text-[var(--cnt-text-primary)] outline-none"
                                        />
                                      </td>

                                      <td className="py-2 px-2 align-top">
                                        {row.category === 'positions' ||
                                        row.category === 'custom_products' ? (
                                          <div className="pt-1.5 text-xs font-medium text-[var(--cnt-accent)] whitespace-nowrap">
                                            {CATEGORY_LABELS[row.category]}
                                          </div>
                                        ) : (
                                          <select
                                            value={row.transactionType}
                                            onChange={(e) =>
                                              updateRow(row.id, {
                                                transactionType: e.target.value as TransactionType,
                                              })
                                            }
                                            className="h-[32px] px-2 rounded-[7px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                                          >
                                            {ALL_TX_TYPES.map((tt) => (
                                              <option key={tt} value={tt}>
                                                {tt}
                                              </option>
                                            ))}
                                          </select>
                                        )}
                                      </td>

                                      <td className="py-2 px-2 align-top">
                                        <select
                                          value={row.assetClass}
                                          onChange={(e) =>
                                            updateRow(row.id, {
                                              assetClass: e.target.value as AssetClass,
                                            })
                                          }
                                          className="h-[32px] px-2 rounded-[7px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                                        >
                                          {ALL_ASSET_CLASSES.map((cls) => (
                                            <option key={cls} value={cls}>
                                              {cls}
                                            </option>
                                          ))}
                                        </select>
                                      </td>

                                      <td className="py-2 px-2 align-top">
                                        <input
                                          type="number"
                                          step="0.01"
                                          min="0"
                                          value={row.quantity}
                                          onChange={(e) =>
                                            updateRow(row.id, {
                                              quantity: Math.max(0, Number(e.target.value) || 0),
                                            })
                                          }
                                          className="w-20 h-[32px] px-2 rounded-[7px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs tnum text-right text-[var(--cnt-text-primary)] outline-none"
                                        />
                                      </td>

                                      <td className="py-2 px-2 align-top">
                                        <input
                                          type="number"
                                          step="0.01"
                                          min="0"
                                          value={row.unitPrice}
                                          onChange={(e) =>
                                            updateRow(row.id, {
                                              unitPrice: Math.max(0, Number(e.target.value) || 0),
                                            })
                                          }
                                          className="w-24 h-[32px] px-2 rounded-[7px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs tnum text-right text-[var(--cnt-text-primary)] outline-none"
                                        />
                                      </td>

                                      <td className="py-2 px-2.5 align-top">
                                        <input
                                          type="number"
                                          step="0.01"
                                          min="0"
                                          value={row.totalBrl}
                                          onChange={(e) =>
                                            updateRow(row.id, {
                                              totalBrl: Math.max(0, Number(e.target.value) || 0),
                                            })
                                          }
                                          className="w-28 h-[32px] px-2 rounded-[7px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs font-semibold tnum text-right text-[var(--cnt-text-primary)] outline-none"
                                        />
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {/* Mobile Editable Cards */}
                          <div className="md:hidden space-y-3">
                            {filteredRows.map((row) => {
                              const sm = statusMeta(row.status);
                              const isIgnored = row.action === 'ignorar';
                              const needsCurve =
                                row.category === 'custom_products' ||
                                row.assetClass === 'Previdência / Outros';

                              return (
                                <div
                                  key={row.id}
                                  className={`rounded-[12px] border border-[var(--cnt-border-subtle)] p-3.5 space-y-3 ${
                                    isIgnored ? 'opacity-50' : ''
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div>
                                      <div
                                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${sm.className}`}
                                      >
                                        <span className={`w-2 h-2 rounded-full ${sm.dotClass}`} />
                                        <span>{sm.label}</span>
                                        <span className="text-[var(--cnt-text-secondary)] font-normal">
                                          · {CATEGORY_LABELS[row.category]}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
                                        {row.statusReason}
                                      </div>
                                    </div>
                                    <select
                                      value={row.action}
                                      onChange={(e) =>
                                        updateRow(row.id, {
                                          action: e.target.value as ImportRowAction,
                                        })
                                      }
                                      className="min-h-[40px] px-2.5 rounded-[8px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs font-semibold text-[var(--cnt-text-primary)]"
                                    >
                                      <option value="importar">Importar</option>
                                      {(row.existingAssetId ||
                                        row.existingCustomProductId ||
                                        row.status === 'conflito') && (
                                        <option value="mesclar">Mesclar</option>
                                      )}
                                      <option value="ignorar">Ignorar</option>
                                    </select>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2.5">
                                    <div>
                                      <label className="block text-[10px] text-[var(--cnt-text-secondary)] mb-1">
                                        Ticker / Código
                                      </label>
                                      <input
                                        type="text"
                                        value={row.ticker}
                                        onChange={(e) =>
                                          updateRow(row.id, {
                                            ticker: e.target.value.toUpperCase(),
                                          })
                                        }
                                        className="w-full min-h-[44px] px-2.5 rounded-[8px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs font-semibold text-[var(--cnt-text-primary)]"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] text-[var(--cnt-text-secondary)] mb-1">
                                        Data
                                      </label>
                                      <input
                                        type="date"
                                        value={row.date}
                                        onChange={(e) =>
                                          updateRow(row.id, { date: e.target.value })
                                        }
                                        className="w-full min-h-[44px] px-2.5 rounded-[8px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs tnum text-[var(--cnt-text-primary)]"
                                      />
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2.5">
                                    <div>
                                      <label className="block text-[10px] text-[var(--cnt-text-secondary)] mb-1">
                                        Classe
                                      </label>
                                      <select
                                        value={row.assetClass}
                                        onChange={(e) =>
                                          updateRow(row.id, {
                                            assetClass: e.target.value as AssetClass,
                                          })
                                        }
                                        className="w-full min-h-[44px] px-2.5 rounded-[8px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)]"
                                      >
                                        {ALL_ASSET_CLASSES.map((cls) => (
                                          <option key={cls} value={cls}>
                                            {cls}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div>
                                      <label className="block text-[10px] text-[var(--cnt-text-secondary)] mb-1">
                                        Total (BRL)
                                      </label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={row.totalBrl}
                                        onChange={(e) =>
                                          updateRow(row.id, {
                                            totalBrl: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        className="w-full min-h-[44px] px-2.5 rounded-[8px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] text-xs font-semibold tnum text-right text-[var(--cnt-text-primary)]"
                                      />
                                    </div>
                                  </div>

                                  {needsCurve && (
                                    <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-[var(--cnt-border-subtle)]">
                                      <div>
                                        <label className="block text-[10px] text-[var(--cnt-text-secondary)] mb-1">
                                          Curva anualizada
                                        </label>
                                        <select
                                          value={row.curveType || 'pct_cdi'}
                                          onChange={(e) =>
                                            updateRow(row.id, {
                                              curveType: e.target.value as YieldCurveType,
                                              curveRate: row.curveRate ?? 100,
                                            })
                                          }
                                          className="w-full min-h-[40px] px-2 rounded-[8px] bg-[var(--cnt-bg)] border border-[var(--cnt-primary)]/40 text-xs text-[var(--cnt-text-primary)]"
                                        >
                                          {(
                                            Object.keys(YIELD_CURVE_LABELS) as YieldCurveType[]
                                          ).map((ct) => (
                                            <option key={ct} value={ct}>
                                              {YIELD_CURVE_LABELS[ct]}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                      <div>
                                        <label className="block text-[10px] text-[var(--cnt-text-secondary)] mb-1">
                                          Taxa ({row.curveType === 'pct_cdi' ? '% CDI' : '% a.a.'})
                                        </label>
                                        <input
                                          type="number"
                                          step="0.1"
                                          value={row.curveRate ?? 100}
                                          onChange={(e) =>
                                            updateRow(row.id, {
                                              curveRate: Math.max(0, Number(e.target.value) || 0),
                                            })
                                          }
                                          className="w-full min-h-[40px] px-2.5 rounded-[8px] bg-[var(--cnt-bg)] border border-[var(--cnt-primary)]/40 text-xs tnum text-right text-[var(--cnt-text-primary)]"
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* ===================== EXPORT TAB ===================== */
            <div className="space-y-4">
              <div className="rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[var(--cnt-text-secondary)]">
                  <Info className="w-4 h-4 text-[var(--cnt-accent)] shrink-0" />
                  <span>
                    Base pronta para exportação:{' '}
                    <strong className="text-[var(--cnt-text-primary)] tnum">
                      {assets.length} posições
                    </strong>
                    {' · '}
                    <strong className="text-[var(--cnt-text-primary)] tnum">
                      {transactions.length} lançamentos
                    </strong>
                    {' · '}
                    <strong className="text-[var(--cnt-text-primary)] tnum">
                      {dividendCount} proventos
                    </strong>
                    {' · '}
                    <strong className="text-[var(--cnt-text-primary)] tnum">
                      {customProducts.length} prev./outros
                    </strong>
                  </span>
                </div>
                <span className="font-semibold tnum text-[var(--cnt-text-primary)]">
                  Patrimônio: {formatBrl(assets.reduce((s, a) => s + a.balanceBrl, 0))}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Export 1: Excel XLSX Multi-Sheet */}
                <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="w-10 h-10 rounded-[11px] bg-[var(--cnt-positive)]/14 text-[var(--cnt-positive)] flex items-center justify-center">
                      <FileSpreadsheet className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        Excel Multi-Abas (.xlsx)
                      </h3>
                      <p className="text-xs text-[var(--cnt-text-secondary)] mt-1 leading-relaxed">
                        Pasta de trabalho completa com 5 abas formatadas: Posições, Extrato, Proventos, Previdência/Outros (com curva de juros) e Metas/IR.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportXlsxClick}
                    className="w-full min-h-[44px] px-4 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar Excel (.xlsx)</span>
                  </button>
                </div>

                {/* Export 2: CSV PT-BR */}
                <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="w-10 h-10 rounded-[11px] bg-[var(--cnt-accent)]/14 text-[var(--cnt-accent)] flex items-center justify-center">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        CSV para Planilhas e IR (.csv)
                      </h3>
                      <p className="text-xs text-[var(--cnt-text-secondary)] mt-1 leading-relaxed">
                        Separador ponto-e-vírgula (;) e acentuação UTF-8 BOM para abrir direto no Excel brasileiro ou Google Sheets.
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'posicoes', label: 'Posições' },
                          { id: 'extrato', label: 'Extrato' },
                          { id: 'proventos', label: 'Proventos' },
                        ] as const
                      ).map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => setCsvScope(sc.id)}
                          className={`min-h-[34px] rounded-[8px] border text-[11px] font-semibold cursor-pointer ${
                            csvScope === sc.id
                              ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/12 text-[var(--cnt-text-primary)]'
                              : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]'
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportCsvClick}
                    className="w-full min-h-[44px] px-4 rounded-[10px] border border-[var(--cnt-border-strong)] hover:border-[var(--cnt-primary)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar CSV ({csvScope})</span>
                  </button>
                </div>

                {/* Export 3: JSON Full Backup */}
                <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="w-10 h-10 rounded-[11px] bg-[var(--cnt-info)]/14 text-[var(--cnt-info)] flex items-center justify-center">
                      <FileJson className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        Backup Integral (.json)
                      </h3>
                      <p className="text-xs text-[var(--cnt-text-secondary)] mt-1 leading-relaxed">
                        Snapshot fiel com posições, extrato, previdência, metas de alocação, notas Cerrado e alertas — restaurável em 1 clique sem IA.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportJsonClick}
                    className="w-full min-h-[44px] px-4 rounded-[10px] border border-[var(--cnt-border-strong)] hover:border-[var(--cnt-primary)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar Backup (.json)</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {activeTab === 'import' && parsedFile ? (
            <>
              <div className="text-xs text-[var(--cnt-text-secondary)]">
                {parsedFile.nativeBackup
                  ? `Backup pronto (${nativeMode === 'merge' ? 'Mesclar sem duplicar' : 'Substituir tudo'}).`
                  : counts.selected > 0
                    ? `${counts.selected} registro(s) pronto(s) para gravar com proteção de Desfazer.`
                    : 'Nenhum registro marcado para importar.'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-4 rounded-[10px] text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCommit}
                  disabled={
                    aiLoading ||
                    (!parsedFile.nativeBackup && counts.selected === 0)
                  }
                  className="min-h-[42px] px-5 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-40 transition-opacity cursor-pointer"
                >
                  {parsedFile.nativeBackup
                    ? nativeMode === 'merge'
                      ? 'Mesclar backup na carteira'
                      : 'Restaurar backup completo'
                    : `Confirmar importação (${counts.selected})`}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-xs text-[var(--cnt-text-secondary)]">
                Seus dados permanecem no seu navegador e sincronizam com sua conta Google se estiver conectado.
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-[10px] border border-[var(--cnt-border-subtle)] text-xs font-semibold text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] cursor-pointer"
              >
                Fechar
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
