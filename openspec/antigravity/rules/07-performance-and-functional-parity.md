# Rule 07 — Performance 60 FPS (Web + Mobile) & Paridade Funcional 100%

> **Prioridade Crítica:** Toda interação no app Flutter (Web no Chrome/Desktop, Android e iOS) deve responder abaixo de **16 ms (60 FPS)** e **zero botões, abas, filtros, ferramentas ou modais** podem ficar mortos, desconectados ou simplificados em relação a `openspec/_web_ref/src/`.

---

## 1. As 6 Leis de Performance 60 FPS (Flutter Web + Mobile)

### Lei P1 — Syncfusion Charts: `animationDuration: 0` em gráficos reativos
- O `syncfusion_flutter_charts` usa `animationDuration: 1500` ms por padrão — a cada `setState`, filtro ou arraste de slider, o gráfico redesenha uma animação de 1,5s travando o navegador (CanvasKit) e o mobile.
- **Obrigatório:**
  - Gráficos reativos (Simulador FIRE, filtros de período em Proventos, evolução patrimonial filtrável, gráficos em tabs): **`animationDuration: 0`** em TODAS as `series`.
  - Gráficos estáticos de carga inicial única: máximo **`animationDuration: 250`**.
  - Envolver TODO `SfCartesianChart` e `SfCircularChart` em **`RepaintBoundary`**.
  - Formatar eixo Y sempre em **uma única linha** (`100k`, `R$ 100k`, `R$ 400`) — nunca deixar quebrar em duas linhas (`R$\n100 mil`).

### Lei P2 — ZERO `GoogleFonts.*()` dentro de `Widget.build()`
- Chamar `GoogleFonts.ibmPlexSans(...)` ou `GoogleFonts.ibmPlexMono(...)` dentro de `build()` (especialmente em tabelas, listas de notícias, cards e células) cria objetos `TextStyle` e consulta o registro de fontes centenas de vezes por segundo.
- **Obrigatório:**
  - Pré-computar `ThemeData` (cacheado em `CntTheme.dark()` / `CntTheme.light()`) e expor todos os estilos pelo `ThemeExtension<CntTextStyles>` (`context.cntText`), definido em `openspec/antigravity/reference/cnt_design_system.dart`.
  - Dentro de qualquer `Widget.build()`, usar apenas `context.cntText.*` (ou `.copyWith(color: ...)`).

### Lei P3 — Isolamento Cirúrgico de Rebuilds (`BlocSelector` & `ValueNotifier`)
- **NUNCA** colocar um `BlocBuilder` no topo de uma página inteira que reconstrua gráficos Syncfusion ou o `HtmlElementView` / `WebViewWidget` do TradingView quando:
  - o cronômetro `Ao vivo (15s)` faz tick de 1 em 1 segundo;
  - o mouse faz hover nos candles (barra OHLCV + RSI);
  - o usuário alterna modo privacidade ou digita na busca.
- **Obrigatório:**
  - Countdown `Ao vivo (Ns)` vive em um widget folha isolado com seu próprio `ValueNotifier<int>` (ou `Timer.periodic` local).
  - Barra OHLCV + timestamp + `RSI(14)` em `Mercado ao Vivo` usa `ValueListenableBuilder<CntTvHoverState?>` para que o movimento do mouse sobre os candles **nunca** reconstrua o gráfico nem a página.
  - Usar `BlocSelector<B, S, T>` nas seções de tela (KPIs, gráfico, lista) em vez de `BlocBuilder` amplo.

### Lei P4 — Sliders sem Lag (Simulador FIRE & Filtros)
- **NUNCA** disparar `context.read<FireBloc>().add(...)` dentro de `Slider.onChanged` (dispara 60 eventos/segundo e trava tudo).
- **Obrigatório:**
  - Manter os valores de arraste em `ValueNotifier<FireParams>` local (ou `StatefulWidget` enxuto) para resposta instantânea do thumb e recálculo puro em memória (com `animationDuration: 0` no gráfico).
  - Persistir/sincronizar no `Bloc` apenas em **`onChangeEnd`** (ou com debounce de 150ms).

