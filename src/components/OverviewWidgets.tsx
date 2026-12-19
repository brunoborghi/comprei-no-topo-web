import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CandlestickChart,
  Coins,
  Flame,
  Newspaper,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import {
  DIVIDEND_MATRIX,
  EVENTS_DATA,
  FOCUS_INDICATORS,
  formatBrl,
  formatDateBr,
  formatPct,
} from '../data/syntheticData';
import {
  MARKET_UNIVERSE_MAP,
  computeFundamentalChecklist,
  computePortfolioRiskMetrics,
  getEffectivePrice,
} from '../data/marketUniverse';
import { formatMarketPrice } from '../utils/technicalIndicators';
import type {
  Asset,
  LiveQuoteEntry,
  MarketNewsItem,
  PriceAlert,
  WorkspaceId,
} from '../types';
import {
  CntAssetLogo,
  CntMaskedValue,
  CntSectionCard,
  CntSparkline,
} from './DesignSystem';

const OVERVIEW_INDICES = [
  { symbol: '^BVSP', label: 'IBOVESPA', sub: 'B3' },
  { symbol: 'USDBRL=X', label: 'Dólar', sub: 'USD/BRL' },
  { symbol: '^GSPC', label: 'S&P 500', sub: 'EUA' },
  { symbol: 'IFIX', label: 'IFIX', sub: 'FIIs' },
];

export function ExecutiveKpiStrip({
  assets,
  alerts,
  liveQuotes,
  onNavigate,
}: {
  assets: Asset[];
  alerts: PriceAlert[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  onNavigate: (ws: WorkspaceId) => void;
}) {
  const stats = useMemo(() => {
    const totalBalance = assets.reduce((s, a) => s + a.balanceBrl, 0);
    const totalInvested = assets.reduce((s, a) => s + a.investedBrl, 0);
    const totalGain = totalBalance - totalInvested;
    const gainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;
    const totalDiv12m = DIVIDEND_MATRIX.reduce((s, r) => s + r.totalReceivedBrl, 0);
    const portfolioDy = totalBalance > 0 ? (totalDiv12m / totalBalance) * 100 : 0;

    let scoreSum = 0;
    let scoreCount = 0;
    for (const a of assets) {
      const sec = MARKET_UNIVERSE_MAP[a.ticker];
      if (!sec) continue;
      const eff = getEffectivePrice(sec, liveQuotes);
      scoreSum += computeFundamentalChecklist(sec, eff.price).score;
      scoreCount += 1;
    }
    const avgScore = scoreCount > 0 ? Math.round(scoreSum / scoreCount) : 82;
    const activeAlerts = alerts.filter((a) => a.active).length;

    return {
      totalBalance,
      totalInvested,
      totalGain,
      gainPct,
      totalDiv12m,
      portfolioDy,
      avgScore,
      activeAlerts,
    };
  }, [alerts, assets, liveQuotes]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
      <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
        <div className="flex items-center justify-between text-xs text-[var(--cnt-text-secondary)]">
          <span>Patrimônio total</span>
          <span className="tnum">{assets.length} ativos</span>
        </div>
        <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-[var(--cnt-text-primary)] tracking-tight">
          <CntMaskedValue value={formatBrl(stats.totalBalance)} />
        </div>
        <div className="mt-1 text-xs text-[var(--cnt-text-secondary)]">
          Aplicado:{' '}
          <strong className="text-[var(--cnt-text-primary)] font-medium">
            <CntMaskedValue value={formatBrl(stats.totalInvested, true)} placeholder="R$ •••" />
          </strong>
        </div>
      </div>

      <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
        <div className="flex items-center justify-between text-xs text-[var(--cnt-text-secondary)]">
          <span>Lucro acumulado</span>
          <span
            className={`tnum font-semibold ${
              stats.gainPct >= 0 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
            }`}
          >
            {formatPct(stats.gainPct)}
          </span>
        </div>
        <div
          className={`mt-1.5 text-xl sm:text-2xl font-semibold tracking-tight ${
            stats.totalGain >= 0 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
          }`}
        >
          <CntMaskedValue
            value={`${stats.totalGain >= 0 ? '+' : ''}${formatBrl(stats.totalGain)}`}
            placeholder="R$ ••••"
          />
        </div>
        <div className="mt-1 text-xs text-[var(--cnt-text-secondary)]">
          Ganho de capital + curva de renda fixa
        </div>
      </div>

      <button
        type="button"
        onClick={() => onNavigate('proventos')}
        className="text-left rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] p-4 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between text-xs text-[var(--cnt-text-secondary)]">
          <span>Proventos recebidos (12m)</span>
          <span className="tnum font-semibold text-[var(--cnt-accent)]">
            DY {stats.portfolioDy.toFixed(2)}%
          </span>
        </div>
        <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-[var(--cnt-text-primary)] tracking-tight">
          <CntMaskedValue value={formatBrl(stats.totalDiv12m)} />
        </div>
        <div className="mt-1 text-xs text-[var(--cnt-text-secondary)]">
          Média{' '}
          <strong className="text-[var(--cnt-text-primary)] font-medium">
            <CntMaskedValue value={formatBrl(stats.totalDiv12m / 12)} placeholder="R$ •••" />
          </strong>
          /mês
        </div>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('risco')}
        className="text-left rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] p-4 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between text-xs text-[var(--cnt-text-secondary)]">
          <span>Score fundamentalista médio</span>
          <span className="tnum text-[var(--cnt-info)] font-medium">
            {stats.activeAlerts} alertas ativos
          </span>
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-xl sm:text-2xl font-semibold tnum text-[var(--cnt-text-primary)] tracking-tight">
            {stats.avgScore}
          </span>
          <span className="text-xs text-[var(--cnt-text-secondary)]">/ 100 pts</span>
        </div>
        <div className="mt-1 text-xs text-[var(--cnt-positive)] font-medium">
          Qualidade fundamentalista sólida
        </div>
      </button>
    </div>
  );
}

