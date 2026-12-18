// Reference Analytical Charts (Syncfusion Flutter Charts — 1:1 Visual Parity with Recharts in Web Prototype)
// Replaces bare fl_chart to match Recharts' smooth spline gradients, floating crosshair TrackballBehavior
// tooltips, stacked monthly dividend bars, and interactive allocation doughnut across Android, iOS & Web.
//
// Add to pubspec.yaml:
//   flutter pub add syncfusion_flutter_charts
// (Free Community License for individual developers & companies with < $1M annual gross revenue.)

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

/// 1:1 match for Recharts AreaChart + dashed invested Line in src/views/PulsoView.tsx
class CntWealthEvolutionChart extends StatelessWidget {
  const CntWealthEvolutionChart({
    super.key,
    required this.data,
    required this.formatCurrency,
    this.height = 270,
  });

  final List<WealthPoint> data;
  final String Function(double value) formatCurrency;
  final double height;

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;

    return SizedBox(
      height: height,
      child: SfCartesianChart(
        plotAreaBorderWidth: 0,
        margin: const EdgeInsets.fromLTRB(0, 10, 12, 0),
        primaryXAxis: CategoryAxis(
          axisLine: const AxisLine(width: 0),
          majorTickLines: const MajorTickLines(width: 0),
          majorGridLines: const MajorGridLines(width: 0),
          labelStyle: TextStyle(
            color: c.textSecondary,
            fontSize: 11,
            fontFeatures: CntTheme.tabular,
          ),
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
            final v = args.value.toDouble();
            final text = v >= 1000 ? '${(v / 1000).toStringAsFixed(0)}k' : v.toStringAsFixed(0);
            return ChartAxisLabel(
              text,
              TextStyle(
                color: c.textSecondary,
                fontSize: 11,
                fontFeatures: CntTheme.tabular,
              ),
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
            textStyle: TextStyle(
              color: c.textPrimary,
              fontSize: 12,
              fontFeatures: CntTheme.tabular,
            ),
          ),
        ),
        series: <CartesianSeries<WealthPoint, String>>[
          SplineAreaSeries<WealthPoint, String>(
            name: 'Patrimônio',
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
            dataSource: data,
            xValueMapper: (p, _) => p.month,
            yValueMapper: (p, _) => p.investedBrl,
            color: c.textSecondary,
            width: 1.6,
            dashArray: const <double>[5, 5],
          ),
        ],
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
  });

  final List<AllocationSlice> slices;
  final String centerTopLabel;
  final String centerPercentLabel;
  final Widget centerValueWidget;
  final ValueChanged<AllocationSlice?>? onSliceTapped;

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;
    return SizedBox(
      width: 212,
      height: 212,
      child: Stack(
        alignment: Alignment.center,
        children: [
          SfCircularChart(
            margin: EdgeInsets.zero,
            series: <CircularSeries<AllocationSlice, String>>[
              DoughnutSeries<AllocationSlice, String>(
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
                    style: TextStyle(fontSize: 11, color: c.textSecondary),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    centerPercentLabel,
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w600,
                      color: c.textPrimary,
                      fontFeatures: CntTheme.tabular,
                    ),
                  ),
                  const SizedBox(height: 2),
                  centerValueWidget,
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
