import { MONTHS_SHORT } from '../data/syntheticData';
import type {
  AppliedSplitRecord,
  Asset,
  AssetClass,
  ComputedDividendRecord,
  ConsolidatedEventsResult,
  CorporateEvent,
  CorporateEventOverride,
  DividendAssetRow,
  DividendCell,
  DynamicAssetProfile,
  MarketSecurity,
  Transaction,
} from '../types';

const BRAND_PALETTE: Array<{ bg: string; fg: string }> = [
  { bg: '#1E3A8A', fg: '#DBEAFE' },
  { bg: '#312E81', fg: '#E9D5FF' },
  { bg: '#0F766E', fg: '#CCFBF1' },
  { bg: '#14532D', fg: '#DCFCE7' },
  { bg: '#7C2D12', fg: '#FFEDD5' },
  { bg: '#581C87', fg: '#F3E8FF' },
  { bg: '#1E293B', fg: '#E2E8F0' },
];

export function deriveBrandIdentity(ticker: string): {
  brandBg: string;
  brandFg: string;
  brandCode: string;
} {
  const clean = ticker.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 997;
  }
  const palette = BRAND_PALETTE[hash % BRAND_PALETTE.length];
  const letters = clean.replace(/\d+$/, '');
  const brandCode = (letters.length >= 2 ? letters.slice(0, 2) : clean.slice(0, 2) || 'AT').toUpperCase();
  return {
    brandBg: palette.bg,
    brandFg: palette.fg,
    brandCode,
  };
}

/** Converts an on-demand /api/market/profile/:ticker payload into a full MarketSecurity for Raio-X, Comparator & Alerts */
export function dynamicProfileToMarketSecurity(
  profile: DynamicAssetProfile,
  usdBrlRate = 5.65,
): MarketSecurity {
  const brand = deriveBrandIdentity(profile.ticker);
  const correlationGroup: MarketSecurity['correlationGroup'] =
    profile.assetClass === 'FIIs'
      ? 'fii_tijolo'
      : profile.assetClass === 'Stocks EUA' || profile.assetClass === 'Cripto'
        ? 'us_tech'
        : profile.assetClass === 'ETFs' || profile.assetClass === 'BDRs'
          ? 'us_broad'
          : profile.assetClass === 'Tesouro' || profile.assetClass === 'Renda Fixa'
            ? 'rf_br'
            : 'industria';

  return {
    id: profile.ticker.toLowerCase(),
    ticker: profile.ticker,
    name: profile.name,
    assetClass: profile.assetClass,
    sector: profile.sector || profile.assetClass,
    currency: profile.currency,
    referencePrice: profile.price,
    fxRate: profile.currency === 'USD' ? (usdBrlRate > 0 ? usdBrlRate : 5.65) : 1,
    brandBg: brand.brandBg,
    brandFg: brand.brandFg,
    brandCode: brand.brandCode,
    sparkline: profile.sparkline.length >= 2 ? profile.sparkline : [profile.price * 0.97, profile.price],
    fundamentals: {
      pl: profile.fundamentals.pl,
      pvp: profile.fundamentals.pvp,
      evEbitda: null,
      psr: null,
      lpa: profile.fundamentals.lpa,
      vpa: profile.fundamentals.vpa,
      dy12m: profile.dy12m,
      payoutPct: null,
      roePct: profile.fundamentals.roePct,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: null,
      cagrLucro5aPct: null,
      valorMercadoBi: profile.fundamentals.valorMercadoBi,
      liquidezMediaM: profile.fundamentals.liquidezMediaM,
    },
    annualDps5y: profile.annualDps5y,
    dre5y: [],
    beta: profile.assetClass === 'Cripto' ? 1.85 : profile.assetClass === 'FIIs' ? 0.55 : 0.95,
    annualVolatilityPct: profile.assetClass === 'Cripto' ? 58 : profile.assetClass === 'FIIs' ? 13.5 : 24,
    correlationGroup,
  };
}

