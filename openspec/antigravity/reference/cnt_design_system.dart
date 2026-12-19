// Reference Design System for Comprei no Topo (Flutter Android, iOS & Web)
// Source of truth: openspec/contracts/design-tokens.json + src/index.css + src/components/DesignSystem.tsx
//
// KEY RULES ENFORCED HERE:
// 1. Typography: 100% IBM Plex Sans + FontFeature.tabularFigures() for ALL numbers, KPIs, and tables.
//    IBM Plex Mono is ONLY for ⌘K hints and TradingView internal axis.
// 2. Performance: All TextStyles are pre-computed ONCE inside CntTextStyles (ThemeExtension).
//    NEVER call GoogleFonts.*() inside Widget.build()!
// 3. Contrast: Primary CTA uses #7C3AED + #FFFFFF in Dark (#6335C9 + #FFFFFF in Light) for WCAG AA.
// 4. Unified Primitives: CntSectionCard, CntKpiCard, CntPrimaryButton, CntSecondaryButton,
//    CntSegmentedTabs, CntRightDrawer (460px desktop / 24px bottom sheet mobile).

import 'dart:ui';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

@immutable
class CntColors extends ThemeExtension<CntColors> {
  const CntColors({
    required this.canvas,
    required this.surface,
    required this.card,
    required this.elevated,
    required this.sidebar,
    required this.primary,
    required this.primaryButtonBg,
    required this.primaryButtonFg,
    required this.primaryHover,
    required this.primarySoft,
    required this.onPrimary,
    required this.accent,
    required this.info,
    required this.infoSoft,
    required this.positive,
    required this.positiveSoft,
    required this.negative,
    required this.negativeSoft,
    required this.warning,
    required this.warningSoft,
    required this.textPrimary,
    required this.textSecondary,
    required this.borderSubtle,
    required this.borderStrong,
    required this.heatLevels,
  });

  final Color canvas;
  final Color surface;
  final Color card;
  final Color elevated;
  final Color sidebar;
  final Color primary;
  final Color primaryButtonBg;
  final Color primaryButtonFg;
  final Color primaryHover;
  final Color primarySoft;
  final Color onPrimary;
  final Color accent;
  final Color info;
  final Color infoSoft;
  final Color positive;
  final Color positiveSoft;
  final Color negative;
  final Color negativeSoft;
  final Color warning;
  final Color warningSoft;
  final Color textPrimary;
  final Color textSecondary;
  final Color borderSubtle;
  final Color borderStrong;
  final List<Color> heatLevels;

  static const Map<String, Color> assetClassColors = {
    'Ações BR': Color(0xFF9D7BFF),
    'FIIs': Color(0xFF38BDF8),
    'Stocks EUA': Color(0xFF34D399),
    'Tesouro': Color(0xFFFBBF24),
    'Renda Fixa': Color(0xFF818CF8),
    'Previdência / Outros': Color(0xFFF472B6),
  };

  static const Color chartPortfolioLine = Color(0xFFA78BFA);
  static const Color chartPortfolioFill = Color(0xFF8B5CF6);
  static const Color benchmarkCdi = Color(0xFF38BDF8);
  static const Color benchmarkIpca = Color(0xFFFBBF24);
  static const Color benchmarkIbov = Color(0xFF34D399);
  static const Color benchmarkIfix = Color(0xFFF472B6);
  static const Color benchmarkSp500 = Color(0xFF818CF8);

  static const CntColors dark = CntColors(
    canvas: Color(0xFF120E20),
    surface: Color(0xFF161126),
    card: Color(0xFF1B152E),
    elevated: Color(0xFF241C3B),
    sidebar: Color(0xFF0E0B1A),
    primary: Color(0xFF9D7BFF),
    primaryButtonBg: Color(0xFF7C3AED), // WCAG AA contrast with #FFFFFF
    primaryButtonFg: Color(0xFFFFFFFF),
    primaryHover: Color(0xFFAE90FF),
    primarySoft: Color(0x249D7BFF),
    onPrimary: Color(0xFF120E20),
    accent: Color(0xFFC4B5FD),
    info: Color(0xFF38BDF8),
    infoSoft: Color(0x2138BDF8),
    positive: Color(0xFF34D399),
    positiveSoft: Color(0x1F34D399),
    negative: Color(0xFFFB7185),
    negativeSoft: Color(0x1FFB7185),
    warning: Color(0xFFFBBF24),
    warningSoft: Color(0x1FFBBF24),
    textPrimary: Color(0xFFF7F5FF),
    textSecondary: Color(0xFFA99FC4),
    borderSubtle: Color(0x12FFFFFF),
    borderStrong: Color(0x2EFFFFFF),
    heatLevels: [
      Color(0xFF171227),
      Color(0xFF2A2042),
      Color(0xFF3E2D66),
      Color(0xFF5D409B),
      Color(0xFF7E55CE),
      Color(0xFFB294FF),
    ],
  );

