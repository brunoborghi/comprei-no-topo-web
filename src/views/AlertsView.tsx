import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  MARKET_UNIVERSE,
  MARKET_UNIVERSE_MAP,
  evaluatePriceAlert,
} from '../data/marketUniverse';
import type {
  AlertRuleType,
  DensityMode,
  LiveQuoteEntry,
  PriceAlert,
  TransactionType,
} from '../types';
import { CntAssetLogo, CntSectionCard } from '../components/DesignSystem';

const RULE_LABELS: Record<AlertRuleType, string> = {
  below_price: 'Cotação abaixo de',
  above_price: 'Cotação acima de',
  below_bazin: 'Abaixo do Teto Bazin (DY%)',
  below_graham: 'Abaixo do Valor Graham',
  pvp_below: 'P/VP abaixo de',
};

export function AlertsView({
  alerts,
  liveQuotes,
  defaultTicker,
  onAddAlert,
  onToggleAlert,
  onDeleteAlert,
  onOpenSecurity,
  onOpenComposer,
  density,
}: {
  alerts: PriceAlert[];
  liveQuotes: Record<string, LiveQuoteEntry>;
  defaultTicker?: string | null;
  onAddAlert: (alert: PriceAlert) => void;
  onToggleAlert: (id: string) => void;
  onDeleteAlert: (id: string) => void;
  onOpenSecurity: (ticker: string) => void;
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType }) => void;
  density: DensityMode;
}) {
  const [ticker, setTicker] = useState<string>(defaultTicker || 'ITUB4');
  const [ruleType, setRuleType] = useState<AlertRuleType>('below_price');
  const [targetValue, setTargetValue] = useState<string>('35.00');
  const [note, setNote] = useState<string>('');

  React.useEffect(() => {
    if (defaultTicker && MARKET_UNIVERSE_MAP[defaultTicker]) {
      setTicker(defaultTicker);
      const sec = MARKET_UNIVERSE_MAP[defaultTicker];
      setTargetValue((sec.referencePrice * 0.95).toFixed(2));
    }
  }, [defaultTicker]);

  const evaluated = useMemo(() => {
    return alerts.map((a) => ({
      alert: a,
      sec: MARKET_UNIVERSE_MAP[a.ticker],
      evalRes: evaluatePriceAlert(a, liveQuotes),
    }));
  }, [alerts, liveQuotes]);

  const triggeredList = evaluated.filter((e) => e.alert.active && e.evalRes.triggered);
  const monitoringList = evaluated.filter((e) => !e.alert.active || !e.evalRes.triggered);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(targetValue.replace(',', '.')) || 0;
    if (!ticker || (ruleType !== 'below_graham' && num <= 0)) return;
    onAddAlert({
      id: `al-${Date.now()}`,
      ticker,
      ruleType,
      targetValue: ruleType === 'below_graham' ? 0 : num,
      note: note.trim() || `${RULE_LABELS[ruleType]} configurado pelo investidor.`,
      active: true,
      createdAt: '2026-12-17',
    });
    setNote('');
  };

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-6'}>
      {/* Create New Alert Form */}
      <CntSectionCard
        title="Novo Alerta de Preço-Alvo ou Valuation"
        subtitle="Monitore quedas de preço, P/VP abaixo do patrimonial ou entrada na margem de segurança Bazin/Graham."
      >
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">Ativo</label>
            <select
              value={ticker}
              onChange={(e) => {
                const next = e.target.value;
                setTicker(next);
                const s = MARKET_UNIVERSE_MAP[next];
                if (s && (ruleType === 'below_price' || ruleType === 'above_price')) {
                  setTargetValue((s.referencePrice * 0.95).toFixed(2));
                }
              }}
              className="w-full min-h-[42px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
            >
              {MARKET_UNIVERSE.map((s) => (
                <option key={s.ticker} value={s.ticker}>
                  {s.ticker} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">Condição</label>
            <select
              value={ruleType}
              onChange={(e) => {
                const next = e.target.value as AlertRuleType;
                setRuleType(next);
                if (next === 'below_bazin') setTargetValue('6');
                else if (next === 'pvp_below') setTargetValue('1.00');
                else if (next === 'below_graham') setTargetValue('0');
              }}
              className="w-full min-h-[42px] px-2.5 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
            >
              {Object.entries(RULE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">
              {ruleType === 'below_bazin'
                ? 'DY desejado (%)'
                : ruleType === 'pvp_below'
                  ? 'P/VP alvo'
                  : ruleType === 'below_graham'
                    ? 'Valor automático'
                    : 'Preço alvo'}
            </label>
            <input
              type="number"
              step="0.01"
              disabled={ruleType === 'below_graham'}
              value={ruleType === 'below_graham' ? '' : targetValue}
              placeholder={ruleType === 'below_graham' ? 'Calculado via √22,5×LPA×VPA' : '0.00'}
              onChange={(e) => setTargetValue(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs tnum text-[var(--cnt-text-primary)] outline-none disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">
              Nota (opcional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: Aporte oportunístico"
              className="w-full min-h-[42px] px-3 rounded-[9px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
            />
          </div>

          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-[9px] bg-[var(--cnt-primary)] hover:opacity-95 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Criar alerta</span>
          </button>
        </form>
      </CntSectionCard>

      {/* Triggered Opportunities */}
      <CntSectionCard
        title={`Oportunidades Disparadas (${triggeredList.length})`}
        subtitle="Ativos que atingiram hoje sua condição de compra ou margem de segurança."
      >
        {triggeredList.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--cnt-text-secondary)]">
            Nenhum alerta disparado com as cotações atuais.
          </div>
        ) : (
          <div className="divide-y divide-[var(--cnt-border-subtle)]">
            {triggeredList.map(({ alert, sec, evalRes }) => (
              <div
                key={alert.id}
                className="py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {sec && (
                    <CntAssetLogo
                      ticker={sec.ticker}
                      code={sec.brandCode}
                      bg={sec.brandBg}
                      fg={sec.brandFg}
                      size="sm"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenSecurity(alert.ticker)}
                        className="text-sm font-semibold text-[var(--cnt-text-primary)] hover:text-[var(--cnt-accent)] cursor-pointer"
                      >
                        {alert.ticker}
                      </button>
                      <span className="inline-flex items-center gap-1 text-[var(--cnt-positive)] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Gatilho atingido
                      </span>
                      <span className="text-[var(--cnt-text-secondary)] tnum">
                        · Atual {evalRes.currentLabel} · Alvo {evalRes.targetLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--cnt-text-secondary)] mt-0.5">{alert.note}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenComposer({ ticker: alert.ticker, type: 'Compra' })}
                    className="min-h-[36px] px-3 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold cursor-pointer"
                  >
                    Comprar agora
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAlert(alert.id)}
                    aria-label="Excluir alerta"
                    className="min-h-[36px] min-w-[36px] rounded-[9px] border border-[var(--cnt-border-subtle)] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-negative)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CntSectionCard>

      {/* Monitored Alerts */}
      <CntSectionCard
        title={`Em Monitoramento (${monitoringList.length})`}
        subtitle="Alertas ativos aguardando a condição ou pausados temporariamente."
      >
        {monitoringList.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--cnt-text-secondary)]">
            Todos os seus alertas ativos já foram disparados acima.
          </div>
        ) : (
          <div className="divide-y divide-[var(--cnt-border-subtle)]">
            {monitoringList.map(({ alert, sec, evalRes }) => (
              <div
                key={alert.id}
                className={`py-3 flex flex-wrap items-center justify-between gap-3 ${
                  alert.active ? '' : 'opacity-55'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {sec && (
                    <CntAssetLogo
                      ticker={sec.ticker}
                      code={sec.brandCode}
                      bg={sec.brandBg}
                      fg={sec.brandFg}
                      size="sm"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenSecurity(alert.ticker)}
                        className="font-semibold text-[var(--cnt-text-primary)] hover:text-[var(--cnt-accent)] cursor-pointer"
                      >
                        {alert.ticker}
                      </button>
                      <span className="text-[var(--cnt-text-secondary)] tnum">
                        Atual {evalRes.currentLabel} · Alvo {evalRes.targetLabel}
                        {evalRes.distancePct !== null
                          ? ` (${evalRes.distancePct > 0 ? '+' : ''}${evalRes.distancePct}%)`
                          : ''}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--cnt-text-secondary)] mt-0.5">{alert.note}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleAlert(alert.id)}
                    className="min-h-[34px] px-2.5 rounded-[8px] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {alert.active ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                    <span>{alert.active ? 'Pausar' : 'Ativar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAlert(alert.id)}
                    aria-label="Excluir alerta"
                    className="min-h-[34px] min-w-[34px] rounded-[8px] border border-[var(--cnt-border-subtle)] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-negative)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CntSectionCard>
    </div>
  );
}
