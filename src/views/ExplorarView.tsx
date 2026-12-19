import React from 'react';
import type {
  Asset,
  CorporateEvent,
  DensityMode,
  DynamicAssetProfile,
  ExplorarSubTab,
  LiveQuoteEntry,
  PriceAlert,
  TransactionType,
  ViewportMode,
} from '../types';
import { CntTabs } from '../components/DesignSystem';
import { ScreenerView } from './ScreenerView';
import { FiiRadarView } from './FiiRadarView';
import { ComparatorView } from './ComparatorView';
import { AlertsView } from './AlertsView';

export function ExplorarView({
  activeTab,
  onChangeTab,
  assets,
  liveQuotes,
  dynamicProfiles = {},
  loadingProfileTicker = null,
  failedProfileTickers = {},
  onEnsureDynamicProfile,
  corporateEventsByTicker = {},
  compareTickers,
  onToggleCompare,
  onSetCompareTickers,
  alerts,
  triggeredAlertsCount,
  alertDefaultTicker,
  onAddAlert,
  onToggleAlert,
  onDeleteAlert,
  onOpenSecurity,
  onOpenLiveChart,
  onOpenComposer,
  viewportMode,
  density,
}: {
  activeTab: ExplorarSubTab;
  onChangeTab: (tab: ExplorarSubTab) => void;
  assets: Asset[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  dynamicProfiles?: Record<string, DynamicAssetProfile>;
  loadingProfileTicker?: string | null;
  failedProfileTickers?: Record<string, boolean>;
  onEnsureDynamicProfile?: (ticker: string, force?: boolean) => Promise<DynamicAssetProfile | null>;
  corporateEventsByTicker?: Record<string, CorporateEvent[]>;
  compareTickers: string[];
  onToggleCompare: (ticker: string) => void;
  onSetCompareTickers: (next: string[]) => void;
  alerts: PriceAlert[];
  triggeredAlertsCount: number;
  alertDefaultTicker?: string | null;
  onAddAlert: (alert: PriceAlert) => void;
  onToggleAlert: (id: string) => void;
  onDeleteAlert: (id: string) => void;
  onOpenSecurity: (ticker: string) => void;
  onOpenLiveChart: (ticker: string) => void;
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType }) => void;
  viewportMode: ViewportMode;
  density: DensityMode;
}) {
  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-5'}>
      <CntTabs
        ariaLabel="Ferramentas de exploração de ativos"
        active={activeTab}
        onChange={onChangeTab}
        variant="underline"
        tabs={[
          { id: 'buscador', label: 'Buscador (Screener)' },
          { id: 'fiis', label: 'Fundos Imobiliários' },
          { id: 'comparador', label: 'Comparador', count: compareTickers.length },
          {
            id: 'alertas',
            label: 'Alertas de Preço',
            count: triggeredAlertsCount > 0 ? triggeredAlertsCount : alerts.length,
          },
        ]}
      />

      {activeTab === 'buscador' && (
        <ScreenerView
          assets={assets}
          liveQuotes={liveQuotes}
          dynamicProfiles={dynamicProfiles}
          loadingProfileTicker={loadingProfileTicker}
          failedProfileTickers={failedProfileTickers}
          onEnsureDynamicProfile={onEnsureDynamicProfile}
          corporateEventsByTicker={corporateEventsByTicker}
          compareTickers={compareTickers}
          onToggleCompare={onToggleCompare}
          onOpenSecurity={onOpenSecurity}
          onOpenLiveChart={onOpenLiveChart}
          onOpenComposer={onOpenComposer}
          viewportMode={viewportMode}
          density={density}
        />
      )}

      {activeTab === 'fiis' && (
        <FiiRadarView
          assets={assets}
          liveQuotes={liveQuotes}
          compareTickers={compareTickers}
          onToggleCompare={onToggleCompare}
          onOpenSecurity={onOpenSecurity}
          onOpenLiveChart={onOpenLiveChart}
          onOpenComposer={onOpenComposer}
          viewportMode={viewportMode}
          density={density}
        />
      )}

      {activeTab === 'comparador' && (
        <ComparatorView
          compareTickers={compareTickers}
          onSetCompareTickers={onSetCompareTickers}
          liveQuotes={liveQuotes}
          onOpenSecurity={onOpenSecurity}
          density={density}
        />
      )}

      {activeTab === 'alertas' && (
        <AlertsView
          alerts={alerts}
          liveQuotes={liveQuotes}
          defaultTicker={alertDefaultTicker}
          onAddAlert={onAddAlert}
          onToggleAlert={onToggleAlert}
          onDeleteAlert={onDeleteAlert}
          onOpenSecurity={onOpenSecurity}
          onOpenComposer={onOpenComposer}
          density={density}
        />
      )}
    </div>
  );
}