export function PortfolioHealthRiskCard({
  assets,
  onNavigate,
}: {
  assets: Asset[];
  onNavigate: (ws: WorkspaceId) => void;
}) {
  const risk = useMemo(() => {
    const base = computePortfolioRiskMetrics(assets);
    const total = Math.max(1, assets.reduce((s, a) => s + a.balanceBrl, 0));
    const hhi = assets.reduce((s, a) => {
      const pct = (a.balanceBrl / total) * 100;
      return s + pct * pct;
    }, 0);
    const monthlyVolPct = base.annualVolatilityPct / Math.sqrt(12);
    const var95MonthlyPct = Number((1.645 * monthlyVolPct).toFixed(1));
    return { ...base, hhi, var95MonthlyPct };
  }, [assets]);

  const topInfo = useMemo(() => {
    const total = assets.reduce((s, a) => s + a.balanceBrl, 0);
    const sorted = [...assets].sort((a, b) => b.balanceBrl - a.balanceBrl);
    const topAsset = sorted[0] || null;
    const topWeight = topAsset && total > 0 ? (topAsset.balanceBrl / total) * 100 : 0;
    return { topAsset, topWeight };
  }, [assets]);

  const hhiStatus =
    risk.hhi < 1500
      ? { label: 'Bem diversificada', tone: 'text-[var(--cnt-positive)]' }
      : risk.hhi < 2500
        ? { label: 'Concentração moderada', tone: 'text-[var(--cnt-warning)]' }
        : { label: 'Alta concentração', tone: 'text-[var(--cnt-negative)]' };

  return (
    <CntSectionCard
      title="Saúde e Risco da Carteira"
      subtitle="Indicadores quantitativos de volatilidade, retorno ajustado ao risco e diversificação."
      action={
        <button
          type="button"
          onClick={() => onNavigate('risco')}
          className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <span>Abrir Risco</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      }
      className="h-full flex flex-col justify-between"
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-[12px] bg-[var(--cnt-elevated)]/45 border border-[var(--cnt-border-subtle)] p-3">
          <div className="text-[11px] text-[var(--cnt-text-secondary)]">Volatilidade anual</div>
          <div className="text-lg font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
            {risk.annualVolatilityPct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Abaixo do IBOV (18,2%)
          </div>
        </div>

        <div className="rounded-[12px] bg-[var(--cnt-elevated)]/45 border border-[var(--cnt-border-subtle)] p-3">
          <div className="text-[11px] text-[var(--cnt-text-secondary)]">Índice de Sharpe</div>
          <div className="text-lg font-semibold tnum text-[var(--cnt-positive)] mt-1">
            {risk.sharpeRatio.toFixed(2)}
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Retorno eficiente p/ risco
          </div>
        </div>

        <div className="rounded-[12px] bg-[var(--cnt-elevated)]/45 border border-[var(--cnt-border-subtle)] p-3">
          <div className="text-[11px] text-[var(--cnt-text-secondary)]">Beta vs IBOV</div>
          <div className="text-lg font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
            {risk.portfolioBeta.toFixed(2)}
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Carteira defensiva
          </div>
        </div>

        <div className="rounded-[12px] bg-[var(--cnt-elevated)]/45 border border-[var(--cnt-border-subtle)] p-3">
          <div className="text-[11px] text-[var(--cnt-text-secondary)]">Índice HHI</div>
          <div className="text-lg font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
            {Math.round(risk.hhi)}
          </div>
          <div className={`text-[11px] font-medium mt-0.5 ${hhiStatus.tone}`}>
            {hhiStatus.label}
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3.5 border-t border-[var(--cnt-border-subtle)] space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[var(--cnt-text-secondary)]">VaR Mensal (95%)</span>
          <span className="tnum font-semibold text-[var(--cnt-warning)]">
            -{risk.var95MonthlyPct.toFixed(1)}%
          </span>
        </div>
        {topInfo.topAsset && (
          <div className="flex items-center justify-between">
            <span className="text-[var(--cnt-text-secondary)]">Maior posição individual</span>
            <span className="tnum font-semibold text-[var(--cnt-text-primary)]">
              {topInfo.topAsset.ticker} ({topInfo.topWeight.toFixed(1)}%)
            </span>
          </div>
        )}
      </div>
    </CntSectionCard>
  );
}

export function MoversAndTopPositionsGrid({
  assets,
  liveQuotes,
  onOpenAsset,
  onNavigate,
}: {
  assets: Asset[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  onOpenAsset: (ticker: string) => void;
  onNavigate: (ws: WorkspaceId) => void;
}) {
  const totalBalance = useMemo(
    () => assets.reduce((s, a) => s + a.balanceBrl, 0),
    [assets],
  );

  const movers = useMemo(() => {
    const withChange = assets
      .filter(
        (a) =>
          !a.customProductId &&
          a.assetClass !== 'Previdência / Outros' &&
          a.assetClass !== 'Tesouro',
      )
      .map((a) => {
        const live = liveQuotes[a.ticker];
        const dayPct =
          live?.changePct !== null && live?.changePct !== undefined
            ? live.changePct
            : a.priceChangePct / 10;
        return { asset: a, dayPct };
      });
    const sorted = [...withChange].sort((a, b) => b.dayPct - a.dayPct);
    const gainers = sorted.slice(0, 3);
    const losers = [...withChange].sort((a, b) => a.dayPct - b.dayPct).slice(0, 3);
    return { gainers, losers };
  }, [assets, liveQuotes]);

  const topPositions = useMemo(
    () => [...assets].sort((a, b) => b.balanceBrl - a.balanceBrl).slice(0, 5),
    [assets],
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <CntSectionCard
        title="Maiores Altas e Baixas da Carteira"
        subtitle="Oscilação diária acompanhada via Yahoo Finance para seus ativos de bolsa."
        action={
          <button
            type="button"
            onClick={() => onNavigate('mercado')}
            className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Mercado ao Vivo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cnt-positive)]">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Maiores altas</span>
            </div>
            <div className="space-y-1.5">
              {movers.gainers.map(({ asset, dayPct }) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => onOpenAsset(asset.ticker)}
                  className="w-full rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 hover:border-[var(--cnt-border-strong)] px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CntAssetLogo
                      ticker={asset.ticker}
                      code={asset.brandCode}
                      bg={asset.brandBg}
                      fg={asset.brandFg}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--cnt-text-primary)] truncate">
                        {asset.ticker}
                      </div>
                      <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                        {asset.sector}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold tnum shrink-0 ${
                      dayPct >= 0 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                    }`}
                  >
                    {formatPct(dayPct)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cnt-negative)]">
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Maiores quedas / pressão</span>
            </div>
            <div className="space-y-1.5">
              {movers.losers.map(({ asset, dayPct }) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => onOpenAsset(asset.ticker)}
                  className="w-full rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 hover:border-[var(--cnt-border-strong)] px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CntAssetLogo
                      ticker={asset.ticker}
                      code={asset.brandCode}
                      bg={asset.brandBg}
                      fg={asset.brandFg}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--cnt-text-primary)] truncate">
                        {asset.ticker}
                      </div>
                      <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                        {asset.sector}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold tnum shrink-0 ${
                      dayPct >= 0 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                    }`}
                  >
                    {formatPct(dayPct)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </CntSectionCard>

      <CntSectionCard
        title="Principais Posições"
        subtitle="Maiores pesos atuais no patrimônio consolidado."
        action={
          <button
            type="button"
            onClick={() => onNavigate('ativos')}
            className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Ver todos ({assets.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        }
      >
        <div className="divide-y divide-[var(--cnt-border-subtle)]">
          {topPositions.map((asset) => {
            const weight = totalBalance > 0 ? (asset.balanceBrl / totalBalance) * 100 : 0;
            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => onOpenAsset(asset.ticker)}
                className="w-full py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:bg-[var(--cnt-elevated)]/30 rounded-[10px] px-1.5 -mx-1.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <CntAssetLogo
                    ticker={asset.ticker}
                    code={asset.brandCode}
                    bg={asset.brandBg}
                    fg={asset.brandFg}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        {asset.ticker}
                      </span>
                      <span className="text-[11px] tnum text-[var(--cnt-text-secondary)]">
                        · {weight.toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-xs text-[var(--cnt-text-secondary)] truncate">
                      {asset.name}
                    </div>
                  </div>
                </div>

                <div className="hidden sm:block shrink-0">
                  <CntSparkline
                    data={asset.sparkline}
                    positive={asset.priceChangePct >= 0}
                    width={48}
                    height={20}
                  />
                </div>

                <div className="text-right shrink-0">
                  <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
                    <CntMaskedValue value={formatBrl(asset.balanceBrl)} placeholder="R$ ••••" />
                  </div>
                  <div
                    className={`text-[11px] tnum font-medium ${
                      asset.priceChangePct >= 0
                        ? 'text-[var(--cnt-positive)]'
                        : 'text-[var(--cnt-negative)]'
                    }`}
                  >
                    {formatPct(asset.priceChangePct)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </CntSectionCard>
    </div>
  );
}

export function MarketIndicesAndNewsRow({
  assets,
  onNavigate,
  onOpenLiveChart,
}: {
  assets: Asset[];
  onNavigate: (ws: WorkspaceId) => void;
  onOpenLiveChart: (ticker: string) => void;
}) {
  const [indices, setIndices] = useState<Record<string, LiveQuoteEntry>>({});
  const [headlines, setHeadlines] = useState<MarketNewsItem[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const syms = OVERVIEW_INDICES.map((i) => i.symbol).join(',');
        const qRes = await apiFetch(`/api/market/quotes?tickers=${encodeURIComponent(syms)}`);
        if (qRes.ok && active) {
          const qJson = (await qRes.json()) as { quotes?: Record<string, LiveQuoteEntry> };
          if (qJson.quotes) setIndices(qJson.quotes);
        }
      } catch {
        // silent fallback
      }

      try {
        const tickers = assets
          .filter((a) => !a.customProductId && a.assetClass !== 'Previdência / Outros')
          .slice(0, 6)
          .map((a) => a.ticker)
          .join(',');
        const nRes = await apiFetch(`/api/market/news?tickers=${encodeURIComponent(tickers)}`);
        if (nRes.ok && active) {
          const nJson = (await nRes.json()) as { items?: MarketNewsItem[] };
          if (nJson.items && nJson.items.length > 0) {
            setHeadlines(nJson.items.slice(0, 3));
          }
        }
      } catch {
        // silent fallback
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [assets]);

  const ipca = FOCUS_INDICATORS.find((f) => f.id === 'ipca');
  const selic = FOCUS_INDICATORS.find((f) => f.id === 'selic');

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <CntSectionCard
        title="Pulso de Mercado e Focus BCB"
        subtitle="Índices ao vivo e expectativas macroeconômicas do Banco Central."
        action={
          <button
            type="button"
            onClick={() => onNavigate('mercado')}
            className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <CandlestickChart className="w-3.5 h-3.5" />
            <span>Gráficos</span>
          </button>
        }
        className="xl:col-span-5"
      >
        <div className="grid grid-cols-2 gap-2.5">
          {OVERVIEW_INDICES.map((idx) => {
            const q = indices[idx.symbol];
            const up = (q?.changePct ?? 0) >= 0;
            return (
              <button
                key={idx.symbol}
                type="button"
                onClick={() => onOpenLiveChart(idx.symbol)}
                className="text-left rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/30 hover:border-[var(--cnt-primary)]/60 p-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] text-[var(--cnt-text-secondary)]">
                  <span className="font-semibold text-[var(--cnt-text-primary)]">{idx.label}</span>
                  <span>{idx.sub}</span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-1 tnum">
                  <span className="text-xs sm:text-sm font-semibold text-[var(--cnt-text-primary)]">
                    {q ? formatMarketPrice(q.price, q.currency, idx.symbol) : '—'}
                  </span>
                  {q?.changePct !== null && q?.changePct !== undefined && (
                    <span
                      className={`text-[11px] font-semibold ${
                        up ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-negative)]'
                      }`}
                    >
                      {up ? '+' : ''}
                      {q.changePct.toFixed(2)}%
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-3.5 pt-3 border-t border-[var(--cnt-border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3 tnum">
            {selic && (
              <span className="text-[var(--cnt-text-secondary)]">
                Focus Selic 26:{' '}
                <strong className="text-[var(--cnt-text-primary)]">
                  {selic.weekly2026.toFixed(2)}%
                </strong>
              </span>
            )}
            {ipca && (
              <span className="text-[var(--cnt-text-secondary)]">
                IPCA 26:{' '}
                <strong className="text-[var(--cnt-text-primary)]">
                  {ipca.weekly2026.toFixed(2)}%
                </strong>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('noticias')}
            className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline cursor-pointer"
          >
            Boletim completo →
          </button>
        </div>
      </CntSectionCard>

      <CntSectionCard
        title="Últimas Notícias e Fatos Relevantes"
        subtitle="Manchetes recentes do mercado e ativos monitorados."
        action={
          <button
            type="button"
            onClick={() => onNavigate('noticias')}
            className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Newspaper className="w-3.5 h-3.5" />
            <span>Ver central</span>
          </button>
        }
        className="xl:col-span-7"
      >
        <div className="divide-y divide-[var(--cnt-border-subtle)]">
          {headlines.length > 0
            ? headlines.map((item) => (
                <a
                  key={item.id}
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block py-2.5 first:pt-0 last:pb-0 group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--cnt-text-primary)] group-hover:text-[var(--cnt-accent)] transition-colors line-clamp-1">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5 flex items-center gap-2">
                        <span>{item.publisher}</span>
                        <span>·</span>
                        <span>{item.category}</span>
                        {item.relatedTickers.length > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-[var(--cnt-text-primary)]">
                              {item.relatedTickers.slice(0, 3).join(', ')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--cnt-text-secondary)] group-hover:text-[var(--cnt-accent)] shrink-0 mt-1" />
                  </div>
                </a>
              ))
            : EVENTS_DATA.slice(0, 3).map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onNavigate('noticias')}
                  className="w-full text-left py-2.5 first:pt-0 last:pb-0 group cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--cnt-text-primary)] group-hover:text-[var(--cnt-accent)] transition-colors line-clamp-1">
                        {ev.title}
                      </div>
                      <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
                        {ev.source} · {formatDateBr(ev.date)}
                        {ev.ticker ? ` · ${ev.ticker}` : ''}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--cnt-text-secondary)] group-hover:text-[var(--cnt-accent)] shrink-0 mt-1" />
                  </div>
                </button>
              ))}
        </div>
      </CntSectionCard>
    </div>
  );
}

export function OperationalTriad({
  assets,
  alerts,
  onNavigate,
}: {
  assets: Asset[];
  alerts: PriceAlert[];
  onNavigate: (ws: WorkspaceId) => void;
}) {
  const totalBalance = useMemo(
    () => assets.reduce((s, a) => s + a.balanceBrl, 0),
    [assets],
  );
  const totalAnnounced = useMemo(
    () => DIVIDEND_MATRIX.reduce((s, r) => s + r.totalAnnouncedBrl, 0),
    [],
  );

  const fireTargetCapital = (10000 * 12) / 0.072;
  const fireProgressPct = Math.min(100, (totalBalance / fireTargetCapital) * 100);
  const activeAlerts = alerts.filter((a) => a.active);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
      <button
        type="button"
        onClick={() => onNavigate('fire')}
        className="group text-left rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] p-4 transition-colors cursor-pointer space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cnt-accent)]">
            <Flame className="w-3.5 h-3.5" />
            <span>Progresso FIRE</span>
          </span>
          <ArrowRight className="w-4 h-4 text-[var(--cnt-text-secondary)] group-hover:text-[var(--cnt-accent)] transition-colors" />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-semibold tnum text-[var(--cnt-text-primary)]">
            {fireProgressPct.toFixed(1)}% da meta
          </span>
          <span className="text-[11px] text-[var(--cnt-text-secondary)]">R$ 10k/mês</span>
        </div>
        <div className="h-1.5 rounded-full bg-[var(--cnt-elevated)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--cnt-primary)]"
            style={{ width: `${fireProgressPct}%` }}
          />
        </div>
        <p className="text-xs text-[var(--cnt-text-secondary)]">
          Simule aportes mensais, cenários e efeito Bola de Neve
        </p>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('proventos')}
        className="group text-left rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] p-4 transition-colors cursor-pointer space-y-2"
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cnt-info)]">
            <Coins className="w-3.5 h-3.5" />
            <span>Próximos proventos</span>
          </span>
          <ArrowRight className="w-4 h-4 text-[var(--cnt-text-secondary)] group-hover:text-[var(--cnt-accent)] transition-colors" />
        </div>
        <div className="text-lg font-semibold text-[var(--cnt-text-primary)]">
          <CntMaskedValue value={formatBrl(totalAnnounced)} placeholder="R$ •••" />{' '}
          <span className="text-xs font-normal text-[var(--cnt-text-secondary)]">anunciados</span>
        </div>
        <p className="text-xs text-[var(--cnt-text-secondary)]">
          ITUB4 e WEGE3 com data-com confirmada · separados do recebido
        </p>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('explorar')}
        className="group text-left rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-border-strong)] p-4 transition-colors cursor-pointer space-y-2"
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cnt-positive)]">
            <Bell className="w-3.5 h-3.5" />
            <span>Alertas monitorados</span>
          </span>
          <ArrowRight className="w-4 h-4 text-[var(--cnt-text-secondary)] group-hover:text-[var(--cnt-accent)] transition-colors" />
        </div>
        <div className="text-lg font-semibold tnum text-[var(--cnt-text-primary)]">
          {activeAlerts.length} gatilho(s) ativos
        </div>
        <p className="text-xs text-[var(--cnt-text-secondary)] truncate">
          {activeAlerts.length > 0
            ? activeAlerts
                .slice(0, 3)
                .map((a) => `${a.ticker} (${a.targetValue})`)
                .join(' · ')
            : 'Configure alertas por preço-alvo, Bazin ou P/VP'}
        </p>
      </button>
    </div>
  );
}
