---
name: responsive-design-tokens
description: Paridade visual 1:1 com o protótipo web Comprei no Topo (Obsidian Violet Dark & Editorial Light, zero Material 3 genérico, ícones Lucide, superfícies flat com borda 1px e responsividade Android/iOS/Web).
---

# Regra 03 — Paridade Visual 1:1, Design Tokens e Responsividade

> **ATENÇÃO CRÍTICA:** O app Flutter DEVE ser visualmente **praticamente idêntico** ao protótipo web do AI Studio. **NUNCA** deixe o app parecer um aplicativo Material Design 3 genérico (sem sombras pesadas, sem `surfaceTintColor`, sem pílulas gigantes de `NavigationBar`, sem `AppBar` padrão azul/roxo, sem `Icons.*` arredondados do Material).

---

## 1. Paleta Exata (1:1 com `openspec/contracts/design-tokens.json` e `src/index.css`)

### Obsidian Escuro (`dark` — Padrão)
- `canvas` / `bg`: `#120E20` (fundo profundo ameixa-obsidiana — NUNCA cinza puro ou azul GitHub)
- `surface`: `#161126` (Sidebar desktop, Header superior e Barra inferior mobile)
- `card`: `#1B152E` (Cards de KPI, `CntSectionCard`, inputs e botões secundários)
- `elevated`: `#241C3B` (Segmented control track, hover de itens, tooltips, sub-blocos)
- `primary`: `#9D7BFF` (CTA principal `+ Lançar`, indicador ativo, borda de foco)
- `primaryHover`: `#AE90FF`
- `primarySoft`: `rgba(157, 123, 255, 0.14)` (fundo do item ativo na sidebar e botões toggle ativos)
- `onPrimary`: `#120E20` (ou `#FFFFFF` em botões primários pequenos semibold, conforme o web)
- `accent`: `#C4B5FD` (ícones ativos na sidebar/bottom bar, links de ação, DY)
- `info`: `#38BDF8` | `infoSoft`: `rgba(56, 189, 248, 0.13)`
- `positive`: `#34D399` | `positiveSoft`: `rgba(52, 211, 153, 0.12)`
- `negative`: `#FB7185` | `negativeSoft`: `rgba(251, 113, 133, 0.12)`
- `warning`: `#FBBF24` | `warningSoft`: `rgba(251, 191, 36, 0.12)`
- `textPrimary`: `#F7F5FF`
- `textSecondary`: `#A99FC4`
- `borderSubtle`: `rgba(255, 255, 255, 0.07)` (borda 1px de TODOS os cards, header, sidebar e divisores)
- `borderStrong`: `rgba(255, 255, 255, 0.18)` (hover de botões/cards, borda de drawers/modais)

### Editorial Claro (`light`)
- `canvas` / `bg`: `#F6F5FA`
- `surface` / `card`: `#FFFFFF`
- `elevated`: `#F2EFFA`
- `primary`: `#6335C9` | `primarySoft`: `rgba(99, 53, 201, 0.09)` | `accent`: `#5933A6`
- `positive`: `#047857` | `negative`: `#BE123C` | `warning`: `#B45309` | `info`: `#0369A1`
- `textPrimary`: `#141024` | `textSecondary`: `#5B5570`
- `borderSubtle`: `rgba(20, 16, 36, 0.08)` | `borderStrong`: `rgba(20, 16, 36, 0.18)`

### Cores de Classes de Ativos & Gráficos (Obrigatórias para Paridade)
- `Ações BR`: `#9D7BFF` | `FIIs`: `#38BDF8` | `Stocks EUA`: `#34D399`
- `Tesouro`: `#FBBF24` | `Renda Fixa`: `#818CF8` | `Previdência / Outros`: `#F472B6`
- Linha de Patrimônio no gráfico principal: `#A78BFA` com gradiente vertical `#8B5CF6` (32% -> 2%)
- BrandMark gradiente: `#8B5CF6` -> `#5B21B6` (rounded `9px`, montanha branca com ponto `#E9D5FF` no pico)

> **Código pronto de referência:** Copie/adapte `openspec/antigravity/reference/cnt_design_system.dart` diretamente para `lib/core/theme/` e `lib/core/widgets/`.

---

## 2. Neutralização Obrigatória do Material 3 Genérico

Ao configurar `ThemeData` em Flutter, **SEMPRE** aplique estas regras para eliminar o "visual padrão Flutter":

