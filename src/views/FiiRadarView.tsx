import React, { useMemo, useState } from 'react';
import { CandlestickChart, GitCompare, Plus } from 'lucide-react';
import { formatCurrency } from '../data/syntheticData';
import {
  MARKET_UNIVERSE,
  computeFundamentalChecklist,
  getEffectivePrice,
} from '../data/marketUniverse';
import type {
  ActiveFilterChip,
  Asset,
  DensityMode,
  LiveQuoteEntry,
  TransactionType,
  ViewportMode,
} from '../types';
import { CntAssetLogo, CntFilterBar } from '../components/DesignSystem';

export function FiiRadarView({
  assets,
  liveQuotes,
  compareTickers,
  onToggleCompare,
  onOpenSecurity,
  onOpenLiveChart,
  onOpenComposer,
  viewportMode,
  density,
}: {
  assets: Asset[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  compareTickers: string[];
  onToggleCompare: (ticker: string) => void;
  onOpenSecurity: (ticker: string) => void;
  onOpenLiveChart: (ticker: string) => void;
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType }) => void;
  viewportMode: ViewportMode;
  density: DensityMode;
}) {
  const isMobile = viewportMode === 'mobile';
  const [search, setSearch] = useState('');
  const [tipoFilter, setTipoFilter] = useState<'Todos' | 'Tijolo' | 'Papel'>('Todos');
  const [segFilter, setSegFilter] = useState<string>('Todos');
  const [minDy, setMinDy] = useState<string>('');
  const [onlyBelowVp, setOnlyBelowVp] = useState(false);

  const ownedSet = useMemo(() => new Set(assets.map((a) => a.ticker)), [assets]);

  const clearAllFilters = () => {
    setSearch('');
    setTipoFilter('Todos');
    setSegFilter('Todos');
    setMinDy('');
    setOnlyBelowVp(false);
  };

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const list: ActiveFilterChip[] = [];
    if (tipoFilter !== 'Todos') {
      list.push({
        id: 'tipo',
        label: `Tipo: ${tipoFilter}`,
        onRemove: () => setTipoFilter('Todos'),
      });
    }
    if (segFilter !== 'Todos') {
      list.push({
        id: 'seg',
        label: `Segmento: ${segFilter}`,
        onRemove: () => setSegFilter('Todos'),
      });
    }
    if (minDy) {
      list.push({
        id: 'dy',
        label: `DY ≥ ${minDy}%`,
        onRemove: () => setMinDy(''),
      });
    }
    if (onlyBelowVp) {
      list.push({
        id: 'pvp',
        label: 'P/VP < 1,00',
        onRemove: () => setOnlyBelowVp(false),
      });
    }
    return list;
  }, [minDy, onlyBelowVp, segFilter, tipoFilter]);

  const fiis = useMemo(() => {
    const q = search.trim().toLowerCase();
    const dyFloor = minDy ? Number(minDy) : null;

    return MARKET_UNIVERSE.filter((s) => s.assetClass === 'FIIs' && s.fiiMetrics)
      .map((sec) => {
        const eff = getEffectivePrice(sec, liveQuotes);
        const fm = sec.fiiMetrics!;
        const pvp = Number((eff.price / fm.vpPorCota).toFixed(2));
        const check = computeFundamentalChecklist(sec, eff.price);
        return { sec, eff, fm, pvp, check };
      })
      .filter(({ sec, fm, pvp }) => {
        if (tipoFilter !== 'Todos' && fm.tipoFii !== tipoFilter) return false;
        if (segFilter !== 'Todos' && fm.segmentoFii !== segFilter) return false;
        if (onlyBelowVp && pvp >= 1.0) return false;
        if (dyFloor !== null && (sec.fundamentals.dy12m === null || sec.fundamentals.dy12m < dyFloor)) {
          return false;
        }
        if (
          q &&
          !sec.ticker.toLowerCase().includes(q) &&
          !sec.name.toLowerCase().includes(q) &&
          !fm.segmentoFii.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
  }, [liveQuotes, minDy, onlyBelowVp, search, segFilter, tipoFilter]);

  const avgDy = useMemo(() => {
    if (!fiis.length) return 0;
    return fiis.reduce((s, f) => s + (f.sec.fundamentals.dy12m || 0), 0) / fiis.length;
  }, [fiis]);

  const belowVpCount = useMemo(() => fiis.filter((f) => f.pvp < 1).length, [fiis]);

  const avgVacancy = useMemo(() => {
    const tijolos = fiis.filter((f) => f.fm.vacanciaFisicaPct !== null);
    if (!tijolos.length) return null;
    return (
      tijolos.reduce((s, f) => s + (f.fm.vacanciaFisicaPct || 0), 0) / tijolos.length
    );
  }, [fiis]);

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-5'}>
      {/* Summary Strip */}
      <div className={isMobile ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-1 sm:grid-cols-3 gap-3.5'}>
        <div
          className={`rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] ${
            isMobile ? 'col-span-2 p-3.5' : 'p-4'
          }`}
        >
          <div className="text-xs text-[var(--cnt-text-secondary)]">DY médio (12m) da seleção</div>
          <div className="text-2xl font-semibold tnum text-[var(--cnt-positive)] mt-1">
            {avgDy.toFixed(2)}%
          </div>
          <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
            Rendimentos mensais isentos de IR para PF
          </div>
        </div>

        <div className={`rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] ${isMobile ? 'p-3.5' : 'p-4'}`}>
          <div className="text-xs text-[var(--cnt-text-secondary)]">P/VP &lt; 1,00</div>
          <div className="text-xl sm:text-2xl font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
            {belowVpCount}{' '}
            <span className="text-xs sm:text-sm font-normal text-[var(--cnt-text-secondary)]">
              de {fiis.length}
            </span>
          </div>
          {!isMobile && (
            <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
              Negociando com desconto sobre o patrimônio
            </div>
          )}
        </div>

        <div className={`rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] ${isMobile ? 'p-3.5' : 'p-4'}`}>
          <div className="text-xs text-[var(--cnt-text-secondary)]">Vacância (Tijolo)</div>
          <div className="text-xl sm:text-2xl font-semibold tnum text-[var(--cnt-text-primary)] mt-1">
            {avgVacancy !== null ? `${avgVacancy.toFixed(1)}%` : 'N/D'}
          </div>
          {!isMobile && (
            <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
              Fundos de papel não possuem vacância física
            </div>
          )}
        </div>
      </div>

      {/* Unified Lean Filter Bar */}
      <CntFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Buscar FII por ticker, nome ou segmento..."
        chips={activeChips}
        onClearAll={clearAllFilters}
        resultLabel={`${fiis.length} ${fiis.length === 1 ? 'fundo' : 'fundos'}`}
        panelTitle="Filtros de Fundos Imobiliários"
        primarySlot={
          <div className="inline-flex p-1 rounded-[10px] bg-[var(--cnt-elevated)]">
            {(['Todos', 'Tijolo', 'Papel'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTipoFilter(t)}
                className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold cursor-pointer ${
                  tipoFilter === t
                    ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                    : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        }
        panelContent={
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                  Segmento imobiliário
                </label>
                <select
                  value={segFilter}
                  onChange={(e) => setSegFilter(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                >
                  <option value="Todos">Todos os segmentos</option>
                  <option value="Logística">Logística</option>
                  <option value="Shoppings">Shoppings</option>
                  <option value="Papel / CRI">Papel / CRI</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                  Dividend Yield mínimo (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  placeholder="Ex: 9.0"
                  value={minDy}
                  onChange={(e) => setMinDy(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs tnum text-[var(--cnt-text-primary)] outline-none"
                />
              </div>

              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--cnt-text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyBelowVp}
                    onChange={(e) => setOnlyBelowVp(e.target.checked)}
                    className="accent-[var(--cnt-primary)] w-4 h-4"
                  />
                  <span>Apenas abaixo do VP (P/VP &lt; 1,00)</span>
                </label>
              </div>
            </div>
          </div>
        }
      />

      {/* FII Results — Native Mobile Cards vs Desktop Table */}
      {isMobile ? (
        <div className="space-y-3">
          {fiis.length === 0 ? (
            <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] py-10 px-4 text-center text-sm text-[var(--cnt-text-secondary)]">
              Nenhum fundo imobiliário encontrado com esses critérios.
            </div>
          ) : (
            fiis.map(({ sec, eff, fm, pvp, check }) => {
              const isCompared = compareTickers.includes(sec.ticker);
              const isOwned = ownedSet.has(sec.ticker);
              return (
                <div
                  key={sec.ticker}
                  className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-3.5 space-y-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenSecurity(sec.ticker)}
                    className="w-full flex items-center justify-between gap-2.5 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CntAssetLogo
                        ticker={sec.ticker}
                        code={sec.brandCode}
                        bg={sec.brandBg}
                        fg={sec.brandFg}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                            {sec.ticker}
                          </span>
                          {isOwned && (
                            <span className="text-[10px] font-medium text-[var(--cnt-accent)]">
                              · Carteira
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--cnt-text-secondary)] truncate">
                          {fm.tipoFii} · {fm.segmentoFii}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tnum">
                      <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        {formatCurrency(eff.price, 'BRL')}
                      </div>
                      <div className="text-[11px] font-semibold text-[var(--cnt-accent)]">
                        {check.evaluatedCount ? check.score + '/100' : 'Referência · sem score'}
                      </div>
                    </div>
                  </button>

                  <div className="grid grid-cols-2 gap-2 rounded-[12px] bg-[var(--cnt-surface)] border border-[var(--cnt-border-subtle)] p-2.5 text-xs tnum">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[var(--cnt-text-secondary)]">P/VP</span>
                      <span
                        className={`font-semibold ${
                          pvp < 1 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-text-primary)]'
                        }`}
                      >
                        {pvp.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[var(--cnt-text-secondary)]">DY 12m</span>
                      <span className="font-semibold text-[var(--cnt-positive)]">
                        {sec.fundamentals.dy12m?.toFixed(2)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[var(--cnt-text-secondary)]">Últ. Rend.</span>
                      <span className="font-semibold text-[var(--cnt-text-primary)]">
                        {formatCurrency(fm.ultimoRendimento, 'BRL')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[var(--cnt-text-secondary)]">Vacância</span>
                      <span className="font-semibold text-[var(--cnt-text-primary)]">
                        {fm.vacanciaFisicaPct !== null ? `${fm.vacanciaFisicaPct.toFixed(1)}%` : 'N/D'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[var(--cnt-text-secondary)] tnum px-0.5">
                    <span>VP/Cota: {formatCurrency(fm.vpPorCota, 'BRL')}</span>
                    <span>Liq: R$ {fm.liquidezDiariaM.toFixed(1)}M/dia</span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenLiveChart(sec.ticker)}
                      className="min-h-[40px] px-2 rounded-[10px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CandlestickChart className="w-3.5 h-3.5 text-[var(--cnt-accent)]" />
                      <span>Gráfico</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleCompare(sec.ticker)}
                      className={`min-h-[40px] px-2 rounded-[10px] border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        isCompared
                          ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/14 text-[var(--cnt-accent)] font-semibold'
                          : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] text-[var(--cnt-text-primary)]'
                      }`}
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                      <span>{isCompared ? 'Na lista' : 'Comparar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenComposer({ ticker: sec.ticker, type: 'Compra' })}
                      className="min-h-[40px] px-2 rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Lançar</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] overflow-x-auto">
          <table className="w-full min-w-[980px] text-xs">
            <thead>
              <tr className="border-b border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/45 text-[var(--cnt-text-secondary)]">
                <th className="text-left font-medium py-3 px-4">Fundo</th>
                <th className="text-right font-medium py-3 px-2">Cotação</th>
                <th className="text-right font-medium py-3 px-2">VP / Cota</th>
                <th className="text-right font-medium py-3 px-2">P/VP</th>
                <th className="text-right font-medium py-3 px-2">DY 12m</th>
                <th className="text-right font-medium py-3 px-2">Últ. Rend.</th>
                <th className="text-right font-medium py-3 px-2">Vacância</th>
                <th className="text-right font-medium py-3 px-2">Cap Rate</th>
                <th className="text-right font-medium py-3 px-2">Liquidez/dia</th>
                <th className="text-right font-medium py-3 px-2">PL</th>
                <th className="text-right font-medium py-3 px-2">Score</th>
                <th className="text-right font-medium py-3 px-4">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
              {fiis.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-sm text-[var(--cnt-text-secondary)]">
                    Nenhum fundo imobiliário encontrado com esses critérios.
                  </td>
                </tr>
              ) : (
                fiis.map(({ sec, eff, fm, pvp, check }) => {
                  const isCompared = compareTickers.includes(sec.ticker);
                  const isOwned = ownedSet.has(sec.ticker);
                  return (
                    <tr
                      key={sec.ticker}
                      className="hover:bg-[var(--cnt-elevated)]/45 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenSecurity(sec.ticker)}
                          className="flex items-center gap-2.5 text-left cursor-pointer group"
                        >
                          <CntAssetLogo
                            ticker={sec.ticker}
                            code={sec.brandCode}
                            bg={sec.brandBg}
                            fg={sec.brandFg}
                            size="sm"
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-[var(--cnt-text-primary)] group-hover:text-[var(--cnt-accent)]">
                                {sec.ticker}
                              </span>
                              {isOwned && (
                                <span className="text-[10px] font-medium text-[var(--cnt-accent)]">
                                  · Carteira
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                              {fm.tipoFii} · {fm.segmentoFii}
                            </div>
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-[var(--cnt-text-primary)]">
                        {formatCurrency(eff.price, 'BRL')}
                      </td>
                      <td className="py-3 px-2 text-right text-[var(--cnt-text-secondary)]">
                        {formatCurrency(fm.vpPorCota, 'BRL')}
                      </td>
                      <td
                        className={`py-3 px-2 text-right font-semibold ${
                          pvp < 1 ? 'text-[var(--cnt-positive)]' : 'text-[var(--cnt-text-primary)]'
                        }`}
                      >
                        {pvp.toFixed(2)}
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-[var(--cnt-positive)]">
                        {sec.fundamentals.dy12m?.toFixed(2)}%
                      </td>
                      <td className="py-3 px-2 text-right text-[var(--cnt-text-primary)]">
                        {formatCurrency(fm.ultimoRendimento, 'BRL')}
                      </td>
                      <td className="py-3 px-2 text-right text-[var(--cnt-text-primary)]">
                        {fm.vacanciaFisicaPct !== null ? `${fm.vacanciaFisicaPct.toFixed(1)}%` : 'N/D'}
                      </td>
                      <td className="py-3 px-2 text-right text-[var(--cnt-text-primary)]">
                        {fm.capRatePct !== null ? `${fm.capRatePct.toFixed(1)}%` : 'N/D'}
                      </td>
                      <td className="py-3 px-2 text-right text-[var(--cnt-text-secondary)]">
                        R$ {fm.liquidezDiariaM.toFixed(1)}M
                      </td>
                      <td className="py-3 px-2 text-right text-[var(--cnt-text-secondary)]">
                        R$ {fm.patrimonioLiquidoBi.toFixed(2)}B
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-[var(--cnt-accent)]">
                        {check.evaluatedCount ? check.score : 'N/D'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenLiveChart(sec.ticker)}
                            title={`Abrir gráfico ao vivo de ${sec.ticker}`}
                            className="min-h-[30px] px-2 rounded-[7px] border border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-accent)] hover:border-[var(--cnt-border-strong)] inline-flex items-center cursor-pointer"
                          >
                            <CandlestickChart className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleCompare(sec.ticker)}
                            className={`min-h-[30px] px-2 rounded-[7px] border cursor-pointer ${
                              isCompared
                                ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/15 text-[var(--cnt-accent)]'
                                : 'border-[var(--cnt-border-subtle)] text-[var(--cnt-text-secondary)]'
                            }`}
                            title="Comparar"
                          >
                            <GitCompare className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenComposer({ ticker: sec.ticker, type: 'Compra' })}
                            className="min-h-[30px] px-2.5 rounded-[7px] bg-[var(--cnt-primary)]/14 hover:bg-[var(--cnt-primary)] hover:text-white text-[var(--cnt-accent)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Lançar</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