  static const CntColors light = CntColors(
    canvas: Color(0xFFF6F5FA),
    surface: Color(0xFFFFFFFF),
    card: Color(0xFFFFFFFF),
    elevated: Color(0xFFF2EFFA),
    sidebar: Color(0xFF141024),
    primary: Color(0xFF6335C9),
    primaryButtonBg: Color(0xFF6335C9),
    primaryButtonFg: Color(0xFFFFFFFF),
    primaryHover: Color(0xFF5328B5),
    primarySoft: Color(0x176335C9),
    onPrimary: Color(0xFFFFFFFF),
    accent: Color(0xFF5933A6),
    info: Color(0xFF0369A1),
    infoSoft: Color(0x170369A1),
    positive: Color(0xFF047857),
    positiveSoft: Color(0x17047857),
    negative: Color(0xFFBE123C),
    negativeSoft: Color(0x17BE123C),
    warning: Color(0xFFB45309),
    warningSoft: Color(0x1AB45309),
    textPrimary: Color(0xFF141024),
    textSecondary: Color(0xFF5B5570),
    borderSubtle: Color(0x14141024),
    borderStrong: Color(0x2E141024),
    heatLevels: [
      Color(0xFFF5F3FA),
      Color(0xFFECE4FC),
      Color(0xFFDACAFB),
      Color(0xFFB99CF5),
      Color(0xFF8E63DE),
      Color(0xFF6335C9),
    ],
  );

  @override
  CntColors copyWith({
    Color? canvas,
    Color? surface,
    Color? card,
    Color? elevated,
    Color? sidebar,
    Color? primary,
    Color? primaryButtonBg,
    Color? primaryButtonFg,
    Color? primaryHover,
    Color? primarySoft,
    Color? onPrimary,
    Color? accent,
    Color? info,
    Color? infoSoft,
    Color? positive,
    Color? positiveSoft,
    Color? negative,
    Color? negativeSoft,
    Color? warning,
    Color? warningSoft,
    Color? textPrimary,
    Color? textSecondary,
    Color? borderSubtle,
    Color? borderStrong,
    List<Color>? heatLevels,
  }) {
    return CntColors(
      canvas: canvas ?? this.canvas,
      surface: surface ?? this.surface,
      card: card ?? this.card,
      elevated: elevated ?? this.elevated,
      sidebar: sidebar ?? this.sidebar,
      primary: primary ?? this.primary,
      primaryButtonBg: primaryButtonBg ?? this.primaryButtonBg,
      primaryButtonFg: primaryButtonFg ?? this.primaryButtonFg,
      primaryHover: primaryHover ?? this.primaryHover,
      primarySoft: primarySoft ?? this.primarySoft,
      onPrimary: onPrimary ?? this.onPrimary,
      accent: accent ?? this.accent,
      info: info ?? this.info,
      infoSoft: infoSoft ?? this.infoSoft,
      positive: positive ?? this.positive,
      positiveSoft: positiveSoft ?? this.positiveSoft,
      negative: negative ?? this.negative,
      negativeSoft: negativeSoft ?? this.negativeSoft,
      warning: warning ?? this.warning,
      warningSoft: warningSoft ?? this.warningSoft,
      textPrimary: textPrimary ?? this.textPrimary,
      textSecondary: textSecondary ?? this.textSecondary,
      borderSubtle: borderSubtle ?? this.borderSubtle,
      borderStrong: borderStrong ?? this.borderStrong,
      heatLevels: heatLevels ?? this.heatLevels,
    );
  }

