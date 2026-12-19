# Spec: Autenticação OAuth 2.0 PKCE, Login Gate com Allowlist e Scalar API Sandbox

## 1. Purpose

Bloquear 100% do acesso anônimo ou não autorizado ao **Comprei no Topo** (Web, Flutter e APIs backend), garantindo que apenas contas Google verificadas e listadas na **allowlist do servidor** consigam abrir a aplicação, acessar o Firestore ou consumir qualquer endpoint de mercado, logos e IA — mantendo total paridade entre o backend **Node.js (Preview)** e o backend **.NET 10 (Cloud Run)**, ambos com **Scalar API Sandbox (`/scalar`)**.

---

## 2. Requirements

### Requirement: Login Gate Obrigatório (Zero Acesso Visitante)
- A aplicação Web e o app Flutter **DEVEM** iniciar no estado `checking` enquanto verificam a sessão do Firebase Auth e chamam `GET /api/auth/me` com o Bearer Token atual.
- Se não houver usuário autenticado, o aplicativo **DEVE** renderizar a tela de **Login Gate** ("Entrar com Google") e **NÃO PODE** disparar chamadas para `/api/market/*`, `/api/ai/*` ou Firestore.
- Se o usuário autenticar com uma conta Google cujo e-mail **não esteja** na allowlist do servidor (`HTTP 403` com `code: EMAIL_NOT_ALLOWLISTED`), o aplicativo **DEVE** exibir a tela de **Acesso Restrito** com o e-mail atual e botão "Sair e trocar de conta", sem montar o workspace principal.

### Requirement: Verificação Dupla de Bearer JWT no Backend (Node.js e .NET 10)
- Todas as rotas `/api/*` — exceto `GET /api/health`, `GET /.well-known/oauth-authorization-server`, `GET /api/oauth/authorize`, `POST /api/oauth/authorize/issue` e `POST /api/oauth/token` — **DEVEM** exigir cabeçalho `Authorization: Bearer <token>`.
- O backend **DEVE** aceitar dois tipos de JWT criptograficamente válidos:
  1. **Firebase Auth OIDC ID Token (`RS256`)**: validado contra as chaves públicas oficiais do Google (`securetoken.google.com/<projectId>`), exigindo `email_verified == true`.
  2. **OAuth 2.0 PKCE Access Token (`HS256`)**: emitido pelo próprio backend em `POST /api/oauth/token` após validação `S256` em tempo constante.
- Em ambos os casos, o e-mail normalizado (`lowercase`) **DEVE** existir em `ALLOWED_EMAILS` no servidor. Caso contrário, responder `403 Forbidden`.

### Requirement: Fluxo OAuth 2.0 Authorization Code + PKCE (RFC 7636) + Scalar Sandbox
- O backend **DEVE** servir a documentação interativa **Scalar** em `/scalar` consumindo OpenAPI 3.1 (`/openapi.json` no Node.js ou `/openapi/v1.json` no `.NET 10`).
- O fluxo `GET /api/oauth/authorize` -> `POST /api/oauth/token` **DEVE** exigir `code_challenge_method=S256`, validar `redirect_uri` contra lista restrita (prevenindo open redirect), emitir código de uso único com TTL máximo de 2 minutos e validar `code_verifier` com comparação em tempo constante.

### Requirement: Proteção de Logos e Firestore Rules com Allowlist
- O endpoint `GET /api/market/logo/{ticker}` **DEVE** permanecer protegido por Bearer JWT. No Web, o componente `CntAssetLogo` carrega via `fetch` autenticado + cache de Blob URL; no Flutter, imagens remotas usam cabeçalho `Authorization: Bearer <idToken>`.
- As regras do Firestore (`firestore.rules`) **DEVEM** espelhar a mesma allowlist de e-mails verificados (`isAllowedEmail()`) em todas as operações sob `/users/{userId}` e suas subcoleções.

### Requirement: CORS Restrito e Rate Limiting
- O backend **NÃO PODE** retornar `Access-Control-Allow-Origin: *` em rotas autenticadas `/api/*`. Apenas mesma origem, `localhost`/`127.0.0.1` em desenvolvimento e origens explícitas de `CORS_ALLOWED_ORIGINS` são aceitas.
- Rotas `/api/*` e `/api/oauth/*` **DEVEM** aplicar limitação de taxa (*rate limiting*) no servidor.
