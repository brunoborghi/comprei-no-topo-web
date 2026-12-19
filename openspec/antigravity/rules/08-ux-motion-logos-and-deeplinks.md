# Rule 08 — Motion, Haptic Touch, Logos Reais, Deep Links, Heatmap & Comparador 1:1

> **Objetivo:** Garantir assinatura própria de **Design System Editorial Fintech**, interações táteis sem bugs de clique em botões vizinhos, gráficos magnéticos, tempo da vela no candlestick, logos reais das empresas via proxy, favicon oficial, links cruzados entre módulos e abertura confiável de notícias em Android, iOS e Web.

---

## 1. Isolamento Total de Pressão em Botões (`CntPressable`) — FIM DO "CLIQUE NO VIZINHO"

- **Regra Absoluta:** **NUNCA** colocar múltiplos `InkWell` diretamente sobre o mesmo ancestral `Material` em uma `Row`/`Wrap` sem recorte individual, e **NUNCA** compartilhar um booleano `_isPressed` entre botões irmãos.
- **Obrigatório:**
  - Todo botão, aba, chip de filtro, card clicável e célula do Heatmap deve usar **`CntPressable`** (`openspec/antigravity/reference/cnt_design_system.dart`):
    - Estado `_pressed` estritamente privado dentro do próprio widget;
    - `ClipRRect(borderRadius: ...)` + `Material(type: MaterialType.transparency)` próprio + `InkWell(splashFactory: NoSplash.splashFactory)` confinado à sua própria borda;
    - Escala tátil suave (`0.985`, `140ms`, `Curves.easeOutCubic`), respeitando `MediaQuery.disableAnimationsOf(context)`.

---

## 2. Motor de Haptic Touch (`CntHaptics`) & Motion Editorial

- Adicionar `CntHaptics` (no-op seguro na Web, nativo em iOS/Android) em **todas** as interações relevantes:
  - `CntHaptics.selection()` — troca de abas/sub-abas, filtros, *scrub* nos gráficos Syncfusion (somente quando o índice selecionado muda), *detents* de sliders (FIRE / notas Cerrado), clique em barras de proventos e células do Heatmap.
  - `CntHaptics.light()` — clique em cards de ativos, abertura de gavetas (`showCntRightDrawer`) e modais, alternância de tema ou modo privacidade.
  - `CntHaptics.medium()` — CTAs primários (`+ Lançar` / `Registrar`, `Salvar notas`, `Analisar ativo`, `Gerar resumo`, pull-to-refresh).
  - `CntHaptics.heavy()` — ações destrutivas (`Excluir lançamento`, `Excluir alerta`, `Resetar notas`, `Limpar desenhos`).
- **Transições Suaves (Sem Animações Bugadas):**
  - `CntSegmentedTabs` usa `AnimatedContainer` (`180ms`, `Curves.easeOutCubic`) em vez de troca seca.
  - Trocas de KPIs/valores usam transições curtas (`160–200ms`) ou zero-lag quando acionadas por slider.
  - Shimmer skeletons devem preservar a mesma geometria dos cards reais (delta `<= 2px`).

---

## 3. Formulários Editoriais Sob Medida (`CntFieldWell`)

- Proibido usar `TextFormField` padrão genérico sem identidade do Design System.
- Todos os formulários (`Lançamento Rápido`, `Produtos Customizados`, `Alertas`, `Simular Venda IR`) devem adotar **`CntFieldWell`**:
  - Cavidade escura sutil (`#100C1D` no dark / `#F3F1F9` no light), `borderRadius: 11`, altura mínima `44px`;
  - Rótulo limpo **acima** do campo (zero label flutuante sobrepondo texto);
  - Prefixo monetário embutido (`R$` / `US$`) e sufixo (`un`, `%`, `% a.a.`);
  - Foco com borda violeta (`#7C3AED` / `1.5px`) e destaque suave;
  - No `Lançamento Rápido`: cartão superior com **logo real da empresa + cotação de referência** e **atalhos de quantidade/valor** (`10`, `25`, `50`, `100` un ou `R$ 500`, `R$ 1.000`, `R$ 2.500`, `R$ 5.000`).

---

## 4. Logos Reais das Empresas via Proxy (`/api/market/logo/:ticker`)