### Lei P5 — TradingView `HtmlElementView` / `WebView` + Overlay Guard no Web
- Envolver `CntTradingViewChart` em `RepaintBoundary` e **nunca** recriar o `iframe` ou `WebViewController` ao trocar indicador, timeframe ou tema — atualizar sempre via `postMessage` / `runJavaScript('window.renderCntChart(...)')`.
- **Overlay Guard Obrigatório no Flutter Web:**
  - Quando um dropdown (autocomplete de ticker), modal (`⌘K`, `Lançar`, `Importar/Exportar`) ou drawer (`ControlSheet`) estiver aberto sobre a página do TradingView, o `iframe` do `HtmlElementView` intercepta eventos de ponteiro se não for protegido.
  - Expor o parâmetro `bool disablePointerEvents` em `CntTradingViewChart` e alternar `iframe.style.pointerEvents = disablePointerEvents ? 'none' : 'auto'` enquanto houver overlay aberto!

### Lei P6 — Virtualização de Listas & Lazy Tabs
- Listas com 6+ itens (Ativos, Proventos/Extrato, Notícias, Screener, FIIs, Número Mágico, Diagrama do Cerrado): usar **`ListView.builder` / `SliverList.builder` / `SliverGrid.builder`** (NUNCA `Column(children: items.map(...).toList())` com dezenas de cards).
- **Navegação sem Mount Eager das 9 Telas:**
  - Não montar todas as 9 páginas pesadas (incluindo TradingView + vários gráficos Syncfusion) simultaneamente no primeiro frame de inicialização.
  - Usar lazy-mounting nas branches do `StatefulShellRoute` (montar cada aba apenas na primeira visita e preservar estado depois com `AutomaticKeepAliveClientMixin` apenas onde faz sentido, destruindo/pausando timers quando fora de foco).

---

## 2. Leis de Layout Full-Width & Consistência Visual (Zero Centralização Quebrada)

1. **Tabelas e Listas SEMPRE Full-Width Alinhadas à Esquerda (`CrossAxisAlignment.stretch`):**
   - **Proibido** centralizar linhas ou tabelas soltas no meio de uma tela de 1600px–2000px com vazios nas laterais (defeito recorrente em `Diagrama do Cerrado`, `Notícias`, `Screener` e `FIIs`).
   - Toda tabela de desktop/tablet deve ter:
     - **Cabeçalho de colunas explícito** (`11px` uppercase, `letterSpacing: 0.6`, cor `textMuted`, borda inferior `1px`).
     - Largura `double.infinity` usando `Row` com `Expanded(flex: ...)` ou `Table` com `FlexColumnWidth` + alinhamento à esquerda para textos e alinhamento à direita (`TextAlign.right`) para colunas numéricas (`tabularFigures()`).
     - Em mobile (`< 768px`), colapsar automaticamente para card limpo de 2 linhas (sem overflow horizontal).
2. **Grids Desktop Proporcionais (`>= 1200px`):**
   - Cards de KPI em `Row` de largura total (3, 4 ou 5 colunas iguais com `gap: 16`), nunca espremidos nos 30% esquerdos da tela (ex.: `Imposto de Renda` e `Matriz de Correlação`).
   - Lista de `Número Mágico` no `Simulador FIRE`: grid de **2 a 3 colunas** em desktop (`LayoutBuilder` / `SliverGrid`) em vez de linhas únicas esticadas em 1800px.
3. **Header Único (Sem Toolbar Duplicada):**
   - Em `Visão Geral`, as ações globais (`Buscar ⌘K`, `Cotações`, `Privacidade`, `+ Lançar`) vivem **exclusivamente na barra superior (`CntTopBar`)**. Nunca duplicar uma segunda fileira de botões `Atualizar` / `Importar` / `+ Novo lançamento` abaixo do header.
4. **Barras de Gráficos Legíveis (Syncfusion):**
   - `StackedColumnSeries` / `ColumnSeries` em `Proventos e Extrato`: usar **`width: 0.58`** e **`spacing: 0.1`**, com cantos arredondados no topo (`BorderRadius.vertical(top: Radius.circular(6))`), para espessura idêntica ao Recharts web (nunca filetes finos verticais).

---

## 3. Matriz Funcional Obrigatória Tela a Tela (ZERO Botões Mortos)

> **Regra de Ouro:** Antes de encerrar qualquer tela, compare cada botão, filtro, aba, modal e interação contra o arquivo correspondente em `openspec/_web_ref/src/`. Se existe no web, **TEM que funcionar no Flutter**.