  @override
  CntColors lerp(ThemeExtension<CntColors>? other, double t) {
    if (other is! CntColors) return this;
    return CntColors(
      canvas: Color.lerp(canvas, other.canvas, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      card: Color.lerp(card, other.card, t)!,
      elevated: Color.lerp(elevated, other.elevated, t)!,
      sidebar: Color.lerp(sidebar, other.sidebar, t)!,
      primary: Color.lerp(primary, other.primary, t)!,
      primaryButtonBg: Color.lerp(primaryButtonBg, other.primaryButtonBg, t)!,
      primaryButtonFg: Color.lerp(primaryButtonFg, other.primaryButtonFg, t)!,
      primaryHover: Color.lerp(primaryHover, other.primaryHover, t)!,
      primarySoft: Color.lerp(primarySoft, other.primarySoft, t)!,
      onPrimary: Color.lerp(onPrimary, other.onPrimary, t)!,
      accent: Color.lerp(accent, other.accent, t)!,
      info: Color.lerp(info, other.info, t)!,
      infoSoft: Color.lerp(infoSoft, other.infoSoft, t)!,
      positive: Color.lerp(positive, other.positive, t)!,
      positiveSoft: Color.lerp(positiveSoft, other.positiveSoft, t)!,
      negative: Color.lerp(negative, other.negative, t)!,
      negativeSoft: Color.lerp(negativeSoft, other.negativeSoft, t)!,
      warning: Color.lerp(warning, other.warning, t)!,
      warningSoft: Color.lerp(warningSoft, other.warningSoft, t)!,
      textPrimary: Color.lerp(textPrimary, other.textPrimary, t)!,
      textSecondary: Color.lerp(textSecondary, other.textSecondary, t)!,
      borderSubtle: Color.lerp(borderSubtle, other.borderSubtle, t)!,
      borderStrong: Color.lerp(borderStrong, other.borderStrong, t)!,
      heatLevels: [
        for (var i = 0; i < heatLevels.length; i++)
          Color.lerp(heatLevels[i], other.heatLevels[i], t)!,
      ],
    );
  }
}

/// Pre-computed Typography Extension (ZERO GoogleFonts calls inside Widget.build()!)
/// Uses IBM Plex Sans + tabularFigures() for ALL KPIs, values, and tables — matching src/index.css (.tnum).
@immutable
class CntTextStyles extends ThemeExtension<CntTextStyles> {
  const CntTextStyles({
    required this.pageTitle,
    required this.sectionTitle,
    required this.kpiValue,
    required this.kpiValueSm,
    required this.body,
    required this.bodySemiBold,
    required this.tableValue,
    required this.label,
    required this.labelSemiBold,
    required this.micro,
    required this.kbdShortcut,
  });

  final TextStyle pageTitle;
  final TextStyle sectionTitle;
  final TextStyle kpiValue;
  final TextStyle kpiValueSm;
  final TextStyle body;
  final TextStyle bodySemiBold;
  final TextStyle tableValue;
  final TextStyle label;
  final TextStyle labelSemiBold;
  final TextStyle micro;
  final TextStyle kbdShortcut; // ONLY place using IBM Plex Mono

  static const List<FontFeature> tabular = [FontFeature.tabularFigures()];

