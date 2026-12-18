---
title: Polish Editorial Design System, Real Logos, Motion, Haptics, Magnetic Charts & Deep Links
description: Aplica refinamento Editorial Fintech em 3 ondas cirúrgicas — isolamento de clique em botões + Haptic Touch + formulários sob medida + favicon + logos reais via proxy (onda-1), gráficos magnéticos + tempo da vela no candlestick + Heatmap e Comparador full-width (onda-2), links cruzados entre áreas + abertura de notícias com url_launcher (onda-3).
---

# Workflow `/polish-ux-and-ds`

Este workflow eleva a qualidade tátil, visual e funcional do app Flutter em **3 ondas curtas e focadas** (`onda-1`, `onda-2`, `onda-3`), aplicando integralmente a Regra `08-ux-motion-logos-and-deeplinks.md`.

**Uso:**
- `/polish-ux-and-ds onda-1` — Isolamento de botões (`CntPressable` sem vazamento para o vizinho), `CntHaptics` em todo o app, formulários editoriais (`CntFieldWell`), logos reais via `/api/market/logo/:ticker` e favicon oficial.
- `/polish-ux-and-ds onda-2` — Hover contínuo magnético nos gráficos Syncfusion, tempo restante da vela no candlestick TradingView, Mapa Anual de Proventos (Heatmap) full-width com auditoria e Comparador de Ativos full-width com 15 métricas e troféus (`Award`).
- `/polish-ux-and-ds onda-3` — Links cruzados completos via `GoRouter` (`Explorar` ↔ `Meus Ativos` ↔ `Mercado ao Vivo` ↔ `Proventos` ↔ `Notícias`) + abertura confiável de notícias (`url_launcher`) + polimento geral de UX e auditoria final.

---

## Pré-requisito Obrigatório em TODA Onda

Antes de editar código Dart:
1. Leia `.agents/rules/08-ux-motion-logos-and-deeplinks.md` e `.agents/rules/07-performance-and-functional-parity.md`.
2. Leia as referências atualizadas em `openspec/antigravity/reference/` (`cnt_design_system.dart`, `cnt_analytical_charts.dart`, `cnt_tradingview_chart.dart`).
3. Leia os componentes Web correspondentes em `openspec/_web_ref/src/` (`DesignSystem.tsx`, `FluidOverlays.tsx`, `LiveMarketView.tsx`, `FluxoRendaView.tsx`, `ComparatorView.tsx`, `NoticiasFocusView.tsx`).

---

## Onda 1 — `CntPressable` Isolado, Haptic Touch, Formulários Editoriais, Logos Reais & Favicon

1. **Instalar pacotes necessários (se faltarem):**
   ```bash
   flutter pub add flutter_svg url_launcher
   ```
2. **Eliminar 100% o vazamento de clique/pressão para botões vizinhos:**
   - Adicionar `CntHaptics` e `CntPressable` de `openspec/antigravity/reference/cnt_design_system.dart` em `lib/core/widgets/`.
   - Auditar TODAS as barras de botões, filtros, abas segmentadas, chips e células de tabela: substituir `InkWell`/`GestureDetector` que compartilhem `Material` ou estado `_pressed` por **`CntPressable`** isolado (com `ClipRRect` + `Material(type: MaterialType.transparency)` próprio + escala `0.985` + nível háptico adequado).
   - Atualizar `CntSegmentedTabs` com `AnimatedContainer` (`180ms`, `Curves.easeOutCubic`) e `CntHaptics.selection()`.
3. **Logos Reais das Empresas (`CntAssetLogo`) via Proxy `/api/market/logo/:ticker`:**
   - Implementar `CntAssetLogo` consultando `${API_BASE_URL}/api/market/logo/$ticker` com suporte a SVG (`flutter_svg`) + PNG/WebP, medalhão branco limpo de alto contraste, cache negativo em sessão e fallback imediato para o monograma estilizado (sem piscar e sem requisições para `TD-`/`LFT-`/`CDB-`/`VGBL-`).
   - Passar `ticker` real em todas as telas (`Visão Geral`, `Meus Ativos`, `Proventos`, `Cerrado`, `Explorar`, `Comparador`, `FIRE`, `⌘K`, `Lançamento Rápido`).
4. **Formulários Editoriais Sob Medida (`CntFieldWell`):**
   - Refatorar `Lançamento Rápido`, `Produtos Customizados`, `Alertas` e `Simular Venda IR` com `CntFieldWell` (cavidade `#100C1D`/`#F3F1F9`, rótulo limpo acima, prefixo `R$`/`US$`, borda de foco `#7C3AED`).
   - Adicionar no `Lançamento Rápido` o cartão de prévia com **logo real + cotação de referência** e **atalhos táteis de quantidade/valor** (`10`, `25`, `50`, `100` un ou `R$ 500`, `R$ 1.000`, `R$ 2.500`, `R$ 5.000`).
5. **Favicon Oficial do Produto:**
   - Copiar `assets/branding/favicon.svg` para `web/favicon.svg`, linkar `<link rel="icon" type="image/svg+xml" href="favicon.svg" />` e `<meta name="theme-color" content="#120E20" />` em `web/index.html`, e atualizar `web/manifest.json` (`Comprei no Topo`, `#120E20`).
6. **Validar:** `flutter analyze` e `flutter test`.

---