### 3.1 `Visão Geral` (`openspec/_web_ref/src/views/PulsoView.tsx`)
- Sem toolbar duplicada abaixo do header.
- **Maiores altas & Maiores quedas:**
  - `Maiores altas` filtra estritamente `dailyChangePct > 0` ordenado decrescente (top 3).
  - `Maiores quedas` filtra estritamente `dailyChangePct < 0` ordenado crescente (top 3). Se nenhum ativo caiu no dia, exibir estado vazio neutro (`"Nenhum ativo em queda no pregão"`), **NUNCA** exibir ativos positivos verdes na coluna de quedas!
- Filtro de período (`3M`, `6M`, `1A`, `Tudo`) recalcula a série de evolução patrimonial instantaneamente (`animationDuration: 0`).
- Donut de Alocação interativo: tocar/clicar em fatia destaca o centro e filtra/navega para a classe.
- Card **Resumo com IA**: botão `Gerar resumo` chama `/api/ai/portfolio-briefing` (Cloud Run) com estado de loading e exibição formatada.

### 3.2 `Meus Ativos` (`openspec/_web_ref/src/views/CarteiraView.tsx`)
- Abas `Carteira (N)` e `Pagadores (N)` funcionais.
- Botão `Previdência / Produtos customizados +` abre o modal completo de criação/edição de produto customizado (curva CDI/IPCA/Selic/Prefixado).
- Botão `Importar / Exportar (XLSX, CSV, JSON)` abre o modal largo (`920px`) de importação/exportação.
- Busca + botão `Filtros` (classe, rentabilidade, ordenação) funcionais.
- Sub-abas do detalhe: `Valuation, Checklist & IA`, `Raio-X FII` (quando FII), `Proventos & Extrato (N)`.
- Seletor de DY desejado (`6%`, `7%`, `8%`, `10%`) no **Preço Teto Bazin** recalcula teto e margem em tempo real.
- Botões no cabeçalho do ativo: `Gráfico ao Vivo` (navega para `/market` já abrindo o ticker), `Alerta` (abre criação de alerta pré-preenchido com o ticker), `+ Lançar` (abre lançamento pré-preenchido com o ticker).
- Botão `Analisar ativo` chama `/api/ai/asset-analysis` no Cloud Run.

### 3.3 `Proventos e Extrato` (`openspec/_web_ref/src/views/ProventosView.tsx`)
- Barras mensais (`Evolução Mensal`) com `width: 0.58`, toggle `2026 | 2025` e `Líquido | Bruto`.
- **Clique em qualquer barra mensal** (`onPointTap`) filtra os lançamentos da aba `Extrato & Fluxos` por aquele mês (com chip de filtro ativo e botão limpar).
- Abas `Análise & Ano a Ano`, `Extrato & Fluxos (N)` e `Mapa Anual (Heatmap) (N)` **todas** funcionais e completas.
- Toggle `Anual (4 anos) | 2025 vs 2026` no gráfico anual funcional.
- Botão `+ Registrar aporte / provento` abre o modal de lançamento já na aba `Provento`.

### 3.4 `Risco e Metas` (`openspec/_web_ref/src/views/RiscoView.tsx`)
- **Diagrama do Cerrado:** tabela full-width (`100%`) alinhada à esquerda, com cabeçalhos (`Ativo`, `Nota`, `Alvo %`, `Atual %`, `Desvio`, `Ação`), estrelas/sliders editáveis de nota (0–10), botões **`Salvar notas`** e **`Resetar`** funcionais, e botão **`+ Aportar`** abrindo lançamento sugerido com valor de rebalanceamento.
- **Matriz de Correlação:** ocupa a largura proporcional do card (nunca espremida em 35%) com heatmap colorido e tooltip/valor em cada célula.
- **Volatilidade, Sharpe, Max Drawdown & Simulador de Estresse** (cenários de choque `-10%`, `-20%`, `-30%`, alta Selic) interativos.

### 3.5 `Mercado ao Vivo` (`openspec/_web_ref/src/views/LiveMarketView.tsx`) — ATENÇÃO MÁXIMA
Auditar **todos** os 11 requisitos interativos abaixo (ver `openspec/_web_ref/src/views/LiveMarketView.tsx`):
1. **Faixa de Índices (`IBOV`, `IFIX`, `USD/BRL`, `BTC/USD`, `S&P 500`):**
   - Formatação brasileira impecável: `IBOV` com separador de milhar inteiro (`164.844` — NUNCA `164844`), `IFIX` com pontuação real (`3.412` — NUNCA `12` ou valor truncado), `USD/BRL` (`R$ 5,78`), `BTC/USD` (`US$ 92.450`), `S&P 500` (`5.980`).
   - Cada card de índice é clicável para carregar o gráfico daquele índice.
