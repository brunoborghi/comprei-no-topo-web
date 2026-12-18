---
name: responsive-design-tokens
description: Mapeamento 1:1 de openspec/contracts/design-tokens.json para ThemeData/ThemeExtension, tipografia tabular, modo privacidade e responsividade Android/iOS/Web.
---

# Regra 03 — Design Tokens e Responsividade Multiplataforma

## 1. Fonte Única de Tokens

Todos os valores de cor, superfície, borda, tipografia, raios e breakpoints DEVEM espelhar `openspec/contracts/design-tokens.json`:

- **Obsidian Dark (Default):**
  - `bgPrimary`: `#0E1117` | `bgSecondary`: `#161B22` | `bgTertiary`: `#1C2128`
  - `borderDefault`: `#30363D` | `borderSubtle`: `#21262D`
  - `textPrimary`: `#F0F6FC` | `textSecondary`: `#8B949E` | `textMuted`: `#6E7681`
  - `accentPrimary`: `#2F81F7` | `positive`: `#2EA043` | `negative`: `#F85149` | `warning`: `#D29922`
- **Editorial Light:**
  - `bgPrimary`: `#F8FAFC` | `bgSecondary`: `#FFFFFF` | `bgTertiary`: `#F1F5F9`
  - `borderDefault`: `#CBD5E1` | `borderSubtle`: `#E2E8F0`
  - `textPrimary`: `#0F172A` | `textSecondary`: `#475569` | `textMuted`: `#64748B`
  - `accentPrimary`: `#2563EB` | `positive`: `#16A34A` | `negative`: `#DC2626` | `warning`: `#CA8A04`
- **Heatmap (níveis 0 a 5):** expostos via `ThemeExtension<AppSemanticColors>` para suportar Dark e Light sem condicionais espalhadas em widgets.

Implemente `AppSemanticColors extends ThemeExtension<AppSemanticColors>` em `core/theme/app_semantic_colors.dart` e acesse via `Theme.of(context).extension<AppSemanticColors>()!`.

## 2. Tipografia Financeira & Alinhamento Tabular

- Fonte principal: `IBM Plex Sans`.
- Fonte numérica / tickers / badges de data: `IBM Plex Mono`.
- **Regra obrigatória:** Todo valor financeiro (`R$`, `US$`, `%`, cotas, preço médio, DY, P/L) DEVE usar:
  ```dart
  TextStyle(
    fontFamily: 'IBM Plex Mono',
    fontFeatures: const [FontFeature.tabularFigures()],
  )
  ```
- Nunca usar cor literal (`Colors.green`, `Colors.red`, `Color(0xFF...)`) diretamente em features — use sempre `AppSemanticColors` ou `Theme.of(context).colorScheme`.

## 3. Privacidade Global (`PrivacyMaskText`)

Crie um widget único `PrivacyMaskText` em `core/widgets/privacy_mask_text.dart`:
- Escuta `PrivacyCubit` via `context.select`.
- Quando oculto, substitui valores monetários/patrimoniais por `•••••` mantendo altura de linha estável (sem layout shift).
- Percentuais de alocação e cotações públicas de mercado continuam visíveis (conforme `openspec/specs/shell-and-design-system/spec.md`).

## 4. Breakpoints Responsivos (Android, iOS e Web desde a Onda 1)

| Faixa de Largura (`MediaQuery.sizeOf(context).width`) | Classe | Navegação (`AppShell`) | Grid KPIs | Modais / Detalhes |
| :--- | :--- | :--- | :--- | :--- |
| `< 768px` | `Mobile` | `NavigationBar` inferior (5 itens principais + menu "Mais") + `AppBar` | 1–2 colunas (scroll vertical natural) | `showModalBottomSheet` com `isScrollControlled: true` |
| `768px – 1199px` | `Tablet` | `NavigationRail` compacto (`72px`) | 2 colunas | `Dialog` centralizado (`maxWidth: 640`) |
| `>= 1200px` | `Desktop` | Sidebar fixa (`240px`) com logo, abas e status sync | 4 colunas | `Dialog` largo (`maxWidth: 880`) ou painel lateral |
| `> 1440px` | `Wide` | Sidebar fixa + conteúdo centralizado em `ConstrainedBox(maxWidth: 1440)` | 4 colunas | Mesmo do Desktop |

## 5. Ergonomia Multiplataforma

- **Web / Desktop:** Suporte completo a hover, cursor pointer, `Scrollbar` visível em tabelas horizontais e atalho `Esc` para fechar modais.
- **Mobile (Android / iOS):** `SafeArea` respeitando notch/home indicator, alvos de toque mínimos de `44x44px`, pull-to-refresh (`RefreshIndicator`) para atualização de cotações e zero overflow em telas de `360px` de largura.
- **Tabelas Financeiras:** Em `< 768px`, transforme linhas densas de ativos/extrato em cards empilhados legíveis em vez de forçar scroll horizontal minúsculo.
