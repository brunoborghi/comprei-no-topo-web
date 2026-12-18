# Playbook de Migração e Retroalimentação — Comprei no Topo (Web -> Flutter + Antigravity)

Este guia descreve a estratégia completa para:
1. **Migrar o Comprei no Topo para Flutter** (Android, iOS e Web responsivo desde a Onda 1) usando **Google Antigravity**, **Clean Architecture (Feature-First)** e **BLoC/Cubit**.
2. **Reaproveitar o mesmo Firebase Firestore + Backend Express no Cloud Run** (zero duplicação de infraestrutura ou chaves de IA).
3. **Manter este protótipo web vivo no Google AI Studio** retroalimentando continuamente o repositório Flutter via **OpenSpec** em repositórios Git separados.

---

## 1. Topologia de Repositórios e Fluxo Contínuo

```text
┌───────────────────────────────────────────────────────────┐
│ REPO A: comprei-no-topo-web (AI Studio + Cloud Run)       │
│  ├── src/           (Protótipo web vivo para validação)   │
│  ├── server.ts      (Backend Express: Market + Focus + IA)│
│  ├── firestore.rules (Regras oficiais do Firestore)       │
│  └── openspec/      (FONTE DE VERDADE UPSTREAM)           │
│      ├── project.md                                       │
│      ├── specs/         (9 domínios vivos)                │
│      ├── contracts/     (OpenAPI, Firestore, Tokens)      │
│      ├── changes/       (Deltas de novas features)        │
│      ├── antigravity/   (AGENTS.md, rules, workflows)     │
│      └── scripts/       (sync-openspec-to-flutter.sh)     │
└───────────────────────────┬───────────────────────────────┘
                            │ Git sync (./scripts/sync-openspec-to-flutter.sh)
                            ▼
┌───────────────────────────────────────────────────────────┐
│ REPO B: comprei-no-topo-flutter (Google Antigravity)      │
│  ├── AGENTS.md           (copiado de openspec/antigravity)│
│  ├── .agents/rules/      (5 regras Clean Arch + BLoC)     │
│  ├── .agents/workflows/  (/sync-openspec, /implement-wave)│
│  ├── openspec/           (espelho sincronizado do Repo A) │
│  └── lib/                (Flutter Android + iOS + Web)    │
└──────────────┬──────────────────────────┬─────────────────┘
               │                          │
               ▼                          ▼
   Firebase Auth + Firestore       Express API (Cloud Run)
   databaseId nomeado compartilhado  /api/market/* + /api/ai/*
```

---

## 2. Pré-Requisitos (Uma Única Vez)

### Passo A — Publicar o Repo A (GitHub + Cloud Run)
1. No Google AI Studio, conecte este projeto ao GitHub (`comprei-no-topo-web` — Repo A) e faça o push inicial contendo toda a pasta `openspec/`.
2. Publique o aplicativo no Cloud Run (ou ambiente Node 20+) para obter a URL HTTPS fixa da API (ex.: `https://comprei-no-topo-xxxx.run.app`).
3. Configure as variáveis de ambiente no Cloud Run:
   - `GEMINI_API_KEY=<sua-chave-servidor>`
   - `CORS_ALLOWED_ORIGINS=https://seu-dominio-flutter-web.web.app,https://seu-dominio.com`
     *(Observação: `localhost` e `127.0.0.1` em qualquer porta já são liberados automaticamente pelo middleware CORS em `server.ts` para desenvolvimento Flutter Web).*
4. Valide o endpoint de saúde:
   ```bash
   curl https://<sua-url-cloud-run>/api/health
   ```
   Esperado: `{ "status": "ok", "service": "comprei-no-topo-api", "aiConfigured": true, ... }`.

### Passo B — Inicializar o Repo B (Flutter + FlutterFire + Antigravity)
1. Crie o projeto Flutter com suporte às 3 plataformas:
   ```bash
   flutter create --org com.compreinotopo --platforms=android,ios,web comprei_no_topo_flutter
   cd comprei_no_topo_flutter
   git init
   ```
