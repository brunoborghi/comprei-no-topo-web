// Reference Analytical Charts (Syncfusion Flutter Charts — 1:1 Visual Parity + 60 FPS Performance)
// Replaces bare fl_chart and enforces:
//   - RepaintBoundary around every SfCartesianChart / SfCircularChart
//   - animationDuration: 0 on reactive/filterable/slider-driven series (ZERO 1500ms jank!)
//   - Single-line Y-axis formatting ("100k", "R$ 400" — never wraps onto 2 lines)
//   - Pre-computed context.cntText (ZERO GoogleFonts.*() calls inside build())
//   - Proper bar thickness (width: 0.58, spacing: 0.1) + onPointTap month filter in Dividends
//
// Add to pubspec.yaml:
//   flutter pub add syncfusion_flutter_charts

import 'package:flutter/material.dart';
import 'package:syncfusion_flutter_charts/charts.dart';
import 'cnt_design_system.dart';

class WealthPoint {
  const WealthPoint({
    required this.month,
    required this.portfolioBrl,
    required this.investedBrl,
  });

  final String month;
  final double portfolioBrl;
  final double investedBrl;
}

/// Compact single-line Y-axis formatter (prevents "R$\n100 mil" 2-line wrapping)
String formatCompactAxisBrl(double v, {bool prefixR = false}) {
  final p = prefixR ? 'R\$ ' : '';
  if (v.abs() >= 1000000) {
    return '$p${(v / 1000000).toStringAsFixed(1).replaceAll('.0', '')}M';
  }
  if (v.abs() >= 1000) {
    return '$p${(v / 1000).toStringAsFixed(0)}k';
  }
  return '$p${v.toStringAsFixed(0)}';
}

/// 1:1 match for Recharts AreaChart + dashed invested Line in src/views/PulsoView.tsx
/// Also reusable for Simulador FIRE projection with animationDuration = 0.
class CntWealthEvolutionChart extends StatelessWidget {
  const CntWealthEvolutionChart({
    super.key,
    required this.data,
    required this.formatCurrency,
    this.height = 270,
    this.animationDuration = 0, // 0ms for instant 60 FPS tab/filter/slider updates
  });

  final List<WealthPoint> data;
  final String Function(double value) formatCurrency;
  final double height;
  final double animationDuration;

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;
    final axisStyle = context.cntText.tableCellMuted.copyWith(fontSize: 11);

    return RepaintBoundary(
      child: SizedBox(
        height: height,
        child: SfCartesianChart(
          plotAreaBorderWidth: 0,
          margin: const EdgeInsets.fromLTRB(4, 10, 12, 0),
          primaryXAxis: CategoryAxis(
            axisLine: const AxisLine(width: 0),
            majorTickLines: const MajorTickLines(width: 0),
            majorGridLines: const MajorGridLines(width: 0),
            labelStyle: axisStyle,
          ),
          primaryYAxis: NumericAxis(
            axisLine: const AxisLine(width: 0),
            majorTickLines: const MajorTickLines(width: 0),
            majorGridLines: MajorGridLines(
              width: 1,
              dashArray: const <double>[3, 4],
              color: c.borderSubtle,
            ),
            axisLabelFormatter: (AxisLabelRenderDetails args) {
              return ChartAxisLabel(
                formatCompactAxisBrl(args.value.toDouble()),
                axisStyle,
              );
            },
          ),
          trackballBehavior: TrackballBehavior(
            enable: true,
            activationMode: ActivationMode.singleTap,
            tooltipDisplayMode: TrackballDisplayMode.groupAllPoints,
            lineType: TrackballLineType.vertical,
            lineColor: c.borderStrong,
            lineDashArray: const <double>[4, 4],
            tooltipSettings: InteractiveTooltip(
              color: c.elevated,
              borderColor: c.borderStrong,
              borderWidth: 1,
              textStyle: context.cntText.tableCell.copyWith(fontSize: 12),
            ),
          ),
          series: <CartesianSeries<WealthPoint, String>>[
            SplineAreaSeries<WealthPoint, String>(
              name: 'Patrimônio',
              animationDuration: animationDuration,
              dataSource: data,
              xValueMapper: (p, _) => p.month,
              yValueMapper: (p, _) => p.portfolioBrl,
              borderColor: CntColors.chartPortfolioLine,
              borderWidth: 2.5,
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  CntColors.chartPortfolioFill.withValues(alpha: 0.32),
                  CntColors.chartPortfolioFill.withValues(alpha: 0.02),
                ],
              ),
              markerSettings: MarkerSettings(
                isVisible: false,
                color: CntColors.chartPortfolioLine,
                borderColor: c.card,
                borderWidth: 2,
              ),
            ),
            SplineSeries<WealthPoint, String>(
              name: 'Capital aplicado',
              animationDuration: animationDuration,
              dataSource: data,
              xValueMapper: (p, _) => p.month,
              yValueMapper: (p, _) => p.investedBrl,
              color: c.textSecondary,
              width: 1.6,
              dashArray: const <double>[5, 5],
            ),
          ],
        ),
      ),
    );
  }
}

