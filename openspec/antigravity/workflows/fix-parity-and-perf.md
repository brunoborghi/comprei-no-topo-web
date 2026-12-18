---
title: Fix Visual, Functional Parity and 60 FPS Performance
description: Corrige tipografia IBM Plex Sans tabular, performance 60 FPS (Web + Mobile), Mercado ao Vivo, tabelas full-width, modais/drawers e paridade funcional 1:1 em 5 ondas cirúrgicas (onda-1 a onda-5).
---

# Workflow `/fix-parity-and-perf`

Este workflow executa o plano cirúrgico de paridade 1:1 (visual, tipográfica, funcional e 60 FPS em Flutter Web + Android/iOS) sem reescrever o app do zero.

**Uso:**
- `/fix-parity-and-perf onda-1` — Tipografia `IBM Plex Sans` tabular + Primitivos + Motor 60 FPS (Tema, `CntTextStyles`, Lazy Tabs, Zero `GoogleFonts` em `build()`).
- `/fix-parity-and-perf onda-2` — `Mercado ao Vivo` 100% funcional (TradingView v5, Overlay Guard, autocomplete, `15s/30s` isolado, `Raio-X`, `+ Lançar`, `IBOV`/`IFIX`, filtro bolsa, desenhos S/R & Tendência, `Tela cheia`, OHLCV+RSI, Mobile Bottom Sheets).
- `/fix-parity-and-perf onda-3` — `Visão Geral`, `Meus Ativos`, `Proventos e Extrato` & `Risco e Metas` (sem toolbar duplicada, `Maiores quedas` real, barras `width: 0.58` clicáveis, Heatmap, Diagrama do Cerrado full-width, Matriz de Correlação proporcional).
- `/fix-parity-and-perf onda-4` — `Notícias e Focus BCB`, `Explorar Ativos`, `Simulador FIRE` & `Imposto de Renda` (tabelas full-width alinhadas à esquerda com headers, Comparador largo, Alertas sem truncamento, FIRE 60 FPS com `ValueNotifier` + grid Número Mágico 2–3 cols, IR KPIs full-width + Bens & Direitos).
- `/fix-parity-and-perf onda-5` — Modais, `ControlSheet` (`460px` right drawer), `Lançamento Rápido` (zero sobreposição, sem `SegmentedButton` M3, contraste `#7C3AED`), `Importação/Exportação` (`920px`), `Previdência/Produtos Customizados` e `⌘K CommandBar` + auditoria final.

---

## Pré-requisito Obrigatório em TODA Onda

Antes de editar qualquer arquivo Dart:
1. Leia `.agents/rules/03-responsive-design-tokens.md`, `.agents/rules/06-charts-and-screen-parity.md` e `.agents/rules/07-performance-and-functional-parity.md`.
2. Leia os arquivos de referência atualizados em `openspec/antigravity/reference/` (`cnt_design_system.dart`, `cnt_tradingview_chart.dart`, `cnt_analytical_charts.dart`).
3. Leia o arquivo React original em `openspec/_web_ref/src/` correspondente à tela/modal que está editando. **Nunca adivinhe layout ou comportamento.**

---

## Onda 1 — Tipografia Unificada, Contraste & Motor de Performance 60 FPS

**Arquivos alvo:** `lib/core/theme/*`, `lib/core/widgets/*`, `lib/app/*`

1. **Adotar `CntTextStyles` & `CntTheme` cacheado** (`openspec/antigravity/reference/cnt_design_system.dart`):
   - Garantir que `CntTheme.dark()` e `CntTheme.light()` sejam cacheados estaticamente.
   - Registrar `CntTextStyles` (`IBM Plex Sans` + `FontFeature.tabularFigures()`) como `ThemeExtension` acessível via `context.cntText`.
   - **Remover TODAS as chamadas `GoogleFonts.*()` de dentro de `Widget.build()`** em todo `lib/`.
   - **Substituir `IBM Plex Mono`** em KPIs, tabelas, preços, percentuais e legendas por `context.cntText.*` (`IBM Plex Sans` + `tabularFigures()`). Manter `IBM Plex Mono` **APENAS** no hint `⌘K` (`context.cntText.kbdShortcut`) e no eixo interno do TradingView.
2. **Contraste WCAG AA em Botões Primários:**
   - Usar `c.primaryButtonBg` (`#7C3AED` no dark, `#6335C9` no light) com texto `#FFFFFF` nos CTAs primários (`+ Lançar`, `Salvar`, `Analisar ativo`).
3. **Eliminar Material 3 genérico:**
   - Substituir qualquer `SegmentedButton` (com checkmark ✓), `FilterChip` ou `AlertDialog` genérico pelos primitivos flat `CntSegmentedTabs`, `CntSectionCard` e `showCntRightDrawer`.