## Onda 2 — Gráficos Magnéticos, Tempo da Vela no Candlestick, Heatmap & Comparador Full-Width

1. **Gráficos Syncfusion com Hover Contínuo Magnético:**
   - Atualizar todos os `SfCartesianChart` (`Visão Geral`, `Proventos`, `Focus BCB`, `Simulador FIRE`) conforme `openspec/antigravity/reference/cnt_analytical_charts.dart`:
     - Envolver em `MouseRegion(onHover: ...)` chamando `_trackball.show(event.localPosition.dx, event.localPosition.dy, 'pixel')` e `onExit: (_) => _trackball.hide()` para o tooltip e o crosshair acompanharem o mouse em **qualquer ponto vertical** do gráfico.
     - Adicionar `onTrackballPositionChanging` com `CntHaptics.selection()` ao mudar de `dataPointIndex` (scrub tátil no mobile).
     - Manter `animationDuration: 0` e `RepaintBoundary`.
2. **Tempo da Vela no Candlestick (`Mercado ao Vivo`):**
   - Garantir que `assets/charts/tv_chart.html` está atualizado com o contador regressivo `#candle-timer` e que `buildCntTradingViewPayload` envia `intervalSeconds` e `intervalLabel` (`CntLiveMarketHelpers.timeframeIntervalSeconds` / `timeframeIntervalLabel`).
   - Verificar que ao trocar timeframe (`1D`, `5D`, `1M`, `3M`, `6M`, `1A`, `5A`), o contador atualiza imediatamente (`Vela 5 min · 03:42`) e a barra OHLCV mostra data/hora da vela + `RSI(14)` sem rebuildar o gráfico.
3. **Mapa Anual de Proventos (Heatmap) Full-Width (`FluxoRendaView.tsx`):**
   - Refatorar a aba `Mapa Anual (Heatmap)` para ocupar **100% da largura** (`Table` com `Ativo` + logo real + 12 meses proporcionais `Jan`..`Dez` + `Recebido`), toggle `Escala Global | Por Ativo`, células `42px` com 5 níveis de cor, padrão `N/D`, borda azul para `Anunciado`/`Estimado`, legenda completa no rodapé e **gaveta `showCntRightDrawer` de Auditoria de Célula** ao clicar.
4. **Comparador de Ativos Full-Width (`ComparatorView.tsx`):**
   - Refatorar a aba `Comparador` em `Explorar Ativos` para ocupar **100% da largura** com os 3 presets (`Bancos & Seguros`, `Top FIIs`, `Exterior EUA`), cards com logo real + ticker clicável + **contador de vitórias (`N vitórias`)**, seletor para até 4 ativos e tabela completa com **todas as 15 métricas** destacando automaticamente o vencedor de cada linha com fundo verde translúcido + texto esmeralda + ícone `LucideIcons.award`.
5. **Validar:** `flutter analyze` e `flutter test`.

---

## Onda 3 — Links Cruzados (`GoRouter`), Abertura de Notícias & Polimento Final de UX

1. **Contrato Único de Links Cruzados (`GoRouter` Query Params):**
   - Atualizar as rotas em `lib/app/` para ler query parameters reativamente:
     - `/assets?ticker=WEGE3` -> seleciona imediatamente o ativo em `Meus Ativos` (se o ativo não estiver na carteira, exibe o Raio-X completo com dados do universo Explorar + botão `+ Comprar na carteira`).
     - `/market?symbol=PETR4` -> abre `Mercado ao Vivo` já carregando o símbolo.
     - `/explore?tab=alertas&ticker=ITUB4` (ou `tab=comparador`, `tab=fiis`, `tab=buscador`) -> abre a aba exata pré-preenchida.
     - `/dividends?month=2026-08` -> filtra o extrato de proventos pelo mês.
   - Conectar TODOS os links cruzados: `Explorar (Screener, FIIs, Comparador, Alertas)` → `Meus Ativos` / `Mercado ao Vivo`; `Visão Geral` → `Meus Ativos`; `Meus Ativos` → `Mercado ao Vivo` / `Alertas` / `+ Lançar`; `Notícias` → `Mercado ao Vivo` / `Meus Ativos`; `Proventos / Heatmap` → `Meus Ativos`.
2. **Abertura Confiável de Notícias (`url_launcher`):**
   - Em `Notícias e Focus BCB`, conectar tanto o título quanto o botão `Ler matéria` de cada card a um helper seguro `openExternalArticle(context, item.link)`:
     - Valida protocolo `https://` ou `http://`;
     - Aciona `CntHaptics.light()` e chama `launchUrl(uri, mode: kIsWeb ? LaunchMode.platformDefault : LaunchMode.externalApplication, webOnlyWindowName: '_blank')`;
     - Em caso de falha/bloqueio, copia o link para o clipboard e exibe toast de confirmação.
   - Conectar cada chip de ticker na notícia ao link cruzado `/market?symbol=$tk`.
3. **Polimento Geral de Experiência & Auditoria Final:**
   - Garantir feedback toast limpo + `CntHaptics.medium()` ao salvar lançamentos, alertas, notas do Cerrado ou copiar texto do IR.
   - Conferir `flutter analyze` (0 erros/warnings), `flutter test` (100% verde) e testar interações em Web + Mobile (zero clique vazando para botão vizinho, hover magnético nos gráficos, notícias abrindo e links cruzados navegando).