  factory CntTextStyles.fromColors(CntColors c) {
    final sans = GoogleFonts.ibmPlexSans().fontFamily;
    final mono = GoogleFonts.ibmPlexMono().fontFamily;
    return CntTextStyles(
      pageTitle: TextStyle(
        fontFamily: sans,
        fontSize: 16,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.25,
        color: c.textPrimary,
      ),
      sectionTitle: TextStyle(
        fontFamily: sans,
        fontSize: 15,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.2,
        color: c.textPrimary,
      ),
      kpiValue: TextStyle(
        fontFamily: sans,
        fontSize: 24,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.5,
        fontFeatures: tabular,
        color: c.textPrimary,
      ),
      kpiValueSm: TextStyle(
        fontFamily: sans,
        fontSize: 18,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.3,
        fontFeatures: tabular,
        color: c.textPrimary,
      ),
      body: TextStyle(
        fontFamily: sans,
        fontSize: 14,
        fontWeight: FontWeight.w400,
        color: c.textPrimary,
      ),
      bodySemiBold: TextStyle(
        fontFamily: sans,
        fontSize: 13,
        fontWeight: FontWeight.w600,
        color: c.textPrimary,
      ),
      tableValue: TextStyle(
        fontFamily: sans,
        fontSize: 13,
        fontWeight: FontWeight.w600,
        fontFeatures: tabular,
        color: c.textPrimary,
      ),
      label: TextStyle(
        fontFamily: sans,
        fontSize: 12,
        fontWeight: FontWeight.w400,
        color: c.textSecondary,
      ),
      labelSemiBold: TextStyle(
        fontFamily: sans,
        fontSize: 12,
        fontWeight: FontWeight.w600,
        fontFeatures: tabular,
        color: c.textPrimary,
      ),
      micro: TextStyle(
        fontFamily: sans,
        fontSize: 11,
        fontWeight: FontWeight.w500,
        fontFeatures: tabular,
        color: c.textSecondary,
      ),
      kbdShortcut: TextStyle(
        fontFamily: mono,
        fontSize: 10,
        fontWeight: FontWeight.w500,
        color: c.textSecondary,
      ),
    );
  }

  @override
  CntTextStyles copyWith() => this;

  @override
  CntTextStyles lerp(ThemeExtension<CntTextStyles>? other, double t) =>
      t < 0.5 ? this : (other as CntTextStyles? ?? this);
}

extension CntThemeContext on BuildContext {
  CntColors get cnt => Theme.of(this).extension<CntColors>() ?? CntColors.dark;
  CntTextStyles get cntText =>
      Theme.of(this).extension<CntTextStyles>() ??
      CntTextStyles.fromColors(cnt);
}

class CntTheme {
  static const List<FontFeature> tabular = [FontFeature.tabularFigures()];

  static ThemeData? _darkCache;
  static ThemeData? _lightCache;

  /// Cached ThemeData instances — zero re-allocation on rebuilds
  static ThemeData dark() => _darkCache ??= _build(Brightness.dark, CntColors.dark);
  static ThemeData light() => _lightCache ??= _build(Brightness.light, CntColors.light);

  static ThemeData _build(Brightness brightness, CntColors c) {
    final texts = CntTextStyles.fromColors(c);
    final baseText = GoogleFonts.ibmPlexSansTextTheme(
      brightness == Brightness.dark
          ? ThemeData.dark().textTheme
          : ThemeData.light().textTheme,
    ).apply(
      bodyColor: c.textPrimary,
      displayColor: c.textPrimary,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      scaffoldBackgroundColor: c.canvas,
      canvasColor: c.canvas,
      dividerColor: c.borderSubtle,
      colorScheme: ColorScheme(
        brightness: brightness,
        primary: c.primaryButtonBg,
        onPrimary: c.primaryButtonFg,
        secondary: c.accent,
        onSecondary: c.onPrimary,
        error: c.negative,
        onError: Colors.white,
        surface: c.card,
        onSurface: c.textPrimary,
        outline: c.borderSubtle,
        outlineVariant: c.borderStrong,
      ),
      textTheme: baseText,
      extensions: [c, texts],
      appBarTheme: AppBarTheme(
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        backgroundColor: c.surface,
        foregroundColor: c.textPrimary,
      ),
      cardTheme: CardThemeData(
        elevation: 0,
        margin: EdgeInsets.zero,
        surfaceTintColor: Colors.transparent,
        color: c.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: BorderSide(color: c.borderSubtle, width: 1),
        ),
      ),
      dialogTheme: DialogThemeData(
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        backgroundColor: c.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: BorderSide(color: c.borderStrong, width: 1),
        ),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        backgroundColor: c.card,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: c.card,
        isDense: true,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        hintStyle: texts.label,
        labelStyle: texts.label,
        floatingLabelBehavior: FloatingLabelBehavior.always,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: c.borderSubtle),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: c.borderSubtle),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: c.primary, width: 1.5),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          elevation: 0,
          backgroundColor: c.primaryButtonBg,
          foregroundColor: c.primaryButtonFg,
          minimumSize: const Size(40, 40),
          padding: const EdgeInsets.symmetric(horizontal: 14),
          textStyle: texts.labelSemiBold.copyWith(color: c.primaryButtonFg),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          elevation: 0,
          backgroundColor: c.card,
          foregroundColor: c.textPrimary,
          minimumSize: const Size(40, 40),
          padding: const EdgeInsets.symmetric(horizontal: 12),
          side: BorderSide(color: c.borderSubtle),
          textStyle: texts.labelSemiBold,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        ),
      ),
      sliderTheme: SliderThemeData(
        activeTrackColor: c.primary,
        inactiveTrackColor: c.elevated,
        thumbColor: c.primary,
        overlayColor: c.primarySoft,
        trackHeight: 4,
      ),
      dividerTheme: DividerThemeData(
        color: c.borderSubtle,
        thickness: 1,
        space: 1,
      ),
    );
  }
}

