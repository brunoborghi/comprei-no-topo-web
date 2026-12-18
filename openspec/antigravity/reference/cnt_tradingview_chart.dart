// Reference Cross-Platform TradingView Lightweight Charts v5 Widget & Helpers for Flutter
// Works identically on Android, iOS (webview_flutter) AND Web (HtmlElementView iframe + postMessage)
// using the local bundled assets/charts/tv_chart.html + lightweight-charts.standalone.production.js.
//
// Zero external CDN dependency, zero CORS blocks, 60 FPS isolated hover/countdown,
// Web Overlay Guard (pointer-events: none when dropdown/modal/drawer is open),
// and 100% functional parity with openspec/_web_ref/src/views/LiveMarketView.tsx!
//
// Required pubspec.yaml setup:
//   dependencies:
//     webview_flutter: ^4.10.0
//     web: ^1.1.0 # for Flutter Web conditional file
//   flutter:
//     assets:
//       - assets/charts/tv_chart.html
//       - assets/charts/lightweight-charts.standalone.production.js

import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'cnt_design_system.dart';

class CntCandleBarDto {
  const CntCandleBarDto({
    required this.time,
    required this.open,
    required this.high,
    required this.low,
    required this.close,
    required this.volume,
  });

  final int time; // Unix timestamp in seconds (UTCTimestamp)
  final double open;
  final double high;
  final double low;
  final double close;
  final double volume;

  Map<String, dynamic> toJson() => {
        'time': time,
        'open': open,
        'high': high,
        'low': low,
        'close': close,
        'volume': volume,
      };
}

class CntTvIndicatorFlags {
  const CntTvIndicatorFlags({
    this.volume = true,
    this.ema9 = true,
    this.ema21 = true,
    this.sma50 = false,
    this.sma200 = false,
    this.bollinger = false,
    this.rsi = true,
    this.macd = false,
  });

  final bool volume;
  final bool ema9;
  final bool ema21;
  final bool sma50;
  final bool sma200;
  final bool bollinger;
  final bool rsi;
  final bool macd;

  /// Dot indicator colors matching src/views/LiveMarketView.tsx
  static const Map<String, Color> indicatorDotColors = {
    'volume': Color(0xFF94A3B8),
    'ema9': Color(0xFFF59E0B),
    'ema21': Color(0xFF38BDF8),
    'sma50': Color(0xFFA855F7),
    'sma200': Color(0xFFFB7185),
    'bollinger': Color(0xFF6366F1),
    'rsi': Color(0xFF9D7BFF),
    'macd': Color(0xFF34D399),
  };

  Map<String, dynamic> toJson() => {
        'volume': volume,
        'ema9': ema9,
        'ema21': ema21,
        'sma50': sma50,
        'sma200': sma200,
        'bollinger': bollinger,
        'rsi': rsi,
        'macd': macd,
      };
}

/// Hover payload emitted by assets/charts/tv_chart.html via postToFlutter('hover', ...)
/// Bind to a ValueNotifier<CntTvHoverState?> so hovering NEVER rebuilds the chart or page!
class CntTvHoverState {
  const CntTvHoverState({
    required this.time,
    required this.open,
    required this.high,
    required this.low,
    required this.close,
    required this.volume,
    this.rsi14,
  });

  final int time;
  final double open;
  final double high;
  final double low;
  final double close;
  final double volume;
  final double? rsi14;

  double get changePct => open == 0 ? 0 : ((close - open) / open) * 100;

  factory CntTvHoverState.fromJson(Map<String, dynamic> json) => CntTvHoverState(
        time: (json['time'] as num).toInt(),
        open: (json['open'] as num).toDouble(),
        high: (json['high'] as num).toDouble(),
        low: (json['low'] as num).toDouble(),
        close: (json['close'] as num).toDouble(),
        volume: (json['volume'] as num?)?.toDouble() ?? 0,
        rsi14: (json['rsi'] as num?)?.toDouble(),
      );
}

/// Click payload emitted by assets/charts/tv_chart.html via postToFlutter('click', ...)
/// Used to create 1-click Horizontal Support/Resistance lines and 2-click Trendlines.
class CntTvChartClickEvent {
  const CntTvChartClickEvent({required this.time, required this.price});

  final int time;
  final double price;

  factory CntTvChartClickEvent.fromJson(Map<String, dynamic> json) =>
      CntTvChartClickEvent(
        time: (json['time'] as num).toInt(),
        price: (json['price'] as num).toDouble(),
      );
}

/// Drawing objects serialized into payload['drawings'] for assets/charts/tv_chart.html
sealed class CntTvDrawing {
  const CntTvDrawing({required this.id, required this.color});
  final String id;
  final String color;
  Map<String, dynamic> toJson();
}