4. **Performance Base no Shell & Gráficos:**
   - Converter `StatefulShellRoute` para montagem **lazy** das abas (não montar as 9 telas pesadas de uma vez no startup).
   - Envolver todos os gráficos Syncfusion e `CntBrandMark` em `RepaintBoundary` e aplicar `animationDuration: 0` em todas as séries reativas + formatador de eixo Y em 1 linha (`100k` / `R$ 100k`).
5. **Validar:** `flutter analyze` (0 erros/warnings) e `flutter test`.

---

## Onda 2 — `Mercado ao Vivo` 100% Funcional & Sem Travamentos

**Referência obrigatória:** `openspec/_web_ref/src/views/LiveMarketView.tsx` + `openspec/antigravity/reference/cnt_tradingview_chart.dart` + `assets/charts/tv_chart.html`

1. **Índices & Filtro de Bolsa:**
   - Corrigir formatação de `IBOV` (`164.844` com separador de milhar), `IFIX` (`3.412`), `USD/BRL`, `BTC/USD`, `S&P 500` via `CntLiveMarketHelpers.formatBenchmarkPrice`, tornando cada card clicável para abrir o gráfico.
   - Filtrar atalhos rápidos `Carteira:` com `CntLiveMarketHelpers.isExchangeTradedAsset` para remover `LFT-2029`, `TD-*`, `CDB-*`, `VGBL-IPCA` e demais ativos fora de bolsa.
2. **Busca com Autocomplete & Web Overlay Guard:**
   - Substituir o botão manual `Carregar` por busca live `/api/market/search?q=...` (debounce 250ms) com dropdown flutuante acima do gráfico.
   - Implementar `disablePointerEvents` em `CntTradingViewChart` (`iframe.style.pointerEvents = 'none'` no Web sempre que dropdown de busca, modal ou drawer estiver aberto).
3. **Auto-Refresh Isolado & Ações do Ativo:**
   - Adicionar seletor `15s | 30s` + `CntIsolatedLiveCountdown` (`Ao vivo (Ns)` / `Pausado · Retomar`, com timer isolado que **nunca** faz rebuild do gráfico).
   - Conectar botões **`Atualizar`**, **`Raio-X`** (navega para `Meus Ativos` no ticker) e **`+ Lançar`** (abre modal pré-preenchido com ticker e preço atual).
4. **Indicadores, Desenhos, Tela Cheia & Barra OHLCV+RSI:**
   - Adicionar **bolinhas coloridas** (`CntTvIndicatorFlags.indicatorDotColors`) em `Vol`, `EMA 9`, `EMA 21`, `SMA 50`, `SMA 200`, `BB`, `RSI`, `MACD` e garantir atualização via `postMessage`/`runJavaScript` sem recriar o iframe.
   - Conectar evento `hover` da bridge a um `ValueNotifier<CntTvHoverState?>` exibindo **timestamp**, `A`, `Máx`, `Mín`, `F`, `%`, `Vol` e **`RSI(14)`** sem reconstruir a página.
   - Conectar evento `click` da bridge para ferramentas **`Suporte / Resist.`** (1 clique), **`Tendência`** (2 cliques) e **`Limpar (N)`**.
   - Implementar **`Tela cheia`** real (overlay full-screen com ESC e botão sair) e Bottom Sheets no mobile (`< 768px`) para Indicadores e Desenhos.
5. **Validar:** `flutter analyze` e `flutter test`.

---

## Onda 3 — `Visão Geral`, `Meus Ativos`, `Proventos e Extrato` & `Risco e Metas`

**Referências obrigatórias:** `PulsoView.tsx`, `CarteiraView.tsx`, `ProventosView.tsx`, `RiscoView.tsx`

1. **`Visão Geral` (`PulsoView.tsx`):**
   - Remover a toolbar duplicada abaixo do header (manter ações apenas na `CntTopBar`).
   - Corrigir **`Maiores quedas`** para filtrar estritamente `dailyChangePct < 0` (com estado vazio neutro se nenhum ativo caiu — nunca mostrar positivos verdes!).
   - Garantir filtro de período (`3M`, `6M`, `1A`, `Tudo`), Donut interativo e botão `Gerar resumo` (IA Cloud Run) funcionais.
2. **`Meus Ativos` (`CarteiraView.tsx`):**
   - Garantir funcionamento de `Carteira (N)` / `Pagadores (N)`, busca + `Filtros`, seletor Bazin (`6%`–`10%`), abas `Valuation, Checklist & IA` / `Raio-X FII` / `Proventos & Extrato`, botões `Gráfico ao Vivo`, `Alerta`, `+ Lançar` e `Analisar ativo` (IA).
3. **`Proventos e Extrato` (`ProventosView.tsx`):**
   - Adotar `CntMonthlyDividendsBarChart` (`width: 0.58`, `spacing: 0.1`, cantos arredondados no topo) corrigindo as barras ultrafinas.
   - Conectar clique na barra mensal (`onPointTap`) ao filtro do extrato, toggles `2026 | 2025`, `Líquido | Bruto`, `Anual (4 anos) | 2025 vs 2026`, aba `Mapa Anual (Heatmap)` completa e botão `+ Registrar aporte / provento`.
