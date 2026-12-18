# VISUAL_BLUEPRINT.md — Anatomia Pixel-a-Pixel do Comprei no Topo

> Este guia traduz diretamente o visual real de `src/components/Shell.tsx`, `src/components/DesignSystem.tsx`, `src/views/PulsoView.tsx` e `src/components/OverviewWidgets.tsx` para Flutter, eliminando o aspecto "Material Design 3 genérico".

---

## 1. Estética Geral ("Obsidian Violet Editorial")

- **Atmosfera:** Fundo escuro ameixa-obsidiana (`#120E20`), painéis flat em degraus sutis de luminosidade (`surface #161126` -> `card #1B152E` -> `elevated #241C3B`), separados exclusivamente por **bordas hairline `1px` (`rgba(255,255,255,0.07)`)** — **ZERO sombras pesadas em cards**, **ZERO `surfaceTintColor` do Material 3**.
- **Tema Claro (`Editorial Light`):** Canvas lavanda suave (`#F6F5FA`), superfícies brancas puras (`#FFFFFF`) com borda `1px rgba(20,16,36,0.08)`, acento roxo `#6335C9`.
- **Tipografia:** `IBM Plex Sans` em todo o app + `FontFeature.tabularFigures()` em **100% dos números** (saldos, percentuais, cotações, quantidades, contadores). Títulos usam `letterSpacing: -0.015` a `-0.03` (nunca tracking largo de Material).
- **Ícones:** Pacote `lucide_icons_flutter` com traço fino (`1.75` inativo, `2.0–2.2` ativo). **Nunca** substituir por `Icons.*` arredondados do Material.
- **Anti-Pill Bloat:** Status (`Confirmado`, `Recebido`, `Parcial`, `Anunciado`) são texto colorido direto (`12px w500`) sem caixa/pílula em volta.

---

## 2. Shell Desktop / Web (`>= 1200px`) e Tablet (`768–1199px`)

```text
┌───────────────────┬──────────────────────────────────────────────────────────────────────┐
│ SIDEBAR (252px)   │ HEADER (64px, bg: #161126, border-bottom: 1px subtle)                │
│ bg: #161126       │ Visão Geral · Carteira        [Buscar... ⌘K] [Cotações] [👁] [+ Lançar]│
│ border-right: 1px │ Painel executivo, saúde...                                           │
├───────────────────┼──────────────────────────────────────────────────────────────────────┤
│ [⛰] Comprei no.. │ MAIN SCROLLABLE CANVAS (bg: #120E20, padding: 24px / 32px xl / 40px)  │
│                   │                                                                      │
│ Carteira          │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐                 │
│ ▸ Visão Geral     │  │ KPI 1    │ │ KPI 2    │ │ KPI 3    │ │ KPI 4    │  (grid 4 cols)  │
│   Meus Ativos     │  └──────────┘ └──────────┘ └──────────┘ └──────────┘                 │
│   Proventos e Ext │                                                                      │
│   Risco e Metas   │  ┌────────────────────────────────────┐ ┌──────────────────────────┐ │
│                   │  │ Evolução Patrimonial (8 cols)      │ │ Saúde e Risco (4 cols)   │ │
│ Mercado e Notícias│  │ [Patrimônio | Retorno %] [3M..Tudo]│ │ Volatilidade | Sharpe    │ │
│   Mercado ao Vivo │  │ AreaChart roxo #A78BFA + gradiente │ │ HHI / VaR / Top Peso     │ │
│   Notícias e Focus│  └────────────────────────────────────┘ └──────────────────────────┘ │
│   Explorar Ativos │                                                                      │
│                   │  ┌─────────────────────────┐ ┌─────────────────────────────────────┐ │
│ Planejamento      │  │ Altas e Baixas do Dia   │ │ Top 5 Posições da Carteira          │ │
│   Simulador FIRE  │  └─────────────────────────┘ └─────────────────────────────────────┘ │
│   Imposto de Renda│                                                                      │
├───────────────────┤  [Índices & Notícias] -> [Tríade Operacional] -> [Alocação & Donut]  │
│ (RM) Rafael... ⚙  │                                                                      │
│ ☁ Nuvem Firebase  │                                                                      │
└───────────────────┴──────────────────────────────────────────────────────────────────────┘
```