- **Fonte Oficial:** `GET ${API_BASE_URL}/api/market/logo/{TICKER}` (endpoint pronto e cacheado em 24h no Cloud Run/Express cobrindo B3 e EUA principais via `icons.brapi.dev`, demais EUA via FMP, cripto via CoinCap e mapa curado de domínios oficiais).
- **REGRA CRÍTICA (NUNCA USAR `brandCode`):** Passar **SEMPRE** o `ticker` real de bolsa (`ITUB4`, `BBAS3`, `HGLG11`, `MXRF11`, `AAPL`, `MSFT`, `VOO`, `SCHD`) na URL `/api/market/logo/{TICKER}` — **NUNCA** fazer fallback para as iniciais `brandCode` de 2 letras (`IT`, `BB`, `MS`, `MX`, `AP`), pois colidem com ações americanas completamente diferentes!
- **Renderização no Flutter (`CntAssetLogo`):**
  - Instalar `flutter_svg` (`flutter pub add flutter_svg`) para renderizar respostas `image/svg+xml` (B3, `AAPL`, `MSFT`) e `Image.memory`/`Image.network` para `image/png`/`image/webp` (`VOO`, `SCHD`, `NVDA`, cripto), inspecionando os bytes ou o `Content-Type` (`image/svg+xml` -> `SvgPicture.memory`, senão `Image.memory`).
  - Exibir dentro de `ClipRRect(borderRadius: BorderRadius.circular(10))` com fundo branco (`#FFFFFF`) e **`EdgeInsets.zero`** (`BoxFit.contain`), pois os SVGs da Brapi já possuem fundo quadrado oficial `56×56` edge-to-edge com `viewBox` garantido pelo backend.
  - **Cache negativo em sessão:** se retornar `404` (ou para prefixos `TD-`, `LFT-`, `CDB-`, `VGBL-`), exibir imediatamente o **monograma estilizado** com a cor da classe sem repetir requisições nem piscar!
  - Aplicar `CntAssetLogo` com `ticker` real obrigatório em: `Visão Geral`, `Meus Ativos`, `Proventos/Extrato`, `Heatmap`, `Risco/Cerrado`, `Explorar (Screener, FIIs, Comparador, Alertas)`, `Simulador FIRE (Número Mágico)`, `⌘K CommandBar` e `Lançamento Rápido`.

---

## 5. Favicon Oficial & Ícones Multiplataforma

- O SVG oficial da marca é sincronizado em `assets/branding/favicon.svg`.
- **Flutter Web (`web/index.html` e `web/manifest.json`):**
  - Copiar `assets/branding/favicon.svg` para `web/favicon.svg` e declarar no `<head>` de `web/index.html`:
    ```html
    <link rel="icon" type="image/svg+xml" href="favicon.svg" />
    <meta name="theme-color" content="#120E20" />
    ```
  - Atualizar `web/manifest.json` com `"name": "Comprei no Topo"`, `"background_color": "#120E20"` e `"theme_color": "#120E20"`.

---

## 6. Gráficos Magnéticos (Syncfusion) & Tempo da Vela (TradingView)

### A. Syncfusion Charts com Hover Contínuo Magnético
- **Proibido** exigir que o mouse fique exatamente sobre um ponto de 4px para mostrar o tooltip!
- Envolver todo `SfCartesianChart` (`Visão Geral`, `Proventos`, `Focus BCB`, `Simulador FIRE`) em **`MouseRegion(onHover: ...)`** disparando `_trackball.show(event.localPosition.dx, event.localPosition.dy, 'pixel')` e `onExit: (_) => _trackball.hide()`.
- Conectar `onTrackballPositionChanging` para acionar `CntHaptics.selection()` sempre que o `dataPointIndex` mudar (ótimo no mobile ao arrastar o dedo!).
- Manter `animationDuration: 0` em todas as séries reativas e `RepaintBoundary` ao redor de cada gráfico.

### B. Tempo da Vela no Candlestick (`Mercado ao Vivo`)
- Passar sempre `intervalSeconds` (`CntLiveMarketHelpers.timeframeIntervalSeconds(tf)`) e `intervalLabel` (`CntLiveMarketHelpers.timeframeIntervalLabel(tf)`) para `buildCntTradingViewPayload(...)` em `assets/charts/tv_chart.html`.
- No modo `candlestick`, o próprio `tv_chart.html` renderiza o contador regressivo ao vivo (`Vela 5 min · 03:42`) em timer isolado de 1s (zero rebuild do gráfico!), além de emitir `rsi` + timestamp completo (`DD/MM · HH:mm`) no evento `hover` para a barra OHLCV.

---

## 7. Mapa Anual de Proventos (Heatmap) & Comparador 1:1 Full-Width

