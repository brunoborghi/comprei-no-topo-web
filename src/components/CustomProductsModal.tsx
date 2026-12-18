import React, { useState } from 'react';
import { Briefcase, Plus, Trash2 } from 'lucide-react';
import type {
  CustomProduct,
  CustomProductCategory,
  ViewportMode,
  YieldCurveType,
} from '../types';
import {
  YIELD_CURVE_LABELS,
  computeEffectiveAnnualRatePct,
  formatYieldCurveLabel,
} from '../utils/yieldCurve';
import { CntDetailOverlay } from './DesignSystem';

const CATEGORIES: CustomProductCategory[] = [
  'Previdência Privada (VGBL)',
  'Previdência Privada (PGBL)',
  'Renda Fixa Customizada',
  'Fundo de Investimento',
  'Outro',
];

const TAX_REGIMES = ['Regressivo', 'Progressivo', 'Isento', 'Padrão'] as const;

export function CustomProductsModal({
  open,
  onClose,
  viewportMode,
  products,
  onAddProduct,
  onDeleteProduct,
  onLaunchForProduct,
}: {
  open: boolean;
  onClose: () => void;
  viewportMode: ViewportMode;
  products: CustomProduct[];
  onAddProduct: (prod: CustomProduct) => void;
  onDeleteProduct: (id: string) => void;
  onLaunchForProduct: (prod: CustomProduct) => void;
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [category, setCategory] = useState<CustomProductCategory>('Previdência Privada (VGBL)');
  const [institution, setInstitution] = useState('');
  const [taxRegime, setTaxRegime] = useState<CustomProduct['taxRegime']>('Regressivo');
  const [curveType, setCurveType] = useState<YieldCurveType>('ipca_plus');
  const [rateValue, setRateValue] = useState('6.5');
  const [notes, setNotes] = useState('');

  const parsedRate = Math.max(0, Number(rateValue.replace(',', '.')) || 0);
  const effRate = computeEffectiveAnnualRatePct({ curveType, rateValue: parsedRate });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) return;
    const rawCode =
      code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') ||
      `PREV-${cleanName.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;

    const prod: CustomProduct = {
      id: `custom-${Date.now()}`,
      code: rawCode.slice(0, 18),
      name: cleanName.slice(0, 120),
      category,
      institution: institution.trim() || 'Instituição financeira',
      taxRegime,
      curveType,
      rateValue: parsedRate,
      notes: notes.trim() || undefined,
    };

    onAddProduct(prod);
    setName('');
    setCode('');
    setInstitution('');
    setNotes('');
  };

  return (
    <CntDetailOverlay
      open={open}
      onClose={onClose}
      viewportMode={viewportMode}
      title="Produtos não mapeados e Previdência"
      subtitle="Cadastre Previdência Privada (PGBL/VGBL), CDBs ou fundos com curva de juros anualizada."
    >
      <div className="space-y-6">
        {/* Form to register a new unmapped product */}
        <form
          onSubmit={handleCreate}
          className="rounded-[14px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-elevated)]/35 p-4 space-y-3.5"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--cnt-text-primary)]">
            <Briefcase className="w-4 h-4 text-[var(--cnt-accent)]" />
            <span>Cadastrar novo produto customizado</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                Nome do produto
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: SulAmérica Prestige Prev VGBL"
                className="w-full min-h-[42px] px-3 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] focus:border-[var(--cnt-primary)] text-xs text-[var(--cnt-text-primary)] outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                Código / Apelido curto
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Ex.: PREV-SULA"
                className="w-full min-h-[42px] px-3 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] focus:border-[var(--cnt-primary)] text-xs font-mono text-[var(--cnt-text-primary)] outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                Instituição / Seguradora
              </label>
              <input
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Ex.: XP, BTG, Itaú..."
                className="w-full min-h-[42px] px-3 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] focus:border-[var(--cnt-primary)] text-xs text-[var(--cnt-text-primary)] outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                Categoria
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CustomProductCategory)}
                className="w-full min-h-[42px] px-2.5 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                Regime tributário
              </label>
              <select
                value={taxRegime || 'Padrão'}
                onChange={(e) =>
                  setTaxRegime(e.target.value as CustomProduct['taxRegime'])
                }
                className="w-full min-h-[42px] px-2.5 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] text-xs text-[var(--cnt-text-primary)] outline-none"
              >
                {TAX_REGIMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                Curva de juros anualizada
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
              <label className="block text-[11px] font-medium text-[var(--cnt-text-secondary)] mb-1">
                {curveType === 'pct_cdi' ? 'Percentual do CDI (%)' : 'Taxa anual (% a.a.)'}
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="500"
                value={rateValue}
                onChange={(e) => setRateValue(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-[9px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] focus:border-[var(--cnt-primary)] text-xs font-semibold tnum text-[var(--cnt-text-primary)] outline-none"
              />
            </div>
          </div>

          <div className="rounded-[10px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] px-3 py-2 flex items-center justify-between text-xs">
            <span className="text-[var(--cnt-text-secondary)]">Taxa anual efetiva estimada</span>
            <span className="font-semibold tnum text-[var(--cnt-positive)]">
              {effRate.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}% a.a.
            </span>
          </div>

          <button
            type="submit"
            disabled={name.trim().length < 2}
            className="w-full min-h-[42px] rounded-[10px] bg-[var(--cnt-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Salvar produto no catálogo
          </button>
        </form>

        {/* Registered Custom Products List */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-[var(--cnt-text-primary)]">
            Produtos cadastrados ({products.length})
          </div>

          {products.length === 0 ? (
            <p className="text-xs text-[var(--cnt-text-secondary)] py-4 text-center">
              Nenhum produto customizado cadastrado ainda.
            </p>
          ) : (
            <div className="space-y-2">
              {products.map((prod) => {
                const eff = computeEffectiveAnnualRatePct({
                  curveType: prod.curveType,
                  rateValue: prod.rateValue,
                });
                return (
                  <div
                    key={prod.id}
                    className="rounded-[12px] border border-[var(--cnt-border-subtle)] bg-[var(--cnt-surface)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--cnt-text-primary)] truncate">
                          {prod.code} · {prod.name}
                        </div>
                        <div className="text-[11px] text-[var(--cnt-text-secondary)] mt-0.5">
                          {prod.category} · {prod.institution}
                          {prod.taxRegime ? ` · ${prod.taxRegime}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteProduct(prod.id)}
                        aria-label={`Remover ${prod.name}`}
                        className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-negative)] hover:bg-[var(--cnt-elevated)] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--cnt-border-subtle)] text-[11px]">
                      <span className="text-[var(--cnt-text-secondary)] tnum">
                        Curva:{' '}
                        <strong className="text-[var(--cnt-text-primary)]">
                          {formatYieldCurveLabel({
                            curveType: prod.curveType,
                            rateValue: prod.rateValue,
                          })}
                        </strong>{' '}
                        ({eff.toFixed(2)}% a.a.)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onLaunchForProduct(prod);
                        }}
                        className="text-xs font-semibold text-[var(--cnt-accent)] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        + Lançar aporte
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </CntDetailOverlay>
  );
}
