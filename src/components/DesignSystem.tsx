import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  fetchProtectedLogoUrl,
  getCachedProtectedLogoUrl,
  isProtectedLogoKnownFailed,
} from '../services/apiClient';
import { ChevronDown, Info, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import type { ActiveFilterChip, FinancialStatus, ViewportMode } from '../types';
import { useBodyScrollLock } from '../utils/scrollLock';

/** Global Inline Privacy Context (Market-standard: masks ONLY monetary amounts & quantities, never hides the screen) */
const PrivacyContext = createContext<boolean>(false);

export function PrivacyProvider({
  isMasked,
  children,
}: {
  isMasked: boolean;
  children: React.ReactNode;
}) {
  return <PrivacyContext.Provider value={isMasked}>{children}</PrivacyContext.Provider>;
}

export function usePrivacyMasked(): boolean {
  return useContext(PrivacyContext);
}

/** CntMaskedValue (VCX-006) — Inline value masking with tabular stability & zero layout shift */
export function CntMaskedValue({
  value,
  placeholder = 'R$ •••••',
  className = '',
}: {
  value: string;
  placeholder?: string;
  className?: string;
}) {
  const isMasked = usePrivacyMasked();
  if (!isMasked) {
    return <span className={`tnum ${className}`}>{value}</span>;
  }
  return (
    <span
      className={`tnum select-none tracking-wider opacity-75 ${className}`}
      aria-label="Valor oculto pelo modo privacidade"
    >
      {placeholder}
    </span>
  );
}

/** Official local BrandMark SVG for Comprei no Topo */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="9" fill="url(#cntBrandGrad)" />
      <defs>
        <linearGradient id="cntBrandGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#5B21B6" />
        </linearGradient>
      </defs>
      <path
        d="M7 22.5L13.8 11.5L18.4 18L21.5 13.5L25 22.5H7Z"
        fill="#FFFFFF"
        fillOpacity="0.18"
      />
      <path
        d="M7 22.5L13.8 11.5L18.4 18L21.5 13.5L25 22.5"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="13.8" cy="11.5" r="2" fill="#E9D5FF" />
    </svg>
  );
}

const NON_LOGO_PREFIXES = ['TD-', 'LFT', 'NTN', 'LTN', 'CDB', 'LCI', 'LCA', 'VGBL', 'PGBL', 'PREV', 'CRI-', 'CRA-'];