/// Exact Mountain-Peak BrandMark matching BrandMark SVG in src/components/DesignSystem.tsx
class CntBrandMark extends StatelessWidget {
  const CntBrandMark({super.key, this.size = 28});
  final double size;

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: SizedBox(
        width: size,
        height: size,
        child: CustomPaint(painter: _CntBrandMarkPainter()),
      ),
    );
  }
}

class _CntBrandMarkPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final sx = size.width / 32.0;
    final sy = size.height / 32.0;
    final rect = RRect.fromRectAndRadius(Offset.zero & size, Radius.circular(9 * sx));
    final bgPaint = Paint()
      ..shader = const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0xFF8B5CF6), Color(0xFF5B21B6)],
      ).createShader(Offset.zero & size);
    canvas.drawRRect(rect, bgPaint);

    final fillPath = Path()
      ..moveTo(7 * sx, 22.5 * sy)
      ..lineTo(13.8 * sx, 11.5 * sy)
      ..lineTo(18.4 * sx, 18 * sy)
      ..lineTo(21.5 * sx, 13.5 * sy)
      ..lineTo(25 * sx, 22.5 * sy)
      ..close();
    canvas.drawPath(fillPath, Paint()..color = Colors.white.withValues(alpha: 0.18));

    final strokePath = Path()
      ..moveTo(7 * sx, 22.5 * sy)
      ..lineTo(13.8 * sx, 11.5 * sy)
      ..lineTo(18.4 * sx, 18 * sy)
      ..lineTo(21.5 * sx, 13.5 * sy)
      ..lineTo(25 * sx, 22.5 * sy);
    canvas.drawPath(
      strokePath,
      Paint()
        ..color = Colors.white
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2 * sx
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );

    canvas.drawCircle(
      Offset(13.8 * sx, 11.5 * sy),
      2 * sx,
      Paint()..color = const Color(0xFFE9D5FF),
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Unified Right-Side Drawer (460px on Desktop/Tablet, 24px BottomSheet on Mobile)
/// Matches CntDetailOverlay & ControlSheet in src/components/DesignSystem.tsx & FluidOverlays.tsx
Future<T?> showCntRightDrawer<T>({
  required BuildContext context,
  required String title,
  String? subtitle,
  required Widget body,
  Widget? footer,
}) {
  final isMobile = MediaQuery.sizeOf(context).width < 768;
  final c = context.cnt;
  final t = context.cntText;

  if (isMobile) {
    return showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      backgroundColor: c.card,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => SafeArea(
        top: false,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(ctx).height * 0.88),
          child: _DrawerChrome(title: title, subtitle: subtitle, body: body, footer: footer, showHandle: true),
        ),
      ),
    );
  }

  return showGeneralDialog<T>(
    context: context,
    barrierDismissible: true,
    barrierLabel: title,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    transitionDuration: const Duration(milliseconds: 180),
    pageBuilder: (ctx, _, __) => Align(
      alignment: Alignment.centerRight,
      child: Material(
        color: c.card,
        child: Container(
          width: 460,
          height: double.infinity,
          decoration: BoxDecoration(
            color: c.card,
            border: Border(left: BorderSide(color: c.borderSubtle, width: 1)),
          ),
          child: _DrawerChrome(title: title, subtitle: subtitle, body: body, footer: footer, showHandle: false),
        ),
      ),
    ),
    transitionBuilder: (_, anim, __, child) => SlideTransition(
      position: Tween<Offset>(begin: const Offset(1, 0), end: Offset.zero)
          .animate(CurvedAnimation(parent: anim, curve: Curves.easeOutCubic)),
      child: child,
    ),
  );
}