### Detalhes Exatos da Sidebar (`CntDesktopSidebar`)
- **Largura:** `252px` expandida (`>=1200px`), `76px` recolhida (ou Tablet `768–1199px`), transição suave `200ms`.
- **Fundo e Borda:** `cnt.surface` (`#161126` dark / `#FFFFFF` light) + borda direita `1px cnt.borderSubtle`.
- **Cabeçalho da Sidebar (`64px` altura, borda inferior `1px`):**
  - `CntBrandMark(size: 28)` + `"Comprei no Topo"` (`15px w600 letterSpacing: -0.2`).
  - Botão de recolher `32x32` (`radius 8`, ícone `chevronLeft 16px`, hover `cnt.elevated`).
- **Grupos de Navegação (`padding: 10px H, 16px V`, `20px` entre grupos):**
  - Rótulo do grupo: `11px w500`, `cnt.textSecondary` com `85%` opacidade, `padding: 0 10px 6px`.
  - Item de navegação (`minHeight: 40px`, `padding: 0 10px`, `radius: 10px`, gap `10px`):
    - **Ativo:** fundo `cnt.primary.withValues(alpha: 0.14)`, texto `cnt.textPrimary` (`13px w600`), ícone `17px` cor `cnt.accent` (`#C4B5FD`).
    - **Inativo:** transparente, texto `cnt.textSecondary` (`13px w500`), hover `cnt.elevated.withValues(alpha: 0.7)`.
- **Rodapé da Sidebar (borda superior `1px`, `padding: 10px`):**
  - Botão altura `48px`, `radius: 10px`: Avatar circular `32x32` (`bg: primary 20%`, borda `primary 35%`, iniciais `12px w600 accent`) + Nome (`12px w600`) + status sync (`11px`: `cloud` verde `#34D399` `"Nuvem Firebase"` ou `cloudOff` `"Local · Entrar Google"`) + ícone `settings` `16px`.

### Detalhes Exatos do Header (`CntTopHeader`)
- **Altura:** `64px` desktop/tablet (`padding H: 24–32px`), `56px` mobile (`padding H: 14px`).
- **Fundo e Borda:** `cnt.surface` + borda inferior `1px cnt.borderSubtle` (`elevation: 0`).
- **Esquerda:**
  - Mobile: `CntBrandMark(size: 24)` + Título (`15px w600`).
  - Desktop/Tablet: Título (`16px w600`) + `" · ${group}"` (`12px textSecondary`) na linha 1; Subtítulo descritivo (`12px textSecondary`) na linha 2.
- **Direita (gap `8px`, TODOS botões altura `40px`, `radius: 10px`):**
  1. **Busca Global:** `cnt.card`, borda `1px cnt.borderSubtle`, ícone `search 16px`, texto `"Buscar ativo ou seção..."` (desktop) + badge `⌘K` (`10px mono`, `bg: cnt.elevated`, `radius: 4px`, `padding: 2px 6px`).
  2. **Cotações (desktop):** `cnt.card`, borda `1px cnt.borderSubtle`, ícone `refreshCw 14px` (gira quando loading), `"Cotações (N)"` (`12px tabular`).
  3. **Privacidade:** `40x40`, ícone `eye`/`eyeOff 16px`. Quando mascarado: borda `cnt.primary`, fundo `cnt.primary 15%`, ícone `cnt.accent`.
  4. **CTA Principal (`+ Lançar`):** fundo sólido `cnt.primary` (`#9D7BFF` dark / `#6335C9` light), texto branco `12px w600`, ícone `plus 16px`.

---

## 3. Shell Mobile (`< 768px`)

