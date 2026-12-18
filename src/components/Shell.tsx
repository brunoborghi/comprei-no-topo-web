import React, { useEffect, useRef, useState } from 'react';
import {
  CandlestickChart,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Coins,
  Compass,
  Eye,
  EyeOff,
  Flame,
  Layers,
  LayoutDashboard,
  Menu,
  Monitor,
  Moon,
  Newspaper,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Tablet,
  X,
} from 'lucide-react';
import type {
  LocalUserProfile,
  TextScaleMode,
  ThemeMode,
  ViewportMode,
  WorkspaceId,
} from '../types';
import { resetAllScrollLocks } from '../utils/scrollLock';
import { BrandMark } from './DesignSystem';

export interface NavSpec {
  id: WorkspaceId;
  group: 'Carteira' | 'Mercado e Notícias' | 'Planejamento';
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const APP_NAV: NavSpec[] = [
  // CARTEIRA (4)
  {
    id: 'visao-geral',
    group: 'Carteira',
    label: 'Visão Geral',
    subtitle: 'Painel executivo, saúde da carteira, altas/baixas e alocação',
    icon: LayoutDashboard,
  },
  {
    id: 'ativos',
    group: 'Carteira',
    label: 'Meus Ativos',
    subtitle: 'Posições, Previdência/Outros, Raio-X fundamentalista e IA',
    icon: Layers,
  },
  {
    id: 'proventos',
    group: 'Carteira',
    label: 'Proventos e Extrato',
    subtitle: 'Comparativo anual, YoC vs DY, top pagadores e movimentações',
    icon: Coins,
  },
  {
    id: 'risco',
    group: 'Carteira',
    label: 'Risco e Metas',
    subtitle: 'Sharpe, volatilidade, correlação e Diagrama do Cerrado',
    icon: ShieldCheck,
  },
  // MERCADO E NOTÍCIAS (3)
  {
    id: 'mercado',
    group: 'Mercado e Notícias',
    label: 'Mercado ao Vivo',
    subtitle: 'Índices globais, gráficos candlestick e indicadores técnicos',
    icon: CandlestickChart,
  },
  {
    id: 'noticias',
    group: 'Mercado e Notícias',
    label: 'Notícias e Focus BCB',
    subtitle: 'Feed real de mercado, resumo diário IA, Focus BCB e calendário',
    icon: Newspaper,
  },
  {
    id: 'explorar',
    group: 'Mercado e Notícias',
    label: 'Explorar Ativos',
    subtitle: 'Buscador fundamentalista, FIIs, comparador e alertas de preço',
    icon: Compass,
  },
  // PLANEJAMENTO (2)
  {
    id: 'fire',
    group: 'Planejamento',
    label: 'Simulador FIRE',
    subtitle: 'Independência financeira, cenários comparativos e Bola de Neve',
    icon: Flame,
  },
  {
    id: 'ir',
    group: 'Planejamento',
    label: 'Imposto de Renda',
    subtitle: 'Apuração mensal (DARF), isenção de R$ 20 mil e compensações',
    icon: ReceiptText,
  },
];

const GROUPS: NavSpec['group'][] = ['Carteira', 'Mercado e Notícias', 'Planejamento'];

export function Shell({
  activeWorkspace,
  onNavigate,
  viewportMode,
  isRealMobile,
  onViewportChange,
  textScale,
  onTextScaleChange,
  theme,
  onToggleTheme,
  isMasked,
  onToggleMask,
  isEmptyMode,
  onToggleEmptyMode,
  onOpenCommandBar,
  onOpenComposer,
  onOpenControlSheet,
  onRefreshQuotes,
  quotesLoading,
  liveQuotesCount,
  triggeredAlertsCount,
  profile,
  cloudSyncStatus,
  children,
}: {
  activeWorkspace: WorkspaceId;
  onNavigate: (ws: WorkspaceId) => void;
  viewportMode: ViewportMode;
  isRealMobile: boolean;
  onViewportChange: (v: ViewportMode) => void;
  textScale: TextScaleMode;
  onTextScaleChange: (s: TextScaleMode) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  isMasked: boolean;
  onToggleMask: () => void;
  isEmptyMode: boolean;
  onToggleEmptyMode: () => void;
  onOpenCommandBar: () => void;
  onOpenComposer: () => void;
  onOpenControlSheet: () => void;
  onRefreshQuotes: () => void;
  quotesLoading: boolean;
  liveQuotesCount: number;
  triggeredAlertsCount: number;
  profile: LocalUserProfile;
  cloudSyncStatus: 'local' | 'syncing' | 'synced' | 'error';
  children: React.ReactNode;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  const activeSpec = APP_NAV.find((w) => w.id === activeWorkspace) || APP_NAV[0];
  const isMobile = viewportMode === 'mobile';
  const isTablet = viewportMode === 'tablet';
  const isMoreSectionActive =
    activeWorkspace === 'noticias' ||
    activeWorkspace === 'proventos' ||
    activeWorkspace === 'risco' ||
    activeWorkspace === 'fire' ||
    activeWorkspace === 'ir';

  // Reset scroll cleanly to top and release any stale scroll lock on every workspace switch
  useEffect(() => {
    setMobileMenuOpen(false);
    resetAllScrollLocks();
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeWorkspace, viewportMode]);

  // Escape closes mobile "Mais" sheet cleanly
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const frameClass =
    isMobile && isRealMobile
      ? 'w-full h-[100dvh] overflow-x-clip relative'
      : isMobile
        ? 'w-[390px] max-w-full mx-auto my-3 rounded-[28px] border border-[var(--cnt-border-strong)] shadow-2xl overflow-hidden h-[calc(100dvh-24px)] relative'
        : isTablet
          ? 'w-[800px] max-w-full mx-auto my-3 rounded-[22px] border border-[var(--cnt-border-strong)] shadow-2xl overflow-hidden h-[calc(100dvh-24px)] relative'
          : 'w-full h-[100dvh] overflow-x-clip';

  const showRailOnly = isTablet || sidebarCollapsed;

  return (
    <div
      className={`${
        !isRealMobile && (isMobile || isTablet) ? 'min-h-screen' : 'h-[100dvh] overflow-x-clip'
      } bg-[var(--cnt-bg)] text-[var(--cnt-text-primary)]`}
    >
      <div
        className={`${frameClass} bg-[var(--cnt-bg)] flex ${
          isMobile ? 'flex-col' : 'flex-row'
        } ${textScale === 200 ? 'cnt-scale-200' : ''}`}
      >
        {/* Desktop / Tablet Sidebar — 9 Clear Sections in 3 Groups */}
        {!isMobile && (
          <aside
            aria-label="Navegação principal"
            className={`${
              showRailOnly ? 'w-[76px]' : 'w-[252px]'
            } shrink-0 border-r border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] flex flex-col justify-between transition-all duration-200 h-full`}
          >
            <div className="flex flex-col min-h-0 flex-1">
              <div
                className={`h-[64px] px-4 flex items-center ${
                  showRailOnly ? 'justify-center' : 'justify-between'
                } border-b border-[var(--cnt-border-subtle)] shrink-0`}
              >
                <button
                  type="button"
                  onClick={() => onNavigate('visao-geral')}
                  className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                >
                  <BrandMark size={28} />
                  {!showRailOnly && (
                    <span className="font-semibold text-[15px] tracking-tight text-[var(--cnt-text-primary)] truncate">
                      Comprei no Topo
                    </span>
                  )}
                </button>
                {!isTablet && !showRailOnly && (
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(true)}
                    aria-label="Recolher menu lateral"
                    className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
              </div>

              {!isTablet && showRailOnly && (
                <div className="pt-2.5 flex justify-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(false)}
                    aria-label="Expandir menu lateral"
                    className="w-9 h-9 rounded-[9px] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <nav className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-2.5 py-4 space-y-5">
                {GROUPS.map((grp) => {
                  const items = APP_NAV.filter((n) => n.group === grp);
                  return (
                    <div key={grp} className="space-y-0.5">
                      {!showRailOnly && (
                        <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--cnt-text-secondary)]/85 tracking-wide">
                          {grp}
                        </div>
                      )}
                      {items.map((item) => {
                        const Icon = item.icon;
                        const active = item.id === activeWorkspace;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onNavigate(item.id)}
                            title={showRailOnly ? `${item.label} — ${item.group}` : undefined}
                            aria-current={active ? 'page' : undefined}
                            className={`w-full min-h-[40px] px-2.5 rounded-[10px] flex items-center ${
                              showRailOnly ? 'justify-center' : 'gap-2.5'
                            } text-[13px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--cnt-primary)]/14 text-[var(--cnt-text-primary)] font-semibold'
                                : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)]/70'
                            }`}
                          >
                            <Icon
                              className={`w-[17px] h-[17px] shrink-0 ${
                                active ? 'text-[var(--cnt-accent)]' : ''
                              }`}
                              strokeWidth={active ? 2 : 1.75}
                            />
                            {!showRailOnly && (
                              <span className="truncate">{item.label}</span>
                            )}
                            {!showRailOnly && item.id === 'explorar' && triggeredAlertsCount > 0 && (
                              <span
                                title={`${triggeredAlertsCount} alertas de preço disparados`}
                                className="ml-auto text-[11px] font-semibold tnum text-[var(--cnt-positive)]"
                              >
                                {triggeredAlertsCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </nav>
            </div>

            {/* Bottom Profile, Cloud Sync & Settings Trigger */}
            <div className="p-2.5 border-t border-[var(--cnt-border-subtle)] shrink-0">
              <button
                type="button"
                onClick={onOpenControlSheet}
                title="Conta, Nuvem Firebase e Ajustes"
                className={`w-full min-h-[48px] px-2.5 rounded-[10px] flex items-center ${
                  showRailOnly ? 'justify-center' : 'gap-2.5'
                } hover:bg-[var(--cnt-elevated)] transition-colors cursor-pointer text-left`}
              >
                <div className="w-8 h-8 rounded-full bg-[var(--cnt-primary)]/20 border border-[var(--cnt-primary)]/35 text-[var(--cnt-accent)] text-xs font-semibold flex items-center justify-center shrink-0 overflow-hidden">
                  {profile.photoUrl ? (
                    <img
                      src={profile.photoUrl}
                      alt={profile.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    profile.initials
                  )}
                </div>
                {!showRailOnly && (
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[var(--cnt-text-primary)] truncate">
                      {profile.name}
                    </div>
                    <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate flex items-center gap-1">
                      {cloudSyncStatus === 'synced' ? (
                        <>
                          <Cloud className="w-3 h-3 text-[var(--cnt-positive)] shrink-0" />
                          <span className="text-[var(--cnt-positive)]">Nuvem Firebase</span>
                        </>
                      ) : cloudSyncStatus === 'syncing' ? (
                        <span>Sincronizando...</span>
                      ) : (
                        <>
                          <CloudOff className="w-3 h-3 shrink-0" />
                          <span>Local · Entrar Google</span>
                        </>
                      )}
                    </div>
                  </div>
                )}
                {!showRailOnly && (
                  <Settings className="w-4 h-4 text-[var(--cnt-text-secondary)] shrink-0" />
                )}
              </button>
            </div>
          </aside>
        )}

        {/* Main Content Column — NO overflow-hidden (prevents scrollIntoView lock traps!) */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-x-clip">
          <header
            className={`${
              isMobile ? 'h-[56px] px-3.5 bg-[var(--cnt-surface)]' : 'h-[64px] px-6 xl:px-8 bg-[var(--cnt-surface)]'
            } border-b border-[var(--cnt-border-subtle)] flex items-center justify-between gap-2.5 shrink-0 z-20`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {isMobile && <BrandMark size={24} />}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1
                    className={`${
                      isMobile ? 'text-[15px]' : 'text-[16px]'
                    } font-semibold tracking-tight text-[var(--cnt-text-primary)] truncate`}
                  >
                    {activeSpec.label}
                  </h1>
                  {!isMobile && (
                    <span className="text-xs text-[var(--cnt-text-secondary)] hidden lg:inline truncate">
                      · {activeSpec.group}
                    </span>
                  )}
                </div>
                {!isMobile && (
                  <p className="text-xs text-[var(--cnt-text-secondary)] truncate">
                    {activeSpec.subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenCommandBar}
                aria-label="Buscar ativo ou seção"
                className="min-h-[40px] min-w-[40px] px-2.5 sm:px-3 rounded-[10px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] bg-[var(--cnt-card)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] flex items-center justify-center gap-2 text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Search className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                {!isMobile && <span className="hidden md:inline">Buscar ativo ou seção...</span>}
                {!isMobile && (
                  <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--cnt-elevated)] text-[var(--cnt-text-secondary)]">
                    ⌘K
                  </kbd>
                )}
              </button>

              {!isMobile && (
                <button
                  type="button"
                  onClick={onRefreshQuotes}
                  disabled={quotesLoading}
                  title={
                    liveQuotesCount > 0
                      ? `${liveQuotesCount} cotações sincronizadas. Clique para atualizar.`
                      : 'Atualizar cotações de mercado'
                  }
                  className="min-h-[40px] px-2.5 rounded-[10px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] bg-[var(--cnt-card)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] flex items-center gap-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${quotesLoading ? 'animate-spin text-[var(--cnt-accent)]' : ''}`}
                  />
                  <span className="hidden xl:inline tnum">
                    {quotesLoading
                      ? 'Atualizando...'
                      : liveQuotesCount > 0
                        ? `Cotações (${liveQuotesCount})`
                        : 'Cotações'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleMask}
                aria-pressed={isMasked}
                aria-label={isMasked ? 'Mostrar valores monetários' : 'Ocultar valores monetários'}
                title={isMasked ? 'Mostrar valores' : 'Ocultar valores pessoais'}
                className={`min-h-[40px] min-w-[40px] px-2.5 rounded-[10px] border flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isMasked
                    ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/15 text-[var(--cnt-accent)]'
                    : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:border-[var(--cnt-border-strong)]'
                }`}
              >
                {isMasked ? (
                  <EyeOff className="w-4 h-4" strokeWidth={1.85} />
                ) : (
                  <Eye className="w-4 h-4" strokeWidth={1.85} />
                )}
              </button>

              <button
                type="button"
                onClick={onOpenComposer}
                aria-label="Novo lançamento"
                className="min-h-[40px] min-w-[40px] px-2.5 sm:px-3.5 rounded-[10px] bg-[var(--cnt-primary)] hover:opacity-95 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" strokeWidth={2.2} />
                {!isMobile && <span>Lançar</span>}
              </button>
            </div>
          </header>

          {/* SINGLE UNAMBIGUOUS SCROLL CONTAINER — Full-Width on >1440px screens */}
          <main
            ref={mainScrollRef}
            data-cnt-main-scroll="true"
            className={`flex-1 min-h-0 overflow-y-auto overscroll-y-contain ${
              isMobile ? 'px-3 py-3.5 pb-6' : 'px-6 xl:px-8 2xl:px-10 py-6'
            }`}
          >
            <div className="w-full">{children}</div>
          </main>

          {/* Native 5-Tab Bottom Navigation Bar + Grouped "Mais" Bottom Sheet */}
          {isMobile && (
            <>
              <nav
                aria-label="Navegação principal"
                className="min-h-[64px] pb-safe px-1 border-t border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] grid grid-cols-5 shrink-0 z-20"
              >
                {(
                  [
                    { id: 'visao-geral' as const, label: 'Início', icon: LayoutDashboard },
                    { id: 'ativos' as const, label: 'Ativos', icon: Layers },
                    { id: 'mercado' as const, label: 'Mercado', icon: CandlestickChart },
                    { id: 'explorar' as const, label: 'Explorar', icon: Compass },
                  ]
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeWorkspace === tab.id && !mobileMenuOpen;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onNavigate(tab.id);
                      }}
                      aria-current={active ? 'page' : undefined}
                      className={`min-h-[56px] flex flex-col items-center justify-center gap-1 rounded-[10px] cursor-pointer relative transition-colors ${
                        active
                          ? 'text-[var(--cnt-accent)] font-semibold'
                          : 'text-[var(--cnt-text-secondary)]'
                      }`}
                    >
                      <span className="relative">
                        <Icon className="w-[20px] h-[20px]" strokeWidth={active ? 2.2 : 1.75} />
                        {tab.id === 'explorar' && triggeredAlertsCount > 0 && (
                          <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[var(--cnt-positive)]" />
                        )}
                      </span>
                      <span className="text-[11px] leading-none">{tab.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  aria-expanded={mobileMenuOpen}
                  className={`min-h-[56px] flex flex-col items-center justify-center gap-1 rounded-[10px] cursor-pointer transition-colors ${
                    mobileMenuOpen || isMoreSectionActive
                      ? 'text-[var(--cnt-accent)] font-semibold'
                      : 'text-[var(--cnt-text-secondary)]'
                  }`}
                >
                  <Menu
                    className="w-[20px] h-[20px]"
                    strokeWidth={mobileMenuOpen || isMoreSectionActive ? 2.2 : 1.75}
                  />
                  <span className="text-[11px] leading-none">Mais</span>
                </button>
              </nav>

              {mobileMenuOpen && (
                <div
                  className="absolute inset-0 z-40 bg-black/60 backdrop-blur-[2px] flex items-end"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Mais seções e ajustes"
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-h-[85%] overflow-y-auto overscroll-contain rounded-t-[24px] bg-[var(--cnt-card)] border-t border-[var(--cnt-border-strong)] px-4 pt-2.5 pb-5 pb-safe space-y-4 shadow-2xl"
                  >
                    <div className="w-10 h-1 rounded-full bg-[var(--cnt-border-strong)] mx-auto" />

                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                          Mais seções
                        </h2>
                        <p className="text-[11px] text-[var(--cnt-text-secondary)]">
                          Notícias, renda, risco, FIRE, imposto de renda e conta
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMobileMenuOpen(false)}
                        aria-label="Fechar menu"
                        className="w-9 h-9 rounded-[10px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] flex items-center justify-center text-[var(--cnt-text-secondary)] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      {APP_NAV.filter(
                        (n) =>
                          n.id === 'noticias' ||
                          n.id === 'proventos' ||
                          n.id === 'risco' ||
                          n.id === 'fire' ||
                          n.id === 'ir',
                      ).map((item) => {
                        const Icon = item.icon;
                        const active = item.id === activeWorkspace;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              onNavigate(item.id);
                              setMobileMenuOpen(false);
                            }}
                            className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-[14px] border text-left flex items-center gap-3 cursor-pointer ${
                              active
                                ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-text-primary)]'
                                : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-primary)]'
                            }`}
                          >
                            <div
                              className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${
                                active
                                  ? 'bg-[var(--cnt-primary)]/20 text-[var(--cnt-accent)]'
                                  : 'bg-[var(--cnt-elevated)] text-[var(--cnt-text-secondary)]'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold truncate">{item.label}</div>
                              <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                                {item.subtitle}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-2 border-t border-[var(--cnt-border-subtle)] space-y-2">
                      <div className="text-[11px] font-medium text-[var(--cnt-text-secondary)] px-1">
                        Ações rápidas e conta
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            onOpenComposer();
                          }}
                          className="min-h-[44px] px-3 rounded-[12px] bg-[var(--cnt-primary)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          Lançar operação
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onRefreshQuotes();
                            setMobileMenuOpen(false);
                          }}
                          disabled={quotesLoading}
                          className="min-h-[44px] px-3 rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-xs font-medium text-[var(--cnt-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${quotesLoading ? 'animate-spin' : ''}`} />
                          Atualizar preços
                        </button>
                        <button
                          type="button"
                          onClick={onToggleTheme}
                          className="min-h-[44px] px-3 rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-xs font-medium text-[var(--cnt-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                          Tema {theme === 'dark' ? 'claro' : 'escuro'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            onOpenControlSheet();
                          }}
                          className="min-h-[44px] px-3 rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-xs font-medium text-[var(--cnt-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {cloudSyncStatus === 'synced' ? (
                            <Cloud className="w-3.5 h-3.5 text-[var(--cnt-positive)]" />
                          ) : (
                            <Settings className="w-3.5 h-3.5" />
                          )}
                          Conta e Nuvem
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Discreet Collapsible Viewport & QA Simulator — Desktop Only */}
      {!isRealMobile && (
        <div className="fixed bottom-4 right-4 z-40">
          {qaOpen ? (
            <div className="w-[272px] rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-strong)] shadow-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                  Simulador de tela
                </span>
                <button
                  type="button"
                  onClick={() => setQaOpen(false)}
                  aria-label="Fechar simulador"
                  className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'desktop', label: 'Full', icon: Monitor },
                    { id: 'tablet', label: '800', icon: Tablet },
                    { id: 'mobile', label: '390', icon: Smartphone },
                  ] as const
                ).map((v) => {
                  const Icon = v.icon;
                  const active = viewportMode === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onViewportChange(v.id)}
                      className={`min-h-[36px] rounded-[8px] border text-xs font-medium flex items-center justify-center gap-1 cursor-pointer ${
                        active
                          ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/15 text-[var(--cnt-text-primary)]'
                          : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="tnum">{v.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onTextScaleChange(textScale === 100 ? 200 : 100)}
                  className={`min-h-[36px] rounded-[8px] border text-xs font-medium cursor-pointer ${
                    textScale === 200
                      ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/15 text-[var(--cnt-text-primary)]'
                      : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]'
                  }`}
                >
                  Texto {textScale}%
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="min-h-[36px] rounded-[8px] border border-[var(--cnt-border-subtle)] text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {theme === 'dark' ? 'Claro' : 'Escuro'}
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleEmptyMode}
                className={`w-full min-h-[36px] rounded-[8px] border text-xs font-medium cursor-pointer ${
                  isEmptyMode
                    ? 'border-[var(--cnt-warning)] bg-[var(--cnt-warning)]/15 text-[var(--cnt-warning)]'
                    : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                }`}
              >
                {isEmptyMode ? 'Sair do estado vazio' : 'Simular carteira vazia'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setQaOpen(true)}
              aria-label="Abrir simulador de tela e acessibilidade"
              className="w-10 h-10 rounded-full bg-[var(--cnt-card)]/90 backdrop-blur border border-[var(--cnt-border-strong)] shadow-lg flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