class _DrawerChrome extends StatelessWidget {
  const _DrawerChrome({
    required this.title,
    this.subtitle,
    required this.body,
    this.footer,
    required this.showHandle,
  });

  final String title;
  final String? subtitle;
  final Widget body;
  final Widget? footer;
  final bool showHandle;

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;
    final t = context.cntText;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (showHandle)
          Padding(
            padding: const EdgeInsets.only(top: 10, bottom: 2),
            child: Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: c.borderStrong,
                  borderRadius: BorderRadius.circular(99),
                ),
              ),
            ),
          ),
        Container(
          padding: const EdgeInsets.fromLTRB(20, 16, 12, 16),
          decoration: BoxDecoration(
            border: Border(bottom: BorderSide(color: c.borderSubtle)),
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: t.pageTitle),
                    if (subtitle != null) ...[
                      const SizedBox(height: 2),
                      Text(subtitle!, style: t.label),
                    ],
                  ],
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: Icon(Icons.close, size: 18, color: c.textSecondary),
              ),
            ],
          ),
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: body,
          ),
        ),
        if (footer != null)
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: c.elevated.withValues(alpha: 0.6),
              border: Border(top: BorderSide(color: c.borderSubtle)),
            ),
            child: footer,
          ),
      ],
    );
  }
}

/// Calm Premium Flat Bordered Surface Card (1:1 with CntSectionCard in DesignSystem.tsx)
class CntSectionCard extends StatelessWidget {
  const CntSectionCard({
    super.key,
    this.title,
    this.subtitle,
    this.action,
    required this.child,
    this.padding,
  });

  final String? title;
  final String? subtitle;
  final Widget? action;
  final Widget child;
  final EdgeInsetsGeometry? padding;

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;
    final t = context.cntText;
    final isMobile = MediaQuery.sizeOf(context).width < 640;

    return Container(
      width: double.infinity,
      padding: padding ?? EdgeInsets.all(isMobile ? 16 : 24),
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: c.borderSubtle, width: 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          if (title != null || action != null) ...[
            Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (title != null) Text(title!, style: t.sectionTitle),
                      if (subtitle != null) ...[
                        const SizedBox(height: 2),
                        Text(subtitle!, style: t.label),
                      ],
                    ],
                  ),
                ),
                if (action != null) ...[
                  const SizedBox(width: 12),
                  action!,
                ],
              ],
            ),
            const SizedBox(height: 20),
          ],
          child,
        ],
      ),
    );
  }
}

/// Centralized Haptic Touch Engine (Safe no-op on Web; native Taptic Engine / Vibration on iOS & Android)
enum CntHapticLevel { none, selection, light, medium, heavy }

class CntHaptics {
  static void trigger(CntHapticLevel level) {
    if (kIsWeb || level == CntHapticLevel.none) return;
    switch (level) {
      case CntHapticLevel.selection:
        HapticFeedback.selectionClick();
      case CntHapticLevel.light:
        HapticFeedback.lightImpact();
      case CntHapticLevel.medium:
        HapticFeedback.mediumImpact();
      case CntHapticLevel.heavy:
        HapticFeedback.heavyImpact();
      case CntHapticLevel.none:
        break;
    }
  }

  static void selection() => trigger(CntHapticLevel.selection);
  static void light() => trigger(CntHapticLevel.light);
  static void medium() => trigger(CntHapticLevel.medium);
  static void heavy() => trigger(CntHapticLevel.heavy);
}

/// 100% Isolated Tactile Pressable Button/Surface Wrapper.
/// SOLVES NEIGHBOR PRESS/RIPPLE BLEED:
/// - Owns its own private `_pressed` state (NEVER shared with sibling buttons!)
/// - Wraps its InkWell inside its own `ClipRRect` + `Material(type: MaterialType.transparency)`
///   so ripple/highlight NEVER bleeds onto neighboring buttons in a Row/Wrap!
/// - Applies subtle Editorial Fintech spring scale (0.985) + Haptic Touch + Reduced Motion support.
class CntPressable extends StatefulWidget {
  const CntPressable({
    super.key,
    required this.child,
    required this.onTap,
    this.borderRadius = const BorderRadius.all(Radius.circular(10)),
    this.haptic = CntHapticLevel.light,
    this.pressedScale = 0.985,
    this.enabled = true,
    this.cursor = SystemMouseCursors.click,
  });

