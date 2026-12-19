// =============================================================================
// Comprei no Topo — Deterministic Corporate Events & Ledger Replay Engine (Dart)
// Pure Dart domain reference mirroring `src/utils/corporateEventsEngine.ts` 1:1.
// Zero Flutter, Firebase, or HTTP dependencies — ready for unit tests & BLoC.
// =============================================================================

import 'dart:math' as math;

enum CntCorporateEventKind { dividend, jcp, split, bonus }

enum CntCorporateEventOverrideAction { override, ignore, manual }

enum CntEventSource { auto, overridden, manual }

class CntCorporateEvent {
  const CntCorporateEvent({
    required this.id,
    required this.ticker,
    required this.kind,
    required this.exDate,
    this.paymentDate,
    this.amountPerShare,
    this.numerator,
    this.denominator,
    required this.currency,
    required this.label,
    required this.providerSource,
  });

  final String id;
  final String ticker;
  final CntCorporateEventKind kind;
  final String exDate; // YYYY-MM-DD
  final String? paymentDate;
  final double? amountPerShare;
  final double? numerator;
  final double? denominator;
  final String currency; // 'BRL' | 'USD'
  final String label;
  final String providerSource; // 'yahoo' | 'brapi'
}

class CntCorporateEventOverride {
  const CntCorporateEventOverride({
    required this.id,
    required this.eventKey,
    required this.ticker,
    required this.kind,
    required this.action,
    required this.exDate,
    this.paymentDate,
    this.amountPerShare,
    this.totalOverrideBrl,
    this.numerator,
    this.denominator,
    this.taxRatePct,
    required this.notes,
  });

  final String id;
  final String eventKey;
  final String ticker;
  final CntCorporateEventKind kind;
  final CntCorporateEventOverrideAction action;
  final String exDate;
  final String? paymentDate;
  final double? amountPerShare;
  final double? totalOverrideBrl;
  final double? numerator;
  final double? denominator;
  final double? taxRatePct;
  final String notes;
}

class CntReplayAssetInput {
  const CntReplayAssetInput({
    required this.ticker,
    required this.name,
    required this.assetClass,
    required this.currency,
    required this.quantity,
    required this.avgPrice,
    required this.balanceBrl,
    required this.investedBrl,
    this.dy12m,
    this.yoc12m,
  });

  final String ticker;
  final String name;
  final String assetClass;
  final String currency; // 'BRL' | 'USD'
  final double quantity;
  final double avgPrice;
  final double balanceBrl;
  final double investedBrl;
  final double? dy12m;
  final double? yoc12m;
}

class CntReplayTransactionInput {
  const CntReplayTransactionInput({
    required this.id,
    required this.date,
    required this.type,
    this.ticker,
    required this.assetClass,
    this.quantity,
    this.unitPrice,
    required this.totalBrl,
    required this.notes,
  });

  final String id;
  final String date; // YYYY-MM-DD
  final String type; // 'Compra' | 'Venda' | 'Dividendo' | 'Rendimento' | 'JCP'
  final String? ticker;
  final String assetClass;
  final double? quantity;
  final double? unitPrice;
  final double totalBrl;
  final String notes;
}

class CntAppliedSplitRecord {
  const CntAppliedSplitRecord({
    required this.id,
    required this.eventKey,
    required this.ticker,
    required this.kind,
    required this.exDate,
    required this.ratioLabel,
    required this.numerator,
    required this.denominator,
    required this.qtyBefore,
    required this.qtyAfter,
    required this.avgPriceBefore,
    required this.avgPriceAfter,
    required this.source,
    required this.notes,
  });

  final String id;
  final String eventKey;
  final String ticker;
  final CntCorporateEventKind kind;
  final String exDate;
  final String ratioLabel;
  final double numerator;
  final double denominator;
  final double qtyBefore;
  final double qtyAfter;
  final double avgPriceBefore;
  final double avgPriceAfter;
  final CntEventSource source;
  final String notes;
}

