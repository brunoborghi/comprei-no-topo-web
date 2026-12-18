// Reference Cross-Platform TradingView Lightweight Charts v5 Widget for Flutter
// Works identically on Android, iOS (webview_flutter) AND Web (HtmlElementView iframe + postMessage)
// using the local bundled assets/charts/tv_chart.html + lightweight-charts.standalone.production.js.
//
// Zero external CDN dependency, zero CORS blocks, 100% identical to LiveMarketView.tsx!
//
// Required pubspec.yaml setup:
//   dependencies:
//     webview_flutter: ^4.10.0
//     web: ^1.1.0 # for Flutter Web conditional file
//   flutter:
//     assets:
//       - assets/charts/tv_chart.html
//       - assets/charts/lightweight-charts.standalone.production.js

import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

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

/// JSON payload sent to window.renderCntChart(payload) inside assets/charts/tv_chart.html
String buildCntTradingViewPayload({
  required List<CntCandleBarDto> bars,
  required bool isDark,
  required String chartStyle, // 'candlestick' | 'line' | 'area'
  required CntTvIndicatorFlags indicators,
  required bool isIntraday,
  List<Map<String, dynamic>> drawings = const [],
}) {
  return jsonEncode({
    'bars': bars.map((b) => b.toJson()).toList(),
    'theme': isDark ? 'dark' : 'light',
    'chartStyle': chartStyle,
    'indicators': indicators.toJson(),
    'isIntraday': isIntraday,
    'drawings': drawings,
  });
}

/*
 * IMPLEMENTATION GUIDE FOR ANTIGRAVITY (Split with conditional exports):
 *
 * lib/features/market_news/presentation/widgets/tradingview/
 *   ├── cnt_tradingview_chart.dart          # Public widget selecting web vs mobile via conditional import
 *   ├── cnt_tradingview_chart_mobile.dart   # Uses webview_flutter:
 *   │                                       #   controller.setJavaScriptMode(JavaScriptMode.unrestricted)
 *   │                                       #   controller.addJavaScriptChannel('CntChartBridge', onMessageReceived: ...)
 *   │                                       #   controller.loadFlutterAsset('assets/charts/tv_chart.html')
 *   │                                       #   On 'ready' or didUpdateWidget -> controller.runJavaScript('window.renderCntChart($jsonPayload);')
 *   └── cnt_tradingview_chart_web.dart      # Uses dart:ui_web (platformViewRegistry.registerViewFactory) + package:web HTMLIFrameElement:
 *                                           #   iframe.src = 'assets/assets/charts/tv_chart.html' (note Flutter Web prefixes assets/assets/)
 *                                           #   iframe.style.border = 'none'; iframe.style.width = '100%'; iframe.style.height = '100%';
 *                                           #   Listen window.onMessage where event.data['source'] == 'cnt_tv_chart'
 *                                           #   On 'ready' or didUpdateWidget -> iframe.contentWindow.postMessage({'target':'cnt_tv_chart','action':'render','payload': map}, '*')
 *
 * CRITICAL FOR FLUTTER WEB ASSET PATH:
 * - On Flutter Web, assets declared as `assets/charts/tv_chart.html` are served at
 *   `assets/assets/charts/tv_chart.html` in debug & release builds.
 * - Always verify `iframe.src` resolves (or inject `rootBundle.loadString` into `iframe.srcdoc`
 *   with `lightweight-charts.standalone.production.js` inlined inside `<script>` — `srcdoc` works 100%
 *   regardless of base-href or subpath hosting!).
 *
 * RECOMMENDED ZERO-PATH-BUG APPROACH FOR WEB (`srcdoc` inlined once via rootBundle):
 *   final html = await rootBundle.loadString('assets/charts/tv_chart.html');
 *   final js = await rootBundle.loadString('assets/charts/lightweight-charts.standalone.production.js');
 *   final standaloneHtml = html.replaceFirst(
 *     '<script src="./lightweight-charts.standalone.production.js"></script>',
 *     '<script>$js</script>',
 *   );
 *   iframe.srcdoc = standaloneHtml.toJS;
 * This guarantees TradingView Lightweight Charts v5 ALWAYS loads on Flutter Web, Android, and iOS!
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
