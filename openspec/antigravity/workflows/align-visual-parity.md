---
title: Align 1:1 Visual, Charts & Screen Parity with Web Prototype
description: Audita e refatora tema, Shell, TradingView Lightweight Charts v5 real, Syncfusion Charts e o layout de todas as telas do Flutter comparando diretamente com openspec/_web_ref/src/.
---

# Workflow `/align-visual-parity`

Use este workflow no repositório Flutter (Repo B) — pode ser executado globalmente (`/align-visual-parity`) ou focado em uma tela específica (ex.: `/align-visual-parity mercado`, `/align-visual-parity visao-geral`).

## Passos Obrigatórios

1. **Ler as fontes visuais e de gráficos oficiais:**
   - Leia `openspec/contracts/design-tokens.json`.
   - Leia `.agents/rules/03-responsive-design-tokens.md` e `.agents/rules/06-charts-and-screen-parity.md`.
   - Leia `openspec/antigravity/VISUAL_BLUEPRINT.md`.
   - Leia os arquivos Dart de referência em `openspec/antigravity/reference/`:
     - `cnt_design_system.dart`
     - `cnt_tradingview_chart.dart`
     - `cnt_analytical_charts.dart`

2. **Instalar pacotes oficiais de ícones e gráficos (se ainda não estiverem no `pubspec.yaml`):**
   ```bash
   flutter pub add lucide_icons_flutter syncfusion_flutter_charts webview_flutter web
   ```
   - Garanta no `pubspec.yaml` que os assets do TradingView local estão declarados:
     ```yaml
     flutter:
       assets:
         - assets/charts/tv_chart.html
         - assets/charts/lightweight-charts.standalone.production.js
     ```

3. **Alinhar Tema Obsidian Violet Dark & Editorial Light (`lib/core/theme/`):**
   - Substitua o tema atual por `CntColors` e `CntTheme` baseados em `cnt_design_system.dart`.
   - Remova qualquer cor antiga azul/cinza (`0xFF0E1117`, `0xFF161B22`, `0xFF2F81F7`, `Colors.blue`, `Colors.grey`) de `lib/`.
   - Garanta `elevation: 0` e `surfaceTintColor: Colors.transparent` em todos os temas Material 3.

4. **Reconstruir o Shell 1:1 com `openspec/_web_ref/src/components/Shell.tsx`:**
   - Leia `openspec/_web_ref/src/components/Shell.tsx`.
   - Implemente `CntBrandMark`, `CntDesktopSidebar` (`252px`/`76px`), `CntTopHeader` (`64px`/`56px`) e `CntMobileBottomBar` (`64px` flat 5 abas + `"Mais"` BottomSheet `24px`), substituindo `NavigationBar`/`NavigationRail`/`AppBar` genéricos e trocando `Icons.*` por `LucideIcons.*`.

5. **Corrigir TradingView em `Mercado ao Vivo` (Android, iOS e Web):**
   - Leia `openspec/_web_ref/src/views/LiveMarketView.tsx` e `openspec/antigravity/reference/cnt_tradingview_chart.dart`.
   - Implemente `CntTradingViewChart` com conditional imports (`cnt_tradingview_chart_mobile.dart` via `webview_flutter` carregando `assets/charts/tv_chart.html`; `cnt_tradingview_chart_web.dart` via `HtmlElementView` + `iframe.srcdoc` com `lightweight-charts.standalone.production.js` injetado via `rootBundle.loadString`).
   - Conecte os toggles reais de estilo (`Candles`, `Linha`, `Área`), indicadores (`Volume`, `EMA 9`, `EMA 21`, `SMA 50`, `SMA 200`, `Bollinger`, `RSI 14`, `MACD`), timeframes (`1D`, `5D`, `1M`, `3M`, `6M`, `1A`, `5A`), faixa de 5 índices globais (`IBOV`, `S&P 500`, `Dólar`, `IFIX`, `BTC`) e leitura OHLCV no hover.

6. **Migrar Gráficos Analíticos para `syncfusion_flutter_charts`:**
   - Substitua `fl_chart` por `SfCartesianChart` e `SfCircularChart` usando `cnt_analytical_charts.dart` em:
     - `Visão Geral` (Evolução Patrimonial + Benchmarks + Donut Alocação)
     - `Proventos` (Barras empilhadas mensais clicáveis + anual)
     - `Meus Ativos` (Barras de fundamentos no Raio-X)
     - `Notícias & Focus BCB` (Curvas Focus)
     - `Simulador FIRE` (Projeção patrimonial)

7. **Auditoria de Paridade Tela-a-Tela contra `openspec/_web_ref/src/views/`:**
   - Para cada tela no escopo da execução, abra o arquivo `.tsx` correspondente em `openspec/_web_ref/src/views/` (conforme tabela da Regra 06) e verifique que TODAS as seções, KPIs, grids, filtros (`CntFilterBar`), drawers e modais existem no Flutter com hierarquia equivalente.

8. **Validar e entregar:**
   - Rode `flutter analyze`, `flutter test` e `flutter build web --release`.
   - Reporte o checklist de paridade por tela (`Shell`, `Visão Geral`, `Meus Ativos`, `Proventos`, `Risco`, `Mercado/TradingView`, `Notícias`, `Explorar`, `FIRE`, `IR`).