class CntComputedDividendRecord {
  const CntComputedDividendRecord({
    required this.id,
    required this.eventKey,
    required this.ticker,
    required this.assetName,
    required this.assetClass,
    required this.kind,
    required this.exDate,
    this.paymentDate,
    required this.heldQuantity,
    required this.amountPerShare,
    required this.grossBrl,
    required this.taxRatePct,
    required this.netBrl,
    required this.currency,
    required this.source,
    required this.notes,
  });

  final String id;
  final String eventKey;
  final String ticker;
  final String assetName;
  final String assetClass;
  final CntCorporateEventKind kind;
  final String exDate;
  final String? paymentDate;
  final double heldQuantity;
  final double amountPerShare;
  final double grossBrl;
  final double taxRatePct;
  final double netBrl;
  final String currency;
  final CntEventSource source;
  final String notes;
}

class CntSplitAdjustedPosition {
  const CntSplitAdjustedPosition({
    required this.quantity,
    required this.avgPrice,
    required this.appliedSplitsCount,
  });

  final double quantity;
  final double avgPrice;
  final int appliedSplitsCount;
}

class CntConsolidatedEventsResult {
  const CntConsolidatedEventsResult({
    required this.appliedSplits,
    required this.computedDividends,
    required this.splitAdjustedPositions,
    required this.autoDividendsCount,
    required this.autoSplitsCount,
    required this.overriddenCount,
  });

  final List<CntAppliedSplitRecord> appliedSplits;
  final List<CntComputedDividendRecord> computedDividends;
  final Map<String, CntSplitAdjustedPosition> splitAdjustedPositions;
  final int autoDividendsCount;
  final int autoSplitsCount;
  final int overriddenCount;
}

class _UnifiedEvent {
  _UnifiedEvent({
    required this.eventKey,
    required this.kind,
    required this.exDate,
    this.paymentDate,
    this.amountPerShare,
    this.totalOverrideBrl,
    this.numerator,
    this.denominator,
    this.taxRatePct,
    required this.source,
    required this.notes,
  });

  final String eventKey;
  final CntCorporateEventKind kind;
  final String exDate;
  final String? paymentDate;
  final double? amountPerShare;
  final double? totalOverrideBrl;
  final double? numerator;
  final double? denominator;
  final double? taxRatePct;
  final CntEventSource source;
  final String notes;
}

class _TimelineStep {
  _TimelineStep.trade(this.tx)
      : date = tx.date,
        order = 0,
        ev = null;

  _TimelineStep.event(this.ev)
      : date = ev!.exDate,
        order = 1,
        tx = null;

  final String date;
  final int order;
  final CntReplayTransactionInput? tx;
  final _UnifiedEvent? ev;
}

double _roundTo(double value, int decimals) {
  final factor = math.pow(10, decimals);
  return (value * factor).roundToDouble() / factor;
}