2. Conecte ao mesmo projeto Firebase (`manifest-camera-vlhpf`) via FlutterFire CLI:
   ```bash
   dart pub global activate flutterfire_cli
   flutterfire configure --project=manifest-camera-vlhpf --platforms=android,ios,web
   ```
   > **Atenção:** No Firebase Console -> Authentication -> Settings -> Authorized domains, garanta que o domínio do Flutter Web (e `localhost`) esteja autorizado para Google Sign-In.
3. Traga o OpenSpec e a configuração do Antigravity diretamente do Repo A:
   ```bash
   # Exemplo usando URL do Repo A no GitHub (ou caminho local)
   bash <(curl -fsSL https://raw.githubusercontent.com/<SEU_ORG>/comprei-no-topo-web/main/openspec/scripts/sync-openspec-to-flutter.sh) \
     https://github.com/<SEU_ORG>/comprei-no-topo-web.git
   ```
   Ou, se o Repo A estiver clonado ao lado em `../comprei-no-topo-web`:
   ```bash
   ../comprei-no-topo-web/openspec/scripts/sync-openspec-to-flutter.sh ../comprei-no-topo-web
   ```
4. O script sincroniza automaticamente:
   - `openspec/` (specs, contratos, changes, scripts)
   - `AGENTS.md` na raiz do Repo B
   - `.agents/rules/*.md`
   - `.agents/workflows/*.md`
5. Instale as dependências base no `pubspec.yaml`:
   ```bash
   flutter pub add flutter_bloc bloc_concurrency equatable go_router get_it injectable dio \
     firebase_core firebase_auth google_sign_in cloud_firestore shared_preferences \
     fl_chart google_fonts intl file_picker excel csv share_plus
   flutter pub add --dev build_runner injectable_generator bloc_test mocktail
   ```
6. Abra o Repo B no **Google Antigravity** — ele carregará automaticamente `AGENTS.md`, `.agents/rules/` e os comandos `/sync-openspec`, `/implement-wave`, `/apply-openspec-change` e `/verify-architecture`.

---

## 3. Plano de Migração em 4 Ondas (Android, iOS e Web desde a Onda 1)

Execute cada onda no Antigravity com o slash command `/implement-wave <N>` e só avance após `/verify-architecture` passar 100%.

### Onda 0 — Fundação Multiplataforma & Conexão Real (~2–3 dias)
- **Escopo:**
  - `core/theme`: `AppTheme` + `AppSemanticColors` gerados 1:1 de `openspec/contracts/design-tokens.json` (Obsidian Dark + Editorial Light + IBM Plex Sans/Mono + `tabularFigures`).
  - `core/widgets`: `PrivacyMaskText`, `AppShell` responsivo (`NavigationBar` `<768px`, `NavigationRail` `768–1199px`, Sidebar `240px` `>=1200px`).
  - `core/di` + `core/network`: `GetIt`, `Dio` com `--dart-define=API_BASE_URL`, `FirebaseFirestore.instanceFor(databaseId: 'ai-studio-compreinotopo-d38a7977-39d6-49f9-a2bb-429b57ab36c8')`.
  - `features/auth`: Google Sign-In (Web + Android + iOS) + modo visitante local.
- **Critério de Saída:** Login funciona nas 3 plataformas, lê o documento `/users/{uid}` real do Firestore compartilhado e exibe resposta de `GET /api/health`.

### Onda 1 — Core da Carteira (MVP Utilizável no Dia a Dia) (~1 semana)
- **Specs:** `auth-and-sync`, `portfolio-overview`, `assets-and-custom-curves`, `dividends-and-ledger`.
- **Escopo:**
  - `PortfolioBloc` escutando streams em tempo real de `assets`, `transactions` e `customProducts`.
  - Motor puro `CustomCurveEngine` (CDI, %CDI, IPCA+, Selic, Prefixado em dias úteis 252) com testes unitários.
  - Integração live com `/api/market/quotes` e `/api/market/search` (debounce 350ms).
  - Telas responsivas: Visão Geral (KPIs, alocação `fl_chart`, heatmap 6 níveis, top altas/baixas), Carteira (CRUD completo + filtros + detalhes), Proventos & Extrato (agenda mensal, barras de dividendos, ledger de compras/vendas/aportes).
