# Comprei no Topo — Auditoria UX Atual & Pacote para Google AI Studio

> [!IMPORTANT]
> **Contexto técnico consolidado (17/12/2026)**: toda a fundação técnica (`INT-001` movimentações, `INT-002` preferências/layouts, `INT-003` backup/prévia/rollback na PR #38, `INT-004` Focus/setores) e a base de Design System (`VCX-002` cabeçalho global + máscara, `VCX-003` componentes financeiros, `VCX-004` interações acessíveis) já existem no repositório. **6 das 7 telas** ainda usam a composição legada (`VCX-005B–G`), e o Dashboard está em ajuste na PR #34 (`VCX-005A`). Este é o ponto exato para elevar a UX no Google AI Studio antes de recompor as telas em Flutter.

---

## 1. Diagnóstico UX do estado atual (7 telas)

### O que já está resolvido na fundação (`VCX-002` a `VCX-004`)
- **Cabeçalho global unificado** (`cnt_header.dart`): logo oficial `BrandMark` local + título contextual + botão de máscara `cnt-mask` (alvo ≥ 48 dp) sincronizado com `PrivacyGuard` (fail-closed, padrão mascarado).
- **Componentes financeiros padronizados** (`cnt_financial.dart`, `cnt_kpi_card.dart`, `cnt_asset_row.dart`, `cnt_chart_container.dart`): suporte explícito a estados `Confirmado`, `Zero comprovado`, `Parcial`, `Recebido`, `Anunciado`, `Estimado` e `N/D`, além de metodologia sob demanda (`ExpansionTile`).
- **Interações acessíveis prontas** (`cnt_interactions.dart`): `CntSearch`, `CntFilters` (com contagem, resumo e aplicar/cancelar), `CntTabs` / `CntTabs.periods` e `CntActions` (reflow e alvos ≥ 48 dp), mas **ainda não adotados nas páginas**.

### Mapa de fricções atuais por tela

| Tela | Arquivo atual | Estado atual | Principais fricções de UX hoje | Oportunidade de melhoria (VDR + UX) |
|---|---|---|---|---|
| **1. Início (Dashboard)** | `resumo.dart`, `dashboard/history.dart` (+ PR #34) | Em recomposição (`VCX-005A`, 1 teste legado falhando) | Ações de edição de layout competem com KPIs; sidebar desktop exibia referência `desde Mar/20` ao lado de retorno pessoal `N/D` criando ruído conceitual; preset *Executivo* empurra alocação para baixo. | Tornar patrimônio protagonista com 3 KPIs limpos no topo, barra compacta de preset + *Personalizar* discreto, metodologia sob demanda em drawer/expandable, e separar visualmente **Retorno pessoal** de **Referência/Benchmarks**. |
| **2. Carteira** | `carteira.dart`, `portfolio/metrics.dart` | Legada (`VCX-005B` pendente) | Lista todas as classes antes dos ativos; linha mobile mostra ticker/logo sem nome completo e tenta comprimir 5 métricas ao mesmo tempo; seleção de colunas disputa espaço com filtros. | **Mobile**: lista limpa usando `CntAssetRow` (logo + ticker + nome + saldo + retorno) com detalhe em bottom sheet / painel lateral. **Desktop**: tabela densa escaneável com seletor de colunas progressivo e `CntFilters` colapsado com contagem. |
| **3. Análises (Inteligência)** | `intelligence.dart`, `rentab.dart` | Legada (`VCX-005C` pendente) | Entrada abre apenas 2 cards e esconde as 4 abas analíticas atrás de *Analisar histórico*; `RentabCard` não deixa claro de imediato o que é série de referência vs retorno pessoal; janelas e séries brigam por espaço. | Expor as **4 abas direto na entrada** (`Desempenho`, `Exposição`, `Estratégia`, `Histórico`) via `CntTabs`, padronizar todos os gráficos em `CntChartContainer` com selo explícito de **Referência vs Pessoal** e cobertura. |
| **4. Proventos** | `proventos.dart`, `income/heatmap.dart` | Legada (`VCX-005D` pendente) | Excesso de faixas de `ChoiceChip` (6 abas + anos + classes + base bruto/líquido) empurra o KPI principal de **Renda Recebida** para fora da primeira dobra em 390 dp / texto 200%. | Elevar o card protagonista de **Renda Recebida** (separado de *Anunciado* e *Estimado*), recolher refinamentos secundários em `CntFilters` com resumo ativo, e dar destaque editorial ao heatmap de 5 intensidades (`0` ≠ `N/D`, totais fora da escala). |
| **5. Lançamentos** | `lancamentos.dart` (+ PR #27) | Legada (`VCX-005E` pendente) | Busca + faixa horizontal de classes (38 dp, abaixo do mínimo 48 dp) + `SegmentedButton` fixos consomem metade da tela; FAB cobre a última linha no mobile; compras/vendas misturadas sem destaque claro para **Fluxos Externos** (`aporte`/`retirada`) e custos. | Adotar `CntSearch` + `CntFilters`, substituir o FAB invasivo por ação clara no topo/barra sem cobrir a lista, separar visualmente **Negociações** de **Fluxos externos / Custos** (consumindo `INT-001`), e integrar o fluxo de **Prévia → Confirmação** de importação (`INT-003`). |
| **6. Eventos** | `eventos.dart` (+ PR #26) | Legada (`VCX-005F` pendente) | 3 segmentos apertados em `Row` sem Focus (truncam a 200%); ações de atualização vêm antes das abas; falta hierarquia editorial entre *Agenda*, *Documentos CVM*, *Notícias* e *Focus*. | 4 abas adaptativas (`Agenda`, `Documentos`, `Notícias`, `Focus`) via `CntTabs`, alternância **Calendário / Lista** limpa, cards editoriais com selo de fonte/data/impacto e painel Focus com proveniência (`INT-004`, pesquisa diária ≠ boletim semanal). |
| **7. Configurações** | `config.dart`, `config_live.dart` (+ PR #25) | Legada (`VCX-005G` pendente) | Lista vertical única e longa misturando backup, cotações, tema, metas e Worker sem busca nem categorias; sem prévia visual de backup/restauração. | **Control Center** em 8 categorias por intenção (`Aparência`, `Análises`, `Privacidade`, `Fontes de dados`, `Dados e backup`, `Layouts`, `Acessibilidade`, `Sobre`) com `CntSearch`, painel lateral no desktop / lista agrupada no mobile, preferências efetivas (`INT-002`) e assistente visual de **Prévia + Políticas por coleção + Confirmação** (`INT-003`). |

---

## 2. Proposta transversal de melhorias de UX (6 alavancas de alto impacto)

Antes de desenhar telas novas, estes 6 padrões resolvem ~80% dos problemas de UX observados no app hoje:

1. **Regra da Primeira Dobra (Mobile 390 dp e Texto 200%)**
   - Em todas as telas financeiras, o **KPI protagonista ou a lista principal** deve aparecer acima da dobra.
   - Nunca empilhar mais de **2 linhas de controle** (ex.: `CntTabs` + linha compacta `CntSearch` / botão `Filtros (N)`). Todo filtro secundário vai para `CntFilters` (drawer/sheet transacional com *Aplicar / Limpar / Cancelar*).
2. **Hierarquia "Precision Fintech" sem poluição visual**
   - Máximo de **1 acento de cor dominante por card** (barra ou ícone de status); bordas sutis apenas como apoio decorativo, usando elevação/espaçamento (`16 dp` interno, `16 dp` entre cards) para separar grupos.
   - Numerais sempre tabulares (`tnum`), com contraste claro entre **valor principal** (26–30 dp bold), **métrica secundária** (14 dp medium) e **metadado de proveniência/cobertura** (12 dp muted).
3. **Transparência analítica sem verborragia (Disclosure progressivo)**
   - Em vez de despejar parágrafos explicativos nos cards (que inflam a altura no Dashboard e em Inteligência), mostrar um **selo curto de estado/origem** (`Confirmado`, `Parcial`, `N/D`, `Referência`) e colocar a explicação completa sob demanda (`Metodologia` / ícone de informação).
4. **Fluxos críticos guiados em 2 passos (Importação, Backup, Exclusão)**
   - Consumindo `INT-003`: toda importação/restauração segue um stepper visual claro: **1. Selecionar modo** (`Mesclar histórico` / `Substituir carteira` / `Restaurar backup`) → **2. Revisar prévia protegida** (tabela de coleções afetadas: `Substituir` / `Mesclar` / `Preservar` + contagem de duplicatas/conflitos) → **3. Confirmar**.
5. **Simetria real entre Mobile (390), Tablet (800) e Desktop (1440)**
   - **390 dp**: 1 coluna, `CntAssetRow` compacto, detalhe em bottom sheet, bottom bar (4 destinos + `Mais`).
   - **800 dp**: rail lateral, grid de 2 colunas para KPIs/cards, split suave quando couber.
   - **1440 dp**: sidebar colapsável (`240 dp`), grade de 12 colunas (`max-width` legível sem esticar texto), detalhe em **side drawer** (sem perder o contexto da lista/tabela!).
6. **Experiência de Privacidade elegante (`PrivacyGuard`)**
   - O botão global do olho no cabeçalho é sempre acessível em 1 toque.
   - Quando mascarado, manter uma tela protegida limpa, sóbria e útil (com acesso seguro a relatórios mascarados e exportações confirmadas), sem sensação de "tela quebrada".

---

## 3. Pacote pronto para o Google AI Studio

### Como usar no Google AI Studio
1. **Para crítica de UX e especificação detalhada (Gemini no AI Studio)**: cole o **Bloco A (System Instructions)** no campo *System Instructions* e envie um dos **Prompts por Tela (Bloco B)** por vez.
2. **Para gerar um protótipo interativo clicável (AI Studio Build / Apps)**: cole o **Bloco A + Bloco C** no modo *Build* do AI Studio para gerar um protótipo React/HTML interativo fiel à paleta e aos estados reais do app, testar fluxos no navegador e iterar visualmente até aprovar.
3. **Devolução para o código Flutter**: traga para cá o resultado/decisões aprovadas no AI Studio (texto, wireframe ou HTML exportado) — eu valido contra o OpenSpec/contratos `INT-001..004` e traduzo direto para `VCX-005A–G`.

---

### Bloco A — System Instructions (cole em *System Instructions* no AI Studio)

```text
Você é um Staff Product Designer especialista em apps de Wealth Management e Precision Fintech (referências: Nubank Ultravioleta, Kinvo/Gorila bem resolvidos, Monarch Money, Copilot Money, Linear).

Você está redesenhando a experiência (UX/UI) do aplicativo "Comprei no Topo" — uma carteira de investimentos 100% local (offline-first, sem login e sem nuvem) construída em um único codebase Flutter para Web (desktop/tablet) e Android (mobile).

### IDENTIDADE VISUAL E TOKENS OBRIGATÓRIOS (NÃO ALTERAR)
- Direção estética: Precision Fintech sóbrio, superfícies limpas, alta escaneabilidade numérica, zero cara de "planilha amadora" ou "cripto neon".
- Tipografia: IBM Plex Sans com numerais tabulares (tabular-nums).
  - Page Title: 26px / 34px (w700)
  - Financial Display: 30px / 40px (w700)
  - Body: 14px / 20px (w400/500)
  - Caption/Meta: 12px / 18px (w500/600)
- Geometria e espaçamento:
  - Card radius: 12px | Control/button/chip radius: 8px | Dialog radius: 16px
  - Card padding: 16px | Grid gap: 16px | Section gap: 12px | Icon-label gap: 8px
  - Alvo mínimo interativo: 48x48px em TODOS os controles (chips, abas, botões, ícones)
  - Iconografia: Lucide (stroke 1.75px)
- Paleta Dark (padrão wealth management):
  - Canvas: #151126 | Card: #231B38 | Elevated: #281F3E | Sidebar: #151126
  - Primary: #9D7BFF | OnPrimary: #151126 | Accent: #C4B5FD | Info: #38BDF8
  - Positive: #34D399 | Negative: #FB7185 | Warning: #FBBF24
  - Text Primary: #F5F3FF | Text Secondary: #BEB5D2 | Border Subtle: #43365B
- Paleta Light:
  - Canvas: #F5F3FF | Card: #FFFFFF | Elevated: #F9F8FF | Sidebar: #151126
  - Primary: #6335C9 | OnPrimary: #FFFFFF | Accent: #5933A6 | Info: #0369A1
  - Positive: #047857 | Negative: #BE123C | Warning: #92400E
  - Text Primary: #151126 | Text Secondary: #334155 | Border Subtle: #DFD8F3
- Heatmap de Proventos (5 intensidades + zero neutro + N/D tracejado):
  - Dark: #30263F, #413063, #6243A0, #8155D0, #B294FF
  - Light: #EEE7FC, #DED0FF, #BCA3F6, #9166DF, #6335C9

### REGRAS INVIOLÁVEIS DE PRODUTO E DOMÍNIO
1. Cabeçalho global único em TODAS as 7 telas: logo oficial do app + título contextual + botão de máscara de privacidade (olho). Nunca criar um segundo botão de máscara local.
2. Privacidade fail-closed: o app abre mascarado por padrão; com máscara ativa nenhum valor, ticker, contagem ou geometria de gráfico é renderizado.
3. Honestidade analítica:
   - NUNCA confundir "Retorno pessoal" (exige histórico/fluxos externos) com "Série de referência / Benchmarks".
   - NUNCA exibir 0,00 quando o dado é indisponível — distinguir visualmente "Zero comprovado" de "N/D" e "Parcial".
   - NUNCA misturar "Renda recebida" com "Anunciada" ou "Estimada".
   - NUNCA tratar compra/venda de ativo como aporte/retirada externa.
   - Em Focus (Banco Central): distinguir "Pesquisa diária" de "Boletim semanal" e exibir data/fonte/horizonte; nenhuma consulta envia dados da carteira.
4. Responsividade e acessibilidade obrigatórias:
   - 3 viewports: Mobile 390px (bottom bar: Início, Carteira, Análises, Proventos, Mais), Tablet 800px (navigation rail), Desktop 1440px (sidebar colapsável com 7 destinos).
   - Contraste WCAG 2.2 AA (4.5:1 texto, 3:1 gráficos/bordas funcionais).
   - Deve funcionar com texto ampliado a 200% sem truncamento ou overflow horizontal.
5. Dados: use EXCLUSIVAMENTE dados 100% fictícios/sintéticos em qualquer mockup ou protótipo. Não proponha login, nuvem, sync automático ou integrações pagas.

### COMPONENTES FLUTTER JÁ DISPONÍVEIS NO DESIGN SYSTEM
- CntAppShell + cntHeader (navegação adaptativa + topo global + máscara)
- CntSectionCard, CntKpiCard, CntMetricPill, CntFinancialScope, CntFinancialValue (com status + Metodologia sob demanda)
- CntAssetLogo (37+ logos offline + fallback), CntAssetRow (linha adaptativa)
- CntChartContainer (fl_chart), ProgressBar, Sparkline
- CntSearch, CntFilters (sheet/drawer com contador + aplicar/limpar/cancelar), CntTabs / CntTabs.periods, CntActions
- DashboardEditor (11 widgets, 3 presets: Executivo, Renda Passiva, Analítico + layouts custom)
```

---

### Bloco B — Prompts prontos por frente (para iterar no chat do AI Studio)

#### Prompt 1 — Revisão holística de UX e fluxo entre as 7 telas
```text
Analise a arquitetura de informação atual do "Comprei no Topo" (7 destinos: Início, Carteira, Análises, Proventos, Lançamentos, Eventos, Configurações) e proponha melhorias concretas de UX sem quebrar a navegação adaptativa (4+Mais no mobile, rail no tablet, sidebar no desktop).

Foque em:
1. Como eliminar a poluição de filtros/chips na primeira dobra (especialmente em Proventos, Carteira e Lançamentos em 390px e texto 200%).
2. Como deixar instantaneamente clara a diferença entre "Retorno pessoal", "Variação de preço" e "Série de referência (CDI/IPCA/IBOV/IFIX/IVVB11)" sem poluir os cards com textos longos.
3. Como desenhar o fluxo de detalhe (side drawer no desktop vs bottom sheet no mobile) de forma consistente em Carteira, Proventos, Lançamentos e Eventos.
4. Onde colocar ações primárias (ex.: Novo Lançamento, Personalizar Dashboard, Atualizar Cotações) sem usar FAB que cubra conteúdo e sem competir com os KPIs.

Entregue:
- Diagnóstico priorizado (Top 10 melhorias de maior impacto percebido pelo usuário)
- Padrão de anatomia de página (Header -> Hero/KPI -> Controls -> Content -> Detail) para 390px, 800px e 1440px
- Microcopy recomendado em português claro (curto, técnico, sem jargão desnecessário).
```

#### Prompt 2 — Redesenho focado nas telas mais densas (`Carteira`, `Proventos`, `Lançamentos`)
```text
Proponha o layout de alta clareza (wireframe estruturado + hierarquia visual + comportamento 390/800/1440px + estados vazio/N/D/parcial) para as 3 telas mais densas do app:

1. CARTEIRA (VDR-02):
   - Mobile: busca + botão "Filtros (N)" + lista com CntAssetRow (logo offline, ticker, nome, saldo, retorno) agrupável por classe; toque abre detalhe completo (preço médio, cotação, variação, peso, meta, DY/YoC, cobertura FX).
   - Desktop: tabela completa com colunas personalizáveis, barra de resumo de alocação/rebalanceamento e side drawer de detalhe sem sair da lista.
2. PROVENTOS (VDR-04):
   - 6 abas (Visão geral, Matrizes, Eficiência, Calendário, Projeções, Histórico) sem empurrar o KPI "Renda Recebida" para fora da dobra.
   - Separação visual cristalina entre Recebido, Anunciado e Estimado.
   - Heatmap ativo/classe x mês com legenda das 5 intensidades, zero comprovado vs N/D tracejado, alternância de escala (Global vs Por linha) e totais fora da escala de cor.
3. LANÇAMENTOS (VDR-05):
   - Separação clara entre Negociações (compra/venda) e Fluxos externos (aporte/retirada) + Renda/Custo.
   - Alternância Tabela / Timeline, cadastro adaptativo (sem FAB cobrindo itens) e entrada para importação com prévia/confirmação (INT-003).

Para cada tela, especifique exatamente o que fica visível na primeira dobra em 390px e o que vai para disclosure progressivo.
```

#### Prompt 3 — `Início`, `Análises`, `Eventos` e `Configurações (Control Center)`
```text
Proponha a UX detalhada (anatomia 390/800/1440px, interações e microcopy) para as outras 4 telas:

1. INÍCIO / DASHBOARD (VDR-01):
   - Preservar os 11 widgets e 3 presets (Executivo, Renda Passiva, Analítico) + layouts custom.
   - Resolver o conflito entre seletor de preset + botão "Personalizar" e os KPIs no topo; tornar o patrimônio protagonista e colocar metodologia sob demanda.
2. ANÁLISES / INTELIGÊNCIA (VDR-03):
   - 4 abas direto na entrada (Desempenho, Exposição, Estratégia, Histórico), eliminando a tela intermediária de 2 cards.
   - Gráfico unificado com benchmarks, comparação entre 2 capturas históricas e alertas de cobertura/insuficiência (sem fabricar TWR/XIRR quando não houver fluxos).
3. EVENTOS (VDR-06):
   - 4 abas (Agenda, Documentos, Notícias, Focus), visão Calendário vs Lista, cards editoriais com fonte/data/impacto, watchlist local e painel Focus distinguindo pesquisa diária vs boletim semanal.
4. CONFIGURAÇÕES — CONTROL CENTER (VDR-07):
   - 8 categorias por intenção (Aparência, Análises, Privacidade, Fontes de dados, Dados e backup, Layouts, Acessibilidade, Sobre) + busca global.
   - Fluxo guiado de Backup/Importação (INT-003): escolher modo (Mesclar histórico / Substituir carteira / Restaurar backup) -> visualizar prévia protegida com tabela de impacto por coleção (Substituir / Mesclar / Preservar) + contagem de duplicatas e conflitos -> confirmar explicitamente.
```

---

### Bloco C — Prompt único para o **Google AI Studio Build** (gerar protótipo interativo clicável)

```text
Usando rigorosamente o System Instruction acima (tokens CntTheme dark/light, IBM Plex Sans, tabular-nums, Lucide icons, radius 12/8, alvos >=48px), crie um protótipo web interativo completo e clicável do "Comprei no Topo" com dados 100% sintéticos (carteira fictícia com 8 ativos entre Ações BR, FIIs, Stocks EUA, Renda Fixa e Tesouro).

Requisitos do protótipo interativo:
1. Shell adaptativo funcional: sidebar colapsável no desktop, navigation rail no tablet e bottom bar (4 + Mais) no mobile, com o cabeçalho global único (logo + título + botão de máscara funcional).
2. Alternância real entre Dark Mode (#151126/#231B38/#9D7BFF) e Light Mode (#F5F3FF/#FFFFFF/#6335C9).
3. Botão de Máscara de Privacidade funcional: quando ligado, oculta TODOS os valores, gráficos e contagens e exibe a tela protegida limpa; quando desligado, revela as 7 telas.
4. Todas as 7 telas navegáveis e interativas:
   - Início (preset selector + 3 KPIs limpos + evolução patrimonial + alocação + Focus + modal de "Personalizar layout")
   - Carteira (CntSearch + CntFilters em drawer + lista/tabela adaptativa + side drawer/bottom sheet de detalhe de ativo)
   - Análises (4 abas diretas: Desempenho, Exposição, Estratégia, Histórico com selo Referência vs Retorno pessoal)
   - Proventos (6 abas + KPI Recebido protagonista + Heatmap 5 tons com zero vs N/D + detalhe da célula)
   - Lançamentos (separação Negociações vs Fluxos externos + botão Novo Lançamento sem FAB invasivo + modal de cadastro)
   - Eventos (4 abas: Agenda, Documentos, Notícias, Focus + alternância Calendário/Lista + detalhe editorial)
   - Configurações (8 categorias + busca + preferências efetivas de tema/densidade + fluxo completo de "Importar/Restaurar" em 3 passos com Prévia, tabela de políticas por coleção e Confirmação)
5. Inclua um seletor discreto no rodapé de debug (fora da UI do produto) para testar rapidamente: [Desktop 1440 | Tablet 800 | Mobile 390] e [Escala 100% | 200%].

Priorize limpeza visual, respiro, hierarquia de wealth management de alto nível e zero poluição na primeira dobra.
```

---

## 4. Checklist de retorno (do AI Studio para o Flutter `VCX-005A–G`)

Quando você terminar a rodada no AI Studio e trouxer a proposta/protótipo de volta, vamos validar antes de codar cada PR (`VCX-005A` a `G`):
- [ ] Todos os textos/valores passam por `CntFinancialScope` / `PrivacyGuard` antes da renderização.
- [ ] Nenhum controle exposto sem respaldo em `INT-001..004` (zero botão inerte).
- [ ] Contraste WCAG 2.2 AA preservado nos dois temas (claro e escuro).
- [ ] Alvos ≥ 48 dp e sem overflow em `390 / 800 / 1440 dp` e texto `200%`.
- [ ] Mapeamento direto de cada bloco para os componentes já existentes em `lib/design_system/`.
