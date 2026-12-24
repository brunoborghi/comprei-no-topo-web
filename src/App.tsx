import type {FireGoal} from './services/fireProjection';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Layers, Plus, RotateCcw, Sparkles } from 'lucide-react';
import {
  EVENTS_DATA,
  INITIAL_CLASS_TARGETS,
  INITIAL_CUSTOM_PRODUCTS,
  INITIAL_TRANSACTIONS,
  SYNTHETIC_ASSETS,
  formatBrl,
} from './data/syntheticData';
import {
  INITIAL_CERRADO_NOTES,
  INITIAL_PRICE_ALERTS,
  MARKET_UNIVERSE,
  MARKET_UNIVERSE_MAP,
  evaluatePriceAlert,
  getEffectivePrice,
} from './data/marketUniverse';
import {
  accrueContributionBrl,
  buildCurveSparkline,
  computeEffectiveAnnualRatePct,
  formatYieldCurveLabel,
} from './utils/yieldCurve';
import {
  auth,
  onAuthStateChanged,
  signInWithGooglePopup,
  signOutFirebase,
} from './firebase';
import {
  deleteCloudCorporateEventOverride,
  deleteCloudCustomProduct,
  deleteCloudPriceAlert,
  loadCloudPortfolio,
  migrateLocalPortfolioToCloud,
  saveCloudUserPreferences,saveNotes,
  upsertCloudAsset,
  upsertCloudCorporateEventOverride,
  upsertCloudCustomProduct,
  upsertCloudPriceAlert,
  upsertCloudTransaction,
} from './services/portfolioSync';
import {
  consolidateCorporateEvents,
  deriveBrandIdentity,
  dynamicProfileToMarketSecurity,
} from './utils/corporateEventsEngine';
import {
  exportPortfolioCsv,
  exportPortfolioJson,
  exportPortfolioXlsx,
} from './utils/portfolioImportExport';
import type {
  Asset,
  AssetClass,
  CorporateEvent,
  CorporateEventOverride,
  CustomProduct,
  DensityMode,
  DynamicAssetProfile,
  ExplorarSubTab,
  LiveQuoteEntry,
  LocalUserProfile,
  PriceAlert,
  SmartImportCommitPayload,
  TextScaleMode,
  ThemeMode,
  Transaction,
  TransactionGroup,
  TransactionType,
  ViewportMode,
  WorkspaceId,
  YieldCurveConfig,
} from './types';
import { PrivacyProvider } from './components/DesignSystem';
import { Shell } from './components/Shell';
import { AuthGateScreen, type AuthGateState } from './components/AuthGateScreen';
import { CustomProductsModal } from './components/CustomProductsModal';
import { ImportExportModal } from './components/ImportExportModal';
import {
  apiFetch,
  clearProtectedLogoCache,
  onApiForbidden,
  verifyBackendAccess,
} from './services/apiClient';
import {
  CntCommandBar,
  CntQuickComposer,
  ControlSheet,
  type CloudUserInfo,
} from './components/FluidOverlays';
import { PulsoView } from './views/PulsoView';
import { AtivosView } from './views/AtivosView';
import { FluxoRendaView } from './views/FluxoRendaView';
import { RiskCerradoView } from './views/RiskCerradoView';
import { LiveMarketView } from './views/LiveMarketView';
import { NoticiasFocusView } from './views/NoticiasFocusView';
import { ExplorarView } from './views/ExplorarView';
import { FireSimulatorView } from './views/FireSimulatorView';
import { TaxIrView } from './views/TaxIrView';

const STORAGE_KEYS = {
  assets: 'cnt_v2_assets',
  transactions: 'cnt_v2_transactions',
  customProducts: 'cnt_v2_custom_products',
  targets: 'cnt_v2_targets',
  watchlist: 'cnt_v2_watchlist',
  theme: 'cnt_v2_theme',
  density: 'cnt_v2_density',
  startMasked: 'cnt_v2_start_masked',
  profile: 'cnt_v2_profile',
  cerradoNotes: 'cnt_v2_cerrado_notes',
  priceAlerts: 'cnt_v2_price_alerts',
  compareTickers: 'cnt_v2_compare_tickers',
  corporateEventOverrides: 'cnt_v2_event_overrides',
  corporateEventsCache: 'cnt_v2_corp_events_cache',
};

const DEFAULT_COMPARE = ['ITUB4', 'BBAS3', 'WEGE3', 'TAEE11'];

const DEFAULT_PROFILE: LocalUserProfile = {
  name: 'Rafael Mendes',
  email: 'carteira.local@compreinotopo.app',
  initials: 'RM',
  signedIn: true,
  syncMode: 'local',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function recalculateWeights(list: Asset[]): Asset[] {
  const total = list.reduce((s, a) => s + a.balanceBrl, 0);
  if (total <= 0) return list;
  return list.map((a) => ({
    ...a,
    weightPct: Number(((a.balanceBrl / total) * 100).toFixed(2)),
  }));
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'IN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatReadableError(err: unknown): string {
  if (!(err instanceof Error)) return 'Erro inesperado na sincronização.';
  const msg = err.message || '';
  if (msg.includes('popup-closed-by-user')) return 'Login cancelado antes de concluir.';
  if (msg.includes('popup-blocked')) {
    return 'O navegador bloqueou a janela do Google. Permita pop-ups para fazer login.';
  }
  if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
    return 'Permissão negada no Firestore. Verifique se sua conta está autenticada.';
  }
  return msg.slice(0, 180);
}

/* ============================================================================
 * Graceful Error Boundary (catches runtime or Firestore permission errors)
 * ============================================================================ */
