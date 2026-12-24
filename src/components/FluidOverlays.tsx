import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Building2,
  CandlestickChart,
  Check,
  Cloud,
  CloudOff,
  Coins,
  Command,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GitCompare,
  KeyRound,
  Landmark,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { apiFetch, getActiveBearerToken } from '../services/apiClient';
import { formatBrl, formatCurrency } from '../data/syntheticData';
import { MARKET_UNIVERSE, getEffectivePrice } from '../data/marketUniverse';
import {
  YIELD_CURVE_LABELS,
  computeEffectiveAnnualRatePct,
  formatYieldCurveLabel,
} from '../utils/yieldCurve';
import { useBodyScrollLock } from '../utils/scrollLock';
import { deriveBrandIdentity, dynamicProfileToMarketSecurity } from '../utils/corporateEventsEngine';
import type {
  Asset,
  AssetClass,
  CustomProduct,
  CustomProductCategory,
  DensityMode,
  DynamicAssetProfile,
  LiveQuoteEntry,
  LocalUserProfile,
  MarketSearchItem,
  MarketSecurity,
  TextScaleMode,
  ThemeMode,
  Transaction,
  TransactionGroup,
  TransactionType,
  ViewportMode,
  WorkspaceId,
  YieldCurveConfig,
  YieldCurveType,
} from '../types';
import {
  CntAssetLogo,
  CntDetailOverlay,
  CntMaskedValue,
  CntTabs,
} from './DesignSystem';
import { APP_NAV } from './Shell';

/* ============================================================================
 * 1. CntCommandBar (⌘K / Ctrl+K) — Busca ativos, produtos customizados e seções
 * ============================================================================ */