/// Deterministic ledger replay engine shared 1:1 with the Web app.
class CntCorporateEventsEngine {
  static CntConsolidatedEventsResult consolidate({
    required List<CntReplayAssetInput> assets,
    required List<CntReplayTransactionInput> transactions,
    required Map<String, List<CntCorporateEvent>> eventsByTicker,
    required List<CntCorporateEventOverride> overrides,
    required double usdBrlRate,
    required int selectedYear,
  }) {
    final fxUsd = usdBrlRate > 0 ? usdBrlRate : 5.65;

    final assetMap = <String, CntReplayAssetInput>{
      for (final a in assets) a.ticker.trim().toUpperCase(): a,
    };

    final overrideByEventKey = <String, CntCorporateEventOverride>{};
    final manualOverrides = <CntCorporateEventOverride>[];
    for (final ov in overrides) {
      if (ov.action == CntCorporateEventOverrideAction.manual) {
        manualOverrides.add(ov);
      } else if (ov.eventKey.isNotEmpty) {
        overrideByEventKey[ov.eventKey] = ov;
      }
    }

    final tradesByTicker = <String, List<CntReplayTransactionInput>>{};
    final manualIncomeTxs = <CntReplayTransactionInput>[];
    for (final tx in transactions) {
      final tk = (tx.ticker ?? '').trim().toUpperCase();
      if (tk.isEmpty) continue;
      if (tx.type == 'Compra' || tx.type == 'Venda') {
        tradesByTicker.putIfAbsent(tk, () => []).add(tx);
      } else if (tx.type == 'Dividendo' || tx.type == 'Rendimento' || tx.type == 'JCP') {
        manualIncomeTxs.add(tx);
      }
    }
    for (final list in tradesByTicker.values) {
      list.sort((a, b) => a.date.compareTo(b.date));
    }

    final allTickers = <String>{
      ...assetMap.keys,
      ...tradesByTicker.keys,
      ...manualOverrides.map((o) => o.ticker.trim().toUpperCase()),
    };

    final appliedSplits = <CntAppliedSplitRecord>[];
    final computedDividends = <CntComputedDividendRecord>[];
    final splitAdjustedPositions = <String, CntSplitAdjustedPosition>{};

    var autoDividendsCount = 0;
    var autoSplitsCount = 0;
    var overriddenCount = 0;

    for (final ticker in allTickers) {
      final asset = assetMap[ticker];
      final trades = tradesByTicker[ticker] ?? const <CntReplayTransactionInput>[];
      final rawEvents = eventsByTicker[ticker] ?? const <CntCorporateEvent>[];
      final extraManualEvents = manualOverrides
          .where((o) => o.ticker.trim().toUpperCase() == ticker)
          .toList();

      final currency = asset?.currency ?? (rawEvents.isNotEmpty ? rawEvents.first.currency : 'BRL');
      final fx = currency == 'USD' ? fxUsd : 1.0;
      final assetClass = asset?.assetClass ?? 'Ações BR';
      final assetName = asset?.name ?? ticker;

      final unifiedEvents = <_UnifiedEvent>[];
      for (final ev in rawEvents) {
        final ov = overrideByEventKey[ev.id];
        if (ov?.action == CntCorporateEventOverrideAction.ignore) {
          overriddenCount += 1;
          continue;
        }
        if (ov != null && ov.action == CntCorporateEventOverrideAction.override) {
          overriddenCount += 1;
          unifiedEvents.add(
            _UnifiedEvent(
              eventKey: ev.id,
              kind: ov.kind,
              exDate: ov.exDate.isNotEmpty ? ov.exDate : ev.exDate,
              paymentDate: ov.paymentDate ?? ev.paymentDate,
              amountPerShare: ov.amountPerShare ?? ev.amountPerShare,
              totalOverrideBrl: ov.totalOverrideBrl,
              numerator: ov.numerator ?? ev.numerator,
              denominator: ov.denominator ?? ev.denominator,
              taxRatePct: ov.taxRatePct ?? (ov.kind == CntCorporateEventKind.jcp ? 15.0 : 0.0),
              source: CntEventSource.overridden,
              notes: ov.notes.isNotEmpty ? ov.notes : 'Ajustado manualmente pelo investidor',
            ),
          );
        } else {
          unifiedEvents.add(
            _UnifiedEvent(
              eventKey: ev.id,
              kind: ev.kind,
              exDate: ev.exDate,
              paymentDate: ev.paymentDate,
              amountPerShare: ev.amountPerShare,
              totalOverrideBrl: null,
              numerator: ev.numerator,
              denominator: ev.denominator,
              taxRatePct: ev.kind == CntCorporateEventKind.jcp ? 15.0 : 0.0,
              source: CntEventSource.auto,
              notes: ev.providerSource == 'brapi'
                  ? 'Automático (Brapi B3)'
                  : 'Automático (Yahoo Finance)',
            ),
          );
        }
      }

      for (final mov in extraManualEvents) {
        overriddenCount += 1;
        unifiedEvents.add(
          _UnifiedEvent(
            eventKey: mov.eventKey.isNotEmpty ? mov.eventKey : mov.id,
            kind: mov.kind,
            exDate: mov.exDate,
            paymentDate: mov.paymentDate ?? mov.exDate,
            amountPerShare: mov.amountPerShare,
            totalOverrideBrl: mov.totalOverrideBrl,
            numerator: mov.numerator,
            denominator: mov.denominator,
            taxRatePct: mov.taxRatePct ?? (mov.kind == CntCorporateEventKind.jcp ? 15.0 : 0.0),
            source: CntEventSource.manual,
            notes: mov.notes.isNotEmpty ? mov.notes : 'Evento corporativo manual',
          ),
        );
      }

      final totalTradedNetQty = trades.fold<double>(
        0.0,
        (sum, t) => sum + (t.type == 'Compra' ? (t.quantity ?? 0.0) : -(t.quantity ?? 0.0)),
      );
      final openingQty =
          asset != null && asset.quantity > 0 && (asset.quantity - totalTradedNetQty).abs() > 0.001
              ? math.max(0.0, asset.quantity - math.max(0.0, totalTradedNetQty))
              : 0.0;

      var runningQty = openingQty;
      var runningAvg = asset?.avgPrice ?? 0.0;
      var splitsAppliedForTicker = 0;

      final steps = <_TimelineStep>[
        ...trades.map(_TimelineStep.trade),
        ...unifiedEvents.map(_TimelineStep.event),
      ]..sort((a, b) {
          final cmp = a.date.compareTo(b.date);
          return cmp != 0 ? cmp : a.order.compareTo(b.order);
        });

      final earliestDate =
          trades.isNotEmpty && openingQty == 0 ? trades.first.date : '${selectedYear - 1}-01-01';

      for (final step in steps) {
        final tx = step.tx;
        if (tx != null) {
          final q = tx.quantity ?? 0.0;
          final p = tx.unitPrice ?? 0.0;
          if (q <= 0) continue;
          if (tx.type == 'Compra') {
            final prevCost = runningQty * runningAvg;
            final addCost = q * (p > 0 ? p : runningAvg);
            runningQty += q;
            runningAvg = runningQty > 0 ? (prevCost + addCost) / runningQty : 0.0;
          } else if (tx.type == 'Venda') {
            runningQty = math.max(0.0, runningQty - q);
            if (runningQty <= 0.00001) {
              runningQty = 0.0;
              runningAvg = 0.0;
            }
          }
          continue;
        }

        final ev = step.ev!;
        if (ev.exDate.compareTo(earliestDate) < 0 && ev.source != CntEventSource.manual) {
          continue;
        }
        if (runningQty <= 0 && ev.totalOverrideBrl == null) continue;

        if (ev.kind == CntCorporateEventKind.split || ev.kind == CntCorporateEventKind.bonus) {
          final num = ev.numerator ?? 0.0;
          final den = ev.denominator ?? 0.0;
          if (num <= 0 || den <= 0 || num == den || runningQty <= 0) continue;
          final factor = num / den;
          final qtyBefore = runningQty;
          final avgBefore = runningAvg;
          runningQty = _roundTo(runningQty * factor, 6);
          runningAvg = _roundTo(runningAvg / factor, 4);
          splitsAppliedForTicker += 1;
          if (ev.source == CntEventSource.auto) autoSplitsCount += 1;

          appliedSplits.add(
            CntAppliedSplitRecord(
              id: 'spl-$ticker-${ev.exDate}-$num-$den',
              eventKey: ev.eventKey,
              ticker: ticker,
              kind: ev.kind,
              exDate: ev.exDate,
              ratioLabel: '${num.toStringAsFixed(0)}:${den.toStringAsFixed(0)}',
              numerator: num,
              denominator: den,
              qtyBefore: _roundTo(qtyBefore, 4),
              qtyAfter: _roundTo(runningQty, 4),
              avgPriceBefore: _roundTo(avgBefore, 2),
              avgPriceAfter: _roundTo(runningAvg, 2),
              source: ev.source,
              notes: ev.notes,
            ),
          );
        } else {
          final perShare = ev.amountPerShare ?? 0.0;
          final taxRate =
              (ev.taxRatePct ?? (ev.kind == CntCorporateEventKind.jcp ? 15.0 : 0.0)).clamp(0.0, 100.0);
          final grossBrl = (ev.totalOverrideBrl != null && ev.totalOverrideBrl! >= 0)
              ? ev.totalOverrideBrl!
              : runningQty * perShare * fx;
          if (grossBrl <= 0.005) continue;
          final netBrl = (ev.totalOverrideBrl != null && ev.source != CntEventSource.auto)
              ? ev.totalOverrideBrl!
              : grossBrl * (1.0 - taxRate / 100.0);
          if (ev.source == CntEventSource.auto) autoDividendsCount += 1;

          final suffix = ev.eventKey.length > 6
              ? ev.eventKey.substring(ev.eventKey.length - 6)
              : ev.eventKey;
          computedDividends.add(
            CntComputedDividendRecord(
              id: 'div-$ticker-${ev.exDate}-$suffix',
              eventKey: ev.eventKey,
              ticker: ticker,
              assetName: assetName,
              assetClass: assetClass,
              kind: ev.kind,
              exDate: ev.exDate,
              paymentDate: ev.paymentDate,
              heldQuantity: _roundTo(runningQty, 4),
              amountPerShare: perShare,
              grossBrl: _roundTo(grossBrl, 2),
              taxRatePct: taxRate,
              netBrl: _roundTo(netBrl, 2),
              currency: currency,
              source: ev.source,
              notes: ev.notes,
            ),
          );
        }
      }

      if (splitsAppliedForTicker > 0 && runningQty > 0) {
        splitAdjustedPositions[ticker] = CntSplitAdjustedPosition(
          quantity: _roundTo(runningQty, 4),
          avgPrice: _roundTo(runningAvg, 2),
          appliedSplitsCount: splitsAppliedForTicker,
        );
      }
    }

    // Merge user-entered manual income transactions avoiding double counting in the same ticker+month
    final autoTickerMonths = computedDividends
        .map((d) => '${d.ticker}|${(d.paymentDate ?? d.exDate).substring(0, 7)}')
        .toSet();

    for (final tx in manualIncomeTxs) {
      final tk = (tx.ticker ?? '').trim().toUpperCase();
      if (tk.isEmpty || tx.totalBrl <= 0 || tx.date.length < 7) continue;
      final ym = tx.date.substring(0, 7);
      if (autoTickerMonths.contains('$tk|$ym')) continue;
      final asset = assetMap[tk];
      computedDividends.add(
        CntComputedDividendRecord(
          id: 'txdiv-${tx.id}',
          eventKey: 'tx_${tx.id}',
          ticker: tk,
          assetName: asset?.name ?? tk,
          assetClass:
              asset?.assetClass ?? (tx.assetClass != 'Conta / Caixa' ? tx.assetClass : 'Ações BR'),
          kind: tx.type == 'JCP' ? CntCorporateEventKind.jcp : CntCorporateEventKind.dividend,
          exDate: tx.date,
          paymentDate: tx.date,
          heldQuantity: tx.quantity ?? asset?.quantity ?? 0.0,
          amountPerShare: tx.unitPrice ?? 0.0,
          grossBrl: _roundTo(tx.totalBrl, 2),
          taxRatePct: 0.0,
          netBrl: _roundTo(tx.totalBrl, 2),
          currency: asset?.currency ?? 'BRL',
          source: CntEventSource.manual,
          notes: tx.notes.isNotEmpty ? tx.notes : 'Lançado no extrato manual',
        ),
      );
    }

    appliedSplits.sort((a, b) => b.exDate.compareTo(a.exDate));
    computedDividends.sort(
      (a, b) => (b.paymentDate ?? b.exDate).compareTo(a.paymentDate ?? a.exDate),
    );

    return CntConsolidatedEventsResult(
      appliedSplits: appliedSplits,
      computedDividends: computedDividends,
      splitAdjustedPositions: splitAdjustedPositions,
      autoDividendsCount: autoDividendsCount,
      autoSplitsCount: autoSplitsCount,
      overriddenCount: overriddenCount,
    );
  }
}