/** Real Company/Asset Logo via authenticated backend proxy (/api/market/logo/:ticker) with zero-flash monogram fallback */
export function CntAssetLogo({
  ticker,
  code,
  bg,
  fg,
  size = 'md',
}: {
  ticker: string;
  code: string;
  bg: string;
  fg: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  // CRITICAL: Always resolve logos from the real exchange ticker — NEVER fall back to 2-letter brandCode monograms!
  const lookupKey = (ticker || '').trim().toUpperCase().replace(/\.SA$/i, '');
  const canTryRemote =
    lookupKey.length >= 1 &&
    lookupKey.length <= 14 &&
    /^[A-Z0-9.-]+$/.test(lookupKey) &&
    !NON_LOGO_PREFIXES.some((p) => lookupKey.startsWith(p)) &&
    !isProtectedLogoKnownFailed(lookupKey);

  const [blobSrc, setBlobSrc] = useState<string | null>(() =>
    canTryRemote ? getCachedProtectedLogoUrl(lookupKey) : null,
  );
  const [imgFailed, setImgFailed] = useState(!canTryRemote);
  const [imgLoaded, setImgLoaded] = useState(Boolean(blobSrc));

  useEffect(() => {
    if (!canTryRemote) {
      setBlobSrc(null);
      setImgFailed(true);
      setImgLoaded(false);
      return;
    }

    const cached = getCachedProtectedLogoUrl(lookupKey);
    if (cached) {
      setBlobSrc(cached);
      setImgFailed(false);
      setImgLoaded(true);
      return;
    }

    let cancelled = false;
    setBlobSrc(null);
    setImgFailed(false);
    setImgLoaded(false);

    void fetchProtectedLogoUrl(lookupKey).then((resolvedUrl) => {
      if (cancelled) return;
      if (resolvedUrl) {
        setBlobSrc(resolvedUrl);
      } else {
        setImgFailed(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [lookupKey, canTryRemote]);

  const dim =
    size === 'sm' ? 'w-9 h-9 text-[11px]' : size === 'lg' ? 'w-12 h-12 text-sm' : 'w-10 h-10 text-xs';

  return (
    <div
      className={`${dim} relative rounded-[10px] font-bold tracking-tight flex items-center justify-center shrink-0 select-none overflow-hidden ring-1 ring-black/8 dark:ring-white/10 transition-colors`}
      style={{
        backgroundColor: imgLoaded && !imgFailed ? '#FFFFFF' : bg,
        color: fg,
      }}
      aria-hidden="true"
    >
      {(!imgLoaded || imgFailed) && <span>{code}</span>}
      {!imgFailed && blobSrc && (
        <img
          src={blobSrc}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onLoad={() => setImgLoaded(true)}
          onError={() => {
            setImgFailed(true);
          }}
          className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-200 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}

/** Editorial Fintech Form Field Well with clean label, optional adornment & helper/error text */
export function CntFieldWell({
  label,
  hint,
  prefix,
  suffix,
  children,
}: {
  label: string;
  hint?: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-[var(--cnt-text-secondary)]">{label}</label>
        {hint && <span className="text-[11px] text-[var(--cnt-text-secondary)] tnum">{hint}</span>}
      </div>
      <div className="cnt-field-well rounded-[11px] flex items-center min-h-[44px] px-3 gap-2">
        {prefix && (
          <span className="text-xs font-semibold text-[var(--cnt-text-secondary)] select-none shrink-0">
            {prefix}
          </span>
        )}
        <div className="flex-1 min-w-0">{children}</div>
        {suffix && (
          <span className="text-xs font-medium text-[var(--cnt-text-secondary)] shrink-0">
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
}

/** Inline Micro-Sparkline SVG (Normalized curve — safe and informative even while privacy masked!) */
export function CntSparkline({
  data,
  positive = true,
  width = 64,
  height = 24,
}: {
  data: number[];
  positive?: boolean;
  width?: number;
  height?: number;
}) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = Math.max(0.0001, max - min);
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - 2 - ((v - min) / span) * (height - 4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={positive ? 'var(--cnt-positive)' : 'var(--cnt-negative)'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
    </svg>
  );
}

/** Quiet inline status label — zero pill boxes */
export function CntStatusText({
  status,
  className = '',
}: {
  status: FinancialStatus;
  className?: string;
}) {
  const toneMap: Record<FinancialStatus, string> = {
    Confirmado: 'text-[var(--cnt-positive)]',
    Recebido: 'text-[var(--cnt-positive)]',
    'Zero comprovado': 'text-[var(--cnt-text-secondary)]',
    Anunciado: 'text-[var(--cnt-info)]',
    Estimado: 'text-[var(--cnt-warning)]',
    Parcial: 'text-[var(--cnt-warning)]',
    Referência: 'text-[var(--cnt-accent)]',
    'N/D': 'text-[var(--cnt-text-secondary)]',
  };

  return (
    <span className={`text-xs font-medium whitespace-nowrap ${toneMap[status]} ${className}`}>
      {status}
    </span>
  );
}

/** Quiet on-demand Info Popover */
export function CntInfoHint({
  label = 'Entender cálculo',
  text,
}: {
  label?: string;
  text: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-expanded={open}
        className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] transition-colors cursor-pointer"
      >
        <Info className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>
      {open && (
        <div
          role="tooltip"
          className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 w-72 p-3.5 rounded-[12px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-strong)] shadow-xl text-xs text-[var(--cnt-text-secondary)] leading-relaxed z-30"
        >
          <div className="flex items-start justify-between gap-2">
            <span>{text}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar explicação"
              className="text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}
    </span>
  );
}

/** Calm Premium Surface Card */
export function CntSectionCard({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4 sm:p-6 ${className}`}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[15px] font-semibold text-[var(--cnt-text-primary)] tracking-tight leading-snug">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-[var(--cnt-text-secondary)] mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Clean Segmented / Underline Tabs */
export function CntTabs<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
  variant = 'segmented',
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  variant?: 'segmented' | 'underline';
}) {
  if (variant === 'underline') {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex items-center gap-5 border-b border-[var(--cnt-border-subtle)] overflow-x-auto no-scrollbar"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => onChange(tab.id)}
              className={`min-h-[48px] pb-2.5 pt-2 text-sm whitespace-nowrap shrink-0 relative transition-colors cursor-pointer ${
                isActive
                  ? 'text-[var(--cnt-text-primary)] font-semibold'
                  : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] font-medium'
              }`}
            >
              {tab.label}
              {typeof tab.count === 'number' && (
                <span className="ml-1.5 tnum text-xs text-[var(--cnt-text-secondary)]">
                  {tab.count}
                </span>
              )}
              {isActive && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[var(--cnt-primary)]" />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-1 p-1 rounded-[10px] bg-[var(--cnt-elevated)] overflow-x-auto no-scrollbar max-w-full"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`min-h-[38px] px-3 rounded-[8px] text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              isActive
                ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
            }`}
          >
            {tab.label}
            {typeof tab.count === 'number' && (
              <span className="ml-1 tnum opacity-75">({tab.count})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Calm Search Input */
export function CntSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative flex-1 min-w-[180px]">
      <Search
        className="w-4 h-4 text-[var(--cnt-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        strokeWidth={1.75}
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full min-h-[46px] pl-10 pr-10 rounded-[10px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] focus:border-[var(--cnt-primary)] text-sm text-[var(--cnt-text-primary)] placeholder:text-[var(--cnt-text-secondary)] outline-none transition-colors"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Limpar busca"
          className="absolute right-0 top-0 min-h-[46px] min-w-[46px] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}

/** Side Drawer on Desktop/Tablet, Bottom Sheet on Mobile */
export function CntDetailOverlay({
  open,
  onClose,
  title,
  subtitle,
  viewportMode,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  viewportMode: ViewportMode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const isMobile = viewportMode === 'mobile';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end items-end sm:items-stretch bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-[var(--cnt-card)] border-[var(--cnt-border-subtle)] flex flex-col overflow-hidden shadow-2xl ${
          isMobile
            ? 'w-full max-w-[540px] mx-auto max-h-[88dvh] rounded-t-[24px] border-t pb-safe'
            : 'w-full max-w-[460px] h-full border-l'
        }`}
      >
        {isMobile && (
          <div className="pt-2.5 pb-0.5 flex justify-center shrink-0">
            <div className="w-10 h-1 rounded-full bg-[var(--cnt-border-strong)]" />
          </div>
        )}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--cnt-border-subtle)] shrink-0">
          <div className="min-w-0 pt-0.5">
            <h3 className="text-base font-semibold text-[var(--cnt-text-primary)] leading-snug">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-[var(--cnt-text-secondary)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="min-h-[48px] min-w-[48px] -mr-2 -mt-1.5 rounded-[10px] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">{children}</div>

        {footer && (
          <div className="px-5 py-4 border-t border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/60 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * CntFilterBar — Unified Filter Architecture across all views:
 * 1. Lean top bar (Search + optional primary control + "Filtros" button + result counter)
 * 2. On-demand Filter Panel (collapsible grid with "Limpar tudo" and "Concluir")
 * 3. Conditional row of removable active filter chips
 */
export function CntFilterBar({
  search,
  onSearchChange,
  searchPlaceholder,
  primarySlot,
  chips,
  onClearAll,
  resultLabel,
  panelTitle = 'Filtros avançados',
  panelContent,
  compact = false,
}: {
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder: string;
  primarySlot?: React.ReactNode;
  chips: ActiveFilterChip[];
  onClearAll: () => void;
  resultLabel?: string;
  panelTitle?: string;
  panelContent?: React.ReactNode;
  compact?: boolean;
}) {
  const [panelOpen, setPanelOpen] = useState(false);
  const activeCount = chips.length;

  return (
    <div className="space-y-2.5">
      {/* 1. Lean Top Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="w-4 h-4 text-[var(--cnt-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className={`w-full ${
              compact ? 'min-h-[40px] text-xs' : 'min-h-[42px] text-sm'
            } pl-10 pr-9 rounded-[10px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] focus:border-[var(--cnt-primary)] text-[var(--cnt-text-primary)] placeholder:text-[var(--cnt-text-secondary)] outline-none transition-colors`}
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpar busca"
              className="absolute right-0 top-0 bottom-0 w-9 flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {primarySlot && <div className="shrink-0">{primarySlot}</div>}

        {panelContent && (
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            aria-expanded={panelOpen}
            className={`${
              compact ? 'min-h-[40px]' : 'min-h-[42px]'
            } px-3.5 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              panelOpen || activeCount > 0
                ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/12 text-[var(--cnt-accent)]'
                : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] hover:border-[var(--cnt-border-strong)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filtros</span>
            {activeCount > 0 && (
              <span className="tnum font-bold text-[11px]">({activeCount})</span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${panelOpen ? 'rotate-180' : ''}`}
            />
          </button>
        )}

        {resultLabel && (
          <span className="text-xs text-[var(--cnt-text-secondary)] tnum whitespace-nowrap ml-auto">
            {resultLabel}
          </span>
        )}
      </div>

      {/* 2. On-Demand Filter Panel */}
      {panelContent && panelOpen && (
        <div className="rounded-[14px] bg-[var(--cnt-card)] border border-[var(--cnt-border-strong)] p-4 space-y-4 shadow-lg">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--cnt-border-subtle)]">
            <span className="text-xs font-semibold text-[var(--cnt-text-primary)]">
              {panelTitle}
            </span>
            <div className="flex items-center gap-2">
              {(activeCount > 0 || search.trim().length > 0) && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="min-h-[32px] px-2.5 rounded-[8px] text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Limpar tudo</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="min-h-[32px] px-3 rounded-[8px] bg-[var(--cnt-primary)] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
              >
                Concluir
              </button>
            </div>
          </div>

          {panelContent}
        </div>
      )}

      {/* 3. Conditional Removable Active Filter Chips Row */}
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={chip.onRemove}
              title={`Remover filtro: ${chip.label}`}
              className="min-h-[30px] pl-2.5 pr-2 rounded-[8px] border border-[var(--cnt-primary)]/40 bg-[var(--cnt-primary)]/10 hover:bg-[var(--cnt-primary)]/18 text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{chip.label}</span>
              <X className="w-3.5 h-3.5 text-[var(--cnt-accent)] shrink-0" />
            </button>
          ))}
          <button
            type="button"
            onClick={onClearAll}
            className="min-h-[30px] px-2 text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-accent)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Limpar filtros
          </button>
        </div>
      )}
    </div>
  );
}