  final Widget child;
  final VoidCallback? onTap;
  final BorderRadius borderRadius;
  final CntHapticLevel haptic;
  final double pressedScale;
  final bool enabled;
  final MouseCursor cursor;

  @override
  State<CntPressable> createState() => _CntPressableState();
}

class _CntPressableState extends State<CntPressable> {
  bool _pressed = false;

  void _setPressed(bool next) {
    if (_pressed == next || !mounted) return;
    setState(() => _pressed = next);
  }

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final active = widget.enabled && widget.onTap != null;
    final c = context.cnt;

    return AnimatedScale(
      scale: (_pressed && active && !reduceMotion) ? widget.pressedScale : 1.0,
      duration: reduceMotion ? Duration.zero : const Duration(milliseconds: 140),
      curve: Curves.easeOutCubic,
      child: ClipRRect(
        borderRadius: widget.borderRadius,
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: active
                ? () {
                    CntHaptics.trigger(widget.haptic);
                    widget.onTap?.call();
                  }
                : null,
            onHighlightChanged: (v) => _setPressed(v),
            borderRadius: widget.borderRadius,
            splashFactory: NoSplash.splashFactory,
            hoverColor: c.primary.withValues(alpha: 0.06),
            highlightColor: c.primary.withValues(alpha: 0.12),
            mouseCursor: active ? widget.cursor : SystemMouseCursors.basic,
            child: widget.child,
          ),
        ),
      ),
    );
  }
}

/// Real Company/Asset Logo via cached backend proxy (`/api/market/logo/$ticker`)
/// with session negative-cache + crisp white medallion + zero-flash monogram fallback.
/// NOTE: For `.svg` responses from `/api/market/logo/$ticker`, render with `flutter_svg` (`SvgPicture.network`)
/// or detect SVG/PNG in a small logo loader helper; PNG/WebP work directly with `Image.network`.
class CntAssetLogo extends StatefulWidget {
  const CntAssetLogo({
    super.key,
    required this.ticker,
    required this.code,
    required this.bg,
    required this.fg,
    required this.apiBaseUrl,
    this.size = 40,
  });

  final String ticker;
  final String code;
  final Color bg;
  final Color fg;
  final String apiBaseUrl;
  final double size;

  static final Set<String> _failedTickers = <String>{};
  static const List<String> _nonLogoPrefixes = [
    'TD-', 'LFT', 'NTN', 'LTN', 'CDB', 'LCI', 'LCA', 'VGBL', 'PGBL', 'PREV', 'CRI-', 'CRA-',
  ];

  @override
  State<CntAssetLogo> createState() => _CntAssetLogoState();
}

class _CntAssetLogoState extends State<CntAssetLogo> {
  late bool _failed;

  // CRITICAL: Always resolve logos from the real exchange ticker — NEVER fall back to 2-letter brandCode!
  String get _lookupKey =>
      widget.ticker.trim().toUpperCase().replaceAll('.SA', '');

  bool get _canFetch =>
      _lookupKey.isNotEmpty &&
      _lookupKey.length <= 14 &&
      !CntAssetLogo._nonLogoPrefixes.any((p) => _lookupKey.startsWith(p)) &&
      !CntAssetLogo._failedTickers.contains(_lookupKey) &&
      widget.apiBaseUrl.isNotEmpty;

  @override
  void initState() {
    super.initState();
    _failed = !_canFetch;
  }

  @override
  void didUpdateWidget(covariant CntAssetLogo oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.ticker != widget.ticker) {
      _failed = !_canFetch;
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;
    final t = context.cntText;
    final radius = BorderRadius.circular(10);

    Widget monogram() => Container(
          width: widget.size,
          height: widget.size,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: widget.bg,
            borderRadius: radius,
            border: Border.all(color: c.borderSubtle),
          ),
          child: Text(
            widget.code,
            maxLines: 1,
            style: t.labelSemiBold.copyWith(
              color: widget.fg,
              fontSize: widget.size <= 36 ? 11 : 12,
            ),
          ),
        );