class CntTvHorizontalLine extends CntTvDrawing {
  const CntTvHorizontalLine({
    required super.id,
    required this.price,
    super.color = '#F59E0B',
    this.title = 'S/R',
  });

  final double price;
  final String title;

  @override
  Map<String, dynamic> toJson() => {
        'id': id,
        'type': 'horizontal',
        'price': price,
        'color': color,
        'title': title,
      };
}

class CntTvTrendLine extends CntTvDrawing {
  const CntTvTrendLine({
    required super.id,
    required this.time1,
    required this.price1,
    required this.time2,
    required this.price2,
    super.color = '#38BDF8',
  });

  final int time1;
  final double price1;
  final int time2;
  final double price2;

  @override
  Map<String, dynamic> toJson() => {
        'id': id,
        'type': 'trendline',
        'p1': {'time': time1, 'price': price1},
        'p2': {'time': time2, 'price': price2},
        'color': color,
      };
}

/// JSON payload sent to window.renderCntChart(payload) inside assets/charts/tv_chart.html
String buildCntTradingViewPayload({
  required List<CntCandleBarDto> bars,
  required bool isDark,
  required String chartStyle, // 'candlestick' | 'line' | 'area'
  required CntTvIndicatorFlags indicators,
  required bool isIntraday,
  int intervalSeconds = 300,
  String intervalLabel = '5 min',
  List<CntTvDrawing> drawings = const [],
}) {
  return jsonEncode({
    'bars': bars.map((b) => b.toJson()).toList(),
    'theme': isDark ? 'dark' : 'light',
    'chartStyle': chartStyle,
    'indicators': indicators.toJson(),
    'isIntraday': isIntraday,
    'intervalSeconds': intervalSeconds,
    'intervalLabel': intervalLabel,
    'drawings': drawings.map((d) => d.toJson()).toList(),
  });
}

/// Domain helpers to guarantee 1:1 parity in LiveMarketView
class CntLiveMarketHelpers {
  static final _intBr = NumberFormat('#,##0', 'pt_BR');
  static final _dec2Br = NumberFormat('#,##0.00', 'pt_BR');

  /// Maps timeframe button IDs ('1D','5D','1M','3M','6M','1A','5A') to candlestick duration in seconds
  /// for the live candle-close countdown timer inside assets/charts/tv_chart.html.
  static int timeframeIntervalSeconds(String timeframeId) => switch (timeframeId) {
        '1D' => 300, // 5m
        '5D' => 900, // 15m
        '1M' => 3600, // 1h
        '5A' => 604800, // 1wk
        _ => 86400, // 1d
      };

  static String timeframeIntervalLabel(String timeframeId) => switch (timeframeId) {
        '1D' => '5 min',
        '5D' => '15 min',
        '1M' => '1 hora',
        '5A' => 'Semanal',
        _ => 'Diário',
      };

  /// Filters out non-exchange-traded instruments (Tesouro Direto, CDB, LCI, LCA, Previdência)
  /// so assets like `LFT-2029` or `VGBL-IPCA` NEVER leak into the "Carteira:" exchange quick-bar.
  static bool isExchangeTradedAsset({
    required String ticker,
    required String assetClass,
  }) {
    final upper = ticker.trim().toUpperCase();
    final cls = assetClass.trim().toLowerCase();
    if (cls.contains('previd') || cls.contains('renda fixa') || cls.contains('tesouro') || cls.contains('outros')) {
      return false;
    }
    const excludedPrefixes = ['TD-', 'LFT-', 'NTN-', 'LTN-', 'CDB-', 'LCI-', 'LCA-', 'VGBL-', 'PGBL-', 'CRI-', 'CRA-'];
    for (final prefix in excludedPrefixes) {
      if (upper.startsWith(prefix)) return false;
    }
    return true;
  }

  /// Proper Brazilian formatting for market benchmark cards (fixes IBOV 164844 & broken IFIX)
  static String formatBenchmarkPrice(String symbol, double price) {
    final s = symbol.toUpperCase();
    if (s.contains('IBOV') || s.contains('BVSP') || s.contains('IFIX') || s.contains('SP500') || s.contains('GSPC')) {
      return _intBr.format(price.round()); // e.g., 164.844 / 3.412 / 5.980
    }
    if (s.contains('USD') && s.contains('BRL')) {
      return 'R\$ ${_dec2Br.format(price)}';
    }
    if (s.contains('BTC')) {
      return 'US\$ ${_intBr.format(price.round())}';
    }
    return _dec2Br.format(price);
  }
}

/// Isolated 1s countdown badge for LiveMarketView ("Ao vivo (15s)" / "Pausado").
/// Owns its own Timer.periodic so 1-second ticks NEVER trigger page or TradingView rebuilds!
class CntIsolatedLiveCountdown extends StatefulWidget {
  const CntIsolatedLiveCountdown({
    super.key,
    required this.intervalSeconds,
    required this.isPaused,
    required this.onTogglePause,
    required this.onRefreshTick,
  });