4. **`Risco e Metas` (`RiscoView.tsx`):**
   - Refatorar **Diagrama do Cerrado** para tabela **100% full-width alinhada à esquerda** com cabeçalhos explícitos, notas editáveis, botões **`Salvar notas`**, **`Resetar`** e **`+ Aportar`** conectados.
   - Expandir **Matriz de Correlação** para largura proporcional do card (nunca espremida em 35%) e conectar simulador de estresse.
5. **Validar:** `flutter analyze` e `flutter test`.

---

## Onda 4 — `Notícias`, `Explorar Ativos`, `Simulador FIRE` & `Imposto de Renda`

**Referências obrigatórias:** `NoticiasView.tsx`, `ExplorarView.tsx`, `FireView.tsx`, `ImpostoRendaView.tsx`

1. **`Notícias e Focus BCB` (`NoticiasView.tsx`):**
   - Corrigir lista de notícias para **100% full-width alinhada à esquerda** (`ListView.builder` / `SliverList`, nunca centralizada).
   - Conectar cards do Focus BCB em grade completa, painel colapsável `Filtros` e abertura segura de links externos.
2. **`Explorar Ativos` (`ExplorarView.tsx`):**
   - Refatorar **`Screener`** e **`FIIs`** para tabelas **100% full-width alinhadas à esquerda com cabeçalhos de coluna visíveis**, ordenação clicável e ações (`Ver Gráfico`, `+ Carteira`, `Alerta`).
   - Expandir **`Comparador`** para 100% da largura com todas as métricas fundamentalistas + gráfico comparativo.
   - Ajustar espaçamento do formulário **`Alertas`** (sem truncar `Preço-alvo ...`) e sincronizar contador de alertas com a sidebar.
3. **`Simulador FIRE` (`FireView.tsx`):**
   - Corrigir clip no canto direito (`Meta FIRE: R$ 2,4 mi` totalmente visível).
   - Aplicar **Lei P4 (Sliders 60 FPS)**: `ValueNotifier` local no `Slider.onChanged` + `animationDuration: 0` no gráfico de projeção + commit no BLoC em `onChangeEnd`.
   - Refatorar **`Número Mágico`** para grid responsivo de **2–3 colunas** em desktop (`>= 1200px`).
4. **`Imposto de Renda` (`ImpostoRendaView.tsx`):**
   - Expandir os cards de KPI para **100% full-width** (grade igualitária, nunca espremidos nos 30% esquerdos).
   - Conectar `+ Simular / Lançar venda`, seletor de ano e seção **`Declaração Anual (Bens & Direitos)`** com botão `Copiar texto` + feedback.
5. **Validar:** `flutter analyze` e `flutter test`.

---

## Onda 5 — Modais, `ControlSheet` (`460px` Drawer), `⌘K` & Auditoria Final

**Referências obrigatórias:** `ControlSheet.tsx`, `TransactionModal.tsx`, `ImportExportModal.tsx`, `CustomAssetModal.tsx`, `CommandBar.tsx`

1. **`ControlSheet` (Modo Visitante / Conta / Configurações):**
   - Substituir o dialog pequeno centralizado por **`showCntRightDrawer`** (`460px` à direita no desktop/tablet; BottomSheet `24px` no mobile) com login Google, tema, privacidade, status API/Firestore, atalhos de importação/exportação e reset de demo.
2. **`Lançamento Rápido` (`+ Lançar`):**
   - Corrigir sobreposição de labels nos inputs (usar labels fixos acima dos `TextFormField`, zero floating label colidindo com placeholder).
   - Trocar `SegmentedButton` M3 por `CntSegmentedTabs` (Compra / Venda / Provento / Aporte).
   - Aplicar CTA primário `#7C3AED` + texto `#FFFFFF` e cálculo automático do valor total.
3. **`Importação / Exportação` & `Previdência / Produtos Customizados`:**
   - Expandir `Importação / Exportação` para modal largo (`920px` desktop) sem vazio vertical morto, com upload real (`file_picker` `.xlsx`/`.csv`/`.json`) e exportação funcional.
   - Garantir abertura e salvamento completo do modal `Previdência / Produtos Customizados`.
4. **`⌘K CommandBar`:**
   - Conectar atalho de teclado (`Ctrl+K` / `Cmd+K`) e clique na barra superior para buscar ativos, navegar entre as 9 telas e executar ações rápidas (com Overlay Guard ativo se estiver em `Mercado ao Vivo`).
5. **Auditoria Final Obrigatória:**
   - Rodar busca no repositório para garantir **ZERO** `GoogleFonts.` dentro de `build()`, **ZERO** `SegmentedButton`, **ZERO** `FirebaseFirestore.instance` sem `databaseId`, e **ZERO** `animationDuration` > 250 em gráficos reativos.
   - Rodar `flutter analyze` (0 erros/warnings) e `flutter test` (100% passando).
