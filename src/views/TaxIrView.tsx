import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Plus,
  Receipt,
} from 'lucide-react';
import { formatBrl } from '../data/syntheticData';
import { computeBrazilianTaxReport } from '../data/marketUniverse';
import type { Asset, DensityMode, Transaction, TransactionType, ViewportMode } from '../types';
import {
  CntMaskedValue,
  CntSectionCard,
  CntTabs,
} from '../components/DesignSystem';

export function TaxIrView({
  transactions,
  assets,
  onOpenComposer,
  viewportMode,
  density,
}: {
  transactions: Transaction[];
  assets: Asset[];
  onOpenComposer: (opts?: { ticker?: string; type?: TransactionType }) => void;
  viewportMode: ViewportMode;
  density: DensityMode;
}) {
  const isMobile = viewportMode === 'mobile';
  const [subTab, setSubTab] = useState<'darf' | 'anual'>('darf');
  const [lossAcoes, setLossAcoes] = useState<string>('0');
  const [lossFiis, setLossFiis] = useState<string>('0');
  const [copiedTicker, setCopiedTicker] = useState<string | null>(null);

  const report = useMemo(
    () =>
      computeBrazilianTaxReport(
        transactions,
        assets,
        Number(lossAcoes.replace(',', '.')) || 0,
        Number(lossFiis.replace(',', '.')) || 0,
      ),
    [assets, lossAcoes, lossFiis, transactions],
  );

  const currentMonth = report.monthlyRows[0];
  const exemptionUsedPct = currentMonth
    ? Math.min(100, (currentMonth.acoesSalesBrl / 20000) * 100)
    : 0;
  const exemptionRemaining = currentMonth
    ? Math.max(0, 20000 - currentMonth.acoesSalesBrl)
    : 20000;

  const handleCopy = (ticker: string, text: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedTicker(ticker);
    setTimeout(() => setCopiedTicker(null), 1800);
  };

  return (
    <div className={density === 'compacta' ? 'space-y-4' : 'space-y-6'}>
      {/* 1. 20K MONTHLY EXEMPTION METER + CARRIED LOSSES */}
      <CntSectionCard
        title="Controle Mensal de Isenção — Ações BR (R$ 20.000/mês)"
        subtitle="Vendas em Swing Trade de Ações BR até R$ 20.000 no mês têm ganho de capital isento. FIIs (20%) e Exterior (15% Lei 14.754) não possuem essa isenção."
        action={
          <button
            type="button"
            onClick={() => onOpenComposer({ type: 'Venda' })}
            className="min-h-[38px] px-3.5 rounded-[9px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Simular / Lançar venda</span>
          </button>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-center">
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="text-[var(--cnt-text-secondary)]">
                Vendas de Ações BR em{' '}
                <strong className="text-[var(--cnt-text-primary)]">
                  {currentMonth?.monthLabel || 'Dez/2026'}
                </strong>
              </span>
              <span className="font-semibold text-[var(--cnt-text-primary)]">
                <CntMaskedValue value={formatBrl(currentMonth?.acoesSalesBrl || 0)} />{' '}
                <span className="text-[var(--cnt-text-secondary)] font-normal">/ R$ 20.000,00</span>
              </span>
            </div>

            <div className="h-3 rounded-full bg-[var(--cnt-elevated)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  exemptionUsedPct >= 100
                    ? 'bg-[var(--cnt-negative)]'
                    : exemptionUsedPct >= 75
                      ? 'bg-[var(--cnt-warning)]'
                      : 'bg-[var(--cnt-positive)]'
                }`}
                style={{ width: `${Math.max(2, exemptionUsedPct)}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className={`font-medium ${
                  currentMonth?.acoesExempt
                    ? 'text-[var(--cnt-positive)]'
                    : 'text-[var(--cnt-negative)]'
                }`}
              >
                {currentMonth?.acoesExempt
                  ? 'Dentro da faixa de isenção mensal'
                  : 'Limite de R$ 20.000 ultrapassado — lucro tributado em 15%'}
              </span>
              <span className="text-[var(--cnt-text-secondary)]">
                Margem livre no mês:{' '}
                <strong className="text-[var(--cnt-text-primary)]">
                  <CntMaskedValue value={formatBrl(exemptionRemaining)} placeholder="R$ •••" />
                </strong>
              </span>
            </div>
          </div>

          {/* Carried Forward Losses Inputs */}
          <div className="grid grid-cols-2 gap-3 rounded-[14px] bg-[var(--cnt-elevated)]/55 border border-[var(--cnt-border-subtle)] p-3.5">
            <div>
              <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">
                Prejuízo acum. Ações (R$)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={lossAcoes}
                onChange={(e) => setLossAcoes(e.target.value)}
                className="w-full min-h-[38px] px-2.5 rounded-[8px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--cnt-text-secondary)] mb-1">
                Prejuízo acum. FIIs (R$)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={lossFiis}
                onChange={(e) => setLossFiis(e.target.value)}
                className="w-full min-h-[38px] px-2.5 rounded-[8px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
              />
            </div>
          </div>
        </div>
      </CntSectionCard>

      {/* 2. SUB-TABS: APURAÇÃO MENSAL & DARF vs DECLARAÇÃO ANUAL */}
      <CntTabs
        ariaLabel="Visões do Imposto de Renda"
        active={subTab}
        onChange={setSubTab}
        variant="underline"
        tabs={[
          { id: 'darf', label: 'Apuração Mensal & DARF', count: report.monthlyRows.length },
          { id: 'anual', label: 'Declaração Anual (Bens & Rendimentos)', count: report.bensEDireitos.length },
        ]}
      />

      {subTab === 'darf' ? (
        <div className="space-y-4">
          {isMobile ? (
            <div className="space-y-3">
              {report.monthlyRows.map((row) => (
                <div
                  key={row.monthKey}
                  className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-3.5 space-y-3 tnum"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-[var(--cnt-text-primary)]">
                        {row.monthLabel}
                      </div>
                      <div
                        className={`text-[11px] font-medium ${
                          row.acoesExempt
                            ? 'text-[var(--cnt-positive)]'
                            : 'text-[var(--cnt-warning)]'
                        }`}
                      >
                        {row.acoesExempt ? 'Ações isentas (≤ 20k)' : 'Ações tributáveis (> 20k)'}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[11px] text-[var(--cnt-text-secondary)]">
                        DARF (6015)
                      </div>
                      {row.totalDarfBrl > 0 ? (
                        <div className="text-sm font-semibold text-[var(--cnt-warning)] inline-flex items-center gap-1">
                          <Receipt className="w-3.5 h-3.5" />
                          <CntMaskedValue value={formatBrl(row.totalDarfBrl)} placeholder="R$ •••" />
                        </div>
                      ) : (
                        <div className="text-sm font-semibold text-[var(--cnt-positive)]">
                          R$ 0,00
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-[12px] bg-[var(--cnt-surface)] border border-[var(--cnt-border-subtle)] p-2.5 text-xs">
                    <div>
                      <div className="text-[10px] text-[var(--cnt-text-secondary)]">Vendas Ações BR</div>
                      <div className="font-semibold text-[var(--cnt-text-primary)]">
                        <CntMaskedValue value={formatBrl(row.acoesSalesBrl)} placeholder="R$ •••" />
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--cnt-text-secondary)]">Result. Ações</div>
                      <div className="font-semibold text-[var(--cnt-text-primary)]">
                        <CntMaskedValue value={formatBrl(row.acoesProfitBrl)} placeholder="R$ •••" />
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--cnt-text-secondary)]">Result. FIIs (20%)</div>
                      <div className="font-semibold text-[var(--cnt-text-primary)]">
                        <CntMaskedValue value={formatBrl(row.fiiProfitBrl)} placeholder="R$ •••" />
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--cnt-text-secondary)]">Exterior (15%)</div>
                      <div className="font-semibold text-[var(--cnt-text-primary)]">
                        <CntMaskedValue value={formatBrl(row.usProfitBrl)} placeholder="R$ •••" />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[var(--cnt-text-secondary)]">
                    <span>Vencimento DARF</span>
                    <span className="font-medium text-[var(--cnt-text-primary)]">
                      {row.totalDarfBrl > 0 ? row.darfDueDate : 'Dispensado'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs">
                <thead>
                  <tr className="border-b border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/45 text-[var(--cnt-text-secondary)]">
                    <th className="text-left font-medium py-3 px-4">Competência</th>
                    <th className="text-right font-medium py-3 px-3">Vendas Ações BR</th>
                    <th className="text-right font-medium py-3 px-3">Result. Ações</th>
                    <th className="text-right font-medium py-3 px-3">Result. FIIs (20%)</th>
                    <th className="text-right font-medium py-3 px-3">Exterior (15% anual)</th>
                    <th className="text-right font-medium py-3 px-3">DARF (Cód. 6015)</th>
                    <th className="text-right font-medium py-3 px-4">Vencimento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cnt-border-subtle)] tnum">
                  {report.monthlyRows.map((row) => (
                    <tr key={row.monthKey} className="hover:bg-[var(--cnt-elevated)]/35">
                      <td className="py-3 px-4 font-semibold text-[var(--cnt-text-primary)]">
                        {row.monthLabel}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="text-[var(--cnt-text-primary)]">
                          <CntMaskedValue value={formatBrl(row.acoesSalesBrl)} placeholder="R$ •••" />
                        </div>
                        <div
                          className={`text-[10px] ${
                            row.acoesExempt
                              ? 'text-[var(--cnt-positive)]'
                              : 'text-[var(--cnt-warning)]'
                          }`}
                        >
                          {row.acoesExempt ? 'Isento (≤ 20k)' : 'Tributável (> 20k)'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right text-[var(--cnt-text-primary)]">
                        <CntMaskedValue value={formatBrl(row.acoesProfitBrl)} placeholder="R$ •••" />
                      </td>
                      <td className="py-3 px-3 text-right text-[var(--cnt-text-primary)]">
                        <CntMaskedValue value={formatBrl(row.fiiProfitBrl)} placeholder="R$ •••" />
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="text-[var(--cnt-text-primary)]">
                          <CntMaskedValue value={formatBrl(row.usProfitBrl)} placeholder="R$ •••" />
                        </div>
                        {row.usTaxBrl > 0 && (
                          <div className="text-[10px] text-[var(--cnt-info)]">
                            IR anual est.:{' '}
                            <CntMaskedValue value={formatBrl(row.usTaxBrl)} placeholder="R$ •••" />
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold">
                        {row.totalDarfBrl > 0 ? (
                          <span className="text-[var(--cnt-warning)] inline-flex items-center gap-1">
                            <Receipt className="w-3.5 h-3.5" />
                            <CntMaskedValue value={formatBrl(row.totalDarfBrl)} placeholder="R$ •••" />
                          </span>
                        ) : (
                          <span className="text-[var(--cnt-positive)]">R$ 0,00</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right text-[var(--cnt-text-secondary)]">
                        {row.totalDarfBrl > 0 ? row.darfDueDate : 'Dispensado'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-[11px] text-[var(--cnt-text-secondary)] px-1">
            Nota fiscal: DARFs abaixo de R$ 10,00 acumulam para o mês seguinte. Ganhos no exterior são consolidados na Declaração de Ajuste Anual (alíquota fixa de 15%, Lei 14.754/2023).
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Annual Income Tax Buckets */}
          <div className={isMobile ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5'}>
            <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
              <div className="text-xs text-[var(--cnt-text-secondary)]">
                Rendimentos Isentos · Dividendos BR
              </div>
              <div className="text-lg font-semibold text-[var(--cnt-positive)] mt-1">
                <CntMaskedValue value={formatBrl(report.exemptDividendsBrl)} />
              </div>
              <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
                Código 09 (Lucros e dividendos)
              </div>
            </div>

            <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
              <div className="text-xs text-[var(--cnt-text-secondary)]">
                Rendimentos Isentos · FIIs
              </div>
              <div className="text-lg font-semibold text-[var(--cnt-positive)] mt-1">
                <CntMaskedValue value={formatBrl(report.exemptFiiBrl)} />
              </div>
              <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
                Código 26 (Rendimentos FIIs)
              </div>
            </div>

            <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
              <div className="text-xs text-[var(--cnt-text-secondary)]">
                Tributação Exclusiva · JCP
              </div>
              <div className="text-lg font-semibold text-[var(--cnt-text-primary)] mt-1">
                <CntMaskedValue value={formatBrl(report.jcpExclusiveBrl)} />
              </div>
              <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
                Código 10 (Juros sobre Capital Próprio)
              </div>
            </div>

            <div className="rounded-[16px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-4">
              <div className="text-xs text-[var(--cnt-text-secondary)]">
                Dividendos Exterior (EUA)
              </div>
              <div className="text-lg font-semibold text-[var(--cnt-info)] mt-1">
                <CntMaskedValue value={formatBrl(report.usDividendsBrl)} />
              </div>
              <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
                Lei 14.754/2023 (IR retido nos EUA)
              </div>
            </div>
          </div>

          {/* Bens e Direitos Ready-to-Copy Table */}
          <CntSectionCard
            title="Quadro de Bens e Direitos (Custo de Aquisição)"
            subtitle="Discriminações prontas com custo médio de aquisição em BRL para copiar diretamente no programa do IRPF."
          >
            <div className="divide-y divide-[var(--cnt-border-subtle)]">
              {report.bensEDireitos.map((item) => (
                <div
                  key={item.ticker}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[var(--cnt-text-primary)]">
                        {item.ticker}
                      </span>
                      <span className="text-[var(--cnt-text-secondary)]">
                        · Grupo/Cód. {item.grupoCodigo}
                      </span>
                      <span className="text-[var(--cnt-text-secondary)]">·</span>
                      <span className="font-semibold text-[var(--cnt-text-primary)]">
                        Custo: <CntMaskedValue value={formatBrl(item.avgCostBrl)} placeholder="R$ •••••" />
                      </span>
                    </div>
                    <p className="text-xs text-[var(--cnt-text-secondary)] leading-relaxed">
                      {item.discriminacao}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy(item.ticker, item.discriminacao)}
                    className={`${
                      isMobile ? 'w-full min-h-[42px] justify-center' : 'min-h-[36px] self-start sm:self-center'
                    } px-3 rounded-[9px] border border-[var(--cnt-border-subtle)] hover:border-[var(--cnt-primary)] bg-[var(--cnt-surface)] text-xs font-medium text-[var(--cnt-text-primary)] inline-flex items-center gap-1.5 cursor-pointer shrink-0`}
                  >
                    {copiedTicker === item.ticker ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[var(--cnt-positive)]" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar texto</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </CntSectionCard>
        </div>
      )}
    </div>
  );
}