- **NÃO usar `NavigationBar` do Material 3!** Construir `CntMobileBottomBar` customizada:
  - Altura `64px` + `MediaQuery.paddingOf(context).bottom`.
  - Fundo `cnt.surface`, borda superior `1px cnt.borderSubtle`.
  - `Row` com 5 `Expanded` iguais (altura mínima `56px` cada):
    1. `Início` (`LucideIcons.layoutDashboard`)
    2. `Ativos` (`LucideIcons.layers`)
    3. `Mercado` (`LucideIcons.candlestickChart`)
    4. `Explorar` (`LucideIcons.compass`, com ponto verde `8x8` quando há alertas disparados)
    5. `Mais` (`LucideIcons.menu` — abre BottomSheet `radiusTop: 24px`, `bg: cnt.card`, borda topo `1px cnt.borderStrong`, handle `40x4px`, listando `Proventos`, `Risco`, `Notícias`, `FIRE`, `IR` em cards `radius 14px` + grid 2x2 de ações rápidas: `Lançar operação`, `Atualizar preços`, `Tema claro/escuro`, `Conta e Nuvem`).
  - Cada item: ícone `20px` + espaço `4px` + texto `11px`. Ativo = cor `cnt.accent` + `w600` (**SEM pílula oval ao redor do ícone**). Inativo = `cnt.textSecondary`.

---

## 4. Anatomia dos Componentes-Chave da Visão Geral (`PulsoView`)

1. **Faixa Executiva de 4 KPIs (`ExecutiveKpiStrip`):**
   - Grid `4 cols` (`>=1200px`), `2 cols` (`>=640px`), `1 col` (`<640px`), gap `14px`.
   - Cada card: `radius: 16px`, `bg: cnt.card`, borda `1px cnt.borderSubtle`, padding `16px`.
   - Linha 1: título `12px textSecondary` à esquerda + micro-métrica tabular `12px` à direita (`14 ativos`, `+23,4%`, `DY 8,42%`, `3 alertas ativos`).
   - Linha 2 (`mt: 6px`): valor principal `20–24px w600 tabular` (`letterSpacing: -0.5`).
   - Linha 3 (`mt: 4px`): linha de contexto `12px textSecondary` (ex.: `Aplicado: R$ 180 mil`, `Média R$ 1.240/mês`).

2. **Card Evolução Patrimonial (8 cols) + Saúde e Risco (4 cols):**
   - `CntSectionCard`: `radius: 18px`, `bg: cnt.card`, borda `1px cnt.borderSubtle`, padding `16px` mobile / `24px` desktop.
   - Controles no topo direito: dois `CntSegmentedTabs` (`[Patrimônio | Retorno %]` e `[3M | 6M | 12M | Tudo]`) em trilho `cnt.elevated` (`radius: 10px`, `padding: 4px`), aba ativa em `cnt.card` (`radius: 7px`).
   - Gráfico (`fl_chart`, altura `220px` mobile / `270px` desktop):
     - Grade horizontal tracejada (`dashArray: [3, 4]`, cor `cnt.borderSubtle`), sem linhas verticais, sem moldura/eixo duro.
     - Curva principal suave: cor `#A78BFA`, espessura `2.5`, área com gradiente vertical `#8B5CF6` (`0.32` -> `0.02`).
     - Linha secundária "Capital aplicado": tracejada `[5, 5]`, cor `cnt.textSecondary`, espessura `1.6`.
     - Tooltip: `bg: cnt.elevated`, borda `1px cnt.borderStrong`, `radius: 12px`, texto `12px`.

3. **Alocação e Rebalanceamento ao Vivo:**
   - Esquerda (`260px` desktop): Donut fino (`strokeWidth: 16px`, `20px` em hover, `196x196px`) com rótulo central (classe/total, `%`, `R$`) + input `"Aporte planejado (R$)"` em caixa `cnt.elevated 70%` (`radius: 12px`).
   - Direita: Grid `2 cols` (`>=1440px`) / `1 col` de cards de classe (`radius: 12px`, `bg: cnt.elevated 25%`, borda `1px cnt.borderSubtle`), ponto colorido de `CLASS_COLORS`, peso atual, delta `(±X.X pp)`, sugestão `"Aportar R$ ..."` em verde e `Slider` com cor ativa `cnt.primary`.