class MonthlyDividendBarPoint {
  const MonthlyDividendBarPoint({
    required this.monthKey, // e.g., '2026-08'
    required this.monthLabel, // e.g., 'Ago'
    required this.receivedBrl,
    required this.announcedBrl,
    required this.estimatedBrl,
  });

  final String monthKey;
  final String monthLabel;
  final double receivedBrl;
  final double announcedBrl;
  final double estimatedBrl;
}

/// 1:1 match for Monthly Stacked Dividend Bars in src/views/ProventosView.tsx
/// Fixes skinny vertical sticks by setting width: 0.58 + spacing: 0.1 + rounded top corners,
/// and supports clicking any month bar (onMonthTapped) to filter the ledger below.
class CntMonthlyDividendsBarChart extends StatelessWidget {
  const CntMonthlyDividendsBarChart({
    super.key,
    required this.data,
    this.selectedMonthKey,
    this.onMonthTapped,
    this.height = 250,
    this.animationDuration = 0,
  });

  final List<MonthlyDividendBarPoint> data;
  final String? selectedMonthKey;
  final ValueChanged<String?>? onMonthTapped;
  final double height;
  final double animationDuration;

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;
    final axisStyle = context.cntText.tableCellMuted.copyWith(fontSize: 11);

    Color dimIfUnselected(Color base, String monthKey) {
      if (selectedMonthKey == null || selectedMonthKey == monthKey) return base;
      return base.withValues(alpha: 0.28);
    }

    void handleTap(ChartPointDetails details) {
      final idx = details.pointIndex;
      if (idx == null || idx < 0 || idx >= data.length) return;
      final tappedKey = data[idx].monthKey;
      onMonthTapped?.call(selectedMonthKey == tappedKey ? null : tappedKey);
    }