class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Erro inesperado na interface.' };
  }

  componentDidCatch(error: Error) {
    console.error('AppErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--cnt-bg)] text-[var(--cnt-text-primary)] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[20px] bg-[var(--cnt-card)] border border-[var(--cnt-border-strong)] p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-[14px] bg-[var(--cnt-warning)]/14 text-[var(--cnt-warning)] mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-semibold">Algo saiu fora do esperado</h1>
            <p className="text-xs text-[var(--cnt-text-secondary)] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[42px] px-4 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
            >
              Recarregar Comprei no Topo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function CompreiNoTopoApp() {
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('visao-geral');
  const [explorarTab, setExplorarTab] = useState<ExplorarSubTab>('buscador');
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [liveChartSymbol, setLiveChartSymbol] = useState<string | null>(null);
  const [alertDefaultTicker, setAlertDefaultTicker] = useState<string | null>(null);
  const [viewportMode, setViewportMode] = useState<ViewportMode>('desktop');
  const [isRealMobile, setIsRealMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [textScale, setTextScale] = useState<TextScaleMode>(100);
  const [isEmptyMode, setIsEmptyMode] = useState(false);
  const [authGateState, setAuthGateState] = useState<AuthGateState>('checking');
  const [forbiddenEmail, setForbiddenEmail] = useState<string | null>(null);
  const [authGateError, setAuthGateError] = useState<string | null>(null);

  useEffect(() => {
    const onResize = () => {
      setIsRealMobile(window.innerWidth < 768);
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const effectiveViewportMode: ViewportMode = isRealMobile ? 'mobile' : viewportMode;

  // Live Market Quotes, Dynamic Profiles & Corporate Events State
  const [liveQuotes, setLiveQuotes] = useState<Record<string, LiveQuoteEntry>>({});
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [dynamicProfiles, setDynamicProfiles] = useState<Record<string, DynamicAssetProfile>>({});
  const [loadingProfileTicker, setLoadingProfileTicker] = useState<string | null>(null);
  const [corporateEventsByTicker, setCorporateEventsByTicker] = useState<
    Record<string, CorporateEvent[]>
  >(() => {
    const cached = readStorage<{
      updatedAt: number;
      events: Record<string, CorporateEvent[]>;
    } | null>(STORAGE_KEYS.corporateEventsCache, null);
    if (cached && Date.now() - cached.updatedAt < 6 * 60 * 60 * 1000 && cached.events) {
      return cached.events;
    }
    return {};
  });
  const [eventsLoading, setEventsLoading] = useState(false);

  // Firebase Auth + Firestore Sync State
  const [cloudUser, setCloudUser] = useState<CloudUserInfo | null>(null);
  const [preferenceStatus, setPreferenceStatus] = useState('Sem gravação nesta sessão');
  const preferenceWrite = useRef(0);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>(
    'local',
  );
  const [cloudError, setCloudError] = useState<string | null>(null);
  const isHydratingCloudRef = useRef(false);

  // Persisted Local State
  const [theme, setTheme] = useState<ThemeMode>(() =>
    readStorage<ThemeMode>(STORAGE_KEYS.theme, 'dark'),
  );
  const [density, setDensity] = useState<DensityMode>(() =>
    readStorage<DensityMode>(STORAGE_KEYS.density, 'confortavel'),
  );
  const [startMasked, setStartMasked] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.startMasked, false),
  );
  const [isMasked, setIsMasked] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.startMasked, false),
  );
  const [profile, setProfile] = useState<LocalUserProfile>(() =>
    readStorage<LocalUserProfile>(STORAGE_KEYS.profile, DEFAULT_PROFILE),
  );
  const [assets, setAssets] = useState<Asset[]>(() =>
    readStorage<Asset[]>(STORAGE_KEYS.assets, SYNTHETIC_ASSETS),
  );
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    readStorage<Transaction[]>(STORAGE_KEYS.transactions, INITIAL_TRANSACTIONS),
  );
  const [customProducts, setCustomProducts] = useState<CustomProduct[]>(() =>
    readStorage<CustomProduct[]>(STORAGE_KEYS.customProducts, INITIAL_CUSTOM_PRODUCTS),
  );
  const [fireGoal,setFireGoal]=useState<FireGoal>();
  const [classTargets,setClassTargets]=useState<Record<AssetClass,number>>(INITIAL_CLASS_TARGETS);
  const [targetRevision,setTargetRevision]=useState(0);
  const [watchlistIds, setWatchlistIds] = useState<string[]>(() =>
    readStorage<string[]>(
      STORAGE_KEYS.watchlist,
      EVENTS_DATA.filter((e) => e.watchlisted).map((e) => e.id),
    ),
  );
  const [cerradoNotes,setCerradoNotes]=useState<Record<string,number>>({});
  const [priceAlerts, setPriceAlerts] = useState<PriceAlert[]>(() =>
    readStorage<PriceAlert[]>(STORAGE_KEYS.priceAlerts, INITIAL_PRICE_ALERTS),
  );
  const [compareTickers, setCompareTickers] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.compareTickers, DEFAULT_COMPARE),
  );
  const [corporateEventOverrides, setCorporateEventOverrides] = useState<
    CorporateEventOverride[]
  >(() => readStorage<CorporateEventOverride[]>(STORAGE_KEYS.corporateEventOverrides, []));

  // Keep latest state ref for first-login cloud migration without re-subscribing auth listener
  const latestStateRef = useRef({
    profile,
    theme,
    density,
    startMasked,
    classTargets,
    cerradoNotes,
    watchlistIds,
    compareTickers,
    assets,
    transactions,
    customProducts,
    priceAlerts,
    corporateEventOverrides,
  });
  latestStateRef.current = {
    profile,
    theme,
    density,
    startMasked,
    classTargets,
    cerradoNotes,
    watchlistIds,
    compareTickers,
    assets,
    transactions,
    customProducts,
    priceAlerts,
    corporateEventOverrides,
  };

  // Overlays
  const [commandBarOpen, setCommandBarOpen] = useState(false);
  const [controlSheetOpen, setControlSheetOpen] = useState(false);
  const [customProductsModalOpen, setCustomProductsModalOpen] = useState(false);
  const [importExportModal, setImportExportModal] = useState<{
    open: boolean;
    tab: 'import' | 'export';
  }>({ open: false, tab: 'import' });
  const [composerState, setComposerState] = useState<{
    open: boolean;
    ticker?: string | null;
    type?: TransactionType;
    customProductId?: string | null;
  }>({ open: false });

  const openImportExport = useCallback((tab: 'import' | 'export' = 'import') => {
    setImportExportModal({ open: true, tab });
  }, []);

  // Undo Toast state
  const [toast, setToast] = useState<{
    message: string;
    canUndo?: boolean;
  } | null>(null);
  const undoSnapshotRef = useRef<{
    assets: Asset[];
    transactions: Transaction[];
    customProducts?: CustomProduct[];
    priceAlerts?: PriceAlert[];
    classTargets?: Record<AssetClass, number>;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, canUndo = false) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ message, canUndo });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      undoSnapshotRef.current = null;
    }, 4500);
  }, []);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  // Persist changes cleanly to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.assets, JSON.stringify(assets));
    } catch {
      // ignore
    }
  }, [assets]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(transactions));
    } catch {
      // ignore
    }
  }, [transactions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.customProducts, JSON.stringify(customProducts));
    } catch {
      // ignore
    }
  }, [customProducts]);


  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.watchlist, JSON.stringify(watchlistIds));
    } catch {
      // ignore
    }
  }, [watchlistIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.density, JSON.stringify(density));
    } catch {
      // ignore
    }
  }, [density]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.startMasked, JSON.stringify(startMasked));
    } catch {
      // ignore
    }
  }, [startMasked]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);


  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.priceAlerts, JSON.stringify(priceAlerts));
    } catch {
      // ignore
    }
  }, [priceAlerts]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.compareTickers, JSON.stringify(compareTickers));
    } catch {
      // ignore
    }
  }, [compareTickers]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.corporateEventOverrides,
        JSON.stringify(corporateEventOverrides),
      );
    } catch {
      // ignore
    }
  }, [corporateEventOverrides]);

  // Listen for runtime 403 allowlist rejections from any apiFetch call
  useEffect(() => {
    return onApiForbidden((email, message) => {
      setForbiddenEmail(email);
      setAuthGateError(message);
      setAuthGateState('forbidden');
    });
  }, []);

  const previousAccount = useRef(profile.uid);
  // Firebase Auth listener + Server Allowlist Gate + Cloud Portfolio Hydration
  useEffect(() => {
    let active = true;
    let generation = 0;
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      ++preferenceWrite.current;
      setPreferenceStatus('Sem gravação nesta sessão');
      const id = ++generation; setFireGoal(undefined);setTargetRevision(0);setClassTargets(INITIAL_CLASS_TARGETS);setCerradoNotes({});
      const valid = () => active && id === generation && auth.currentUser === fbUser;
      if (!fbUser) {
        clearProtectedLogoCache();
        setCloudUser(null);
        setCloudSyncStatus('local');
        setCloudError(null);
        setForbiddenEmail(null);
        setAuthGateError(null);
        setAuthGateState('unauthenticated');
        setProfile((prev) => ({ ...prev, uid: null, signedIn: false, syncMode: 'local' }));
        return;
      }

      setAuthGateState('checking');
      setAuthGateError(null);
      setForbiddenEmail(null);

      void (async () => {
        const access = await verifyBackendAccess();
        if (!valid()) return;

        if (access.status === 'forbidden') {
          clearProtectedLogoCache();
          setCloudUser(null);
          setForbiddenEmail(access.email || fbUser.email);
          setAuthGateError(access.message);
          setAuthGateState('forbidden');
          return;
        }

        if (access.status !== 'authorized') {
          setCloudUser(null);
          setAuthGateError(access.message);
          setAuthGateState('unauthenticated');
          return;
        }

        const nextCloudUser: CloudUserInfo = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
          photoURL: fbUser.photoURL,
        };
        setCloudUser(nextCloudUser);
        setCloudSyncStatus('syncing');
        setCloudError(null);


        try {
          const snapshot = await loadCloudPortfolio(fbUser.uid);
          if (!valid()) return;
          if (!snapshot && previousAccount.current && previousAccount.current !== fbUser.uid) {
            // A missing profile on the next account is never permission to migrate the previous one.
            setAssets([]);
            setTransactions([]);
            setCustomProducts([]);
            setPriceAlerts([]);
            setCorporateEventOverrides([]);
            setClassTargets(INITIAL_CLASS_TARGETS);
            setCerradoNotes({});
            setWatchlistIds([]);
            setCompareTickers([]);
            setProfile({ ...DEFAULT_PROFILE, uid: fbUser.uid, email: fbUser.email || '', signedIn: true, syncMode: 'cloud' });
            setCloudSyncStatus('synced');
          } else if (snapshot) {
            isHydratingCloudRef.current = true;
            setAssets(recalculateWeights(snapshot.assets));
            setTransactions(snapshot.transactions);
            setCustomProducts(snapshot.customProducts);
            setPriceAlerts(snapshot.priceAlerts);
            setCorporateEventOverrides(snapshot.corporateEventOverrides ?? []);
            setFireGoal(snapshot.profile.fireTarget);setTargetRevision(snapshot.profile.targetRevision??0);setClassTargets({ ...INITIAL_CLASS_TARGETS, ...snapshot.profile.classTargets });
            setCerradoNotes(snapshot.profile.cerradoNotes ?? {});
            setWatchlistIds(snapshot.profile.watchlistIds ?? []);
            setCompareTickers(snapshot.profile.compareTickers ?? []);
            setTheme(snapshot.profile.theme);
            setDensity(snapshot.profile.density);
            setStartMasked(snapshot.profile.startMasked);
            setProfile({
              name: fbUser.displayName || snapshot.profile.displayName || 'Investidor',
              email: fbUser.email || snapshot.profile.email || '',
              initials: getInitials(fbUser.displayName || snapshot.profile.displayName || 'IN'),
              signedIn: true,
              uid: fbUser.uid,
              photoUrl: fbUser.photoURL,
              syncMode: 'cloud',
            });
            window.setTimeout(() => {
              isHydratingCloudRef.current = false;
            }, 300);
            setCloudSyncStatus('synced');
          } else {
            // First login on this Google account — migrate local portfolio atomically to Firestore
            const cur = latestStateRef.current;
            const displayName = fbUser.displayName || cur.profile.name || 'Investidor';
            const email = fbUser.email || cur.profile.email || 'usuario@compreinotopo.app';
            const initials = getInitials(displayName);
            await migrateLocalPortfolioToCloud(fbUser.uid, {
              profile: {
                displayName,
                email,
                initials,
                theme: cur.theme,
                density: cur.density,
                startMasked: cur.startMasked,
                classTargets: cur.classTargets,
                cerradoNotes: cur.cerradoNotes,
                watchlistIds: cur.watchlistIds,
                compareTickers: cur.compareTickers,
              },
              assets: cur.assets,
              transactions: cur.transactions,
              customProducts: cur.customProducts,
              priceAlerts: cur.priceAlerts,
              corporateEventOverrides: cur.corporateEventOverrides,
            });
            if (!valid()) return;
            setProfile({
              name: displayName,
              email,
              initials,
              signedIn: true,
              uid: fbUser.uid,
              photoUrl: fbUser.photoURL,
              syncMode: 'cloud',
            });
            setCloudSyncStatus('synced');
            showToast('Carteira migrada e sincronizada no Firebase Firestore.');
          }
          if (valid()) {
            previousAccount.current = fbUser.uid;
            setAuthGateState('authorized');
          }
        } catch (err) {
          if (!valid()) return;
          // Keep local state intact and private when identity hydration fails.
          setCloudUser(null);
          setAuthGateError('Não foi possível confirmar a carteira. Tente entrar novamente.');
          setAuthGateState('unauthenticated');
          setCloudSyncStatus('error');
          setCloudError(formatReadableError(err));
        }
      })();
    });

    return () => {
      active = false;
      unsub();
    };
  }, [showToast]);

  // Background preference sync when user updates profile/theme/density while signed in
  const syncPreferencesToCloud = useCallback(
    (overrides?: Partial<{
      theme: ThemeMode;
      density: DensityMode;
      startMasked: boolean;
      compareTickers: string[];
      profile: LocalUserProfile;
    }>) => {
      if (!cloudUser || isHydratingCloudRef.current) return;
      const cur = latestStateRef.current;
      const prof = overrides?.profile || cur.profile;
      if(auth.currentUser?.uid !== cloudUser.uid) return;
      const write = ++preferenceWrite.current;
      setPreferenceStatus('Salvando…');
      void saveCloudUserPreferences(cloudUser.uid, {
        ...(overrides?.profile?{displayName:prof.name,email:cloudUser.email||prof.email,initials:prof.initials}:{}),
        theme:overrides?.theme,density:overrides?.density,startMasked:overrides?.startMasked,compareTickers:overrides?.compareTickers,
      })
        .then(() => {
          if(write === preferenceWrite.current) setPreferenceStatus('Salvas às ' + new Date().toLocaleTimeString('pt-BR'));
        })
        .catch((err) => {
          if(write === preferenceWrite.current) setPreferenceStatus('Falha ao salvar · ' + formatReadableError(err));
        });
    },
    [cloudUser],
  );

  const handleSignInGoogle = useCallback(async () => {
    setCloudError(null);
    setAuthGateError(null);
    setCloudSyncStatus('syncing');
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const msg = formatReadableError(err);
      setCloudSyncStatus(cloudUser ? 'synced' : 'local');
      setCloudError(msg);
      setAuthGateError(msg);
      showToast(msg);
    }
  }, [cloudUser, showToast]);

  const handleSignOutGoogle = useCallback(async () => {
    try {
      clearProtectedLogoCache();
      await signOutFirebase();
      setCloudUser(null);
      setCloudSyncStatus('local');
      setCloudError(null);
      setForbiddenEmail(null);
      setAuthGateError(null);
      setAuthGateState('unauthenticated');
      setControlSheetOpen(false);
      showToast('Sessão encerrada com segurança.');
    } catch (err) {
      setCloudError(formatReadableError(err));
    }
  }, [showToast]);

  const handleSyncNow = useCallback(async () => {
    if (!cloudUser) return;
    setCloudSyncStatus('syncing');
    setCloudError(null);
    try {
      const cur = latestStateRef.current;
      await migrateLocalPortfolioToCloud(cloudUser.uid, {
        profile: {
          displayName: cur.profile.name,
          email: cloudUser.email || cur.profile.email,
          initials: cur.profile.initials,
          theme: cur.theme,
          density: cur.density,
          startMasked: cur.startMasked,
          classTargets: cur.classTargets,
          cerradoNotes: cur.cerradoNotes,
          watchlistIds: cur.watchlistIds,
          compareTickers: cur.compareTickers,
        },
        assets: cur.assets,
        transactions: cur.transactions,
        customProducts: cur.customProducts,
        priceAlerts: cur.priceAlerts,
        corporateEventOverrides: cur.corporateEventOverrides,
      });
      setCloudSyncStatus('synced');
      showToast('Carteira sincronizada com o Firebase Firestore.');
    } catch (err) {
      const msg = formatReadableError(err);
      setCloudSyncStatus('error');
      setCloudError(msg);
      showToast(msg);
    }
  }, [cloudUser, showToast]);

  const [failedProfileTickers, setFailedProfileTickers] = useState<Record<string, boolean>>({});

  // On-demand Raio-X profile loader for ANY B3, US or Crypto ticker
  const ensureDynamicProfile = useCallback(
    async (rawTicker: string, force = false): Promise<DynamicAssetProfile | null> => {
      const ticker = rawTicker.trim().toUpperCase().replace(/\.SA$/i, '');
      if (!ticker) return null;
      if (!force && dynamicProfiles[ticker]) return dynamicProfiles[ticker];

      setFailedProfileTickers((prev) => {
        if (!prev[ticker]) return prev;
        const next = { ...prev };
        delete next[ticker];
        return next;
      });
      setLoadingProfileTicker(ticker);
      try {
        const res = await apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + `/api/market/profile/${encodeURIComponent(ticker)}`);
        if (!res.ok) {
          setFailedProfileTickers((prev) => ({ ...prev, [ticker]: true }));
          return null;
        }
        const prof = (await res.json()) as DynamicAssetProfile;
        if (!prof || !prof.ticker) {
          setFailedProfileTickers((prev) => ({ ...prev, [ticker]: true }));
          return null;
        }
        const canonical = prof.ticker.trim().toUpperCase().replace(/\.SA$/i, '');
        setDynamicProfiles((prev) => ({ ...prev, [ticker]: prof, [canonical]: prof }));
        if (prof.price > 0) {
          setLiveQuotes((prev) => ({
            ...prev,
            [canonical]: {
              ticker: canonical,
              price: prof.price,
              changePct: prof.changePct,
              currency: prof.currency,
              source: prof.source === 'brapi' ? 'brapi' : 'yahoo',
              updatedAt: prof.fetchedAt || new Date().toISOString(),
            },
          }));
        }
        if (Array.isArray(prof.events) && prof.events.length > 0) {
          setCorporateEventsByTicker((prev) => ({
            ...prev,
            [canonical]: prof.events,
          }));
        }
        return prof;
      } catch {
        setFailedProfileTickers((prev) => ({ ...prev, [ticker]: true }));
        return null;
      } finally {
        setLoadingProfileTicker((cur) => (cur === ticker ? null : cur));
      }
    },
    [dynamicProfiles],
  );

  // Automatic corporate events (dividends + splits/bonuses) fetcher for portfolio tickers
  const refreshCorporateEvents = useCallback(
    async (customTickers?: string[], silent = false): Promise<Record<string, CorporateEvent[]>> => {
      const ownedExchangeTickers = latestStateRef.current.assets
        .filter(
          (a) =>
            !a.customProductId &&
            a.assetClass !== 'Previdência / Outros' &&
            a.assetClass !== 'Tesouro' &&
            a.assetClass !== 'Renda Fixa' &&
            a.assetClass !== 'Cripto',
        )
        .map((a) => a.ticker.toUpperCase());

      const targetTickers = Array.from(
        new Set(
          (customTickers && customTickers.length > 0 ? customTickers : ownedExchangeTickers)
            .map((t) => t.trim().toUpperCase())
            .filter(Boolean),
        ),
      );

      if (targetTickers.length === 0) return {};

      setEventsLoading(true);
      try {
        const merged: Record<string, CorporateEvent[]> = {};
        for (let i = 0; i < targetTickers.length; i += 20) {
          const chunk = targetTickers.slice(i, i + 20);
          const res = await apiFetch(
            `/api/market/events?tickers=${encodeURIComponent(chunk.join(','))}&range=5y`,
          );
          if (!res.ok) continue;
          const json = (await res.json()) as {
            eventsByTicker?: Record<string, CorporateEvent[]>;
          };
          if (json.eventsByTicker) {
            Object.assign(merged, json.eventsByTicker);
          }
        }

        if (Object.keys(merged).length > 0) {
          setCorporateEventsByTicker((prev) => {
            const next = { ...prev, ...merged };
            try {
              window.localStorage.setItem(
                STORAGE_KEYS.corporateEventsCache,
                JSON.stringify({ updatedAt: Date.now(), events: next }),
              );
            } catch {
              // ignore quota
            }
            return next;
          });
          const totalEv = Object.values(merged).reduce((s, arr) => s + arr.length, 0);
          if (!silent) {
            showToast(
              `${totalEv} eventos corporativos (proventos e splits) sincronizados para ${Object.keys(merged).length} ativo(s).`,
            );
          }
        } else if (!silent) {
          showToast('Nenhum evento corporativo novo encontrado no momento.');
        }
        return merged;
      } catch {
        if (!silent) {
          showToast('Não foi possível sincronizar eventos corporativos agora.');
        }
        return {};
      } finally {
        setEventsLoading(false);
      }
    },
    [showToast],
  );

  // Live Market Quotes fetcher (curated universe + all owned portfolio tickers + USDBRL=X)
  const refreshQuotes = useCallback(
    async (silent = false, extraTickers: string[] = []) => {
      setQuotesLoading(true);
      try {
        const ownedTickers = latestStateRef.current.assets
          .filter(
            (a) =>
              !a.customProductId &&
              a.assetClass !== 'Previdência / Outros' &&
              a.assetClass !== 'Tesouro' &&
              a.assetClass !== 'Renda Fixa',
          )
          .map((a) => a.ticker.toUpperCase());

        const allTickers = Array.from(
          new Set([
            ...MARKET_UNIVERSE.map((s) => s.ticker.toUpperCase()),
            ...ownedTickers,
            ...extraTickers.map((t) => t.toUpperCase()),
            'USDBRL=X',
          ]),
        );

        const incoming: Record<string, LiveQuoteEntry> = {};
        for (let i = 0; i < allTickers.length; i += 30) {
          const chunk = allTickers.slice(i, i + 30);
          const res = await apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app' + `/api/market/quotes?tickers=${encodeURIComponent(chunk.join(','))}`);
          if (!res.ok) continue;
          const json = (await res.json()) as {
            quotes?: Record<string, LiveQuoteEntry>;
          };
          if (json.quotes) {
            Object.assign(incoming, json.quotes);
          }
        }

        const count = Object.keys(incoming).length;

        if (count > 0) {
          const fxQuote = incoming['USDBRL=X'];
          const liveUsdBrl = fxQuote?.clock?.operational ? fxQuote.price : undefined;
          setLiveQuotes((prev) => ({ ...prev, ...incoming }));
          setAssets((prev) => {
            const updated = prev.map((a) => {
              if (a.customProductId || a.assetClass === 'Previdência / Outros') return a;
              const live = incoming[a.ticker.toUpperCase()];
              if (!live?.clock?.operational || live.price <= 0) return a;
              const fx = a.currency === 'USD' && liveUsdBrl && liveUsdBrl > 1 ? liveUsdBrl : a.fxRate;
              const newBalance = Number((a.quantity * live.price * fx).toFixed(2));
              const newChangePct =
                a.investedBrl > 0
                  ? Number((((newBalance - a.investedBrl) / a.investedBrl) * 100).toFixed(2))
                  : a.priceChangePct;
              return {
                ...a,
                fxRate: fx,
                currentPrice: live.price,
                balanceBrl: newBalance,
                priceChangePct: newChangePct,
                lastQuoteLabel: live.source === 'yahoo' ? 'Ao vivo' : a.lastQuoteLabel,
              };
            });
            return recalculateWeights(updated);
          });
          if (!silent) {
            showToast(`${count} cotações consultadas no mercado.`);
          }
        } else if (!silent) {
          showToast('Cotações externas indisponíveis no momento. Exibindo base fundamentalista local.');
        }
      } catch {
        if (!silent) {
          showToast('Sem resposta do provedor de cotações. Mantendo base fundamentalista local.');
        }
      } finally {
        setQuotesLoading(false);
      }
    },
    [showToast],
  );

  // Auto-sync live quotes & corporate events quietly ONLY after authorized login
  useEffect(() => {
    if (authGateState !== 'authorized') return;
    void refreshQuotes(true);
    void refreshCorporateEvents(undefined, true);
  }, [authGateState, refreshCorporateEvents, refreshQuotes]);

  const handleSaveEventOverride = useCallback(
    (ov: CorporateEventOverride) => {
      setCorporateEventOverrides((prev) => {
        const idx = prev.findIndex((item) => item.id === ov.id || item.eventKey === ov.eventKey);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = ov;
          return copy;
        }
        return [ov, ...prev];
      });
      if (cloudUser) {
        void upsertCloudCorporateEventOverride(cloudUser.uid, ov).catch((err) => {
          setCloudSyncStatus('error');
          setCloudError(formatReadableError(err));
        });
      }
      showToast(
        ov.action === 'ignore'
          ? `Evento de ${ov.ticker} marcado como ignorado.`
          : ov.action === 'manual'
            ? `Evento manual de ${ov.ticker} salvo e aplicado.`
            : `Ajuste no evento de ${ov.ticker} salvo.`,
      );
    },
    [cloudUser, showToast],
  );

  const handleDeleteEventOverride = useCallback(
    (id: string) => {
      setCorporateEventOverrides((prev) => prev.filter((item) => item.id !== id));
      if (cloudUser) {
        void deleteCloudCorporateEventOverride(cloudUser.uid, id).catch((err) => {
          setCloudSyncStatus('error');
          setCloudError(formatReadableError(err));
        });
      }
      showToast('Ajuste manual removido. Cálculo automático restaurado.');
    },
    [cloudUser, showToast],
  );

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandBarOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const triggeredAlertsCount = useMemo(
    () =>
      priceAlerts.filter((a) => a.active && evaluatePriceAlert(a, liveQuotes).triggered).length,
    [liveQuotes, priceAlerts],
  );

  const handleOpenSecurity = useCallback((ticker: string) => {
    const clean = ticker.trim().toUpperCase().replace(/\.SA$/i, '');
    setSelectedTicker(clean);
    setActiveWorkspace('ativos');
  }, []);

  const handleOpenLiveChart = useCallback((ticker: string) => {
    const clean = ticker.trim().toUpperCase().replace(/\.SA$/i, '');
    setLiveChartSymbol(clean);
    setActiveWorkspace('mercado');
  }, []);

  const handleNavigateSubTab = useCallback((ws: WorkspaceId, subTab?: string) => {
    setActiveWorkspace(ws);
    if (ws === 'explorar' && subTab) {
      setExplorarTab(subTab as ExplorarSubTab);
    }
  }, []);

  const handleOpenAsset = useCallback(
    (assetId: string) => {
      const clean = assetId.trim().toUpperCase().replace(/\.SA$/i, '');
      const found = assets.find((a) => a.id === assetId || a.ticker.toUpperCase() === clean);
      handleOpenSecurity(found ? found.ticker : clean);
    },
    [assets, handleOpenSecurity],
  );

  const handleToggleCompare = useCallback(
    (ticker: string) => {
      const upper = ticker.trim().toUpperCase().replace(/\.SA$/i, '');
      setCompareTickers((prev) => {
        let next: string[];
        if (prev.includes(upper)) {
          if (prev.length <= 1) {
            showToast('Mantenha ao menos 1 ativo selecionado no Comparador.');
            return prev;
          }
          showToast(`${upper} removido do Comparador.`);
          next = prev.filter((t) => t !== upper);
        } else if (prev.length >= 4) {
          showToast(`Comparador cheio (4 ativos). ${upper} substituiu ${prev[0]}.`);
          next = [...prev.slice(1), upper];
        } else {
          showToast(`${upper} adicionado ao Comparador.`);
          next = [...prev, upper];
        }
        syncPreferencesToCloud({ compareTickers: next });
        return next;
      });
    },
    [showToast, syncPreferencesToCloud],
  );

  const handleQuickCreateAlert = useCallback((ticker: string) => {
    setAlertDefaultTicker(ticker.toUpperCase());
    setExplorarTab('alertas');
    setActiveWorkspace('explorar');
  }, []);

  const handleOpenComposer = useCallback(
    (opts?: { ticker?: string; type?: TransactionType; customProductId?: string }) => {
      setComposerState({
        open: true,
        ticker: opts?.ticker ?? null,
        type: opts?.type ?? 'Compra',
        customProductId: opts?.customProductId ?? null,
      });
    },
    [],
  );

  const handleAddCustomProduct = useCallback(
    (prod: CustomProduct) => {
      setCustomProducts((prev) => {
        if (prev.some((p) => p.id === prod.id)) return prev;
        return [prod, ...prev];
      });
      if (cloudUser) {
        void upsertCloudCustomProduct(cloudUser.uid, prod).catch((err) => {
          setCloudSyncStatus('error');
          setCloudError(formatReadableError(err));
        });
      }
      showToast(`Produto customizado "${prod.name}" salvo.`);
    },
    [cloudUser, showToast],
  );

  const handleDeleteCustomProduct = useCallback(
    (id: string) => {
      setCustomProducts((prev) => prev.filter((p) => p.id !== id));
      if (cloudUser) {
        void deleteCloudCustomProduct(cloudUser.uid, id).catch((err) => {
          setCloudSyncStatus('error');
          setCloudError(formatReadableError(err));
        });
      }
      showToast('Produto customizado removido do catálogo.');
    },
    [cloudUser, showToast],
  );

  const handleLaunchForCustomProduct = useCallback((prod: CustomProduct) => {
    setCustomProductsModalOpen(false);
    setComposerState({
      open: true,
      ticker: prod.code,
      type: 'Compra',
      customProductId: prod.id,
    });
  }, []);

  const handleAddTransaction = useCallback(
    (tx: Transaction, customProduct?: CustomProduct) => {
      undoSnapshotRef.current = { assets, transactions };
      setTransactions((prev) => [tx, ...prev]);

      if (cloudUser) {
        void upsertCloudTransaction(cloudUser.uid, tx).catch((err) => {
          setCloudSyncStatus('error');
          setCloudError(formatReadableError(err));
        });
      }

      // Case A: Custom Product / Previdência Privada ("Outros") with annualized yield curve
      if (tx.assetClass === 'Previdência / Outros' || tx.customProductId || customProduct) {
        const prod =
          customProduct ||
          customProducts.find(
            (p) => p.id === tx.customProductId || p.code === tx.ticker,
          );
        const curve: YieldCurveConfig = tx.yieldCurve || {
          curveType: prod?.curveType || 'pct_cdi',
          rateValue: prod?.rateValue ?? 100,
        };
        const tickerKey = (tx.ticker || prod?.code || 'PREV-OUTROS').toUpperCase();
        const accrued = accrueContributionBrl(tx.totalBrl, tx.date, curve);
        const effRate = computeEffectiveAnnualRatePct(curve);
        const curveText = `${formatYieldCurveLabel(curve)} (~${effRate.toFixed(2)}% a.a.)`;

        let syncedAsset: Asset | null = null;
        setAssets((prev) => {
          const exists = prev.some(
            (a) =>
              (tx.customProductId && a.customProductId === tx.customProductId) ||
              a.ticker === tickerKey,
          );

          if (exists) {
            const updated = prev.map((a) => {
              const matches =
                (tx.customProductId && a.customProductId === tx.customProductId) ||
                a.ticker === tickerKey;
              if (!matches) return a;

              if (tx.type === 'Venda') {
                const ratio = a.balanceBrl > 0 ? Math.min(1, tx.totalBrl / a.balanceBrl) : 1;
                const newInvested = Math.max(0, Number((a.investedBrl * (1 - ratio)).toFixed(2)));
                const newBalance = Math.max(0, Number((a.balanceBrl - tx.totalBrl).toFixed(2)));
                const nextChange =
                  newInvested > 0
                    ? Number((((newBalance - newInvested) / newInvested) * 100).toFixed(2))
                    : 0;
                syncedAsset = {
                  ...a,
                  avgPrice: newInvested,
                  currentPrice: newBalance,
                  investedBrl: newInvested,
                  balanceBrl: newBalance,
                  priceChangePct: nextChange,
                  personalReturnPct: nextChange,
                  yieldCurve: curve,
                  lastQuoteLabel: curveText,
                };
                return syncedAsset;
              }

              // Compra / Aporte no produto customizado
              const newInvested = Number((a.investedBrl + tx.totalBrl).toFixed(2));
              const newBalance = Number((a.balanceBrl + accrued.accruedBrl).toFixed(2));
              const nextChange =
                newInvested > 0
                  ? Number((((newBalance - newInvested) / newInvested) * 100).toFixed(2))
                  : 0;
              syncedAsset = {
                ...a,
                avgPrice: newInvested,
                currentPrice: newBalance,
                investedBrl: newInvested,
                balanceBrl: newBalance,
                priceChangePct: nextChange,
                personalReturnPct: nextChange,
                yieldCurve: curve,
                lastQuoteLabel: curveText,
                sparkline: buildCurveSparkline(newInvested, effRate),
              };
              return syncedAsset;
            });
            return recalculateWeights(updated);
          }

          if (tx.type !== 'Venda') {
            const nextChange =
              tx.totalBrl > 0
                ? Number((((accrued.accruedBrl - tx.totalBrl) / tx.totalBrl) * 100).toFixed(2))
                : 0;
            const newAsset: Asset = {
              id: prod?.id || `custom-${tickerKey.toLowerCase()}`,
              ticker: tickerKey,
              name: prod?.name || `Produto ${tickerKey}`,
              assetClass: 'Previdência / Outros',
              sector: prod?.category || 'Previdência Privada (VGBL)',
              currency: 'BRL',
              quantity: 1,
              avgPrice: Number(tx.totalBrl.toFixed(2)),
              currentPrice: accrued.accruedBrl,
              fxRate: 1,
              fxCoverage: 'Confirmado',
              investedBrl: Number(tx.totalBrl.toFixed(2)),
              balanceBrl: accrued.accruedBrl,
              priceChangePct: nextChange,
              personalReturnPct: nextChange,
              personalReturnStatus: 'Confirmado',
              weightPct: 0,
              targetPct: 5,
              dy12m: null,
              yoc12m: null,
              lastQuoteLabel: curveText,
              brandBg: '#312E81',
              brandFg: '#C4B5FD',
              brandCode: tickerKey.replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'PREV',
              sparkline: buildCurveSparkline(tx.totalBrl, effRate),
              customProductId: prod?.id || tx.customProductId || null,
              yieldCurve: curve,
            };
            syncedAsset = newAsset;
            return recalculateWeights([...prev, newAsset]);
          }

          return prev;
        });

        if (cloudUser && syncedAsset) {
          void upsertCloudAsset(cloudUser.uid, syncedAsset).catch((err) => {
            setCloudSyncStatus('error');
            setCloudError(formatReadableError(err));
          });
        }
      } else if ((tx.type === 'Compra' || tx.type === 'Venda') && tx.ticker && tx.quantity) {
        // Case B: Listed Market Security
        const tickerKey = tx.ticker;
        const txQty = tx.quantity;
        let syncedAsset: Asset | null = null;

        setAssets((prev) => {
          const exists = prev.some((a) => a.ticker === tickerKey);
          if (exists) {
            const updated = prev.map((a) => {
              if (a.ticker !== tickerKey) return a;
              if (tx.type === 'Compra') {
                const newQty = a.quantity + txQty;
                const newInvested = a.investedBrl + tx.totalBrl;
                const newAvg =
                  newQty > 0
                    ? (a.avgPrice * a.quantity + (tx.unitPrice || a.currentPrice) * txQty) / newQty
                    : a.avgPrice;
                const newBalance = newQty * a.currentPrice * a.fxRate;
                const newChangePct =
                  newInvested > 0
                    ? ((newBalance - newInvested) / newInvested) * 100
                    : a.priceChangePct;
                syncedAsset = {
                  ...a,
                  quantity: Number(newQty.toFixed(4)),
                  avgPrice: Number(newAvg.toFixed(2)),
                  investedBrl: Number(newInvested.toFixed(2)),
                  balanceBrl: Number(newBalance.toFixed(2)),
                  priceChangePct: Number(newChangePct.toFixed(2)),
                };
                return syncedAsset;
              }
              const sellQty = Math.min(a.quantity, txQty);
              const remainingQty = Math.max(0, a.quantity - sellQty);
              const ratio = a.quantity > 0 ? remainingQty / a.quantity : 0;
              const newInvested = a.investedBrl * ratio;
              const newBalance = remainingQty * a.currentPrice * a.fxRate;
              syncedAsset = {
                ...a,
                quantity: Number(remainingQty.toFixed(4)),
                investedBrl: Number(newInvested.toFixed(2)),
                balanceBrl: Number(newBalance.toFixed(2)),
              };
              return syncedAsset;
            });
            return recalculateWeights(updated);
          }

          if (tx.type === 'Compra') {
            const upperKey = tickerKey.toUpperCase();
            const usdRate = liveQuotes['USDBRL=X']?.price || 5.65;
            const dynProf = dynamicProfiles[upperKey];
            const sec =
              MARKET_UNIVERSE_MAP[upperKey] ||
              (dynProf ? dynamicProfileToMarketSecurity(dynProf, usdRate) : null);

            if (sec) {
              const eff = getEffectivePrice(sec, liveQuotes);
              const unit = tx.unitPrice || eff.price;
              const balance = Number((txQty * eff.price * sec.fxRate).toFixed(2));
              const changePct =
                tx.totalBrl > 0
                  ? Number((((balance - tx.totalBrl) / tx.totalBrl) * 100).toFixed(2))
                  : 0;
              const newAsset: Asset = {
                id: sec.ticker.toLowerCase(),
                ticker: sec.ticker,
                name: sec.name,
                brandCode: sec.brandCode,
                brandBg: sec.brandBg,
                brandFg: sec.brandFg,
                assetClass: sec.assetClass,
                sector: sec.sector,
                currency: sec.currency,
                fxRate: sec.fxRate,
                fxCoverage: 'Confirmado',
                quantity: Number(txQty.toFixed(4)),
                avgPrice: Number(unit.toFixed(2)),
                currentPrice: eff.price,
                investedBrl: Number(tx.totalBrl.toFixed(2)),
                balanceBrl: balance,
                priceChangePct: changePct,
                personalReturnPct: changePct,
                personalReturnStatus: 'Confirmado',
                dy12m: sec.fundamentals.dy12m,
                yoc12m: sec.fundamentals.dy12m,
                weightPct: 0,
                targetPct: 5,
                lastQuoteLabel: eff.sourceLabel,
                sparkline: sec.sparkline,
              };
              syncedAsset = newAsset;

              return recalculateWeights([...prev, newAsset]);
            }

            // Universal asset outside MARKET_UNIVERSE — create immediately and enrich via market profile
            const brand = deriveBrandIdentity(upperKey);
            const isUsd = tx.assetClass === 'Stocks EUA' || tx.assetClass === 'Cripto';
            const fx = isUsd ? usdRate : 1;
            const unit = tx.unitPrice || (txQty > 0 ? tx.totalBrl / (txQty * fx) : 10);
            const livePrice = liveQuotes[upperKey]?.price || unit;
            const balance = Number((txQty * livePrice * fx).toFixed(2));
            const changePct =
              tx.totalBrl > 0
                ? Number((((balance - tx.totalBrl) / tx.totalBrl) * 100).toFixed(2))
                : 0;
            const newAsset: Asset = {
              id: `dyn-${upperKey.toLowerCase()}`,
              ticker: upperKey,
              name: upperKey,
              brandCode: brand.brandCode,
              brandBg: brand.brandBg,
              brandFg: brand.brandFg,
              assetClass: tx.assetClass === 'Conta / Caixa' ? 'Ações BR' : tx.assetClass,
              sector: 'Mercado Aberto',
              currency: isUsd ? 'USD' : 'BRL',
              fxRate: fx,
              fxCoverage: 'Confirmado',
              quantity: Number(txQty.toFixed(4)),
              avgPrice: Number(unit.toFixed(2)),
              currentPrice: Number(livePrice.toFixed(2)),
              investedBrl: Number(tx.totalBrl.toFixed(2)),
              balanceBrl: balance,
              priceChangePct: changePct,
              personalReturnPct: changePct,
              personalReturnStatus: 'Confirmado',
              dy12m: null,
              yoc12m: null,
              weightPct: 0,
              targetPct: 5,
              lastQuoteLabel: 'Sincronizando...',
              sparkline: [unit, livePrice],
            };
            syncedAsset = newAsset;
            return recalculateWeights([...prev, newAsset]);
          }

          return prev;
        });

        // Enrich unknown exchange asset & pull its corporate events in background
        if (!MARKET_UNIVERSE_MAP[tickerKey.toUpperCase()]) {
          void ensureDynamicProfile(tickerKey.toUpperCase()).then((prof) => {
            if (!prof) return;
            setAssets((prev) =>
              recalculateWeights(
                prev.map((a) => {
                  if (a.ticker.toUpperCase() !== tickerKey.toUpperCase()) return a;
                  const fx = prof.currency === 'USD' ? liveQuotes['USDBRL=X']?.price || 5.65 : 1;
                  const nextPrice = prof.price > 0 ? prof.price : a.currentPrice;
                  const nextBal = Number((a.quantity * nextPrice * fx).toFixed(2));
                  const nextChg =
                    a.investedBrl > 0
                      ? Number((((nextBal - a.investedBrl) / a.investedBrl) * 100).toFixed(2))
                      : a.priceChangePct;
                  return {
                    ...a,
                    name: prof.name,
                    assetClass: prof.assetClass,
                    sector: prof.sector,
                    currency: prof.currency,
                    fxRate: fx,
                    currentPrice: nextPrice,
                    balanceBrl: nextBal,
                    priceChangePct: nextChg,
                    dy12m: prof.dy12m,
                    sparkline: prof.sparkline.length >= 2 ? prof.sparkline : a.sparkline,
                    lastQuoteLabel: 'Ao vivo',
                  };
                }),
              ),
            );
          });
        }
        void refreshCorporateEvents([tickerKey.toUpperCase()], true);

        if (cloudUser && syncedAsset) {
          void upsertCloudAsset(cloudUser.uid, syncedAsset).catch((err) => {
            setCloudSyncStatus('error');
            setCloudError(formatReadableError(err));
          });
        }
      }

      if (isEmptyMode) setIsEmptyMode(false);
      showToast(
        `${tx.type}${tx.ticker ? ` de ${tx.ticker}` : ''} (${formatBrl(tx.totalBrl)}) registrada.`,
        true,
      );
    },
    [
      assets,
      cloudUser,
      customProducts,
      dynamicProfiles,
      ensureDynamicProfile,
      isEmptyMode,
      liveQuotes,
      refreshCorporateEvents,
      showToast,
      transactions,
    ],
  );

  const handleUndo = useCallback(() => {
    if (!undoSnapshotRef.current) return;
    setAssets(undoSnapshotRef.current.assets);
    setTransactions(undoSnapshotRef.current.transactions);
    if (undoSnapshotRef.current.customProducts) {
      setCustomProducts(undoSnapshotRef.current.customProducts);
    }
    if (undoSnapshotRef.current.priceAlerts) {
      setPriceAlerts(undoSnapshotRef.current.priceAlerts);
    }
    if (undoSnapshotRef.current.classTargets) {
      if (!auth.currentUser) setClassTargets(undoSnapshotRef.current.classTargets);
    }
    undoSnapshotRef.current = null;
    setToast(null);
  }, []);

  const handleAddAlert = useCallback(
    (alert: PriceAlert) => {
      setPriceAlerts((prev) => [alert, ...prev]);
      if (cloudUser) {
        void upsertCloudPriceAlert(cloudUser.uid, alert).catch((err) => {
          setCloudSyncStatus('error');
          setCloudError(formatReadableError(err));
        });
      }
      showToast(`Alerta criado para ${alert.ticker}.`);
    },
    [cloudUser, showToast],
  );

  const handleToggleAlert = useCallback(
    (id: string) => {
      let toggled: PriceAlert | null = null;
      setPriceAlerts((prev) =>
        prev.map((a) => {
          if (a.id !== id) return a;
          toggled = { ...a, active: !a.active };
          return toggled;
        }),
      );
      if (cloudUser && toggled) {
        void upsertCloudPriceAlert(cloudUser.uid, toggled).catch((err) => {
          setCloudSyncStatus('error');
          setCloudError(formatReadableError(err));
        });
      }
    },
    [cloudUser],
  );

  const handleDeleteAlert = useCallback(
    (id: string) => {
      setPriceAlerts((prev) => prev.filter((a) => a.id !== id));
      if (cloudUser) {
        void deleteCloudPriceAlert(cloudUser.uid, id).catch((err) => {
          setCloudSyncStatus('error');
          setCloudError(formatReadableError(err));
        });
      }
      showToast('Alerta removido.');
    },
    [cloudUser, showToast],
  );

  const handleExportJson = useCallback(() => {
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
    showToast('Backup JSON completo exportado com sucesso.');
  }, [
    assets,
    cerradoNotes,
    classTargets,
    compareTickers,
    customProducts,
    priceAlerts,
    profile,
    showToast,
    transactions,
    watchlistIds,
  ]);

  const handleExportXlsx = useCallback(() => {
    exportPortfolioXlsx({ assets, transactions, customProducts, classTargets });
    showToast('Planilha Excel (.xlsx) multi-abas exportada com sucesso.');
  }, [assets, classTargets, customProducts, showToast, transactions]);

  const handleExportCsv = useCallback(() => {
    exportPortfolioCsv('extrato', assets, transactions);
    showToast('Extrato CSV (PT-BR) exportado com sucesso.');
  }, [assets, showToast, transactions]);

  const handleCommitSmartImport = useCallback(
    (payload: SmartImportCommitPayload) => {
      undoSnapshotRef.current = {
        assets,
        transactions,
        customProducts,
        priceAlerts,
        classTargets,
      };

      const txTypeToGroup: Record<TransactionType, TransactionGroup> = {
        Compra: 'Negociação',
        Venda: 'Negociação',
        Aporte: 'Fluxo externo',
        Retirada: 'Fluxo externo',
        Dividendo: 'Renda',
        Rendimento: 'Renda',
        JCP: 'Renda',
        'Taxa/Corretagem': 'Custo',
      };

      const syncSnapshotToCloud = (next: {
        assets: Asset[];
        transactions: Transaction[];
        customProducts: CustomProduct[];
        priceAlerts: PriceAlert[];
        classTargets: Record<AssetClass, number>;
        cerradoNotes: Record<string, number>;
        compareTickers: string[];
        watchlistIds: string[];
      }) => {
        if (!cloudUser) return;
        setCloudSyncStatus('syncing');
        const cur = latestStateRef.current;
        void migrateLocalPortfolioToCloud(cloudUser.uid, {
          profile: {
            displayName: cur.profile.name,
            email: cloudUser.email || cur.profile.email,
            initials: cur.profile.initials,
            theme: cur.theme,
            density: cur.density,
            startMasked: cur.startMasked,
            classTargets: next.classTargets,
            cerradoNotes: next.cerradoNotes,
            watchlistIds: next.watchlistIds,
            compareTickers: next.compareTickers,
          },
          assets: next.assets,
          transactions: next.transactions,
          customProducts: next.customProducts,
          priceAlerts: next.priceAlerts,
        })
          .then(() => {
            setCloudSyncStatus('synced');
            setCloudError(null);
          })
          .catch((err) => {
            setCloudSyncStatus('error');
            setCloudError(formatReadableError(err));
          });
      };

      // Case 1: Native JSON backup restore/merge (0 AI calls)
      if (payload.nativeBackup) {
        const { data, mode } = payload.nativeBackup;
        let nextAssets = assets;
        let nextTransactions = transactions;
        let nextCustomProducts = customProducts;
        let nextAlerts = priceAlerts;
        let nextTargets = classTargets;
        let nextCerrado = cerradoNotes;
        let nextCompare = compareTickers;
        let nextWatchlist = watchlistIds;

        if (mode === 'replace') {
          if (Array.isArray(data.assets)) nextAssets = recalculateWeights(data.assets);
          if (Array.isArray(data.transactions)) nextTransactions = data.transactions;
          if (Array.isArray(data.customProducts)) nextCustomProducts = data.customProducts;
          if (Array.isArray(data.priceAlerts)) nextAlerts = data.priceAlerts;
          if (data.classTargets) nextTargets = { ...INITIAL_CLASS_TARGETS, ...data.classTargets };
          if (data.cerradoNotes) nextCerrado = data.cerradoNotes;
          if (Array.isArray(data.compareTickers) && data.compareTickers.length > 0) {
            nextCompare = data.compareTickers;
          }
          if (Array.isArray(data.watchlistIds)) nextWatchlist = data.watchlistIds;
        } else {
          // Merge without duplicating
          if (Array.isArray(data.assets)) {
            const byTicker = new Map(assets.map((a) => [a.ticker.toUpperCase(), a]));
            for (const inc of data.assets) {
              const key = inc.ticker.toUpperCase();
              if (!byTicker.has(key)) byTicker.set(key, inc);
            }
            nextAssets = recalculateWeights(Array.from(byTicker.values()));
          }
          if (Array.isArray(data.transactions)) {
            const existingIds = new Set(transactions.map((t) => t.id));
            const existingFp = new Set(
              transactions.map(
                (t) =>
                  `${t.date}|${t.type}|${(t.ticker || 'CAIXA').toUpperCase()}|${Math.round(
                    t.totalBrl * 10,
                  )}`,
              ),
            );
            const added = data.transactions.filter((t) => {
              const fp = `${t.date}|${t.type}|${(t.ticker || 'CAIXA').toUpperCase()}|${Math.round(
                t.totalBrl * 10,
              )}`;
              return !existingIds.has(t.id) && !existingFp.has(fp);
            });
            nextTransactions = [...added, ...transactions];
          }
          if (Array.isArray(data.customProducts)) {
            const seen = new Set(customProducts.map((p) => p.code.toUpperCase()));
            const added = data.customProducts.filter((p) => !seen.has(p.code.toUpperCase()));
            nextCustomProducts = [...added, ...customProducts];
          }
          if (Array.isArray(data.priceAlerts)) {
            const seen = new Set(priceAlerts.map((a) => a.id));
            const added = data.priceAlerts.filter((a) => !seen.has(a.id));
            nextAlerts = [...added, ...priceAlerts];
          }
          if (data.classTargets) nextTargets = { ...classTargets, ...data.classTargets };
          if (data.cerradoNotes) nextCerrado = { ...cerradoNotes, ...data.cerradoNotes };
        }

        setAssets(nextAssets);
        setTransactions(nextTransactions);
        setCustomProducts(nextCustomProducts);
        setPriceAlerts(nextAlerts);
        if (!auth.currentUser) { setClassTargets(nextTargets); setCerradoNotes(nextCerrado); }
        setCompareTickers(nextCompare);
        setWatchlistIds(nextWatchlist);
        setIsEmptyMode(false);

        syncSnapshotToCloud({
          assets: nextAssets,
          transactions: nextTransactions,
          customProducts: nextCustomProducts,
          priceAlerts: nextAlerts,
          classTargets: nextTargets,
          cerradoNotes: nextCerrado,
          compareTickers: nextCompare,
          watchlistIds: nextWatchlist,
        });

        showToast(
          mode === 'replace'
            ? 'Backup JSON restaurado integralmente.'
            : 'Backup JSON mesclado sem duplicidades.',
          true,
        );
        return;
      }

      // Case 2: Smart AI rows (XLSX / CSV / External JSON)
      const activeRows = payload.rows.filter((r) => r.action !== 'ignorar');
      if (activeRows.length === 0) return;

      let nextAssets = [...assets];
      let nextTransactions = [...transactions];
      let nextCustomProducts = [...customProducts];
      const tickersUpdatedByPositions = new Set<string>();

      let importedTxCount = 0;
      let importedPosCount = 0;
      let importedCustomCount = 0;

      const buildFallbackAsset = (
        ticker: string,
        name: string,
        assetClass: AssetClass,
        currency: 'BRL' | 'USD',
        qty: number,
        avgPrice: number,
        currentPrice: number,
        investedBrl: number,
        balanceBrl: number,
        curve?: YieldCurveConfig | null,
        customProductId?: string | null,
      ): Asset => {
        const known = MARKET_UNIVERSE_MAP[ticker];
        const eff = known ? getEffectivePrice(known, liveQuotes) : null;
        const fx = known?.fxRate ?? (currency === 'USD' ? 5.65 : 1);
        const curPrice = eff?.price ?? (currentPrice > 0 ? currentPrice : avgPrice);
        const computedBal =
          balanceBrl > 0 ? balanceBrl : Number((qty * curPrice * fx).toFixed(2));
        const computedInv =
          investedBrl > 0 ? investedBrl : Number((qty * avgPrice * fx).toFixed(2));
        const changePct =
          computedInv > 0
            ? Number((((computedBal - computedInv) / computedInv) * 100).toFixed(2))
            : 0;
        const effCurveRate = curve ? computeEffectiveAnnualRatePct(curve) : 0;

        return {
          id: customProductId || known?.ticker.toLowerCase() || `imp-${ticker.toLowerCase()}`,
          ticker,
          name: name || known?.name || ticker,
          assetClass: known?.assetClass || assetClass,
          sector:
            known?.sector ||
            (assetClass === 'Previdência / Outros' ? 'Previdência Privada (VGBL)' : 'Importado'),
          currency: known?.currency || currency,
          quantity: Number(Math.max(0.0001, qty || 1).toFixed(4)),
          avgPrice: Number(Math.max(0, avgPrice || curPrice).toFixed(2)),
          currentPrice: Number(Math.max(0, curPrice).toFixed(2)),
          fxRate: fx,
          fxCoverage: 'Confirmado',
          investedBrl: Number(computedInv.toFixed(2)),
          balanceBrl: Number(computedBal.toFixed(2)),
          priceChangePct: changePct,
          personalReturnPct: changePct,
          personalReturnStatus: 'Confirmado',
          weightPct: 0,
          targetPct: 5,
          dy12m: known?.fundamentals.dy12m ?? null,
          yoc12m: known?.fundamentals.dy12m ?? null,
          lastQuoteLabel: curve
            ? `${formatYieldCurveLabel(curve)} (~${effCurveRate.toFixed(2)}% a.a.)`
            : eff?.sourceLabel || 'Importado',
          brandBg: known?.brandBg || (assetClass === 'Previdência / Outros' ? '#312E81' : '#1E293B'),
          brandFg: known?.brandFg || (assetClass === 'Previdência / Outros' ? '#C4B5FD' : '#E2E8F0'),
          brandCode: known?.brandCode || ticker.replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'ATIV',
          sparkline:
            known?.sparkline ||
            (curve
              ? buildCurveSparkline(Math.max(100, computedInv), effCurveRate)
              : [computedInv || 100, computedBal || 100]),
          customProductId: customProductId || null,
          yieldCurve: curve || null,
        };
      };

      // Pass 1: Custom products / Previdência
      for (const row of activeRows.filter((r) => r.category === 'custom_products')) {
        const code = row.ticker.toUpperCase();
        const curve: YieldCurveConfig = {
          curveType: row.curveType || 'pct_cdi',
          rateValue: row.curveRate ?? 100,
        };
        const existingIdx = nextCustomProducts.findIndex(
          (p) =>
            p.id === row.existingCustomProductId ||
            p.code.toUpperCase() === code ||
            p.name.trim().toLowerCase() === row.name.trim().toLowerCase(),
        );
        const prodId =
          existingIdx >= 0 ? nextCustomProducts[existingIdx].id : `cp-imp-${Date.now()}-${importedCustomCount}`;
        const prod: CustomProduct = {
          id: prodId,
          code,
          name: row.name || code,
          category: /pgbl/i.test(row.name + ' ' + row.notes)
            ? 'Previdência Privada (PGBL)'
            : /cdb|lci|lca|debent|renda/i.test(row.name + ' ' + row.notes)
              ? 'Renda Fixa Customizada'
              : /fundo/i.test(row.name + ' ' + row.notes)
                ? 'Fundo de Investimento'
                : 'Previdência Privada (VGBL)',
          institution: row.institution || 'Instituição importada',
          taxRegime: row.taxRegime || 'Regressivo',
          curveType: curve.curveType,
          rateValue: curve.rateValue,
          notes: row.notes || undefined,
        };
        if (existingIdx >= 0) {
          nextCustomProducts[existingIdx] = prod;
        } else {
          nextCustomProducts = [prod, ...nextCustomProducts];
        }
        importedCustomCount++;

        if (row.totalBrl > 0) {
          const accrued = accrueContributionBrl(row.totalBrl, row.date, curve);
          const posIdx = nextAssets.findIndex(
            (a) => a.customProductId === prodId || a.ticker.toUpperCase() === code,
          );
          const built = buildFallbackAsset(
            code,
            prod.name,
            'Previdência / Outros',
            'BRL',
            1,
            row.totalBrl,
            accrued.accruedBrl,
            row.totalBrl,
            accrued.accruedBrl,
            curve,
            prodId,
          );
          if (posIdx >= 0) {
            nextAssets[posIdx] = { ...nextAssets[posIdx], ...built, id: nextAssets[posIdx].id };
          } else {
            nextAssets.push(built);
          }
          tickersUpdatedByPositions.add(code);
        }
      }

      // Pass 2: Consolidated positions
      for (const row of activeRows.filter((r) => r.category === 'positions')) {
        const ticker = row.ticker.toUpperCase();
        const curve: YieldCurveConfig | null =
          row.assetClass === 'Previdência / Outros' && row.curveType
            ? { curveType: row.curveType, rateValue: row.curveRate ?? 100 }
            : null;
        const posIdx = nextAssets.findIndex(
          (a) => a.id === row.existingAssetId || a.ticker.toUpperCase() === ticker,
        );
        const qty = row.quantity > 0 ? row.quantity : 1;
        const unit = row.unitPrice > 0 ? row.unitPrice : row.totalBrl / qty;
        const built = buildFallbackAsset(
          ticker,
          row.name,
          row.assetClass,
          row.currency,
          qty,
          unit,
          unit,
          row.totalBrl,
          row.totalBrl,
          curve,
          row.existingCustomProductId,
        );

        if (posIdx >= 0) {
          const existing = nextAssets[posIdx];
          if (row.action === 'mesclar') {
            nextAssets[posIdx] = {
              ...existing,
              quantity: built.quantity,
              avgPrice: built.avgPrice,
              investedBrl: built.investedBrl,
              balanceBrl: built.balanceBrl,
              priceChangePct: built.priceChangePct,
              personalReturnPct: built.personalReturnPct,
              yieldCurve: curve || existing.yieldCurve,
            };
          } else {
            // Add on top if user explicitly chose Importar on an existing position
            const newQty = Number((existing.quantity + built.quantity).toFixed(4));
            const newInv = Number((existing.investedBrl + built.investedBrl).toFixed(2));
            const newBal = Number((existing.balanceBrl + built.balanceBrl).toFixed(2));
            const newAvg =
              newQty > 0 ? Number((newInv / (newQty * existing.fxRate)).toFixed(2)) : existing.avgPrice;
            nextAssets[posIdx] = {
              ...existing,
              quantity: newQty,
              avgPrice: newAvg,
              investedBrl: newInv,
              balanceBrl: newBal,
            };
          }
        } else {
          nextAssets.push(built);
        }
        tickersUpdatedByPositions.add(ticker);
        importedPosCount++;
      }

      // Pass 3: Transactions & Dividends
      const addedTxs: Transaction[] = [];
      for (const row of activeRows.filter(
        (r) => r.category === 'transactions' || r.category === 'dividends',
      )) {
        const ticker = row.ticker ? row.ticker.toUpperCase() : null;
        const txType: TransactionType =
          row.category === 'dividends' &&
          row.transactionType !== 'Dividendo' &&
          row.transactionType !== 'JCP' &&
          row.transactionType !== 'Rendimento'
            ? 'Dividendo'
            : row.transactionType;
        const curve: YieldCurveConfig | null =
          row.assetClass === 'Previdência / Outros' && row.curveType
            ? { curveType: row.curveType, rateValue: row.curveRate ?? 100 }
            : null;

        const tx: Transaction = {
          id: `tx-imp-${Date.now()}-${importedTxCount}`,
          date: row.date,
          group: txTypeToGroup[txType] || 'Negociação',
          type: txType,
          ticker,
          assetClass: row.assetClass,
          quantity: row.quantity > 0 ? row.quantity : null,
          unitPrice: row.unitPrice > 0 ? row.unitPrice : null,
          totalBrl: Number(row.totalBrl.toFixed(2)),
          feesBrl: Number((row.feesBrl || 0).toFixed(2)),
          status:
            txType === 'Dividendo' || txType === 'JCP' || txType === 'Rendimento'
              ? 'Recebido'
              : 'Confirmado',
          yieldCurve: curve,
          notes: row.notes || `Importado de ${row.sheetName}`,
        };
        addedTxs.push(tx);
        importedTxCount++;

        // Reflect trade into positions if not already set by a consolidated positions sheet
        if (
          ticker &&
          !tickersUpdatedByPositions.has(ticker) &&
          (txType === 'Compra' || txType === 'Venda')
        ) {
          const posIdx = nextAssets.findIndex((a) => a.ticker.toUpperCase() === ticker);
          const txQty = row.quantity > 0 ? row.quantity : 1;
          const unit = row.unitPrice > 0 ? row.unitPrice : row.totalBrl / txQty;

          if (posIdx >= 0) {
            const cur = nextAssets[posIdx];
            if (txType === 'Compra') {
              const newQty = Number((cur.quantity + txQty).toFixed(4));
              const newInv = Number((cur.investedBrl + row.totalBrl).toFixed(2));
              const newAvg =
                newQty > 0
                  ? Number(
                      ((cur.avgPrice * cur.quantity + unit * txQty) / newQty).toFixed(2),
                    )
                  : cur.avgPrice;
              const newBal = Number((newQty * cur.currentPrice * cur.fxRate).toFixed(2));
              nextAssets[posIdx] = {
                ...cur,
                quantity: newQty,
                avgPrice: newAvg,
                investedBrl: newInv,
                balanceBrl: newBal,
              };
            } else {
              const remQty = Math.max(0, Number((cur.quantity - txQty).toFixed(4)));
              const ratio = cur.quantity > 0 ? remQty / cur.quantity : 0;
              nextAssets[posIdx] = {
                ...cur,
                quantity: remQty,
                investedBrl: Number((cur.investedBrl * ratio).toFixed(2)),
                balanceBrl: Number((remQty * cur.currentPrice * cur.fxRate).toFixed(2)),
              };
            }
          } else if (txType === 'Compra') {
            const accruedBal = curve
              ? accrueContributionBrl(row.totalBrl, row.date, curve).accruedBrl
              : row.totalBrl;
            nextAssets.push(
              buildFallbackAsset(
                ticker,
                row.name,
                row.assetClass,
                row.currency,
                txQty,
                unit,
                curve ? accruedBal : unit,
                row.totalBrl,
                accruedBal,
                curve,
                null,
              ),
            );
          }
        }
      }

      nextAssets = recalculateWeights(nextAssets);
      nextTransactions = [...addedTxs, ...nextTransactions].sort((a, b) =>
        b.date.localeCompare(a.date),
      );

      setAssets(nextAssets);
      setTransactions(nextTransactions);
      setCustomProducts(nextCustomProducts);
      setIsEmptyMode(false);

      syncSnapshotToCloud({
        assets: nextAssets,
        transactions: nextTransactions,
        customProducts: nextCustomProducts,
        priceAlerts,
        classTargets,
        cerradoNotes,
        compareTickers,
        watchlistIds,
      });

      const parts: string[] = [];
      if (importedTxCount > 0) parts.push(`${importedTxCount} lançamento(s)`);
      if (importedPosCount > 0) parts.push(`${importedPosCount} posição(ões)`);
      if (importedCustomCount > 0) parts.push(`${importedCustomCount} produto(s) custom.`);
      showToast(
        payload.consolidateWithMarket !== false
          ? `Importação concluída (${parts.join(', ')}). Consolidando cotações, splits e proventos de mercado...`
          : `Importação concluída: ${parts.join(', ')}.`,
        true,
      );

      // Transaction-only automatic market consolidation (quotes + profiles + splits + dividends)
      if (payload.consolidateWithMarket !== false) {
        const importedTickers = Array.from(
          new Set(
            activeRows
              .filter(
                (r) =>
                  r.ticker &&
                  r.assetClass !== 'Previdência / Outros' &&
                  r.assetClass !== 'Tesouro' &&
                  r.assetClass !== 'Renda Fixa',
              )
              .map((r) => r.ticker.toUpperCase()),
          ),
        );

        if (importedTickers.length > 0) {
          void (async () => {
            try {
              await refreshQuotes(true, importedTickers);
              const eventsMap = await refreshCorporateEvents(importedTickers, true);

              // Enrich unknown tickers with real names/sectors/DY via on-demand profiles (up to 10 in parallel)
              const unknownTickers = importedTickers
                .filter((t) => !MARKET_UNIVERSE_MAP[t])
                .slice(0, 12);
              const fetchedProfiles = await Promise.all(
                unknownTickers.map((t) => ensureDynamicProfile(t)),
              );
              const profileByTicker = new Map<string, DynamicAssetProfile>();
              for (const p of fetchedProfiles) {
                if (p) profileByTicker.set(p.ticker.toUpperCase(), p);
              }

              // Run chronological ledger replay to apply splits/bonuses & compute dividends
              const usdRate = liveQuotes['USDBRL=X']?.price || 5.65;
              const replay = consolidateCorporateEvents({
                transactions: nextTransactions,
                assets: nextAssets,
                eventsByTicker: { ...corporateEventsByTicker, ...eventsMap },
                overrides: corporateEventOverrides,
                selectedYear: new Date().getFullYear(),
                usdBrlRate: usdRate,
              });

              setAssets((prevAssets) => {
                const enriched = prevAssets.map((a) => {
                  const key = a.ticker.toUpperCase();
                  const prof = profileByTicker.get(key);
                  const adj = replay.splitAdjustedPositions[key];
                  const nextQty =
                    adj && adj.appliedSplitsCount > 0 && !tickersUpdatedByPositions.has(key)
                      ? adj.quantity
                      : a.quantity;
                  const nextAvg =
                    adj && adj.appliedSplitsCount > 0 && !tickersUpdatedByPositions.has(key)
                      ? adj.avgPrice
                      : a.avgPrice;
                  const nextPrice = prof && prof.price > 0 ? prof.price : a.currentPrice;
                  const nextCurrency = prof?.currency || a.currency;
                  const nextFx = nextCurrency === 'USD' ? usdRate : 1;
                  const nextBal = Number((nextQty * nextPrice * nextFx).toFixed(2));
                  const nextChg =
                    a.investedBrl > 0
                      ? Number((((nextBal - a.investedBrl) / a.investedBrl) * 100).toFixed(2))
                      : a.priceChangePct;
                  return {
                    ...a,
                    name: prof?.name || a.name,
                    assetClass: prof?.assetClass || a.assetClass,
                    sector: prof?.sector || a.sector,
                    currency: nextCurrency,
                    fxRate: nextFx,
                    quantity: nextQty,
                    avgPrice: nextAvg,
                    currentPrice: nextPrice,
                    balanceBrl: nextBal,
                    priceChangePct: nextChg,
                    dy12m: prof?.dy12m ?? a.dy12m,
                    sparkline:
                      prof && prof.sparkline.length >= 2 ? prof.sparkline : a.sparkline,
                  };
                });
                return recalculateWeights(enriched);
              });

              showToast(
                `Base de mercado consolidada: ${importedTickers.length} ativo(s) · ${replay.appliedSplits.length} split(s) · ${replay.computedDividends.length} provento(s) calculados.`,
              );
            } catch {
              // Non-fatal background enrichment failure
            }
          })();
        }
      }
    },
    [
      assets,
      cerradoNotes,
      classTargets,
      cloudUser,
      compareTickers,
      corporateEventOverrides,
      corporateEventsByTicker,
      customProducts,
      ensureDynamicProfile,
      liveQuotes,
      priceAlerts,
      refreshCorporateEvents,
      refreshQuotes,
      showToast,
      transactions,
      watchlistIds,
    ],
  );

  const handleRestoreDemo = useCallback(() => {
    if (auth.currentUser) return;
    setAssets(SYNTHETIC_ASSETS);
    setTransactions(INITIAL_TRANSACTIONS);
    setCustomProducts(INITIAL_CUSTOM_PRODUCTS);
    setClassTargets(INITIAL_CLASS_TARGETS);
    setCerradoNotes({});
    setPriceAlerts(INITIAL_PRICE_ALERTS);
    setCompareTickers(DEFAULT_COMPARE);
    setWatchlistIds(EVENTS_DATA.filter((e) => e.watchlisted).map((e) => e.id));
    setIsEmptyMode(false);
    showToast('Carteira e configurações de demonstração restauradas.');
  }, [showToast]);

  if (authGateState !== 'authorized') {
    return (
      <AuthGateScreen
        gateState={authGateState}
        forbiddenEmail={forbiddenEmail}
        errorMessage={authGateError}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOutGoogle}
      />
    );
  }

  return (
    <PrivacyProvider isMasked={isMasked}>
      <Shell
        activeWorkspace={activeWorkspace}
        onNavigate={setActiveWorkspace}
        viewportMode={effectiveViewportMode}
        isRealMobile={isRealMobile}
        onViewportChange={setViewportMode}
        textScale={textScale}
        onTextScaleChange={setTextScale}
        theme={theme}
        onToggleTheme={() => {
          const next = theme === 'dark' ? 'light' : 'dark';
          setTheme(next);
          syncPreferencesToCloud({ theme: next });
        }}
        isMasked={isMasked}
        onToggleMask={() => setIsMasked((v) => !v)}
        isEmptyMode={isEmptyMode}
        onToggleEmptyMode={() => setIsEmptyMode((v) => !v)}
        onOpenCommandBar={() => setCommandBarOpen(true)}
        onOpenComposer={() => handleOpenComposer({ type: 'Compra' })}
        onOpenControlSheet={() => setControlSheetOpen(true)}
        onRefreshQuotes={() => void refreshQuotes(false)}
        quotesLoading={quotesLoading}
        liveQuotesCount={Object.keys(liveQuotes).length}
        triggeredAlertsCount={triggeredAlertsCount}
        profile={profile}
        cloudSyncStatus={cloudSyncStatus}
      >
        {isEmptyMode ? (
          <div className="max-w-[520px] mx-auto my-12 rounded-[22px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-8 text-center space-y-5">
            <div className="w-12 h-12 rounded-[14px] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)] mx-auto flex items-center justify-center">
              <Layers className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-[var(--cnt-text-primary)]">
                Sua carteira ainda está vazia
              </h2>
              <p className="text-sm text-[var(--cnt-text-secondary)] leading-relaxed">
                Registre seu primeiro lançamento (inclusive Previdência Privada / Outros com curva
                anualizada) para acompanhar patrimônio, proventos, risco e IR em tempo real.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => handleOpenComposer({ type: 'Compra' })}
                className="min-h-[44px] px-4 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Fazer primeiro lançamento
              </button>
              <button
                type="button"
                onClick={() => openImportExport('import')}
                className="min-h-[44px] px-4 rounded-[10px] border border-[var(--cnt-primary)]/50 bg-[var(--cnt-primary)]/10 text-xs font-semibold text-[var(--cnt-accent)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Importar Excel / CSV / JSON com IA
              </button>
              <button
                type="button"
                onClick={() => setIsEmptyMode(false)}
                className="min-h-[44px] px-4 rounded-[10px] border border-[var(--cnt-border-strong)] text-xs font-semibold text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                Carregar carteira exemplo
              </button>
            </div>
          </div>
        ) : (
          <>
            {activeWorkspace === 'visao-geral' && (
              <PulsoView fireGoal={fireGoal}
                assets={assets}
                alerts={priceAlerts}
                liveQuotes={liveQuotes}
                classTargets={classTargets}
                onSaveTargets={async(next)=>{
                  const owner=auth.currentUser;
                  if(!owner||owner.uid!==cloudUser?.uid)return false;
                  try{
                    const response=await apiFetch('https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app'+'/api/v1/portfolio/targets',{
                      method:'PUT',headers:{'Content-Type':'application/json','If-Match':'"'+targetRevision+'"'},body:JSON.stringify({classTargets:next})});
                    const data=await response.json();
                    if(auth.currentUser!==owner)return false;
                    if(!response.ok||!data.updated||data.targetRevision!==targetRevision+1||!data.classTargets)throw new Error(data.error||'Atualize a carteira para conferir as metas.');
                    setClassTargets(data.classTargets);setTargetRevision(data.targetRevision);
                    showToast('Metas de alocação salvas.');return true;
                  }catch(err){if(auth.currentUser===owner)showToast(formatReadableError(err));return false;}
                }}
                viewportMode={effectiveViewportMode}
                density={density}
                onNavigate={setActiveWorkspace}
                onOpenAsset={handleOpenAsset}
                onOpenLiveChart={handleOpenLiveChart}
              />
            )}

            {activeWorkspace === 'ativos' && (
              <AtivosView
                key={cloudUser?.uid ?? "guest"}
                assets={assets}
                transactions={transactions}
                liveQuotes={liveQuotes}
                dynamicProfiles={dynamicProfiles}
                loadingProfileTicker={loadingProfileTicker}
                failedProfileTickers={failedProfileTickers}
                onEnsureDynamicProfile={ensureDynamicProfile}
                corporateEventsByTicker={corporateEventsByTicker}
                selectedTicker={selectedTicker}
                onSelectTicker={setSelectedTicker}
                compareTickers={compareTickers}
                onToggleCompare={handleToggleCompare}
                onQuickCreateAlert={handleQuickCreateAlert}
                onOpenLiveChart={handleOpenLiveChart}
                onOpenCustomProductsManager={() => setCustomProductsModalOpen(true)}
                onOpenImportExport={() => openImportExport('import')}
                viewportMode={effectiveViewportMode}
                density={density}
                onOpenComposer={handleOpenComposer}
              />
            )}

            {activeWorkspace === 'proventos' && (
              <FluxoRendaView fireGoal={fireGoal}
                transactions={transactions}
                assets={assets}
                corporateEventsByTicker={corporateEventsByTicker}
                corporateEventOverrides={corporateEventOverrides}
                usdBrlRate={liveQuotes['USDBRL=X']?.price || 5.65}
                eventsLoading={eventsLoading}
                onRefreshCorporateEvents={() => void refreshCorporateEvents(undefined, false)}
                onSaveEventOverride={handleSaveEventOverride}
                onDeleteEventOverride={handleDeleteEventOverride}
                viewportMode={effectiveViewportMode}
                density={density}
                onOpenComposer={handleOpenComposer}
                onOpenAsset={handleOpenAsset}
              />
            )}

            {activeWorkspace === 'risco' && (
              <RiskCerradoView
                assets={assets}
                liveQuotes={liveQuotes}
                cerradoNotes={cerradoNotes}
                onSaveCerradoNotes={async(next)=>{
                  const owner=auth.currentUser;
                  if(!owner||owner.uid!==cloudUser?.uid)return false;
                  try{
                    const symbols = assets.map(asset => asset.ticker.trim().toUpperCase());
                    if (new Set(symbols).size !== symbols.length) throw new Error('Identifique os ativos com ticker duplicado antes de salvar.');
                    const saved=await saveNotes(owner.uid,cerradoNotes,next);
                    if(auth.currentUser!==owner)return false;
                    setCerradoNotes(saved);showToast('Notas do Diagrama do Cerrado salvas.');return true;
                  }catch(err){if(auth.currentUser===owner)showToast(formatReadableError(err));return false;}
                }}
                onOpenSecurity={handleOpenSecurity}
                onOpenComposer={handleOpenComposer}
                density={density}
              />
            )}

            {activeWorkspace === 'mercado' && (
              <LiveMarketView
                assets={assets}
                initialSymbol={liveChartSymbol}
                viewportMode={effectiveViewportMode}
                theme={theme}
                density={density}
                onOpenSecurity={handleOpenSecurity}
                onOpenComposer={handleOpenComposer}
              />
            )}

            {activeWorkspace === 'noticias' && (
              <NoticiasFocusView
                key={cloudUser?.uid ?? "guest"}
                assets={assets}
                viewportMode={effectiveViewportMode}
                density={density}
                onOpenSecurity={handleOpenSecurity}
                onOpenLiveChart={handleOpenLiveChart}
                onOpenComposer={handleOpenComposer}
              />
            )}

            {activeWorkspace === 'explorar' && (
              <ExplorarView
                activeTab={explorarTab}
                onChangeTab={setExplorarTab}
                assets={assets}
                liveQuotes={liveQuotes}
                dynamicProfiles={dynamicProfiles}
                loadingProfileTicker={loadingProfileTicker}
                failedProfileTickers={failedProfileTickers}
                onEnsureDynamicProfile={ensureDynamicProfile}
                corporateEventsByTicker={corporateEventsByTicker}
                compareTickers={compareTickers}
                onToggleCompare={handleToggleCompare}
                onSetCompareTickers={setCompareTickers}
                alerts={priceAlerts}
                triggeredAlertsCount={triggeredAlertsCount}
                alertDefaultTicker={alertDefaultTicker}
                onAddAlert={handleAddAlert}
                onToggleAlert={handleToggleAlert}
                onDeleteAlert={handleDeleteAlert}
                onOpenSecurity={handleOpenSecurity}
                onOpenLiveChart={handleOpenLiveChart}
                onOpenComposer={handleOpenComposer}
                viewportMode={effectiveViewportMode}
                density={density}
              />
            )}

            {activeWorkspace === 'fire' && (
              <FireSimulatorView key={cloudUser?.uid} goal={fireGoal}
                assets={assets}
                liveQuotes={liveQuotes}
                viewportMode={effectiveViewportMode}
                density={density}
                onOpenComposer={handleOpenComposer}
              />
            )}

            {activeWorkspace === 'ir' && (
              <TaxIrView key={cloudUser?.uid} masked={isMasked} />
            )}
          </>
        )}
      </Shell>

      {/* Busca Rápida (⌘K) — Busca ativos, Previdência/Outros, 9 seções e gráfico ao vivo */}
      <CntCommandBar
        open={commandBarOpen}
        onClose={() => setCommandBarOpen(false)}
        assets={assets}
        customProducts={customProducts}
        liveQuotes={liveQuotes}
        isMasked={isMasked}
        theme={theme}
        onNavigate={setActiveWorkspace}
        onNavigateSubTab={handleNavigateSubTab}
        onOpenSecurity={handleOpenSecurity}
        onOpenLiveChart={handleOpenLiveChart}
        onOpenComposer={handleOpenComposer}
        onOpenCustomProductsManager={() => setCustomProductsModalOpen(true)}
        onOpenImportExport={openImportExport}
        onToggleMask={() => setIsMasked((v) => !v)}
        onToggleTheme={() => {
          const next = theme === 'dark' ? 'light' : 'dark';
          setTheme(next);
          syncPreferencesToCloud({ theme: next });
        }}
        onOpenControlSheet={() => setControlSheetOpen(true)}
      />

      {/* Lançamento Rápido — Ações, FIIs, ETFs, BDRs, EUA, Cripto, Tesouro e Outros / Previdência */}
      <CntQuickComposer
        open={composerState.open}
        onClose={() => setComposerState((prev) => ({ ...prev, open: false }))}
        viewportMode={effectiveViewportMode}
        assets={assets}
        customProducts={customProducts}
        liveQuotes={liveQuotes}
        dynamicProfiles={dynamicProfiles}
        onEnsureDynamicProfile={ensureDynamicProfile}
        initialTicker={composerState.ticker}
        initialType={composerState.type}
        initialCustomProductId={composerState.customProductId}
        onSubmit={handleAddTransaction}
        onAddCustomProduct={handleAddCustomProduct}
        onOpenCustomProductsManager={() => {
          setComposerState((prev) => ({ ...prev, open: false }));
          setCustomProductsModalOpen(true);
        }}
      />

      {/* Gerenciador de Produtos Customizados (Previdência Privada VGBL/PGBL, Fundos, Outros) */}
      <CustomProductsModal
        open={customProductsModalOpen}
        onClose={() => setCustomProductsModalOpen(false)}
        viewportMode={effectiveViewportMode}
        products={customProducts}
        onAddProduct={handleAddCustomProduct}
        onDeleteProduct={handleDeleteCustomProduct}
        onLaunchForProduct={handleLaunchForCustomProduct}
      />

      {/* Central de Conta Google (Firebase + Flutter), Preferências e Backup */}
      <ControlSheet
        open={controlSheetOpen}
        onClose={() => setControlSheetOpen(false)}
        viewportMode={effectiveViewportMode}
        theme={theme}
        onThemeChange={(next) => {
          setTheme(next);
          syncPreferencesToCloud({ theme: next });
        }}
        density={density}
        onDensityChange={(next) => {
          setDensity(next);
          syncPreferencesToCloud({ density: next });
        }}
        textScale={textScale}
        onTextScaleChange={setTextScale}
        isMasked={isMasked}
        onToggleMask={() => setIsMasked((v) => !v)}
        startMasked={startMasked}
        onToggleStartMasked={() => {
          const next = !startMasked;
          setStartMasked(next);
          syncPreferencesToCloud({ startMasked: next });
        }}
        profile={profile}
        onUpdateProfile={(next) => {
          setProfile(next);
          syncPreferencesToCloud({ profile: next });
        }}
        assets={assets}
        transactions={transactions}
        customProducts={customProducts}
        onExportJson={handleExportJson}
        onExportXlsx={handleExportXlsx}
        onExportCsv={handleExportCsv}
        onOpenImportExport={openImportExport}
        onRestoreDemo={handleRestoreDemo}
        cloudUser={cloudUser}
        cloudSyncStatus={cloudSyncStatus}
        preferenceStatus={preferenceStatus}
        targetRevision={targetRevision}
        cloudError={cloudError}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        onSyncNow={handleSyncNow}
        onOpenCustomProductsManager={() => {
          setControlSheetOpen(false);
          setCustomProductsModalOpen(true);
        }}
      />

      {/* Central de Importação Inteligente com IA (XLSX/CSV/JSON) e Exportação Multi-Formato */}
      <ImportExportModal
        key={cloudUser?.uid ?? "guest"}
        open={importExportModal.open}
        initialTab={importExportModal.tab}
        onClose={() => setImportExportModal((prev) => ({ ...prev, open: false }))}
        viewportMode={effectiveViewportMode}
        assets={assets}
        transactions={transactions}
        customProducts={customProducts}
        classTargets={classTargets}
        cerradoNotes={cerradoNotes}
        priceAlerts={priceAlerts}
        compareTickers={compareTickers}
        watchlistIds={watchlistIds}
        profile={profile}
        onCommitImport={handleCommitSmartImport}
        onNotify={(msg) => showToast(msg)}
      />

      {/* Undo Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed ${
            effectiveViewportMode === 'mobile' ? 'bottom-[78px]' : 'bottom-5'
          } left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-[14px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-strong)] shadow-2xl flex items-center gap-3 text-xs text-[var(--cnt-text-primary)] max-w-[92vw]`}
        >
          <span className="truncate">{toast.message}</span>
          {toast.canUndo && (
            <button
              type="button"
              onClick={handleUndo}
              className="px-2.5 py-1.5 rounded-[8px] bg-[var(--cnt-primary)]/18 text-[var(--cnt-accent)] font-semibold inline-flex items-center gap-1 hover:bg-[var(--cnt-primary)]/25 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Desfazer
            </button>
          )}
        </div>
      )}
    </PrivacyProvider>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <CompreiNoTopoApp />
    </AppErrorBoundary>
  );
}