1. **Zero Elevation & Zero Surface Tint:**
   - `CardThemeData(elevation: 0, surfaceTintColor: Colors.transparent, color: cnt.card, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: BorderSide(color: cnt.borderSubtle, width: 1)))`
   - `AppBarTheme(elevation: 0, scrolledUnderElevation: 0, surfaceTintColor: Colors.transparent, backgroundColor: cnt.surface)`
   - `DialogThemeData(elevation: 0, surfaceTintColor: Colors.transparent, backgroundColor: cnt.card)`
   - `BottomSheetThemeData(elevation: 0, surfaceTintColor: Colors.transparent, backgroundColor: cnt.card)`
2. **NÃO usar `NavigationBar` ou `NavigationRail` padrão do Material 3:**
   - Construa o `CntDesktopSidebar` (`252px` expandida / `76px` recolhida, `bg: cnt.surface`, borda direita `1px cnt.borderSubtle`) e o `CntMobileBottomBar` (`64px` + `SafeArea`, `bg: cnt.surface`, borda topo `1px cnt.borderSubtle`, 5 colunas iguais `Início`, `Ativos`, `Mercado`, `Explorar`, `Mais`, sem pílula Material em volta do ícone!).
3. **Ícones Lucide Obrigatórios (`lucide_icons_flutter`):**
   - Use `LucideIcons.*` (`layoutDashboard`, `layers`, `coins`, `shieldCheck`, `candlestickChart`, `newspaper`, `compass`, `flame`, `receiptText`, `search`, `refreshCw`, `eye`, `eyeOff`, `plus`, `settings`, `cloud`, `menu`) em vez de `Icons.*` do Material para manter o traço fino `1.75px` idêntico ao web.
4. **Tipografia & Alinhamento Tabular:**
   - Base global: `GoogleFonts.ibmPlexSansTextTheme(...)` com `letterSpacing: -0.015` nos títulos.
   - Todo valor monetário, percentual, ticker, cota ou contador DEVE aplicar `fontFeatures: const [FontFeature.tabularFigures()]` (e `IBM Plex Mono` quando aplicável).
5. **Proibido cores literais (`Colors.purple`, `Colors.green`, `Colors.grey`)** em widgets de features — consuma sempre `context.cnt` (`Theme.of(context).extension<CntColors>()!`).

---

## 3. Geometria Exata do Shell (Consulte `openspec/antigravity/VISUAL_BLUEPRINT.md`)

| Breakpoint (`MediaQuery.sizeOf(context).width`) | Navegação | Header | Conteúdo Principal |
| :--- | :--- | :--- | :--- |
| `< 768px` (Mobile) | `CntMobileBottomBar` `64px` (5 abas: `Início`, `Ativos`, `Mercado`, `Explorar`, `Mais` -> BottomSheet `radius 24px`) | `56px` `cnt.surface`, `CntBrandMark(24)` + título `15px` + `[Buscar] [Olho] [+]` (`40x40`, `radius 10px`) | Padding `12px H`, `14px V`, cards empilhados |
| `768px – 1199px` (Tablet) | `CntDesktopSidebar` recolhida (`76px`) com ícones + tooltips | `64px` `cnt.surface`, título `16px` + subtítulo `12px` + ações completas | Padding `24px H`, grid 2 colunas |
| `>= 1200px` (Desktop / Wide Web) | `CntDesktopSidebar` expandida (`252px`, recolhível para `76px`) com 3 grupos (`Carteira`, `Mercado e Notícias`, `Planejamento`) e rodapé Perfil + Status Nuvem | `64px` `cnt.surface`, título + `· Grupo` + subtítulo + `[Buscar ativo ou seção... ⌘K] [Cotações] [Olho] [+ Lançar]` | Full-width fluido (sem caixa estreita centrada em `>1440px`), padding `24px` (`32px` xl / `40px` 2xl), grid 4 KPIs + 8/4 colunas |

---

## 4. Privacidade Inline (`CntMaskedValue`)

- Escuta `PrivacyCubit` via `context.select`.
- Mascara exclusivamente valores patrimoniais, quantidades, aportes, proventos e DARF com `R$ •••••` (sem layout shift).
- Mantém 100% visíveis cotações de mercado, P/L, P/VP, DY, gráficos de retorno `%` e indicadores Focus.