    return RepaintBoundary(
      child: SizedBox(
        height: height,
        child: SfCartesianChart(
          plotAreaBorderWidth: 0,
          margin: const EdgeInsets.fromLTRB(4, 10, 12, 0),
          primaryXAxis: CategoryAxis(
            axisLine: const AxisLine(width: 0),
            majorTickLines: const MajorTickLines(width: 0),
            majorGridLines: const MajorGridLines(width: 0),
            labelStyle: axisStyle,
          ),
          primaryYAxis: NumericAxis(
            axisLine: const AxisLine(width: 0),
            majorTickLines: const MajorTickLines(width: 0),
            majorGridLines: MajorGridLines(
              width: 1,
              dashArray: const <double>[3, 4],
              color: c.borderSubtle,
            ),
            axisLabelFormatter: (AxisLabelRenderDetails args) {
              return ChartAxisLabel(
                formatCompactAxisBrl(args.value.toDouble(), prefixR: true),
                axisStyle,
              );
            },
          ),
          tooltipBehavior: TooltipBehavior(
            enable: true,
            color: c.elevated,
            borderColor: c.borderStrong,
            borderWidth: 1,
            textStyle: context.cntText.tableCell.copyWith(fontSize: 12),
          ),
          series: <CartesianSeries<MonthlyDividendBarPoint, String>>[
            StackedColumnSeries<MonthlyDividendBarPoint, String>(
              name: 'Recebido',
              animationDuration: animationDuration,
              width: 0.58,
              spacing: 0.1,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(6)),
              dataSource: data,
              xValueMapper: (p, _) => p.monthLabel,
              yValueMapper: (p, _) => p.receivedBrl,
              pointColorMapper: (p, _) => dimIfUnselected(c.accent, p.monthKey),
              onPointTap: handleTap,
            ),
            StackedColumnSeries<MonthlyDividendBarPoint, String>(
              name: 'Anunciado',
              animationDuration: animationDuration,
              width: 0.58,
              spacing: 0.1,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(6)),
              dataSource: data,
              xValueMapper: (p, _) => p.monthLabel,
              yValueMapper: (p, _) => p.announcedBrl,
              pointColorMapper: (p, _) => dimIfUnselected(c.info, p.monthKey),
              onPointTap: handleTap,
            ),
            StackedColumnSeries<MonthlyDividendBarPoint, String>(
              name: 'Estimado',
              animationDuration: animationDuration,
              width: 0.58,
              spacing: 0.1,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(6)),
              dataSource: data,
              xValueMapper: (p, _) => p.monthLabel,
              yValueMapper: (p, _) => p.estimatedBrl,
              pointColorMapper: (p, _) => dimIfUnselected(c.warning, p.monthKey),
              onPointTap: handleTap,
            ),
          ],
        ),
      ),
    );
  }
}

class AllocationSlice {
  const AllocationSlice({
    required this.label,
    required this.valueBrl,
    required this.pct,
    required this.color,
  });

  final String label;
  final double valueBrl;
  final double pct;
  final Color color;
}

/// 1:1 match for the thin Interactive Donut Ring in src/views/PulsoView.tsx
class CntAllocationDonutChart extends StatelessWidget {
  const CntAllocationDonutChart({
    super.key,
    required this.slices,
    required this.centerTopLabel,
    required this.centerPercentLabel,
    required this.centerValueWidget,
    this.onSliceTapped,
    this.animationDuration = 250,
  });

  final List<AllocationSlice> slices;
  final String centerTopLabel;
  final String centerPercentLabel;
  final Widget centerValueWidget;
  final ValueChanged<AllocationSlice?>? onSliceTapped;
  final double animationDuration;

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;
    final t = context.cntText;
    return RepaintBoundary(
      child: SizedBox(
        width: 212,
        height: 212,
        child: Stack(
          alignment: Alignment.center,
          children: [
            SfCircularChart(
              margin: EdgeInsets.zero,
              series: <CircularSeries<AllocationSlice, String>>[
                DoughnutSeries<AllocationSlice, String>(
                  animationDuration: animationDuration,
                  dataSource: slices,
                  xValueMapper: (s, _) => s.label,
                  yValueMapper: (s, _) => s.pct,
                  pointColorMapper: (s, _) => s.color,
                  innerRadius: '78%',
                  radius: '94%',
                  strokeColor: c.card,
                  strokeWidth: 2,
                  explode: true,
                  explodeOffset: '4%',
                  onPointTap: (details) {
                    final idx = details.pointIndex;
                    if (idx != null && idx >= 0 && idx < slices.length) {
                      onSliceTapped?.call(slices[idx]);
                    }
                  },
                ),
              ],
            ),
            IgnorePointer(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      centerTopLabel,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: t.labelSmall,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      centerPercentLabel,
                      style: t.kpiSmall.copyWith(fontSize: 18),
                    ),
                    const SizedBox(height: 2),
                    centerValueWidget,
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