interface CommandItem {
  id: string;
  group:
    | 'Carteira'
    | 'Previdência / Outros'
    | 'Mercado (Raio-X)'
    | 'Busca Global (B3 · EUA · Cripto)'
    | 'Gráfico ao Vivo'
    | 'Seções'
    | 'Ações rápidas';
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export function CntCommandBar({
  open,
  onClose,
  assets,
  customProducts,
  liveQuotes,
  isMasked,
  theme,
  onNavigate,
  onNavigateSubTab,
  onOpenSecurity,
  onOpenLiveChart,
  onOpenComposer,
  onOpenCustomProductsManager,
  onOpenImportExport,
  onToggleMask,
  onToggleTheme,
  onOpenControlSheet,
}: {
  open: boolean;
  onClose: () => void;
  assets: Asset[];
  customProducts: CustomProduct[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  isMasked: boolean;
  theme: ThemeMode;
  onNavigate: (ws: WorkspaceId) => void;
  onNavigateSubTab: (ws: WorkspaceId, subTab?: string) => void;
  onOpenSecurity: (ticker: string) => void;
  onOpenLiveChart: (ticker: string) => void;
  onOpenComposer: (opts?: {
    ticker?: string;
    type?: TransactionType;
    customProductId?: string;
  }) => void;
  onOpenCustomProductsManager: () => void;
  onOpenImportExport?: (tab?: 'import' | 'export') => void;
  onToggleMask: () => void;
  onToggleTheme: () => void;
  onOpenControlSheet: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [remoteResults, setRemoteResults] = useState<MarketSearchItem[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setRemoteResults([]);
      setRemoteLoading(false);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  // Debounced live universal search across B3 (Ações, FIIs, ETFs, BDRs), US & Crypto
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setRemoteResults([]);
      setRemoteLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setRemoteLoading(true);
      apiFetch(`/api/market/search?q=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { items?: MarketSearchItem[]; results?: MarketSearchItem[] } | null) => {
          const list = Array.isArray(json?.items)
            ? json.items
            : Array.isArray(json?.results)
              ? json.results
              : [];
          setRemoteResults(list);
        })
        .catch(() => {
          // Abort or transient error
        })
        .finally(() => {
          setRemoteLoading(false);
        });
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const ownedTickers = useMemo(() => new Set(assets.map((a) => a.ticker)), [assets]);

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();

    const securityItems: CommandItem[] = MARKET_UNIVERSE.map((sec) => {
      const owned = ownedTickers.has(sec.ticker);
      const { price } = getEffectivePrice(sec, liveQuotes);
      return {
        id: `sec-${sec.ticker}`,
        group: owned ? 'Carteira' : 'Mercado (Raio-X)',
        label: `${sec.ticker} — ${sec.name}`,
        subtitle: `${sec.assetClass} · ${sec.sector} · ${formatCurrency(price, sec.currency)}${
          sec.fundamentals.dy12m ? ` · DY ${sec.fundamentals.dy12m.toFixed(1)}%` : ''
        }`,
        icon: (
          <CntAssetLogo
            ticker={sec.ticker}
            code={sec.brandCode}
            bg={sec.brandBg}
            fg={sec.brandFg}
            size="sm"
          />
        ),
        onSelect: () => {
          onOpenSecurity(sec.ticker);
          onClose();
        },
      };
    });

    const customItems: CommandItem[] = customProducts.map((cp) => ({
      id: `cp-${cp.id}`,
      group: 'Previdência / Outros',
      label: `${cp.code} — ${cp.name}`,
      subtitle: `${cp.category} · ${cp.institution} · ${formatYieldCurveLabel({
        curveType: cp.curveType,
        rateValue: cp.rateValue,
      })}`,
      icon: <Landmark className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />,
      onSelect: () => {
        onClose();
        onOpenComposer({ customProductId: cp.id, type: 'Compra' });
      },
    }));

    const moduleItems: CommandItem[] = [
      ...APP_NAV.map((nav) => {
        const Icon = nav.icon;
        return {
          id: `ws-${nav.id}`,
          group: 'Seções' as const,
          label: nav.label,
          subtitle: `${nav.group} · ${nav.subtitle}`,
          icon: <Icon className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />,
          onSelect: () => {
            onNavigate(nav.id);
            onClose();
          },
        };
      }),
      {
        id: 'sub-buscador',
        group: 'Seções',
        label: 'Buscador (Screener)',
        subtitle: 'Explorar Ativos · Filtros fundamentalistas por P/L, P/VP, DY, ROE e margem',
        icon: <SlidersHorizontal className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />,
        onSelect: () => {
          onNavigateSubTab('explorar', 'buscador');
          onClose();
        },
      },
      {
        id: 'sub-fiis',
        group: 'Seções',
        label: 'Fundos Imobiliários (FIIs)',
        subtitle: 'Explorar Ativos · P/VP, vacância física, cap rate e último rendimento',
        icon: <Building2 className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />,
        onSelect: () => {
          onNavigateSubTab('explorar', 'fiis');
          onClose();
        },
      },
      {
        id: 'sub-comparador',
        group: 'Seções',
        label: 'Comparador lado a lado',
        subtitle: 'Explorar Ativos · Compare até 4 ativos por múltiplos e valuation',
        icon: <GitCompare className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />,
        onSelect: () => {
          onNavigateSubTab('explorar', 'comparador');
          onClose();
        },
      },
      {
        id: 'sub-alertas',
        group: 'Seções',
        label: 'Alertas de Preço',
        subtitle: 'Explorar Ativos · Gatilhos de preço-alvo, Bazin, Graham e P/VP',
        icon: <Bell className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />,
        onSelect: () => {
          onNavigateSubTab('explorar', 'alertas');
          onClose();
        },
      },
    ];

    const actionItems: CommandItem[] = [
      {
        id: 'act-buy',
        group: 'Ações rápidas',
        label: 'Lançar compra de ativo',
        subtitle: 'Adiciona à carteira ou aumenta posição existente',
        icon: <Plus className="w-4 h-4 text-[var(--cnt-positive)]" strokeWidth={2} />,
        onSelect: () => {
          onClose();
          onOpenComposer({ type: 'Compra' });
        },
      },
      {
        id: 'act-custom-prod',
        group: 'Ações rápidas',
        label: 'Cadastrar Previdência / Produto customizado',
        subtitle: 'PGBL, VGBL, CDB ou produto fora de bolsa com curva de juros anualizada',
        icon: <Landmark className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />,
        onSelect: () => {
          onClose();
          onOpenCustomProductsManager();
        },
      },
      ...(onOpenImportExport
        ? [
            {
              id: 'act-import-export',
              group: 'Ações rápidas' as const,
              label: 'Importar ou Exportar carteira (IA · XLSX, CSV, JSON)',
              subtitle: 'Leitura inteligente de planilhas com anti-duplicidade e exportação multi-abas',
              icon: (
                <FileSpreadsheet className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />
              ),
              onSelect: () => {
                onClose();
                onOpenImportExport('import');
              },
            },
          ]
        : []),
      {
        id: 'act-deposit',
        group: 'Ações rápidas',
        label: 'Registrar aporte externo',
        subtitle: 'Entrada de capital na conta da corretora',
        icon: <ArrowDownLeft className="w-4 h-4 text-[var(--cnt-info)]" strokeWidth={2} />,
        onSelect: () => {
          onClose();
          onOpenComposer({ type: 'Aporte' });
        },
      },
      {
        id: 'act-dividend',
        group: 'Ações rápidas',
        label: 'Lançar provento recebido',
        subtitle: 'Dividendo, rendimento FII ou JCP líquido',
        icon: <Coins className="w-4 h-4 text-[var(--cnt-warning)]" strokeWidth={1.75} />,
        onSelect: () => {
          onClose();
          onOpenComposer({ type: 'Dividendo' });
        },
      },
      {
        id: 'act-privacy',
        group: 'Ações rápidas',
        label: isMasked ? 'Mostrar valores monetários' : 'Ocultar valores monetários',
        subtitle: 'Mascara apenas saldos e quantidades pessoais',
        icon: isMasked ? (
          <Eye className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />
        ) : (
          <EyeOff className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />
        ),
        onSelect: () => {
          onToggleMask();
          onClose();
        },
      },
      {
        id: 'act-theme',
        group: 'Ações rápidas',
        label: theme === 'dark' ? 'Alternar para modo claro' : 'Alternar para modo escuro',
        subtitle: 'Obsidian Dark / Editorial Light',
        icon:
          theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[var(--cnt-warning)]" strokeWidth={1.75} />
          ) : (
            <Moon className="w-4 h-4 text-[var(--cnt-accent)]" strokeWidth={1.75} />
          ),
        onSelect: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'act-settings',
        group: 'Ações rápidas',
        label: 'Ajustes, Conta Google e Backup',
        subtitle: 'Preferências, sincronização Firebase e exportação JSON',
        icon: <Settings className="w-4 h-4 text-[var(--cnt-text-secondary)]" strokeWidth={1.75} />,
        onSelect: () => {
          onClose();
          onOpenControlSheet();
        },
      },
    ];

    const knownSet = new Set(MARKET_UNIVERSE.map((s) => s.ticker.toUpperCase()));
    const remoteItems: CommandItem[] =
      q.length >= 2
        ? remoteResults
            .filter((r) => {
              const cleanTk = (r.displayTicker || r.symbol).replace(/\.SA$/i, '').toUpperCase();
              return !knownSet.has(cleanTk);
            })
            .slice(0, 8)
            .map((r) => {
              const ticker = (r.displayTicker || r.symbol).replace(/\.SA$/i, '').toUpperCase();
              const brand = deriveBrandIdentity(ticker);
              const priceText =
                typeof r.price === 'number' && r.price > 0
                  ? ` · ${formatCurrency(r.price, r.currency || 'BRL')}`
                  : '';
              const chgText =
                typeof r.changePct === 'number'
                  ? ` (${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(2)}%)`
                  : '';
              return {
                id: `remote-${ticker}`,
                group: 'Busca Global (B3 · EUA · Cripto)' as const,
                label: `${ticker} — ${r.name}`,
                subtitle: `${r.assetClass || r.quoteType} · ${r.exchange}${priceText}${chgText}`,
                icon: (
                  <CntAssetLogo
                    ticker={ticker}
                    code={brand.brandCode}
                    bg={brand.brandBg}
                    fg={brand.brandFg}
                    size="sm"
                  />
                ),
                onSelect: () => {
                  onOpenSecurity(ticker);
                  onClose();
                },
              };
            })
        : [];

    const liveChartQuickItem: CommandItem[] =
      q.length >= 2 && /^[a-z0-9.^=_-]{2,14}$/i.test(q)
        ? [
            {
              id: `live-chart-${q.toUpperCase()}`,
              group: 'Gráfico ao Vivo',
              label: `Abrir gráfico Candlestick de ${q.toUpperCase()}`,
              subtitle: 'Mercado ao Vivo · Yahoo Finance em tempo real com indicadores técnicos',
              icon: (
                <CandlestickChart
                  className="w-4 h-4 text-[var(--cnt-positive)]"
                  strokeWidth={1.75}
                />
              ),
              onSelect: () => {
                onOpenLiveChart(q.toUpperCase());
                onClose();
              },
            },
          ]
        : [];

    const all = [
      ...remoteItems,
      ...customItems,
      ...securityItems,
      ...liveChartQuickItem,
      ...moduleItems,
      ...actionItems,
    ];
    if (!q) {
      return [
        ...moduleItems.slice(0, 9),
        ...actionItems.slice(0, 3),
        ...customItems.slice(0, 2),
        ...securityItems.slice(0, 6),
      ];
    }
    return all.filter(
      (item) =>
        item.id.startsWith('remote-') ||
        item.id.startsWith('live-chart-') ||
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q),
    );
  }, [
    customProducts,
    isMasked,
    liveQuotes,
    onClose,
    onNavigate,
    onNavigateSubTab,
    onOpenComposer,
    onOpenControlSheet,
    onOpenCustomProductsManager,
    onOpenImportExport,
    onOpenLiveChart,
    onOpenSecurity,
    onToggleMask,
    onToggleTheme,
    ownedTickers,
    query,
    remoteResults,
    theme,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[9vh] px-4 bg-black/60 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label="Busca rápida e comandos"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[620px] rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-strong)] shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
      >
        <div className="flex items-center gap-3 px-4 border-b border-[var(--cnt-border-subtle)]">
          {remoteLoading ? (
            <Loader2 className="w-4 h-4 text-[var(--cnt-accent)] animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-[var(--cnt-accent)] shrink-0" strokeWidth={2} />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busque qualquer ativo (MGLU3, RBRR11, IVVB11, NVDA, BTC), seção ou ação..."
            className="w-full min-h-[54px] bg-transparent text-sm text-[var(--cnt-text-primary)] placeholder:text-[var(--cnt-text-secondary)] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca rápida"
            className="min-h-[36px] min-w-[36px] rounded-[8px] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--cnt-text-secondary)]">
              Nenhum resultado para &ldquo;{query}&rdquo;.
            </div>
          ) : (
            items.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[12px] text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--cnt-elevated)] text-[var(--cnt-text-primary)]'
                      : 'text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)]/60'
                  }`}
                >
                  <div className="w-9 h-9 rounded-[10px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] flex items-center justify-center shrink-0 overflow-hidden">
                    {item.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">{item.label}</span>
                      <span className="text-[11px] text-[var(--cnt-text-secondary)] shrink-0">
                        · {item.group}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--cnt-text-secondary)] truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[var(--cnt-text-secondary)] shrink-0 opacity-60" />
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/40 flex items-center justify-between text-[11px] text-[var(--cnt-text-secondary)]">
          <span>Use ↑ ↓ para navegar e Enter para abrir</span>
          <span className="inline-flex items-center gap-1 font-mono">
            <Command className="w-3 h-3" />K
          </span>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. CntQuickComposer — Ativos de Mercado + Outros / Previdência (Curva Anualizada)
 * ============================================================================ */
const TYPE_TO_GROUP: Record<TransactionType, TransactionGroup> = {
  Compra: 'Negociação',
  Venda: 'Negociação',
  Aporte: 'Fluxo externo',
  Retirada: 'Fluxo externo',
  Dividendo: 'Renda',
  Rendimento: 'Renda',
  JCP: 'Renda',
  'Taxa/Corretagem': 'Custo',
};

const QUICK_TYPES: TransactionType[] = [
  'Compra',
  'Venda',
  'Aporte',
  'Retirada',
  'Dividendo',
  'Rendimento',
  'JCP',
  'Taxa/Corretagem',
];

const CUSTOM_CATEGORIES: CustomProductCategory[] = [
  'Previdência Privada (VGBL)',
  'Previdência Privada (PGBL)',
  'Renda Fixa Customizada',
  'Fundo de Investimento',
  'Outro',
];

export function CntQuickComposer({
  open,
  onClose,
  viewportMode,
  assets,
  customProducts,
  liveQuotes,
  dynamicProfiles = {},
  onEnsureDynamicProfile,
  initialTicker,
  initialType,
  initialCustomProductId,
  onSubmit,
  onAddCustomProduct,
  onOpenCustomProductsManager,
}: {
  open: boolean;
  onClose: () => void;
  viewportMode: ViewportMode;
  assets: Asset[];
  customProducts: CustomProduct[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  dynamicProfiles?: Record<string, DynamicAssetProfile>;
  onEnsureDynamicProfile?: (ticker: string) => Promise<DynamicAssetProfile | null>;
  initialTicker?: string | null;
  initialType?: TransactionType;
  initialCustomProductId?: string | null;
  onSubmit: (tx: Transaction, customProduct?: CustomProduct) => void;
  onAddCustomProduct: (prod: CustomProduct) => void;
  onOpenCustomProductsManager: () => void;
}) {
  const [sourceMode, setSourceMode] = useState<'mercado' | 'outros'>('mercado');
  const [type, setType] = useState<TransactionType>(initialType || 'Compra');
  const [ticker, setTicker] = useState<string>(initialTicker || assets[0]?.ticker || 'ITUB4');
  const [tickerQuery, setTickerQuery] = useState('');
  const [tickerDropdownOpen, setTickerDropdownOpen] = useState(false);
  const [remoteTickerResults, setRemoteTickerResults] = useState<MarketSearchItem[]>([]);
  const [remoteTickerLoading, setRemoteTickerLoading] = useState(false);
  const [selectedCustomId, setSelectedCustomId] = useState<string>(customProducts[0]?.id || '');
  const [creatingInlineCustom, setCreatingInlineCustom] = useState(false);

  // Inline custom product creation fields
  const [newProdName, setNewProdName] = useState('');
  const [newProdCode, setNewProdCode] = useState('');
  const [newProdCategory, setNewProdCategory] = useState<CustomProductCategory>(
    'Previdência Privada (VGBL)',
  );
  const [newProdInstitution, setNewProdInstitution] = useState('');

  // Annualized yield curve (always indicated when adding "Outros / Previdência" transactions)
  const [curveType, setCurveType] = useState<YieldCurveType>('ipca_plus');
  const [curveRate, setCurveRate] = useState<string>('6.5');

  const [date, setDate] = useState<string>('2026-12-17');
  const [quantity, setQuantity] = useState<string>('50');
  const [unitPrice, setUnitPrice] = useState<string>('');
  const [totalOverride, setTotalOverride] = useState<string>('2500');
  const [fees, setFees] = useState<string>('0');
  const [notes, setNotes] = useState<string>('');

  const isOutros = sourceMode === 'outros';
  const isExternalFlow = !isOutros && (type === 'Aporte' || type === 'Retirada');
  const isCost = !isOutros && type === 'Taxa/Corretagem';
  const isTrade = type === 'Compra' || type === 'Venda';
  const isIncome = type === 'Dividendo' || type === 'Rendimento' || type === 'JCP';

  const usdRate = liveQuotes['USDBRL=X']?.price || 5.65;

  const selectedSecurity = useMemo<MarketSecurity>(() => {
    const upper = ticker.toUpperCase();
    const curated = MARKET_UNIVERSE.find((s) => s.ticker === upper);
    if (curated) return curated;
    const dyn = dynamicProfiles[upper];
    if (dyn) return dynamicProfileToMarketSecurity(dyn, usdRate);
    const owned = assets.find((a) => a.ticker.toUpperCase() === upper);
    if (owned) {
      return {
        id: owned.id,
        ticker: owned.ticker,
        name: owned.name,
        assetClass: owned.assetClass,
        sector: owned.sector,
        currency: owned.currency,
        referencePrice: owned.currentPrice,
        fxRate: owned.fxRate,
        brandCode: owned.brandCode,
        brandBg: owned.brandBg,
        brandFg: owned.brandFg,
        sparkline: owned.sparkline,
        beta: 1,
        annualVolatilityPct: 24,
        correlationGroup: owned.currency === 'USD' ? 'us_broad' : 'industria',
        fundamentals: {
          pl: null,
          pvp: null,
          evEbitda: null,
          psr: null,
          lpa: null,
          vpa: null,
          dy12m: owned.dy12m,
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
      };
    }
    const brand = deriveBrandIdentity(upper || 'ATIV');
    const isB3 = /^[A-Z]{4}\d{1,2}$/.test(upper);
    const inferredClass: AssetClass = isB3
      ? upper.endsWith('11')
        ? 'FIIs'
        : upper.endsWith('34') || upper.endsWith('35') || upper.endsWith('39')
          ? 'BDRs'
          : 'Ações BR'
      : upper.endsWith('-USD') || ['BTC', 'ETH', 'SOL'].includes(upper)
        ? 'Cripto'
        : 'Stocks EUA';
    const currency: 'BRL' | 'USD' = isB3 ? 'BRL' : 'USD';
    return {
      id: `tmp-${upper.toLowerCase()}`,
      ticker: upper || 'ITUB4',
      name: upper || 'Ativo de Mercado',
      assetClass: inferredClass,
      sector: 'Mercado Aberto',
      currency,
      referencePrice: liveQuotes[upper]?.price || 10,
      fxRate: currency === 'USD' ? usdRate : 1,
      ...brand,
      sparkline: [10, 10],
      beta: 1,
      annualVolatilityPct: 25,
      correlationGroup: currency === 'USD' ? 'us_broad' : 'industria',
      fundamentals: {
        pl: null,
        pvp: null,
        evEbitda: null,
        psr: null,
        lpa: null,
        vpa: null,
        dy12m: null,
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
    };
  }, [assets, dynamicProfiles, liveQuotes, ticker, usdRate]);

  // Debounced search for universal ticker picker in QuickComposer
  useEffect(() => {
    if (!open || isOutros || !tickerDropdownOpen) return;
    const q = tickerQuery.trim();
    if (q.length < 2) {
      setRemoteTickerResults([]);
      setRemoteTickerLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setRemoteTickerLoading(true);
      apiFetch(`/api/market/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { items?: MarketSearchItem[]; results?: MarketSearchItem[] } | null) => {
          const list = Array.isArray(json?.items)
            ? json.items
            : Array.isArray(json?.results)
              ? json.results
              : [];
          setRemoteTickerResults(list.slice(0, 8));
        })
        .catch(() => {})
        .finally(() => setRemoteTickerLoading(false));
    }, 240);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isOutros, open, tickerDropdownOpen, tickerQuery]);

  const ownedAsset = useMemo(
    () => assets.find((a) => a.ticker === ticker) || null,
    [assets, ticker],
  );
  const selectedCustomProduct = useMemo(
    () => customProducts.find((c) => c.id === selectedCustomId) || customProducts[0] || null,
    [customProducts, selectedCustomId],
  );

  useEffect(() => {
    if (!open) return;
    setTickerDropdownOpen(false);
    setTickerQuery('');
    const matchedCustomByTicker = initialTicker
      ? customProducts.find((c) => c.code === initialTicker)
      : null;

    if (initialCustomProductId || matchedCustomByTicker) {
      const target =
        customProducts.find((c) => c.id === initialCustomProductId) || matchedCustomByTicker;
      setSourceMode('outros');
      setCreatingInlineCustom(false);
      setType(initialType === 'Venda' || initialType === 'Rendimento' ? initialType : 'Compra');
      if (target) {
        setSelectedCustomId(target.id);
        setCurveType(target.curveType);
        setCurveRate(String(target.rateValue));
      }
      setTotalOverride('1500');
      setFees('0');
      setNotes('');
      return;
    }

    setSourceMode('mercado');
    setCreatingInlineCustom(false);
    const nextType = initialType || 'Compra';
    setType(nextType);
    const nextTicker = (
      initialTicker ||
      assets.find((a) => !a.customProductId && a.assetClass !== 'Previdência / Outros')?.ticker ||
      'ITUB4'
    ).toUpperCase();
    setTicker(nextTicker);
    if (
      nextTicker &&
      !MARKET_UNIVERSE.some((s) => s.ticker === nextTicker) &&
      !dynamicProfiles[nextTicker] &&
      onEnsureDynamicProfile
    ) {
      void onEnsureDynamicProfile(nextTicker);
    }
    const sec = MARKET_UNIVERSE.find((s) => s.ticker === nextTicker);
    const dyn = dynamicProfiles[nextTicker];
    const initialPrice = sec
      ? getEffectivePrice(sec, liveQuotes).price
      : dyn?.price || liveQuotes[nextTicker]?.price || 20;
    const isUsd = sec ? sec.currency === 'USD' : dyn?.currency === 'USD';
    setUnitPrice(String(Number(initialPrice.toFixed(2))));
    setQuantity(isUsd ? '5' : sec?.assetClass === 'Tesouro' ? '1' : '50');
    setTotalOverride(nextType === 'Aporte' ? '5000' : nextType === 'Retirada' ? '1500' : '250');
    setFees('0');
    setNotes('');
  }, [
    open,
    initialTicker,
    initialType,
    initialCustomProductId,
    assets,
    customProducts,
    dynamicProfiles,
    liveQuotes,
    onEnsureDynamicProfile,
  ]);

  // Sync curve defaults when user switches custom product
  useEffect(() => {
    if (!open || !isOutros || creatingInlineCustom || !selectedCustomProduct) return;
    setCurveType(selectedCustomProduct.curveType);
    setCurveRate(String(selectedCustomProduct.rateValue));
  }, [open, isOutros, creatingInlineCustom, selectedCustomProduct]);

  useEffect(() => {
    if (!open || isOutros || !selectedSecurity) return;
    const eff = getEffectivePrice(selectedSecurity, liveQuotes);
    if (isTrade) {
      setUnitPrice(String(Number(eff.price.toFixed(2))));
    } else if (isIncome) {
      setUnitPrice(
        selectedSecurity.fiiMetrics
          ? String(selectedSecurity.fiiMetrics.ultimoRendimento)
          : '0.45',
      );
      if (ownedAsset) setQuantity(String(ownedAsset.quantity));
    }
  }, [ticker, isTrade, isIncome, isOutros, open, selectedSecurity, liveQuotes, ownedAsset]);

  const parsedQty = Math.max(0, Number(quantity.replace(',', '.')) || 0);
  const parsedPrice = Math.max(0, Number(unitPrice.replace(',', '.')) || 0);
  const parsedFees = Math.max(0, Number(fees.replace(',', '.')) || 0);
  const parsedCurveRate = Math.max(0, Number(curveRate.replace(',', '.')) || 0);
  const activeCurve: YieldCurveConfig = useMemo(
    () => ({ curveType, rateValue: parsedCurveRate }),
    [curveType, parsedCurveRate],
  );
  const effectiveAnnualPct = useMemo(
    () => computeEffectiveAnnualRatePct(activeCurve),
    [activeCurve],
  );

  const fx = selectedSecurity.fxRate;

  const computedTotalBrl = useMemo(() => {
    if (isOutros || isExternalFlow || isCost) {
      return Math.max(0, Number(totalOverride.replace(',', '.')) || 0);
    }
    return parsedQty * parsedPrice * fx;
  }, [fx, isCost, isExternalFlow, isOutros, parsedPrice, parsedQty, totalOverride]);

  const canSubmit = useMemo(() => {
    if (computedTotalBrl <= 0) return false;
    if (isOutros) {
      if (creatingInlineCustom) {
        return newProdName.trim().length >= 2 && parsedCurveRate > 0;
      }
      return Boolean(selectedCustomProduct) && parsedCurveRate > 0;
    }
    return isExternalFlow || Boolean(selectedSecurity);
  }, [
    computedTotalBrl,
    creatingInlineCustom,
    isExternalFlow,
    isOutros,
    newProdName,
    parsedCurveRate,
    selectedCustomProduct,
    selectedSecurity,
  ]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (isOutros) {
      let targetProduct = selectedCustomProduct;
      if (creatingInlineCustom || !targetProduct) {
        const cleanName = newProdName.trim() || 'Previdência Privada';
        const cleanCode =
          newProdCode
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9-]/g, '') ||
          `PREV-${cleanName
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '')
            .slice(0, 6)}`;
        const created: CustomProduct = {
          id: `cp-${Date.now()}`,
          code: cleanCode,
          name: cleanName,
          category: newProdCategory,
          institution: newProdInstitution.trim() || 'Instituição financeira',
          taxRegime: 'Regressivo',
          curveType: activeCurve.curveType,
          rateValue: activeCurve.rateValue,
          notes: notes.trim() || undefined,
        };
        onAddCustomProduct(created);
        targetProduct = created;
      }

      const customTxType: TransactionType =
        type === 'Venda' ? 'Venda' : type === 'Rendimento' ? 'Rendimento' : 'Compra';
      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        date,
        group: TYPE_TO_GROUP[customTxType],
        type: customTxType,
        ticker: targetProduct.code,
        assetClass: 'Previdência / Outros',
        quantity: 1,
        unitPrice: Number(computedTotalBrl.toFixed(2)),
        totalBrl: Number(computedTotalBrl.toFixed(2)),
        feesBrl: Number(parsedFees.toFixed(2)),
        status: customTxType === 'Rendimento' ? 'Recebido' : 'Confirmado',
        customProductId: targetProduct.id,
        yieldCurve: activeCurve,
        notes:
          notes.trim() ||
          `${targetProduct.category} (${targetProduct.institution}) · Curva ${formatYieldCurveLabel(activeCurve)} (~${effectiveAnnualPct.toFixed(2)}% a.a.).`,
      };

      onSubmit(tx, targetProduct);
      onClose();
      return;
    }

    const group = TYPE_TO_GROUP[type];
    const tx: Transaction = {
      id: `tx-${Date.now()}`,
      date,
      group,
      type,
      ticker: isExternalFlow ? null : selectedSecurity.ticker,
      assetClass: isExternalFlow
        ? 'Conta / Caixa'
        : (selectedSecurity.assetClass as AssetClass),
      quantity: isExternalFlow || isCost ? null : parsedQty,
      unitPrice: isExternalFlow || isCost ? null : parsedPrice,
      totalBrl: Number(computedTotalBrl.toFixed(2)),
      feesBrl: isCost ? Number(computedTotalBrl.toFixed(2)) : Number(parsedFees.toFixed(2)),
      status: isIncome ? 'Recebido' : 'Confirmado',
      notes:
        notes.trim() ||
        (isExternalFlow
          ? `${type} registrado em conta sem alterar posição de ativos.`
          : `${type} registrada via lançamento rápido.`),
    };

    onSubmit(tx);
    onClose();
  };

  return (
    <CntDetailOverlay
      open={open}
      onClose={onClose}
      viewportMode={viewportMode}
      title="Novo lançamento"
      subtitle="Ativos de bolsa, Tesouro ou Outros (Previdência Privada com curva anualizada)."
      footer={
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] text-[var(--cnt-text-secondary)]">Total estimado (BRL)</div>
            <div className="text-base font-semibold tnum text-[var(--cnt-text-primary)]">
              {formatBrl(computedTotalBrl)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cnt-pressable min-h-[44px] px-4 rounded-[10px] text-sm font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="cnt-quick-composer-form"
              disabled={!canSubmit}
              className="cnt-pressable min-h-[44px] px-5 rounded-[10px] text-sm font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] text-white disabled:opacity-40 cursor-pointer"
            >
              Registrar
            </button>
          </div>
        </div>
      }
    >
      <form id="cnt-quick-composer-form" onSubmit={handleSave} className="space-y-5">
        {/* Source Mode Switcher: Mercado vs Outros / Previdência */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[12px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)]">
          <button
            type="button"
            onClick={() => setSourceMode('mercado')}
            className={`min-h-[40px] rounded-[9px] text-xs font-semibold transition-colors cursor-pointer ${
              !isOutros
                ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
            }`}
          >
            Ativo de Mercado
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceMode('outros');
              if (type !== 'Compra' && type !== 'Venda' && type !== 'Rendimento') {
                setType('Compra');
              }
              if (customProducts.length === 0) setCreatingInlineCustom(true);
            }}
            className={`min-h-[40px] rounded-[9px] text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
              isOutros
                ? 'bg-[var(--cnt-card)] text-[var(--cnt-accent)] shadow-sm'
                : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>Outros / Previdência</span>
          </button>
        </div>

        {isOutros ? (
          /* ===================== OUTROS / PREVIDÊNCIA FLOW (Investidor10 style) ===================== */
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-2">
                Movimentação
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'Compra', label: 'Aporte / Aplic.' },
                    { id: 'Venda', label: 'Resgate' },
                    { id: 'Rendimento', label: 'Rendimento' },
                  ] as const
                ).map((op) => {
                  const active = type === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setType(op.id)}
                      className={`min-h-[42px] px-2.5 rounded-[10px] border text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/12 text-[var(--cnt-text-primary)]'
                          : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/40 text-[var(--cnt-text-secondary)]'
                      }`}
                    >
                      {op.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Product selector or inline quick registration */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[var(--cnt-text-secondary)]">
                  Produto (Previdência ou não mapeado)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCreatingInlineCustom((v) => !v)}
                    className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline cursor-pointer"
                  >
                    {creatingInlineCustom ? 'Usar cadastrado' : '+ Novo produto'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCustomProductsManager();
                    }}
                    className="text-xs text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
                  >
                    Gerenciar
                  </button>
                </div>
              </div>

              {creatingInlineCustom || customProducts.length === 0 ? (
                <div className="rounded-[12px] border border-[var(--cnt-border-strong)] bg-[var(--cnt-elevated)]/40 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">
                        Nome do produto *
                      </label>
                      <input
                        type="text"
                        value={newProdName}
                        onChange={(e) => setNewProdName(e.target.value)}
                        placeholder="Ex.: VGBL Icatu IPCA Prev"
                        className="w-full min-h-[40px] px-3 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none focus:border-[var(--cnt-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">
                        Código curto
                      </label>
                      <input
                        type="text"
                        value={newProdCode}
                        onChange={(e) => setNewProdCode(e.target.value)}
                        placeholder="Ex.: PREV-ICATU"
                        className="w-full min-h-[40px] px-3 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] uppercase outline-none focus:border-[var(--cnt-primary)]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">
                        Categoria
                      </label>
                      <select
                        value={newProdCategory}
                        onChange={(e) =>
                          setNewProdCategory(e.target.value as CustomProductCategory)
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                      >
                        {CUSTOM_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">
                        Instituição / Seguradora
                      </label>
                      <input
                        type="text"
                        value={newProdInstitution}
                        onChange={(e) => setNewProdInstitution(e.target.value)}
                        placeholder="Ex.: BTG Pactual, XP, Brasilprev"
                        className="w-full min-h-[40px] px-3 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none focus:border-[var(--cnt-primary)]"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <select
                  value={selectedCustomId}
                  onChange={(e) => setSelectedCustomId(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-[10px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] focus:border-[var(--cnt-primary)] text-sm text-[var(--cnt-text-primary)] outline-none"
                >
                  {customProducts.map((cp) => (
                    <option key={cp.id} value={cp.id}>
                      {cp.code} — {cp.name} ({cp.category})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Annualized Yield Curve — ALWAYS indicated on every "Outros" transaction */}
            <div className="rounded-[14px] border border-[var(--cnt-primary)]/40 bg-[var(--cnt-primary)]/8 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                    Curva de juros anualizada desta operação *
                  </div>
                  <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                    Capitalização composta diária automática sobre o valor aportado
                  </div>
                </div>
                <span className="text-xs font-semibold tnum text-[var(--cnt-positive)] shrink-0">
                  ~{effectiveAnnualPct.toFixed(2)}% a.a.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">
                    Indexador / Curva
                  </label>
                  <select
                    value={curveType}
                    onChange={(e) => setCurveType(e.target.value as YieldCurveType)}
                    className="w-full min-h-[42px] px-2.5 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                  >
                    {(Object.keys(YIELD_CURVE_LABELS) as YieldCurveType[]).map((k) => (
                      <option key={k} value={k}>
                        {YIELD_CURVE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">
                    {curveType === 'pct_cdi' ? 'Percentual do CDI (%)' : 'Taxa anual (% a.a.)'}
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={curveRate}
                    onChange={(e) => setCurveRate(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] focus:border-[var(--cnt-primary)] text-sm font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
                  />
                </div>
              </div>
              <div className="text-[11px] text-[var(--cnt-text-secondary)] tnum">
                Taxa registrada: <strong className="text-[var(--cnt-text-primary)]">{formatYieldCurveLabel(activeCurve)}</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="composer-outros-total"
                  className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5"
                >
                  Valor da operação (R$)
                </label>
                <input
                  id="composer-outros-total"
                  type="number"
                  step="0.01"
                  min="0"
                  value={totalOverride}
                  onChange={(e) => setTotalOverride(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-[10px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] focus:border-[var(--cnt-primary)] text-base font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="composer-outros-date"
                  className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5"
                >
                  Data do aporte / evento
                </label>
                <input
                  id="composer-outros-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-[10px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] focus:border-[var(--cnt-primary)] text-sm text-[var(--cnt-text-primary)] tnum outline-none"
                />
              </div>
            </div>
          </div>
        ) : (
          /* ===================== MARKET ASSET FLOW ===================== */
          <>
            <div>
              <label className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-2">
                Tipo de lançamento
              </label>
              <div className="grid grid-cols-2 gap-2">
                {QUICK_TYPES.map((t) => {
                  const active = type === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setType(t)}
                      className={`min-h-[42px] px-3 rounded-[10px] border text-left text-xs font-semibold transition-colors cursor-pointer flex items-center justify-between ${
                        active
                          ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/12 text-[var(--cnt-text-primary)]'
                          : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/40 text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                      }`}
                    >
                      <span>{t}</span>
                      <span className="text-[10px] font-normal opacity-75">{TYPE_TO_GROUP[t]}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[var(--cnt-text-secondary)] mt-2 leading-relaxed">
                {isExternalFlow
                  ? 'Fluxo externo movimenta caixa sem alterar quantidade de ativos.'
                  : isTrade
                    ? 'Negociação recalcula posição, preço médio, e pesos na hora. Confira o IR com os informes.'
                    : isIncome
                      ? 'Provento entra no histórico de Renda Recebida e no resumo anual de IRPF.'
                      : 'Custos e corretagens registrados separadamente.'}
              </p>
            </div>

            {!isExternalFlow && (
              <div className="rounded-[12px] bg-[var(--cnt-elevated)]/60 border border-[var(--cnt-border-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CntAssetLogo
                    ticker={selectedSecurity.ticker}
                    code={selectedSecurity.brandCode}
                    bg={selectedSecurity.brandBg}
                    fg={selectedSecurity.brandFg}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--cnt-text-primary)] truncate">
                      {selectedSecurity.ticker} · {selectedSecurity.name}
                    </div>
                    <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                      {selectedSecurity.assetClass} · {selectedSecurity.sector}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] text-[var(--cnt-text-secondary)]">Cotação ref.</div>
                  <div className="text-xs font-semibold tnum text-[var(--cnt-text-primary)]">
                    {formatCurrency(
                      getEffectivePrice(selectedSecurity, liveQuotes).price,
                      selectedSecurity.currency,
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {!isExternalFlow && (
                <div className="relative">
                  <label
                    htmlFor="composer-asset"
                    className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5"
                  >
                    Ativo (B3, EUA ou Cripto)
                  </label>
                  <div className="cnt-field-well rounded-[11px] flex items-center min-h-[44px] px-3 gap-2">
                    <Search className="w-3.5 h-3.5 text-[var(--cnt-text-secondary)] shrink-0" />
                    <input
                      id="composer-asset"
                      type="text"
                      value={tickerDropdownOpen ? tickerQuery : ticker}
                      onFocus={() => {
                        setTickerDropdownOpen(true);
                        setTickerQuery('');
                      }}
                      onChange={(e) => {
                        setTickerQuery(e.target.value.toUpperCase());
                        setTickerDropdownOpen(true);
                      }}
                      placeholder="Digite qualquer ticker (MGLU3, NVDA, BTC)..."
                      className="w-full bg-transparent text-sm font-semibold uppercase text-[var(--cnt-text-primary)] placeholder:normal-case placeholder:font-normal placeholder:text-[var(--cnt-text-secondary)] outline-none"
                    />
                    {remoteTickerLoading && (
                      <Loader2 className="w-3.5 h-3.5 text-[var(--cnt-accent)] animate-spin shrink-0" />
                    )}
                  </div>

                  {tickerDropdownOpen && (
                    <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-[12px] bg-[var(--cnt-card)] border border-[var(--cnt-border-strong)] shadow-2xl max-h-[240px] overflow-y-auto p-1.5 space-y-0.5">
                      {(() => {
                        const q = tickerQuery.trim().toUpperCase();
                        const localMatches = MARKET_UNIVERSE.filter(
                          (s) =>
                            !q ||
                            s.ticker.includes(q) ||
                            s.name.toUpperCase().includes(q),
                        ).slice(0, q ? 5 : 8);
                        const localSet = new Set(localMatches.map((s) => s.ticker));
                        const mergedRemote = remoteTickerResults.filter((r) => {
                          const cleanTk = (r.displayTicker || r.symbol).replace(/\.SA$/i, '').toUpperCase();
                          return !localSet.has(cleanTk);
                        });

                        return (
                          <>
                            {q.length >= 2 &&
                              /^[A-Z0-9.-]{2,12}$/.test(q) &&
                              !localSet.has(q) &&
                              !mergedRemote.some(
                                (r) => (r.displayTicker || r.symbol).replace(/\.SA$/i, '').toUpperCase() === q,
                              ) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTicker(q);
                                    setTickerDropdownOpen(false);
                                    if (onEnsureDynamicProfile) void onEnsureDynamicProfile(q);
                                  }}
                                  className="w-full px-2.5 py-2 rounded-[8px] text-left hover:bg-[var(--cnt-elevated)] flex items-center justify-between gap-2 text-xs cursor-pointer"
                                >
                                  <span className="font-semibold text-[var(--cnt-accent)]">
                                    Usar ticker &ldquo;{q}&rdquo;
                                  </span>
                                  <span className="text-[10px] text-[var(--cnt-text-secondary)]">
                                    Busca sob demanda
                                  </span>
                                </button>
                              )}

                            {mergedRemote.map((item) => {
                              const sym = (item.displayTicker || item.symbol).replace(/\.SA$/i, '').toUpperCase();
                              const brand = deriveBrandIdentity(sym);
                              return (
                                <button
                                  key={`rem-${sym}`}
                                  type="button"
                                  onClick={() => {
                                    setTicker(sym);
                                    setTickerDropdownOpen(false);
                                    if (onEnsureDynamicProfile) void onEnsureDynamicProfile(sym);
                                  }}
                                  className="w-full px-2.5 py-2 rounded-[8px] text-left hover:bg-[var(--cnt-elevated)] flex items-center justify-between gap-2 cursor-pointer"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <CntAssetLogo
                                      ticker={sym}
                                      code={brand.brandCode}
                                      bg={brand.brandBg}
                                      fg={brand.brandFg}
                                      size="sm"
                                    />
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold text-[var(--cnt-text-primary)] truncate">
                                        {sym}
                                      </div>
                                      <div className="text-[10px] text-[var(--cnt-text-secondary)] truncate">
                                        {item.name}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="text-[10px] text-[var(--cnt-text-secondary)] shrink-0">
                                    {item.assetClass || item.exchange}
                                  </span>
                                </button>
                              );
                            })}

                            {localMatches.map((s) => (
                              <button
                                key={s.ticker}
                                type="button"
                                onClick={() => {
                                  setTicker(s.ticker);
                                  setTickerDropdownOpen(false);
                                }}
                                className="w-full px-2.5 py-2 rounded-[8px] text-left hover:bg-[var(--cnt-elevated)] flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <CntAssetLogo
                                    ticker={s.ticker}
                                    code={s.brandCode}
                                    bg={s.brandBg}
                                    fg={s.brandFg}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-[var(--cnt-text-primary)] truncate">
                                      {s.ticker}
                                    </div>
                                    <div className="text-[10px] text-[var(--cnt-text-secondary)] truncate">
                                      {s.name}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[10px] text-[var(--cnt-text-secondary)] shrink-0">
                                  {s.assetClass}
                                </span>
                              </button>
                            ))}

                            <div className="pt-1 border-t border-[var(--cnt-border-subtle)] flex justify-end">
                              <button
                                type="button"
                                onClick={() => setTickerDropdownOpen(false)}
                                className="px-2.5 py-1 text-[11px] font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
                              >
                                Fechar lista
                              </button>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}

              <div className={isExternalFlow ? 'sm:col-span-2' : ''}>
                <label
                  htmlFor="composer-date"
                  className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5"
                >
                  Data da operação
                </label>
                <input
                  id="composer-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="cnt-field-well w-full min-h-[44px] px-3 rounded-[11px] text-sm text-[var(--cnt-text-primary)] tnum outline-none"
                />
              </div>
            </div>

            {isExternalFlow || isCost ? (
              <div className="space-y-2">
                <label
                  htmlFor="composer-total"
                  className="block text-xs font-medium text-[var(--cnt-text-secondary)]"
                >
                  Valor em BRL
                </label>
                <div className="cnt-field-well rounded-[11px] flex items-center min-h-[46px] px-3.5 gap-2">
                  <span className="text-xs font-semibold text-[var(--cnt-text-secondary)] select-none">
                    R$
                  </span>
                  <input
                    id="composer-total"
                    type="number"
                    step="0.01"
                    min="0"
                    value={totalOverride}
                    onChange={(e) => setTotalOverride(e.target.value)}
                    className="w-full bg-transparent text-base font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[500, 1000, 2500, 5000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTotalOverride(String(preset))}
                      className="cnt-pressable px-2.5 py-1 rounded-[8px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/50 hover:border-[var(--cnt-primary)]/50 text-[11px] font-medium tnum text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
                    >
                      R$ {preset.toLocaleString('pt-BR')}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="composer-qty"
                      className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5"
                    >
                      Quantidade
                    </label>
                    <div className="cnt-field-well rounded-[11px] flex items-center min-h-[44px] px-3 gap-2">
                      <input
                        id="composer-qty"
                        type="number"
                        step="0.01"
                        min="0"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="w-full bg-transparent text-sm font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
                      />
                      <span className="text-[11px] text-[var(--cnt-text-secondary)] shrink-0">
                        un
                      </span>
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="composer-price"
                      className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5"
                    >
                      {isIncome ? 'Valor por cota/ação' : 'Preço unitário'}
                    </label>
                    <div className="cnt-field-well rounded-[11px] flex items-center min-h-[44px] px-3 gap-2">
                      <span className="text-xs font-semibold text-[var(--cnt-text-secondary)] select-none">
                        {selectedSecurity.currency === 'USD' ? 'US$' : 'R$'}
                      </span>
                      <input
                        id="composer-price"
                        type="number"
                        step="0.01"
                        min="0"
                        value={unitPrice}
                        onChange={(e) => setUnitPrice(e.target.value)}
                        className="w-full bg-transparent text-sm font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--cnt-text-secondary)] mr-1">
                    Atalho qtd:
                  </span>
                  {[10, 25, 50, 100].map((qPreset) => (
                    <button
                      key={qPreset}
                      type="button"
                      onClick={() => setQuantity(String(qPreset))}
                      className="cnt-pressable px-2.5 py-1 rounded-[8px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/50 hover:border-[var(--cnt-primary)]/50 text-[11px] font-medium tnum text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
                    >
                      {qPreset} un
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedSecurity.currency === 'USD' && !isExternalFlow && !isCost && (
              <div className="rounded-[12px] bg-[var(--cnt-elevated)]/70 border border-[var(--cnt-border-subtle)] px-3.5 py-2.5 text-xs text-[var(--cnt-text-secondary)] flex items-center justify-between">
                <span>Conversão cambial ({selectedSecurity.ticker})</span>
                <span className="tnum text-[var(--cnt-text-primary)] font-medium">
                  {formatCurrency(parsedQty * parsedPrice, 'USD')} × R$ {selectedSecurity.fxRate.toFixed(2)}
                </span>
              </div>
            )}
          </>
        )}

        {!isCost && !isExternalFlow && (
          <div>
            <label
              htmlFor="composer-fees"
              className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5"
            >
              Taxas / IR retido na fonte (opcional)
            </label>
            <div className="cnt-field-well rounded-[11px] flex items-center min-h-[44px] px-3 gap-2">
              <span className="text-xs font-semibold text-[var(--cnt-text-secondary)] select-none">
                R$
              </span>
              <input
                id="composer-fees"
                type="number"
                step="0.01"
                min="0"
                value={fees}
                onChange={(e) => setFees(e.target.value)}
                className="w-full bg-transparent text-sm tnum text-[var(--cnt-text-primary)] outline-none"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="composer-notes"
            className="block text-xs font-medium text-[var(--cnt-text-secondary)] mb-1.5"
          >
            Observação (opcional)
          </label>
          <input
            id="composer-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              isOutros
                ? 'Ex.: Aporte mensal VGBL tabela regressiva'
                : 'Ex.: Aporte seguindo margem de segurança de Bazin'
            }
            className="cnt-field-well w-full min-h-[44px] px-3 rounded-[11px] text-sm text-[var(--cnt-text-primary)] placeholder:text-[var(--cnt-text-secondary)] outline-none"
          />
        </div>
      </form>
    </CntDetailOverlay>
  );
}

/* ============================================================================
 * 3. ControlSheet — Conta Google (Firebase + Flutter), Preferências & Backup
 * ============================================================================ */
export interface CloudUserInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export function ControlSheet({
  open,
  onClose,
  viewportMode,
  theme,
  onThemeChange,
  density,
  onDensityChange,
  textScale,
  onTextScaleChange,
  isMasked,
  onToggleMask,
  startMasked,
  onToggleStartMasked,
  profile,
  onUpdateProfile,
  assets,
  transactions,
  customProducts,
  onExportJson,
  onExportXlsx,
  onExportCsv,
  onOpenImportExport,
  onRestoreDemo,
  cloudUser,
  cloudSyncStatus,
  preferenceStatus,
  targetRevision,
  cloudError,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncNow,
  onOpenCustomProductsManager,
}: {
  open: boolean;
  onClose: () => void;
  viewportMode: ViewportMode;
  theme: ThemeMode;
  onThemeChange: (t: ThemeMode) => void;
  density: DensityMode;
  onDensityChange: (d: DensityMode) => void;
  textScale: TextScaleMode;
  onTextScaleChange: (s: TextScaleMode) => void;
  isMasked: boolean;
  onToggleMask: () => void;
  startMasked: boolean;
  onToggleStartMasked: () => void;
  profile: LocalUserProfile;
  onUpdateProfile: (next: LocalUserProfile) => void;
  assets: Asset[];
  transactions: Transaction[];
  customProducts: CustomProduct[];
  onExportJson: () => void;
  onExportXlsx: () => void;
  onExportCsv: () => void;
  onOpenImportExport: (tab?: 'import' | 'export') => void;
  onRestoreDemo: () => void;
  cloudUser: CloudUserInfo | null;
  cloudSyncStatus: 'local' | 'syncing' | 'synced' | 'error';
  preferenceStatus: string;
  targetRevision: number;
  cloudError: string | null;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onOpenCustomProductsManager: () => void;
}) {
  const [tab, setTab] = useState<'conta' | 'preferencias' | 'backup'>('conta');
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState(profile.name);
  const [authBusy, setAuthBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState<{
    configured: boolean;
    primaryModel: string;
    fallbackModel: string;
    tier: string;
    cacheEntries: number;
  } | null>(null);

  const [tokenCopied, setTokenCopied] = useState(false);

  const handleCopyBearerToken = async () => {
    const token = await getActiveBearerToken(true);
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setTokenCopied(true);
      window.setTimeout(() => setTokenCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  useEffect(() => {
    if (!open || tab !== 'backup') return;
    let cancelled = false;
    apiFetch('/api/ai/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setAiStatus(data);
      })
      .catch(() => {
        // ignore transient status lookup error
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab]);

  const totalNetWorth = useMemo(
    () => assets.reduce((acc, a) => acc + a.balanceBrl, 0),
    [assets],
  );

  const handleSaveName = () => {
    const clean = nameInput.trim() || 'Investidor Local';
    const parts = clean.split(' ').filter(Boolean);
    const initials =
      parts.length >= 2
        ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
        : clean.slice(0, 2).toUpperCase();
    onUpdateProfile({ ...profile, name: clean, initials });
    setEditingProfile(false);
  };

  const handleGoogleClick = async () => {
    setAuthBusy(true);
    try {
      await onSignInGoogle();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutClick = async () => {
    setAuthBusy(true);
    try {
      await onSignOutGoogle();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncClick = async () => {
    setAuthBusy(true);
    try {
      await onSyncNow();
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <CntDetailOverlay
      open={open}
      onClose={onClose}
      viewportMode={viewportMode}
      title="Ajustes, Conta e Backup"
      subtitle="Nuvem Firebase (reutilizável no Flutter), privacidade inline e portabilidade JSON"
    >
      {/* Profile header */}
      <div className="rounded-[14px] bg-[var(--cnt-elevated)]/70 border border-[var(--cnt-border-subtle)] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {cloudUser?.photoURL ? (
            <img
              src={cloudUser.photoURL}
              alt={profile.name}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full border border-[var(--cnt-primary)]/40 object-cover shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-[var(--cnt-primary)]/20 border border-[var(--cnt-primary)]/40 text-[var(--cnt-accent)] font-semibold text-sm flex items-center justify-center shrink-0">
              {profile.initials}
            </div>
          )}
          <div className="min-w-0">
            {editingProfile ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="min-h-[34px] w-40 px-2.5 rounded-[8px] bg-[var(--cnt-card)] border border-[var(--cnt-border-strong)] text-sm text-[var(--cnt-text-primary)] outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveName}
                  className="min-h-[34px] px-2.5 rounded-[8px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            ) : (
              <>
                <div className="text-sm font-semibold text-[var(--cnt-text-primary)] truncate">
                  {cloudUser?.displayName || profile.name}
                </div>
                <div className="text-xs text-[var(--cnt-text-secondary)] truncate">
                  {cloudUser?.email || 'Modo local (sem conta)'} · {assets.length} ativos ·{' '}
                  <CntMaskedValue value={formatBrl(totalNetWorth, true)} placeholder="R$ •••" />
                </div>
              </>
            )}
          </div>
        </div>
        {!editingProfile && (
          <button
            type="button"
            onClick={() => {
              setNameInput(profile.name);
              setEditingProfile(true);
            }}
            className="min-h-[38px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-card)] cursor-pointer shrink-0"
          >
            Editar
          </button>
        )}
      </div>

      <CntTabs
        ariaLabel="Seções de ajustes"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'conta', label: 'Conta & Nuvem' },
          { id: 'preferencias', label: 'Aparência' },
          { id: 'backup', label: 'Dados & IA' },
        ]}
      />

      {tab === 'conta' ? (
        <div className="space-y-4">
          <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/40 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {cloudUser ? (
                  <Cloud className="w-5 h-5 text-[var(--cnt-positive)] shrink-0" />
                ) : (
                  <CloudOff className="w-5 h-5 text-[var(--cnt-text-secondary)] shrink-0" />
                )}
                <div>
                  <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                    {cloudUser
                      ? 'Sincronização em nuvem ativa'
                      : 'Salvar carteira na nuvem (custo zero)'}
                  </div>
                  <div className="text-xs text-[var(--cnt-text-secondary)]">
                    {cloudUser
                      ? cloudSyncStatus === 'syncing'
                        ? 'Sincronizando alterações com o Firestore...'
                        : cloudSyncStatus === 'synced' ? 'Última operação da carteira confirmada.' : 'Sincronização da carteira pendente.'
                      : 'Entre com sua conta Google via Firebase Auth para acessar sua carteira no Web e no futuro app Flutter.'}
                  </div>
                </div>
              </div>
            </div>

            {cloudUser && <div className="text-xs">
              <div>Preferências · {preferenceStatus}</div>
              <div>Metas · revisão {targetRevision}</div>
            </div>}
            {cloudError && (
              <div className="rounded-[10px] bg-[var(--cnt-negative)]/10 border border-[var(--cnt-negative)]/30 px-3 py-2 text-xs text-[var(--cnt-negative)]">
                {cloudError}
              </div>
            )}

            {cloudUser ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={authBusy || cloudSyncStatus === 'syncing'}
                  onClick={handleSyncClick}
                  className="flex-1 min-h-[42px] px-3.5 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {authBusy || cloudSyncStatus === 'syncing' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>Sincronizar agora</span>
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleSignOutClick}
                  className="min-h-[42px] px-3.5 rounded-[10px] border border-[var(--cnt-border-strong)] hover:border-[var(--cnt-negative)]/60 text-xs font-medium text-[var(--cnt-text-primary)] hover:text-[var(--cnt-negative)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sair</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleClick}
                className="w-full min-h-[44px] px-4 rounded-[11px] bg-[var(--cnt-primary)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {authBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>Entrar com Google e migrar carteira</span>
              </button>
            )}
          </div>

          {/* Custom products shortcut */}
          <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                Previdência e Produtos Customizados
              </div>
              <div className="text-xs text-[var(--cnt-text-secondary)] mt-0.5">
                {customProducts.length} produto(s) cadastrado(s) com curva de juros anualizada.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCustomProductsManager();
              }}
              className="min-h-[38px] px-3 rounded-[9px] border border-[var(--cnt-border-strong)] hover:border-[var(--cnt-primary)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Landmark className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
              <span>Gerenciar</span>
            </button>
          </div>

          {/* Flutter Shared Backend Architecture Card */}
          <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--cnt-text-primary)]">
              <Smartphone className="w-4 h-4 text-[var(--cnt-accent)]" />
              <span>Mesmo backend pronto para o app Flutter</span>
            </div>
            <p className="text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
              Usa Firebase Auth + Cloud Firestore (plano gratuito Spark), reaproveitável 1:1 no
              Flutter com <code className="text-[var(--cnt-text-primary)]">firebase_auth</code> e{' '}
              <code className="text-[var(--cnt-text-primary)]">cloud_firestore</code> apontando para
              o mesmo projeto e coleções isoladas por usuário:
            </p>
            <div className="rounded-[10px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] p-3 font-mono text-[11px] text-[var(--cnt-text-secondary)] space-y-1 overflow-x-auto">
              <div>
                projectId:{' '}
                <span className="text-[var(--cnt-text-primary)]">{firebaseConfig.projectId}</span>
              </div>
              <div>
                databaseId:{' '}
                <span className="text-[var(--cnt-text-primary)]">
                  {firebaseConfig.firestoreDatabaseId}
                </span>
              </div>
              <div className="pt-1 text-[10px]">
                /users/{'{uid}'}/assets · /transactions · /customProducts · /alerts
              </div>
            </div>
          </div>

          {/* Scalar API Sandbox & OAuth 2.0 Bearer Token */}
          <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--cnt-text-primary)]">
                <KeyRound className="w-4 h-4 text-[var(--cnt-accent)]" />
                <span>API Sandbox (Scalar) · OAuth 2.0 PKCE</span>
              </div>
              <span className="font-mono text-[10px] text-[var(--cnt-text-secondary)]">
                OpenAPI 3.1
              </span>
            </div>
            <p className="text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
              Teste todos os endpoints no Scalar usando OAuth 2.0 PKCE ou colando seu Firebase
              Bearer JWT atual (válido no Node.js Preview e no backend .NET 10).
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/scalar"
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[40px] px-3.5 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 whitespace-nowrap"
              >
                <span>Abrir Scalar Sandbox</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => void handleCopyBearerToken()}
                className="min-h-[40px] px-3.5 rounded-[10px] border border-[var(--cnt-border-strong)] hover:border-[var(--cnt-primary)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {tokenCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--cnt-positive)]" />
                    <span>Token copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Bearer JWT</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : tab === 'preferencias' ? (
        <div className="space-y-5">
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-[var(--cnt-text-secondary)]">
              Privacidade inline
            </h4>
            <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] divide-y divide-[var(--cnt-border-subtle)]">
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-[var(--cnt-text-primary)]">
                    Ocultar valores pessoais agora
                  </div>
                  <div className="text-xs text-[var(--cnt-text-secondary)]">
                    Mascara saldos, cotas e DARF mantendo múltiplos de mercado 100% visíveis
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isMasked}
                  onClick={onToggleMask}
                  className={`min-h-[32px] w-12 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                    isMasked
                      ? 'bg-[var(--cnt-primary)]'
                      : 'bg-[var(--cnt-elevated)] border border-[var(--cnt-border-strong)]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      isMasked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-[var(--cnt-text-primary)]">
                    Iniciar app com valores ocultos
                  </div>
                  <div className="text-xs text-[var(--cnt-text-secondary)]">
                    Ideal para abrir sua carteira em locais públicos
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={startMasked}
                  onClick={onToggleStartMasked}
                  className={`min-h-[32px] w-12 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                    startMasked
                      ? 'bg-[var(--cnt-primary)]'
                      : 'bg-[var(--cnt-elevated)] border border-[var(--cnt-border-strong)]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      startMasked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-[var(--cnt-text-secondary)]">Tema visual</h4>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'dark', label: 'Obsidian Escuro', icon: Moon },
                  { id: 'light', label: 'Editorial Claro', icon: Sun },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onThemeChange(opt.id)}
                    className={`min-h-[48px] px-3.5 rounded-[12px] border flex items-center gap-2.5 text-sm font-medium cursor-pointer transition-colors ${
                      active
                        ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/12 text-[var(--cnt-text-primary)]'
                        : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/40 text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[var(--cnt-text-secondary)]">Densidade</h4>
              <div className="grid grid-cols-2 gap-1.5">
                {(['confortavel', 'compacta'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDensityChange(d)}
                    className={`min-h-[42px] rounded-[10px] border text-xs font-semibold cursor-pointer ${
                      density === d
                        ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/12 text-[var(--cnt-text-primary)]'
                        : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]'
                    }`}
                  >
                    {d === 'confortavel' ? 'Confortável' : 'Compacta'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[var(--cnt-text-secondary)]">
                Escala tipográfica
              </h4>
              <div className="grid grid-cols-2 gap-1.5">
                {([100, 200] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onTextScaleChange(s)}
                    className={`min-h-[42px] rounded-[10px] border text-xs font-semibold tnum cursor-pointer ${
                      textScale === s
                        ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/12 text-[var(--cnt-text-primary)]'
                        : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]'
                    }`}
                  >
                    {s}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--cnt-border-subtle)] flex items-center justify-between gap-3">
            <div className="text-xs text-[var(--cnt-text-secondary)]">
              Restaurar base inicial ({transactions.length} lançamentos atuais)
            </div>
            <button
              type="button"
              onClick={onRestoreDemo}
              className="min-h-[38px] px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Resetar base
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Smart AI Importer CTA */}
          <div className="rounded-[14px] border border-[var(--cnt-primary)]/40 bg-[var(--cnt-primary)]/8 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-5 h-5 text-[var(--cnt-accent)] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                  Importação Inteligente com IA
                </div>
                <p className="text-xs text-[var(--cnt-text-secondary)] mt-0.5 leading-relaxed">
                  Envie planilhas <strong>.xlsx</strong>, <strong>.csv</strong> ou{' '}
                  <strong>.json</strong> (B3, Investidor10, corretoras, previdência ou backup). A IA mapeia as colunas e você revisa Novos, Duplicados e Conflitos antes de gravar.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenImportExport('import');
              }}
              className="w-full min-h-[44px] px-4 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Abrir Central de Importação (XLSX, CSV, JSON)</span>
            </button>
          </div>

          {/* Real Multi-Format Exporters */}
          <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                  Exportar carteira completa
                </div>
                <div className="text-xs text-[var(--cnt-text-secondary)]">
                  Baixe em Excel multi-abas, CSV PT-BR ou Backup JSON integral.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenImportExport('export');
                }}
                className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline cursor-pointer shrink-0"
              >
                Mais opções
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onExportXlsx}
                className="min-h-[42px] px-3 rounded-[10px] border border-[var(--cnt-border-strong)] hover:border-[var(--cnt-primary)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[var(--cnt-positive)]" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={onExportCsv}
                className="min-h-[42px] px-3 rounded-[10px] border border-[var(--cnt-border-strong)] hover:border-[var(--cnt-primary)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4 text-[var(--cnt-accent)]" />
                <span>CSV (IR)</span>
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="min-h-[42px] px-3 rounded-[10px] border border-[var(--cnt-border-strong)] hover:border-[var(--cnt-primary)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4 text-[var(--cnt-info)]" />
                <span>JSON Backup</span>
              </button>
            </div>
          </div>

          {/* Zero-Cost AI Limits & Architecture Status */}
          <div className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--cnt-text-primary)]">
                <ShieldCheck className="w-4 h-4 text-[var(--cnt-positive)]" />
                <span>Limites e Arquitetura da IA (Custo Zero)</span>
              </div>
              <span className="text-[11px] font-medium text-[var(--cnt-positive)]">
                {aiStatus ? (aiStatus.configured ? 'Ativa no servidor' : 'Aguardando ambiente') : 'Verificando...'}
              </span>
            </div>
            <p className="text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
              As análises de ativo, o resumo diário de mercado e o mapeamento de arquivos rodam no plano gratuito com proteção contra congestionamento: retentativa automática, cache em servidor e troca imediata para modelo reserva sem custo.
            </p>
            <div className="rounded-[10px] bg-[var(--cnt-bg)] border border-[var(--cnt-border-subtle)] p-3 text-[11px] text-[var(--cnt-text-secondary)] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span>Modelo principal (Free Tier)</span>
                <span className="font-mono text-[var(--cnt-text-primary)]">
                  {aiStatus?.primaryModel || 'gemini-4-hydrogen'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Fallback automático (Free Tier)</span>
                <span className="font-mono text-[var(--cnt-text-primary)]">
                  {aiStatus?.fallbackModel || 'gemini-3.5-flash-lite'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Cache ativo nesta sessão</span>
                <span className="font-mono tnum text-[var(--cnt-text-primary)]">
                  {aiStatus ? `${aiStatus.cacheEntries} resposta(s)` : '—'}
                </span>
              </div>
              <div className="pt-1 border-t border-[var(--cnt-border-subtle)] text-[10px] leading-relaxed">
                Free Tier: ideal para uso individual (limites por minuto e dia compartilhados). Importação envia só cabeçalhos + 12 amostras, economizando mais de 95% dos tokens.
              </div>
            </div>
          </div>
        </div>
      )}
    </CntDetailOverlay>
  );
}