- **Critério de Saída:** Um lançamento feito no protótipo web aparece em tempo real no app Flutter (e vice-versa) com valores idênticos ao centavo.

### Onda 2 — Inteligência de Mercado, Risco, FIRE e Imposto de Renda (~1 semana)
- **Specs:** `risk-and-cerrado`, `live-market-and-news-focus`, `explore-fire-and-tax`.
- **Escopo:**
  - `CerradoScoringService` (0–15 pontos), métricas de risco/correlação e sugestão de rebalanceamento por peso-alvo.
  - Gráficos históricos (`/api/market/candles`), Notícias + Boletim Focus (`/api/market/news`) e Alertas de Preço (`priceAlerts`).
  - Explorar Mercado, Simulador FIRE interativo e Calculadora de IR Brasil (isenção R$ 20k ações, DARF 15%/20%, compensação de prejuízos).
- **Critério de Saída:** 100% das fórmulas de IR, Cerrado e FIRE validadas por testes unitários com paridade contra o protótipo web.

### Onda 3 — IA Analista & Importação/Exportação Inteligente (~4–5 dias)
- **Specs:** `ai-and-smart-import-export`.
- **Escopo:**
  - `AiAnalystBloc` consumindo `/api/ai/status`, `/api/ai/analyze-asset` e `/api/ai/market-briefing` com timeout de 25s, `CancelToken` e aviso amigável de modelo fallback.
  - `SmartImportBloc`: leitura local de `.json`, `.csv` e `.xlsx` (`file_picker`, `excel`, `csv`) -> envio estruturado para `POST /api/ai/analyze-import` (com fallback heurístico offline) -> motor `ImportDeduplicationService` (`Novo`, `Duplicado`, `Conflito`) -> tabela/cards de prévia editável -> gravação em lotes Firestore (`WriteBatch` <= 400 ops).
  - Exportação: Excel `.xlsx` multi-abas (`Posicoes`, `Extrato`, `Proventos`, `Prev`), `.csv` para IR/planilhas e `.json` completo para backup/restauração (`share_plus` no mobile, download direto na Web).
- **Critério de Saída:** Importar um arquivo exportado do protótipo web no Flutter marca todos os itens já existentes como `Duplicado` e evita duplicidade no Firestore.

---

## 4. Ciclo de Retroalimentação Contínua (Protótipo Web -> Flutter)

Sempre que você quiser experimentar uma ideia nova rapidamente no AI Studio antes de levar para produção no Flutter:

1. **No Repo A (AI Studio Web):**
   - Valide a feature visualmente e funcionalmente com o usuário.
   - Crie uma proposta delta em `openspec/changes/<nome-da-feature>/` usando `openspec/changes/_template/` (`proposal.md`, `tasks.md`, `specs/<capability>/spec.md`).
   - Se alterou campos Firestore, rotas `/api/*` ou tokens visuais, atualize `openspec/contracts/*`.
   - Faça commit e push no Repo A (e redeploy no Cloud Run se `server.ts` mudou).
2. **No Repo B (Google Antigravity):**
   - Execute `/sync-openspec` no Antigravity (ou rode `./openspec/scripts/sync-openspec-to-flutter.sh`).
   - Revise o diff apresentado pelo agente.
   - Execute `/apply-openspec-change <nome-da-feature>`.
   - Execute `/verify-architecture` e faça o release Android/iOS/Web.
3. **Arquivamento no Repo A:**
   - Após a feature estar estabilizada nos dois repos, incorpore o delta em `openspec/specs/<capability>/spec.md` e mova `openspec/changes/<nome-da-feature>/` para `openspec/changes/archive/YYYY-MM-DD-<nome-da-feature>/`.

---

## 5. Comando Rápido de Execução Local (Flutter Web/Mobile -> Express Local)

```bash
# Flutter Web apontando para backend Express local (CORS já liberado para localhost)
flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:3000

# Flutter apontando para Cloud Run em produção
flutter run -d chrome --dart-define=API_BASE_URL=https://<sua-url-cloud-run>
```