2. **Barra de Busca com Autocomplete Instantâneo (SEM botão `Carregar` manual):**
   - Digitar no campo chama `/api/market/search?q=...` com debounce de `250ms` e abre dropdown flutuante acima do gráfico (com Overlay Guard `pointerEvents: 'none'` no iframe Web!).
   - Selecionar um item ou pressionar Enter troca imediatamente o ativo.
3. **Atalhos rápidos `Carteira:` — APENAS ativos negociados em bolsa:**
   - Filtrar fora `TD-*`, `CDB-*`, `LCI-*`, `LCA-*`, `LFT-*`, `NTN-*` e `assetClass == 'Previdência / Outros'` (ex.: `LFT-2029` e `VGBL-IPCA` **NUNCA** aparecem na barra de bolsa).
   - Clicar em um ativo da lista troca o gráfico instantaneamente.
4. **Auto-Refresh Real & Controles de Ação do Ticker:**
   - Seletor de cadência **`15s | 30s`** + badge/botão **`Ao vivo (Ns)` / `Pausado`** (clicar alterna pausar/retomar; o timer roda isolado sem rebuildar o gráfico!).
   - Botão **`Atualizar`** manual com spinner de feedback.
   - Botões **`Raio-X`** (navega para `Meus Ativos` com o ticker selecionado) e **`+ Lançar`** (abre modal de lançamento já preenchido com o ticker e preço atual).
5. **Seletor de Timeframes & Tipo de Gráfico:**
   - Todos os timeframes (`1D`, `5D`, `1M`, `3M`, `6M`, `1A`, `5A`) recarregam candles reais via `/api/market/history` e atualizam o subtítulo de intervalo.
   - Seletor `Candles | Linha | Área` atualiza o `chartStyle` no TradingView sem recriar o iframe.
6. **Indicadores com Bolinhas Coloridas + Funcionamento Real:**
   - Cada toggle (`Vol`, `EMA 9`, `EMA 21`, `SMA 50`, `SMA 200`, `BB`, `RSI`, `MACD`) exibe seu **ponto colorido identificador** (`#F59E0B`, `#38BDF8`, `#A855F7`, `#FB7185`, `#6366F1`, `#9D7BFF`, `#34D399`) igual ao web e realmente liga/desliga a série ou sub-painel no TradingView v5.
7. **Ferramentas de Desenho Funcionais (`Suporte / Resist.`, `Tendência`, `Limpar`):**
   - `Suporte / Resist.`: ao ativar, banner discreto orienta *"Clique no gráfico para traçar linha horizontal"*; o evento `click` da bridge `CntChartBridge` cria a linha no preço clicado e persiste em `drawings`.
   - `Tendência`: exige 2 cliques (ponto A -> ponto B) recebidos via evento `click` da bridge para traçar a reta de tendência.
   - `Limpar (N)`: remove todos os desenhos e atualiza o gráfico.
8. **Botão `Tela cheia` Real:**
   - Expande o container do gráfico para tela inteira (`Dialog.fullscreen` / overlay `Positioned.fill` com ESC e botão `Sair da tela cheia`) recalculando a altura do TradingView (`isFullscreen: true`).
9. **Barra OHLCV Viva no Hover (`ValueNotifier`):**
   - Exibe: **timestamp/data do candle**, `A` (abertura), `Máx`, `Mín`, `F` (fechamento), variação `%`, `Vol` e **`RSI(14)`** colorido (sobrecomprado `>=70` vermelho, sobrevendido `<=30` verde).
10. **Mobile (`< 768px`):**
    - Controles secundários (`Indicadores` e `Desenho`) abrem em Bottom Sheets limpos (`24px` top radius) em vez de empilhar 4 fileiras de botões espremidos acima do gráfico.
11. **Zero Rebuild de `iframe`:**
    - Trocar ticker/timeframe/indicador/desenho/tema usa apenas `postMessage` / `runJavaScript`.

### 3.6 `Notícias e Focus BCB` (`openspec/_web_ref/src/views/NoticiasView.tsx`)
- Layout full-width alinhado à esquerda (proibido lista centralizada no meio da tela).
- Painel superior de **Relatório Focus BCB** (IPCA, Selic, PIB, Câmbio) com cards alinhados em grade completa.
- Botão `Filtros` abre/fecha painel de filtros (Categoria, Sentimento, Somente minha carteira, Busca).
- Clicar em uma notícia abre o link/detalhe de forma segura (`url_launcher` externo no mobile/web, nunca `window.open` travado).