/**
 * Deterministic Ledger Replay & Corporate Events Consolidation Engine
 *
 * Replays chronological Buy/Sell transactions alongside real market corporate events
 * (Dividends, JCP, Splits, Reverse Splits, Stock Bonuses) and optional user overrides:
 *  - Splits/Bonuses adjust held quantity (qty * num / den) and average price (avgPrice * den / num)
 *    preserving total invested cost invariant.
 *  - Dividends/JCP multiply exact custody held on ex-date (data-com) by amountPerShare * fxRate,
 *    defaulting to 15% IR on JCP and 0% on exempt dividends unless overridden by the user.
 *  - Manual income transactions (`Dividendo`, `Rendimento`, `JCP`) are merged cleanly without
 *    double-counting auto events on the same ticker + date.
 */
export function consolidateCorporateEvents(params: {
  assets: Asset[];
  transactions: Transaction[];
  eventsByTicker: Record<string, CorporateEvent[]>;
  overrides: CorporateEventOverride[];
  usdBrlRate: number;
  selectedYear: number;
}): ConsolidatedEventsResult {
  const { assets, transactions, eventsByTicker, overrides, usdBrlRate, selectedYear } = params;
  const fxUsd = usdBrlRate > 0 ? usdBrlRate : 5.65;

  const assetMap = new Map<string, Asset>();
  for (const a of assets) {
    assetMap.set(a.ticker.toUpperCase(), a);
  }

  const overrideByEventKey = new Map<string, CorporateEventOverride>();
  const manualOverrides: CorporateEventOverride[] = [];
  for (const ov of overrides) {
    if (ov.action === 'manual') {
      manualOverrides.push(ov);
    } else if (ov.eventKey) {
      overrideByEventKey.set(ov.eventKey, ov);
    }
  }

  // Group Buy/Sell trades by ticker chronologically
  const tradesByTicker = new Map<string, Transaction[]>();
  const manualIncomeTxs: Transaction[] = [];
  for (const tx of transactions) {
    const tk = (tx.ticker || '').trim().toUpperCase();
    if (!tk) continue;
    if (tx.type === 'Compra' || tx.type === 'Venda') {
      const list = tradesByTicker.get(tk) || [];
      list.push(tx);
      tradesByTicker.set(tk, list);
    } else if (tx.type === 'Dividendo' || tx.type === 'Rendimento' || tx.type === 'JCP') {
      manualIncomeTxs.push(tx);
    }
  }
  for (const list of tradesByTicker.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
  }

  const allTickers = new Set<string>([
    ...assetMap.keys(),
    ...tradesByTicker.keys(),
    ...manualOverrides.map((o) => o.ticker.toUpperCase()),
  ]);

  const appliedSplits: AppliedSplitRecord[] = [];
  const computedDividends: ComputedDividendRecord[] = [];
  const splitAdjustedPositions: ConsolidatedEventsResult['splitAdjustedPositions'] = {};

  let autoDividendsCount = 0;
  let autoSplitsCount = 0;
  let overriddenCount = 0;

  for (const ticker of allTickers) {
    const asset = assetMap.get(ticker);
    const trades = tradesByTicker.get(ticker) || [];
    const rawEvents = eventsByTicker[ticker] || [];
    const extraManualEvents = manualOverrides.filter((o) => o.ticker.toUpperCase() === ticker);

    const currency: 'BRL' | 'USD' = asset?.currency || rawEvents[0]?.currency || 'BRL';
    const fx = currency === 'USD' ? fxUsd : 1;
    const assetClass: AssetClass = asset?.assetClass || 'Ações BR';
    const assetName = asset?.name || ticker;

    // Combine market events + manual events into a single chronological event stream
    interface UnifiedEvent {
      eventKey: string;
      kind: 'dividend' | 'jcp' | 'split' | 'bonus';
      exDate: string;
      paymentDate: string | null;
      amountPerShare: number | null;
      totalOverrideBrl: number | null;
      numerator: number | null;
      denominator: number | null;
      taxRatePct: number | null;
      source: 'auto' | 'overridden' | 'manual';
      label: string;
      notes: string;
    }

    const unifiedEvents: UnifiedEvent[] = [];
    for (const ev of rawEvents) {
      const ov = overrideByEventKey.get(ev.id);
      if (ov?.action === 'ignore') {
        overriddenCount += 1;
        continue;
      }
      if (ov?.action === 'override') {
        overriddenCount += 1;
        unifiedEvents.push({
          eventKey: ev.id,
          kind: ov.kind || ev.kind,
          exDate: ov.exDate || ev.exDate,
          paymentDate: ov.paymentDate ?? ev.paymentDate,
          amountPerShare: ov.amountPerShare ?? ev.amountPerShare,
          totalOverrideBrl: ov.totalOverrideBrl ?? null,
          numerator: ov.numerator ?? ev.numerator,
          denominator: ov.denominator ?? ev.denominator,
          taxRatePct: ov.taxRatePct ?? (ov.kind === 'jcp' ? 15 : 0),
          source: 'overridden',
          label: ev.label,
          notes: ov.notes || 'Ajustado manualmente pelo investidor',
        });
      } else {
        unifiedEvents.push({
          eventKey: ev.id,
          kind: ev.kind,
          exDate: ev.exDate,
          paymentDate: ev.paymentDate,
          amountPerShare: ev.amountPerShare,
          totalOverrideBrl: null,
          numerator: ev.numerator,
          denominator: ev.denominator,
          taxRatePct: ev.kind === 'jcp' ? 15 : 0,
          source: 'auto',
          label: ev.label,
          notes: ev.source === 'brapi' ? 'Automático (Brapi B3)' : 'Automático (Yahoo Finance)',
        });
      }
    }

    for (const mov of extraManualEvents) {
      overriddenCount += 1;
      unifiedEvents.push({
        eventKey: mov.eventKey || mov.id,
        kind: mov.kind,
        exDate: mov.exDate,
        paymentDate: mov.paymentDate ?? mov.exDate,
        amountPerShare: mov.amountPerShare ?? null,
        totalOverrideBrl: mov.totalOverrideBrl ?? null,
        numerator: mov.numerator ?? null,
        denominator: mov.denominator ?? null,
        taxRatePct: mov.taxRatePct ?? (mov.kind === 'jcp' ? 15 : 0),
        source: 'manual',
        label: mov.kind === 'split' ? 'Desdobramento manual' : mov.kind === 'bonus' ? 'Bonificação manual' : mov.kind === 'jcp' ? 'JCP manual' : 'Provento manual',
        notes: mov.notes || 'Evento corporativo manual',
      });
    }

    // Build chronological replay timeline
    // Determine whether this ticker has full trade history or an opening balance (e.g. demo/snapshot asset)
    const totalTradedNetQty = trades.reduce(
      (sum, t) => sum + (t.type === 'Compra' ? Number(t.quantity || 0) : -Number(t.quantity || 0)),
      0,
    );
    const openingQty =
      asset && asset.quantity > 0 && Math.abs(asset.quantity - totalTradedNetQty) > 0.001
        ? Math.max(0, asset.quantity - Math.max(0, totalTradedNetQty))
        : 0;

    let runningQty = openingQty;
    let runningAvg = asset?.avgPrice || 0;
    let splitsAppliedForTicker = 0;

    // Sort trades + events chronologically; on same date, apply trades before dividends/splits
    type TimelineStep =
      | { kind: 'trade'; date: string; order: number; tx: Transaction }
      | { kind: 'event'; date: string; order: number; ev: UnifiedEvent };

    const steps: TimelineStep[] = [
      ...trades.map((tx) => ({ kind: 'trade' as const, date: tx.date, order: 0, tx })),
      ...unifiedEvents.map((ev) => ({ kind: 'event' as const, date: ev.exDate, order: 1, ev })),
    ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);

    const earliestDate = trades.length > 0 && openingQty === 0 ? trades[0].date : `${selectedYear - 1}-01-01`;

    for (const step of steps) {
      if (step.kind === 'trade') {
        const q = Number(step.tx.quantity || 0);
        const p = Number(step.tx.unitPrice || 0);
        if (q <= 0) continue;
        if (step.tx.type === 'Compra') {
          const prevCost = runningQty * runningAvg;
          const addCost = q * (p > 0 ? p : runningAvg);
          runningQty += q;
          runningAvg = runningQty > 0 ? (prevCost + addCost) / runningQty : 0;
        } else if (step.tx.type === 'Venda') {
          runningQty = Math.max(0, runningQty - q);
          if (runningQty <= 0.00001) {
            runningQty = 0;
            runningAvg = 0;
          }
        }
      } else {
        const ev = step.ev;
        if (ev.exDate < earliestDate && ev.source !== 'manual') continue;
        if (runningQty <= 0 && ev.totalOverrideBrl == null) continue;

        if (ev.kind === 'split' || ev.kind === 'bonus') {
          const num = Number(ev.numerator || 0);
          const den = Number(ev.denominator || 0);
          if (num <= 0 || den <= 0 || num === den || runningQty <= 0) continue;
          const factor = num / den;
          const qtyBefore = runningQty;
          const avgBefore = runningAvg;
          runningQty = Number((runningQty * factor).toFixed(6));
          runningAvg = Number((runningAvg / factor).toFixed(4));
          splitsAppliedForTicker += 1;
          if (ev.source === 'auto') autoSplitsCount += 1;

          appliedSplits.push({
            id: `spl-${ticker}-${ev.exDate}-${num}-${den}`,
            eventKey: ev.eventKey,
            ticker,
            kind: ev.kind,
            exDate: ev.exDate,
            ratioLabel: `${num}:${den}`,
            numerator: num,
            denominator: den,
            qtyBefore: Number(qtyBefore.toFixed(4)),
            qtyAfter: Number(runningQty.toFixed(4)),
            avgPriceBefore: Number(avgBefore.toFixed(2)),
            avgPriceAfter: Number(runningAvg.toFixed(2)),
            source: ev.source,
            notes: ev.notes,
          });
        } else {
          const perShare = Number(ev.amountPerShare || 0);
          const taxRate = Math.max(0, Math.min(100, Number(ev.taxRatePct ?? (ev.kind === 'jcp' ? 15 : 0))));
          const grossBrl =
            ev.totalOverrideBrl != null && ev.totalOverrideBrl >= 0
              ? ev.totalOverrideBrl
              : runningQty * perShare * fx;
          if (grossBrl <= 0.005) continue;
          const netBrl =
            ev.totalOverrideBrl != null && ev.source !== 'auto'
              ? ev.totalOverrideBrl
              : grossBrl * (1 - taxRate / 100);
          if (ev.source === 'auto') autoDividendsCount += 1;

          computedDividends.push({
            id: `div-${ticker}-${ev.exDate}-${ev.eventKey.slice(-6)}`,
            eventKey: ev.eventKey,
            ticker,
            assetName,
            assetClass,
            kind: ev.kind,
            exDate: ev.exDate,
            paymentDate: ev.paymentDate,
            heldQuantity: Number(runningQty.toFixed(4)),
            amountPerShare: perShare,
            grossBrl: Number(grossBrl.toFixed(2)),
            taxRatePct: taxRate,
            netBrl: Number(netBrl.toFixed(2)),
            currency,
            source: ev.source,
            notes: ev.notes,
          });
        }
      }
    }

    if (splitsAppliedForTicker > 0 && runningQty > 0) {
      splitAdjustedPositions[ticker] = {
        quantity: Number(runningQty.toFixed(4)),
        avgPrice: Number(runningAvg.toFixed(2)),
        appliedSplitsCount: splitsAppliedForTicker,
      };
    }
  }

  // Merge user-entered manual income transactions (`Dividendo`, `Rendimento`, `JCP`) if not already represented on the same ticker+month
  const autoTickerMonths = new Set(
    computedDividends.map((d) => `${d.ticker}|${(d.paymentDate || d.exDate).slice(0, 7)}`),
  );
  for (const tx of manualIncomeTxs) {
    const tk = (tx.ticker || '').trim().toUpperCase();
    if (!tk || tx.totalBrl <= 0) continue;
    const ym = tx.date.slice(0, 7);
    if (autoTickerMonths.has(`${tk}|${ym}`)) continue;
    const asset = assetMap.get(tk);
    computedDividends.push({
      id: `txdiv-${tx.id}`,
      eventKey: `tx_${tx.id}`,
      ticker: tk,
      assetName: asset?.name || tk,
      assetClass: asset?.assetClass || (tx.assetClass !== 'Conta / Caixa' ? tx.assetClass : 'Ações BR'),
      kind: tx.type === 'JCP' ? 'jcp' : 'dividend',
      exDate: tx.date,
      paymentDate: tx.date,
      heldQuantity: tx.quantity || asset?.quantity || 0,
      amountPerShare: tx.unitPrice || 0,
      grossBrl: Number(tx.totalBrl.toFixed(2)),
      taxRatePct: 0,
      netBrl: Number(tx.totalBrl.toFixed(2)),
      currency: asset?.currency || 'BRL',
      source: 'manual',
      notes: tx.notes || 'Lançado no extrato manual',
    });
  }

  appliedSplits.sort((a, b) => b.exDate.localeCompare(a.exDate));
  computedDividends.sort((a, b) => (b.paymentDate || b.exDate).localeCompare(a.paymentDate || a.exDate));

  // Build 12-month DividendAssetRow matrix for selectedYear (feeds Heatmap, Monthly Bars & Top Payers!)
  const yearPrefix = `${selectedYear}-`;
  const todayIso = new Date().toISOString().slice(0, 10);
  const byTickerMonth = new Map<string, Map<number, { net: number; count: number; future: boolean; notes: string[] }>>();

  for (const d of computedDividends) {
    const refDate = d.paymentDate || d.exDate;
    if (!refDate.startsWith(yearPrefix)) continue;
    const monthIdx = Number(refDate.slice(5, 7)) - 1;
    if (monthIdx < 0 || monthIdx > 11) continue;
    const tkMap = byTickerMonth.get(d.ticker) || new Map();
    const cur = tkMap.get(monthIdx) || { net: 0, count: 0, future: false, notes: [] };
    cur.net += d.netBrl;
    cur.count += 1;
    if (refDate > todayIso) cur.future = true;
    if (cur.notes.length < 2) {
      cur.notes.push(`${d.kind === 'jcp' ? 'JCP' : 'Div.'} ${d.heldQuantity} × ${d.amountPerShare.toFixed(4)}`);
    }
    tkMap.set(monthIdx, cur);
    byTickerMonth.set(d.ticker, tkMap);
  }

  // Include every dividend-paying asset in the portfolio that has events in selectedYear
  const matrixTickers = Array.from(byTickerMonth.keys());
  const dividendMatrix: DividendAssetRow[] = matrixTickers
    .map((ticker) => {
      const asset = assetMap.get(ticker);
      const tkMap = byTickerMonth.get(ticker)!;
      const cells: DividendCell[] = MONTHS_SHORT.map((mLabel, idx) => {
        const entry = tkMap.get(idx);
        if (!entry || entry.net <= 0) {
          return {
            month: mLabel,
            monthIdx: idx,
            amountBrl: 0,
            status: 'Zero comprovado',
            taxBasis: 'Líquido',
            eventsCount: 0,
          };
        }
        return {
          month: mLabel,
          monthIdx: idx,
          amountBrl: Number(entry.net.toFixed(2)),
          status: entry.future ? 'Anunciado' : 'Recebido',
          taxBasis: 'Líquido',
          eventsCount: entry.count,
          note: entry.notes.join(' · '),
        };
      });

      const totalReceivedBrl = cells
        .filter((c) => c.status === 'Recebido')
        .reduce((s, c) => s + (c.amountBrl || 0), 0);
      const totalAnnouncedBrl = cells
        .filter((c) => c.status === 'Anunciado')
        .reduce((s, c) => s + (c.amountBrl || 0), 0);
      const totalAnnual = totalReceivedBrl + totalAnnouncedBrl;
      const dy12m =
        asset && asset.balanceBrl > 0
          ? Number(((totalAnnual / asset.balanceBrl) * 100).toFixed(2))
          : asset?.dy12m ?? null;
      const yoc12m =
        asset && asset.investedBrl > 0
          ? Number(((totalAnnual / asset.investedBrl) * 100).toFixed(2))
          : asset?.yoc12m ?? null;

      return {
        ticker,
        name: asset?.name || ticker,
        assetClass: asset?.assetClass || 'Ações BR',
        cells,
        totalReceivedBrl: Number(totalReceivedBrl.toFixed(2)),
        totalAnnouncedBrl: Number(totalAnnouncedBrl.toFixed(2)),
        totalEstimatedBrl: 0,
        dy12m,
        yoc12m,
      };
    })
    .sort((a, b) => b.totalReceivedBrl + b.totalAnnouncedBrl - (a.totalReceivedBrl + a.totalAnnouncedBrl));

  return {
    appliedSplits,
    computedDividends,
    dividendMatrix,
    splitAdjustedPositions,
    autoDividendsCount,
    autoSplitsCount,
    overriddenCount,
  };
}
