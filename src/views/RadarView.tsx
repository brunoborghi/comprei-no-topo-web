import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bookmark,
  Calendar,
  FileText,
  Landmark,
  Minus,
  Newspaper,
} from 'lucide-react';
import { EVENTS_DATA, FOCUS_INDICATORS, formatDateBr } from '../data/syntheticData';
import type { ActiveFilterChip, Asset, DensityMode, EventItem, ViewportMode } from '../types';
import {
  CntDetailOverlay,
  CntFilterBar,
  CntSectionCard,
  CntTabs,
} from '../components/DesignSystem';

type RadarTab = 'Todos' | 'Agenda' | 'Documentos' | 'Notícias' | 'Focus BCB';

export function RadarView({
  assets,
  watchlistIds,
  onToggleWatchlist,
  viewportMode,
  density,
  onOpenAsset,
}: {
  assets: Asset[];
  watchlistIds: string[];
  onToggleWatchlist: (eventId: string) => void;
  viewportMode: ViewportMode;
  density: DensityMode;
  onOpenAsset: (assetId: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<RadarTab>('Todos');
  const [search, setSearch] = useState('');
  const [onlySaved, setOnlySaved] = useState(false);
  const [impactFilter, setImpactFilter] = useState<'Todos' | EventItem['impact']>('Todos');
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [focusView, setFocusView] = useState<'comparativo' | 'diaria' | 'semanal'>('comparativo');

  const clearFilters = () => {
    setSearch('');
    setOnlySaved(false);
    setImpactFilter('Todos');
  };

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const list: ActiveFilterChip[] = [];
    if (impactFilter !== 'Todos') {
      list.push({
        id: 'impact',
        label: `Relevância: ${impactFilter}`,
        onRemove: () => setImpactFilter('Todos'),
      });
    }
    if (onlySaved) {
      list.push({
        id: 'saved',
        label: 'Apenas salvos',
        onRemove: () => setOnlySaved(false),
      });
    }
    return list;
  }, [impactFilter, onlySaved]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EVENTS_DATA.filter((ev) => {
      if (activeTab !== 'Todos' && activeTab !== 'Focus BCB' && ev.tab !== activeTab) return false;
      if (onlySaved && !watchlistIds.includes(ev.id)) return false;
      if (impactFilter !== 'Todos' && ev.impact !== impactFilter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        (ev.ticker || '').toLowerCase().includes(q) ||
        ev.source.toLowerCase().includes(q)
      );
    });
  }, [activeTab, impactFilter, onlySaved, search, watchlistIds]);

  const getTabIcon = (tab: EventItem['tab']) => {
    if (tab === 'Agenda') return <Calendar className="w-4 h-4 text-[var(--cnt-info)]" />;
    if (tab === 'Documentos') return <FileText className="w-4 h-4 text-[var(--cnt-accent)]" />;
    return <Newspaper className="w-4 h-4 text-[var(--cnt-positive)]" />;
  };

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-6'}>
      {/* Top Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CntTabs
          ariaLabel="Categorias do Radar"
          active={activeTab}
          onChange={setActiveTab}
          variant="underline"
          tabs={[
            { id: 'Todos', label: 'Todos', count: EVENTS_DATA.length },
            {
              id: 'Agenda',
              label: 'Agenda',
              count: EVENTS_DATA.filter((e) => e.tab === 'Agenda').length,
            },
            {
              id: 'Documentos',
              label: 'Documentos',
              count: EVENTS_DATA.filter((e) => e.tab === 'Documentos').length,
            },
            {
              id: 'Notícias',
              label: 'Notícias',
              count: EVENTS_DATA.filter((e) => e.tab === 'Notícias').length,
            },
            { id: 'Focus BCB', label: 'Focus BCB', count: FOCUS_INDICATORS.length },
          ]}
        />
      </div>

      {/* FOCUS BCB MACRO MODULE */}
      {(activeTab === 'Focus BCB' || activeTab === 'Todos') && (
        <CntSectionCard
          title="Expectativas de Mercado — Focus BCB"
          subtitle="Consulta pública oficial. Pesquisa diária (17/12/2026) distinguida do Boletim semanal (14/12/2026)."
          action={
            <div className="inline-flex p-1 rounded-[10px] bg-[var(--cnt-elevated)]">
              {(
                [
                  { id: 'comparativo', label: 'Diária vs Semanal' },
                  { id: 'diaria', label: 'Diária' },
                  { id: 'semanal', label: 'Semanal' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setFocusView(m.id)}
                  className={`min-h-[32px] px-2.5 rounded-[7px] text-xs font-semibold cursor-pointer ${
                    focusView === m.id
                      ? 'bg-[var(--cnt-card)] text-[var(--cnt-text-primary)] shadow-sm'
                      : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {FOCUS_INDICATORS.map((item) => {
              const formatVal = (n: number) =>
                item.unit === 'R$'
                  ? `R$ ${n.toFixed(2).replace('.', ',')}`
                  : `${n.toFixed(2).replace('.', ',')}%`;
              const diff26 = item.daily2026 - item.weekly2026;

              return (
                <div
                  key={item.id}
                  className="rounded-[14px] bg-[var(--cnt-elevated)]/45 border border-[var(--cnt-border-subtle)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-[var(--cnt-accent)]" />
                      <span className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        {item.indicator}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-medium inline-flex items-center gap-0.5 ${
                        item.trend4w === 'Alta'
                          ? 'text-[var(--cnt-warning)]'
                          : item.trend4w === 'Queda'
                            ? 'text-[var(--cnt-positive)]'
                            : 'text-[var(--cnt-text-secondary)]'
                      }`}
                    >
                      {item.trend4w === 'Alta' ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : item.trend4w === 'Queda' ? (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      ) : (
                        <Minus className="w-3.5 h-3.5" />
                      )}
                      {item.trend4w}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {(
                      [
                        { yr: '2026', d: item.daily2026, w: item.weekly2026 },
                        { yr: '2027', d: item.daily2027, w: item.weekly2027 },
                        { yr: '2028', d: item.daily2028, w: item.weekly2028 },
                      ] as const
                    ).map((col) => (
                      <div key={col.yr}>
                        <div className="text-[10px] text-[var(--cnt-text-secondary)]">{col.yr}</div>
                        <div className="text-sm font-semibold tnum text-[var(--cnt-text-primary)] mt-0.5">
                          {focusView === 'semanal' ? formatVal(col.w) : formatVal(col.d)}
                        </div>
                        {focusView === 'comparativo' && (
                          <div className="text-[10px] tnum text-[var(--cnt-text-secondary)]">
                            Sem. {formatVal(col.w)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-[var(--cnt-border-subtle)] flex items-center justify-between text-[11px] text-[var(--cnt-text-secondary)]">
                    <span>
                      {focusView === 'semanal'
                        ? 'Boletim 14/12'
                        : 'Pesquisa diária 17/12'}
                    </span>
                    <span className="tnum">
                      Δ26 {diff26 > 0 ? '+' : ''}
                      {diff26.toFixed(2).replace('.', ',')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </CntSectionCard>
      )}

      {/* EDITORIAL EVENTS / DOCUMENTS / NEWS FEED */}
      {activeTab !== 'Focus BCB' && (
        <div className="space-y-3.5">
          <CntFilterBar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Filtrar agenda, fatos relevantes ou notícias por ticker ou assunto..."
            chips={activeChips}
            onClearAll={clearFilters}
            resultLabel={`${filteredEvents.length} ${
              filteredEvents.length === 1 ? 'item' : 'itens'
            }`}
            panelTitle="Filtros da agenda e notícias"
            primarySlot={
              <button
                type="button"
                onClick={() => setOnlySaved((v) => !v)}
                aria-pressed={onlySaved}
                className={`min-h-[42px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  onlySaved
                    ? 'border-[var(--cnt-primary)] bg-[var(--cnt-primary)]/12 text-[var(--cnt-accent)]'
                    : 'border-[var(--cnt-border-subtle)] bg-[var(--cnt-card)] text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)]'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" fill={onlySaved ? 'currentColor' : 'none'} />
                <span>Salvos ({watchlistIds.length})</span>
              </button>
            }
            panelContent={
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                    Nível de relevância
                  </label>
                  <select
                    value={impactFilter}
                    onChange={(e) =>
                      setImpactFilter(e.target.value as 'Todos' | EventItem['impact'])
                    }
                    className="w-full min-h-[40px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
                  >
                    <option value="Todos">Todas as relevâncias</option>
                    <option value="Alto">Alto impacto</option>
                    <option value="Médio">Médio impacto</option>
                    <option value="Informativo">Informativo</option>
                  </select>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[var(--cnt-text-primary)] cursor-pointer select-none pb-2.5">
                  <input
                    type="checkbox"
                    checked={onlySaved}
                    onChange={(e) => setOnlySaved(e.target.checked)}
                    className="accent-[var(--cnt-primary)] w-4 h-4"
                  />
                  <span>Exibir apenas eventos salvos por mim</span>
                </label>
              </div>
            }
          />

          <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] divide-y divide-[var(--cnt-border-subtle)] overflow-hidden">
            {filteredEvents.length === 0 ? (
              <div className="py-12 px-4 text-center text-sm text-[var(--cnt-text-secondary)]">
                Nenhum item encontrado para os filtros aplicados.
              </div>
            ) : (
              filteredEvents.map((ev) => {
                const isSaved = watchlistIds.includes(ev.id);
                return (
                  <div
                    key={ev.id}
                    className={`px-4 sm:px-5 ${
                      density === 'compacta' ? 'py-3.5' : 'py-4'
                    } flex items-start justify-between gap-3 hover:bg-[var(--cnt-elevated)]/45 transition-colors`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-[10px] bg-[var(--cnt-elevated)] flex items-center justify-center shrink-0 mt-0.5">
                        {getTabIcon(ev.tab)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--cnt-text-secondary)]">
                          <span className="font-semibold text-[var(--cnt-accent)]">
                            {ev.ticker || ev.category}
                          </span>
                          <span>·</span>
                          <span>{ev.tab}</span>
                          <span>·</span>
                          <span className="tnum">{formatDateBr(ev.date)}</span>
                          <span>·</span>
                          <span>{ev.source}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--cnt-text-primary)] mt-1 leading-snug">
                          {ev.title}
                        </h3>
                        <p className="text-xs text-[var(--cnt-text-secondary)] mt-1 leading-relaxed">
                          {ev.summary}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleWatchlist(ev.id)}
                      aria-label={isSaved ? 'Remover dos salvos' : 'Salvar no radar'}
                      aria-pressed={isSaved}
                      className={`min-h-[40px] min-w-[40px] rounded-[10px] flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        isSaved
                          ? 'text-[var(--cnt-accent)] bg-[var(--cnt-primary)]/12'
                          : 'text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] hover:bg-[var(--cnt-elevated)]'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Event Detail Drawer */}
      <CntDetailOverlay
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        viewportMode={viewportMode}
        title={selectedEvent?.title || ''}
        subtitle={
          selectedEvent
            ? `${selectedEvent.tab} · ${selectedEvent.source} · ${formatDateBr(selectedEvent.date)}`
            : ''
        }
        footer={
          selectedEvent?.ticker ? (
            <button
              type="button"
              onClick={() => {
                const found = assets.find((a) => a.ticker === selectedEvent.ticker);
                setSelectedEvent(null);
                if (found) onOpenAsset(found.id);
              }}
              className="w-full min-h-[44px] rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
            >
              Ver posição de {selectedEvent.ticker} em Meus Ativos
            </button>
          ) : undefined
        }
      >
        {selectedEvent && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--cnt-text-secondary)]">
              <span>
                Categoria:{' '}
                <strong className="text-[var(--cnt-text-primary)]">{selectedEvent.category}</strong>
              </span>
              <span>·</span>
              <span>
                Relevância:{' '}
                <strong className="text-[var(--cnt-text-primary)]">{selectedEvent.impact}</strong>
              </span>
            </div>

            <p className="text-sm text-[var(--cnt-text-primary)] leading-relaxed">
              {selectedEvent.summary}
            </p>

            <div className="rounded-[14px] bg-[var(--cnt-elevated)]/60 border border-[var(--cnt-border-subtle)] p-4 text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
              {selectedEvent.details}
            </div>
          </div>
        )}
      </CntDetailOverlay>
    </div>
  );
}