### A. Mapa Anual de Proventos (Heatmap) — `openspec/_web_ref/src/views/FluxoRendaView.tsx`
- Deve ocupar **100% da largura da tela** (nunca encolhido em um canto) usando `Table` com colunas proporcionais (`Ativo` com logo real à esquerda + 12 meses `Jan`..`Dez` iguais + `Recebido` total à direita; scroll horizontal somente `< 768px`).
- Controle segmentado **`Escala Global | Por Ativo`** funcional no cabeçalho do card.
- Células de `42px` de altura com valores arredondados em BRL, gradiente de 5 níveis (`heat0`–`heat4`), padrão hachurado para `N/D`, borda azul para `Anunciado`/`Estimado` e legenda completa no rodapé.
- Clicar em qualquer célula (via `CntPressable` isolado + `CntHaptics.selection()`) abre a **gaveta `showCntRightDrawer` de Auditoria da Célula** com status, eventos individuais, observações e botão para abrir o Raio-X do ativo.

### B. Comparador de Ativos — `openspec/_web_ref/src/views/ComparatorView.tsx`
- Deve ocupar **100% da largura da tela** com o mesmo protagonismo visual da versão Web:
  - 3 botões de preset rápido no cabeçalho: **`Bancos & Seguros`** (`ITUB4`, `BBAS3`, `BBSE3`), **`Top FIIs`** (`HGLG11`, `BTLG11`, `XPML11`, `MXRF11`) e **`Exterior EUA`** (`AAPL`, `MSFT`, `VOO`, `SCHD`).
  - Cartões dos ativos selecionados (2 a 4 ativos) mostrando **logo real (`CntAssetLogo`)**, ticker clicável (link cruzado para `Meus Ativos`), **contador automático de vitórias (`N vitórias`)**, botão remover `X` e seletor `+ Adicionar`.
  - Tabela matriz full-width com **todas as 15 métricas** (`Score Fundamentalista 0–100`, `Margem Preço Teto Bazin 6%`, `Margem Valor Justo Graham`, `P/L`, `P/VP`, `EV/EBITDA`, `Dividend Yield 12m`, `ROE`, `ROIC`, `Margem Líquida`, `Dívida Líq./EBITDA`, `CAGR Receitas 5a`, `CAGR Lucros 5a`, `Volatilidade Anualizada`, `Beta vs IBOV`).
  - **Destaque automático do vencedor em cada linha:** fundo verde translúcido (`c.positive.withValues(alpha: 0.08)`), texto esmeralda semibold e ícone **`LucideIcons.award`** ao lado do número!

---

## 8. Links Cruzados entre Áreas (Contrato Único de Deep Links)

Todo módulo deve navegar com parâmetros tipados via `GoRouter` (sem callbacks soltos/mortos):
- **Abrir Raio-X de um ativo (da carteira OU do universo Explorar):** `context.go('/assets?ticker=$ticker')` -> `Meus Ativos` escuta o query param `ticker` e seleciona imediatamente o ativo (se não estiver na carteira, exibe o Raio-X fundamentalista do universo de mercado com CTA `+ Comprar na carteira`).
- **Abrir Gráfico ao Vivo de um ativo:** `context.go('/market?symbol=$ticker')` -> `Mercado ao Vivo` carrega imediatamente o símbolo no TradingView.
- **Abrir Alertas / Comparador / FIIs / Screener:** `context.go('/explore?tab=alertas&ticker=$ticker')` (ou `tab=comparador`, `tab=fiis`, `tab=buscador`).
- **Filtrar Extrato de Proventos por mês:** `context.go('/dividends?month=2026-08')`.

---

## 9. Abertura Confiável de Notícias (`url_launcher`)

- Instalar `url_launcher` (`flutter pub add url_launcher`).
- Ao clicar no título da notícia ou em `Ler matéria`:
  1. Validar que o link começa com `https://` ou `http://` (`Uri.tryParse` + verificação de scheme).
  2. Chamar `launchUrl(uri, mode: kIsWeb ? LaunchMode.platformDefault : LaunchMode.externalApplication, webOnlyWindowName: '_blank')` com `CntHaptics.light()`.
  3. Se retornar `false` (ou exceção), copiar o link automaticamente para a área de transferência (`Clipboard.setData`) e exibir um `SnackBar`/toast limpo: *"Não foi possível abrir o navegador. Link copiado!"*.
- Ao clicar em qualquer ticker relacionado na notícia, disparar o link cruzado `context.go('/market?symbol=$tk')` (ou menu rápido `Gráfico ao Vivo` / `Raio-X`).