    if (_failed) return monogram();

    final base = widget.apiBaseUrl.endsWith('/')
        ? widget.apiBaseUrl.substring(0, widget.apiBaseUrl.length - 1)
        : widget.apiBaseUrl;
    final url = '$base/api/market/logo/${Uri.encodeComponent(_lookupKey)}';

    // NOTE: B3/AAPL/MSFT responses are full-bleed 56x56 SVGs (`image/svg+xml`);
    // render them with `flutter_svg` (SvgPicture.memory after checking Content-Type)
    // and raster PNG/WebP responses with `Image.memory` / `Image.network` with zero outer padding.
    return ClipRRect(
      borderRadius: radius,
      child: Container(
        width: widget.size,
        height: widget.size,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: radius,
          border: Border.all(color: c.borderSubtle),
        ),
        child: Image.network(
          url,
          fit: BoxFit.contain,
          filterQuality: FilterQuality.medium,
          errorBuilder: (_, __, ___) {
            CntAssetLogo._failedTickers.add(_lookupKey);
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted && !_failed) setState(() => _failed = true);
            });
            return const SizedBox.shrink();
          },
        ),
      ),
    );
  }
}

/// Editorial Fintech Recessed Form Field Well (gives bespoke personality to all inputs & modals)
class CntFieldWell extends StatelessWidget {
  const CntFieldWell({
    super.key,
    required this.label,
    required this.child,
    this.hint,
    this.prefixText,
    this.suffixText,
    this.errorText,
  });

  final String label;
  final Widget child;
  final String? hint;
  final String? prefixText;
  final String? suffixText;
  final String? errorText;

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;
    final t = context.cntText;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final wellBg = isDark ? const Color(0xFF100C1D) : const Color(0xFFF3F1F9);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          children: [
            Expanded(child: Text(label, style: t.label)),
            if (hint != null) Text(hint!, style: t.micro),
          ],
        ),
        const SizedBox(height: 6),
        Container(
          constraints: const BoxConstraints(minHeight: 44),
          padding: const EdgeInsets.symmetric(horizontal: 12),
          decoration: BoxDecoration(
            color: wellBg,
            borderRadius: BorderRadius.circular(11),
            border: Border.all(
              color: errorText != null ? c.negative : c.borderSubtle,
            ),
          ),
          child: Row(
            children: [
              if (prefixText != null) ...[
                Text(
                  prefixText!,
                  style: t.labelSemiBold.copyWith(color: c.textSecondary),
                ),
                const SizedBox(width: 8),
              ],
              Expanded(child: child),
              if (suffixText != null) ...[
                const SizedBox(width: 8),
                Text(suffixText!, style: t.micro),
              ],
            ],
          ),
        ),
        if (errorText != null) ...[
          const SizedBox(height: 4),
          Text(errorText!, style: t.micro.copyWith(color: c.negative)),
        ],
      ],
    );
  }
}

/// Segmented Control matching CntTabs(variant: 'segmented') in DesignSystem.tsx
/// Uses isolated CntPressable per item + smooth AnimatedContainer + Haptic selection!
class CntSegmentedTabs<T> extends StatelessWidget {
  const CntSegmentedTabs({
    super.key,
    required this.items,
    required this.selected,
    required this.onChanged,
  });

  final List<({T id, String label})> items;
  final T selected;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.cnt;
    final t = context.cntText;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: c.elevated,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: c.borderSubtle),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final item in items)
            CntPressable(
              borderRadius: BorderRadius.circular(7),
              haptic: CntHapticLevel.selection,
              onTap: () => onChanged(item.id),
              child: AnimatedContainer(
                duration: reduceMotion ? Duration.zero : const Duration(milliseconds: 180),
                curve: Curves.easeOutCubic,
                constraints: const BoxConstraints(minHeight: 34),
                padding: const EdgeInsets.symmetric(horizontal: 12),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: item.id == selected ? c.card : Colors.transparent,
                  borderRadius: BorderRadius.circular(7),
                ),
                child: Text(
                  item.label,
                  style: t.labelSemiBold.copyWith(
                    color: item.id == selected ? c.textPrimary : c.textSecondary,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