### 3.7 `Explorar Ativos` (`openspec/_web_ref/src/views/ExplorarView.tsx`)
- 4 abas totalmente funcionais: `Screener`, `FIIs`, `Comparador`, `Alertas`.
- **Screener & FIIs:** tabelas full-width alinhadas à esquerda **com cabeçalhos de coluna visíveis** (Ticker, Preço, Var. Dia, P/L ou P/VP, DY 12m, Setor, Ações), busca, filtro por classe/setor, ordenação por coluna clicável e ações (`Ver Gráfico`, `+ Carteira`, `Criar Alerta`).
- **Comparador:** ocupa `100%` da largura comparando 2 a 4 ativos lado a lado com todas as métricas fundamentalistas (Preço, DY, P/L, P/VP, ROE, Margem, Dív. Líq./EBITDA, Nota) + gráfico comparativo.
- **Alertas:** formulário bem dimensionado (sem truncar `Preço-alvo ...`), criação/edição/exclusão/toggle de alerta funcional e badge de alertas disparados sincronizado com a sidebar.

### 3.8 `Simulador FIRE` (`openspec/_web_ref/src/views/FireView.tsx`)
- Todos os KPIs e títulos sem clip no canto direito (`Meta FIRE: R$ 2,4 mi` legível por completo).
- Sliders (`Aporte mensal`, `Rentabilidade real anual`, `Renda passiva alvo`, `Taxa de retirada SWR`) operando a 60 FPS via `ValueNotifier` local + `animationDuration: 0` no gráfico de projeção.
- **Número Mágico (Efeito Bola de Neve):** grid responsivo de **2 a 3 colunas** em desktop (`>= 1200px`), 2 colunas em tablet e 1 coluna em mobile — nunca linhas soltas de 1800px.

### 3.9 `Imposto de Renda` (`openspec/_web_ref/src/views/ImpostoRendaView.tsx`)
- Cards de KPI em grade full-width (`Row` igualitário, nunca espremidos nos 30% esquerdos).
- Seletor de ano + tabela mensal de apuração (Vendas Ações, Isenção R$ 20k, Lucro/Prejuízo FIIs/BDRs/EUA, Prejuízo Compensável, DARF Devido).
- Botão **`+ Simular / Lançar venda`** funcional.
- Aba/seção **`Declaração Anual (Bens & Direitos)`** com texto pronto da Receita Federal por ativo e botão **`Copiar texto`** com feedback toast.

### 3.10 Modais, Drawers e Atalhos Globais
- **`ControlSheet` (`Modo Visitante` / Conta / Tema / Privacidade):** **Drawer lateral direito de `460px`** no desktop/tablet (`showCntRightDrawer`) e Bottom Sheet `24px` no mobile — NUNCA dialog pequeno centralizado de 2 switches! Inclui: login Google / status da conta, tema (Escuro/Claro), modo privacidade, sincronização Firestore/API health, atalhos de importação/exportação e reset de demonstração.
- **`Lançamento Rápido` (`+ Lançar`):** modal `560px` com `CntSegmentedTabs` (Compra / Venda / Provento / Aporte — SEM `SegmentedButton` Material 3 com ✓), labels fixos acima dos inputs (ZERO sobreposição de texto em `InputDecoration`), busca/seleção de ativo, cálculo automático do total e botão CTA primário em `#7C3AED` + texto `#FFFFFF` (contraste WCAG AA).
- **`Importação / Exportação`:** modal largo (`920px` desktop) com 3 abas (`Importar com IA / Planilha`, `Exportar Backup`, `Histórico`), drag-and-drop / `file_picker` real para `.xlsx`, `.csv`, `.json` e exportação funcional.
- **`Previdência / Produtos Customizados`:** modal completo para cadastrar/editar investimentos fora de bolsa (CDI %, IPCA+, Selic, Prefixado) e recalcular a curva.
- **`⌘K CommandBar`:** atalho `Ctrl+K` / `Cmd+K` e clique na barra de busca do topo abre paleta de comando com busca instantânea de ativos da carteira, navegação direta para as 9 telas e ações rápidas (`+ Lançar`, `Alternar tema`, `Modo privacidade`, `Importar/Exportar`).