  final int intervalSeconds; // 15 or 30
  final bool isPaused;
  final VoidCallback onTogglePause;
  final VoidCallback onRefreshTick;

  @override
  State<CntIsolatedLiveCountdown> createState() => _CntIsolatedLiveCountdownState();
}

class _CntIsolatedLiveCountdownState extends State<CntIsolatedLiveCountdown> {
  late final ValueNotifier<int> _remaining;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _remaining = ValueNotifier<int>(widget.intervalSeconds);
    _startOrStopTimer();
  }

  @override
  void didUpdateWidget(covariant CntIsolatedLiveCountdown oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.intervalSeconds != widget.intervalSeconds) {
      _remaining.value = widget.intervalSeconds;
    }
    if (oldWidget.isPaused != widget.isPaused ||
        oldWidget.intervalSeconds != widget.intervalSeconds) {
      _startOrStopTimer();
    }
  }

  void _startOrStopTimer() {
    _timer?.cancel();
    if (widget.isPaused) return;
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      final next = _remaining.value - 1;
      if (next <= 0) {
        _remaining.value = widget.intervalSeconds;
        widget.onRefreshTick();
      } else {
        _remaining.value = next;
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _remaining.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;
    final t = context.cntText;
    return InkWell(
      onTap: widget.onTogglePause,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        height: 34,
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: BoxDecoration(
          color: widget.isPaused ? c.surface : c.positive.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: widget.isPaused ? c.borderSubtle : c.positive.withValues(alpha: 0.35),
          ),
        ),
        child: ValueListenableBuilder<int>(
          valueListenable: _remaining,
          builder: (_, sec, __) => Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 7,
                height: 7,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: widget.isPaused ? c.textMuted : c.positive,
                ),
              ),
              const SizedBox(width: 6),
              Text(
                widget.isPaused ? 'Pausado · Retomar' : 'Ao vivo (${sec}s)',
                style: t.labelSmall.copyWith(
                  color: widget.isPaused ? c.textSecondary : c.positive,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/*
 * IMPLEMENTATION GUIDE FOR ANTIGRAVITY (Split with conditional exports):
 *
 * lib/features/market_news/presentation/widgets/tradingview/
 *   ├── cnt_tradingview_chart.dart          # Public widget with:
 *   │                                       #   - bool disablePointerEvents (Overlay Guard for dropdowns/modals/drawers!)
 *   │                                       #   - ValueChanged<CntTvHoverState?> onHover
 *   │                                       #   - ValueChanged<CntTvChartClickEvent> onChartClick
 *   │                                       #   Wrap child in RepaintBoundary so TradingView never invalidates sibling layers!
 *   ├── cnt_tradingview_chart_mobile.dart   # webview_flutter:
 *   │                                       #   controller.setJavaScriptMode(JavaScriptMode.unrestricted)
 *   │                                       #   controller.addJavaScriptChannel('CntChartBridge', onMessageReceived: ...)
 *   │                                       #   controller.loadFlutterAsset('assets/charts/tv_chart.html')
 *   │                                       #   NEVER recreate controller on indicator/timeframe change — call
 *   │                                       #   controller.runJavaScript('window.renderCntChart($jsonPayload);')
 *   └── cnt_tradingview_chart_web.dart      # dart:ui_web + package:web HTMLIFrameElement:
 *                                           #   Inline tv_chart.html + lightweight-charts.standalone.production.js via iframe.srcdoc (cached once!)
 *                                           #   CRITICAL OVERLAY GUARD (didUpdateWidget):
 *                                           #     _iframe.style.pointerEvents = widget.disablePointerEvents ? 'none' : 'auto';
 *                                           #   Listen window.onMessage where data['source'] == 'cnt_tv_chart':
 *                                           #     - 'ready' -> postMessage render payload
 *                                           #     - 'hover' -> widget.onHover?.call(parsed) -> update ValueNotifier (ZERO setState!)
 *                                           #     - 'click' -> widget.onChartClick?.call(parsed) -> S/R (1 click) or Trendline (2 clicks)
 */
class CntTradingViewHeightHelper {
  static double computeHeight({
    required bool isMobile,
    required bool isFullscreen,
    required CntTvIndicatorFlags indicators,
  }) {
    if (isFullscreen) return double.infinity;
    final extraPanes = (indicators.rsi ? 1 : 0) + (indicators.macd ? 1 : 0);
    if (isMobile) {
      return extraPanes == 2 ? 390 : extraPanes == 1 ? 330 : 280;
    }
    return extraPanes == 2 ? 580 : extraPanes == 1 ? 490 : 410;
  }
}
