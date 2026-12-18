---
name: charts-and-screen-parity
description: Regras obrigatórias para gráficos TradingView Lightweight Charts v5 (local offline em Android/iOS/Web), Syncfusion Charts (paridade Recharts) e paridade tela-a-tela consultando openspec/_web_ref/src/.
---

# Regra 06 — Gráficos Institucionais & Paridade Tela-a-Tela

## 1. Gráfico de Mercado ao Vivo: TradingView Lightweight Charts v5 REAL

**PROIBIDO:**
- Desenhar candlestick manual com `CustomPainter` ou `fl_chart` na tela `Mercado ao Vivo`.
- Carregar TradingView de CDN externo (`unpkg.com`, `s3.tradingview.com`) ou iframe remoto que quebra por CORS/CSP/offline.

**OBRIGATÓRIO:**
- Declare no `pubspec.yaml`:
  ```yaml
  flutter:
    assets:
      - assets/charts/tv_chart.html
      - assets/charts/lightweight-charts.standalone.production.js
  ```
- Use o bundle local sincronizado automaticamente em `assets/charts/` (TradingView Lightweight Charts v5.4.0, Apache-2.0) seguindo `openspec/antigravity/reference/cnt_tradingview_chart.dart`:
  - **Android / iOS:** `webview_flutter` carregando `assets/charts/tv_chart.html` + `JavaScriptChannel('CntChartBridge')` + `runJavaScript('window.renderCntChart($json)')`.
  - **Flutter Web:** `HtmlElementView` (`HTMLIFrameElement` via `package:web` + `dart:ui_web`) com **`iframe.srcdoc`** contendo `tv_chart.html` com `lightweight-charts.standalone.production.js` injetado inline via `rootBundle.loadString` (elimina 100% bugs de `base-href` e caminhos `assets/assets/`) + comunicação `postMessage`.
- Isso entrega **100% de fidelidade** ao `LiveMarketView.tsx`: Candlestick/Line/Area, Volume overlay, EMA 9/21, SMA 50/200, Bollinger (20,2), sub-painéis RSI (14) e MACD (12,26,9), crosshair OHLCV e desenhos interativos.

---

## 2. Gráficos Analíticos: `syncfusion_flutter_charts` (Paridade 1:1 com Recharts)

Substitua `fl_chart` por **`syncfusion_flutter_charts`** em todos os gráficos analíticos, seguindo `openspec/antigravity/reference/cnt_analytical_charts.dart`:

| Tela / Gráfico | Web (Recharts) | Flutter (`syncfusion_flutter_charts`) |
| :--- | :--- | :--- |
| Visão Geral — Evolução Patrimonial | `AreaChart` roxo `#A78BFA` + gradiente `#8B5CF6` + linha tracejada aplicada | `SfCartesianChart` com `SplineAreaSeries` + `SplineSeries(dashArray: [5,5])` + `TrackballBehavior` |
| Visão Geral — Comparativo Benchmarks | `LineChart` multi-série (`CDI`, `IPCA`, `IBOV`, `IFIX`, `S&P 500`) | `SfCartesianChart` com múltiplas `SplineSeries` usando `CntColors.benchmark*` |
| Visão Geral — Alocação Donut | SVG donut fino `16px` + hover `20px` + texto central | `SfCircularChart` + `DoughnutSeries(innerRadius: '78%', explode: true)` + `Stack` central |
| Proventos — Mensal Empilhado & Anual | `BarChart` empilhado clicável por classe/ano | `SfCartesianChart` com `StackedColumnSeries` / `ColumnSeries` + `SelectionBehavior` |
| Meus Ativos — Receita/Lucro & Proventos | `BarChart` no Raio-X do ativo | `SfCartesianChart` com `ColumnSeries` arredondado no topo (`borderRadius: BorderRadius.vertical(top: Radius.circular(6))`) |
| Notícias & Focus BCB — Histórico Selic/IPCA | `LineChart` multi-indicador | `SfCartesianChart` com `LineSeries` + `TrackballBehavior` |
| Simulador FIRE — Projeção Patrimonial | `AreaChart` composto cenários | `SfCartesianChart` com `SplineAreaSeries` + `TrackballBehavior` |

**Estilização obrigatória em TODOS os `SfCartesianChart`:**
- `plotAreaBorderWidth: 0` (nunca moldura fechada)
- Eixo X sem linha de eixo, sem ticks, sem grade vertical
- Eixo Y sem linha de eixo, sem ticks, grade horizontal tracejada `[3, 4]` com `cnt.borderSubtle`
- Tooltip via `TrackballBehavior` com fundo `cnt.elevated` (`#241C3B`), borda `1px cnt.borderStrong`, texto `12px tabular`

---

## 3. Regra Anti-Cegueira: Ler `openspec/_web_ref/src/` Antes de Codar Qualquer Tela

**NUNCA** implemente ou refatore uma tela adivinhando o layout apenas a partir do texto da spec.
Antes de editar qualquer tela em `lib/features/<feature>/presentation/`, **LEIA o componente React correspondente em `openspec/_web_ref/src/`** e garanta paridade estrutural de todas as seções, KPIs, filtros, gráficos e modais:

| Rota Flutter | Arquivo React de Referência (`openspec/_web_ref/src/`) |
| :--- | :--- |
| Shell, Sidebar, Header, BottomBar | `components/Shell.tsx` + `components/DesignSystem.tsx` + `components/FluidOverlays.tsx` |
| `visao-geral` (Visão Geral) | `views/PulsoView.tsx` + `components/OverviewWidgets.tsx` |
| `ativos` (Meus Ativos) | `views/AtivosView.tsx` + `components/CustomProductsModal.tsx` |
| `proventos` (Proventos e Extrato) | `views/FluxoRendaView.tsx` |
| `risco` (Risco e Metas / Cerrado) | `views/RiskCerradoView.tsx` |
| `mercado` (Mercado ao Vivo) | `views/LiveMarketView.tsx` + `utils/technicalIndicators.ts` |
| `noticias` (Notícias e Focus BCB) | `views/NoticiasFocusView.tsx` |
| `explorar` (Explorar Ativos) | `views/ExplorarView.tsx` + `views/ScreenerView.tsx` + `views/FiiRadarView.tsx` + `views/ComparatorView.tsx` + `views/AlertsView.tsx` |
| `fire` (Simulador FIRE) | `views/FireSimulatorView.tsx` |
| `ir` (Imposto de Renda) | `views/TaxIrView.tsx` |
| Importação / Exportação IA | `components/ImportExportModal.tsx` + `utils/portfolioImportExport.ts` |

Ao finalizar cada tela, faça um checklist mental/explícito conferindo que **nenhuma seção principal do arquivo React de referência foi omitida ou simplificada**.
