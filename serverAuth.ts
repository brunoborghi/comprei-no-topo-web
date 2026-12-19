import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Express, NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { load as parseYaml } from 'js-yaml';
import { Scalar } from '@scalar/express-api-reference';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AuthenticatedInvestor {
  uid: string;
  email: string;
  name: string;
  picture?: string | null;
  authProvider: 'firebase_oidc' | 'oauth2_pkce';
  scopes: string[];
}

export interface AuthedRequest extends Request {
  investor?: AuthenticatedInvestor;
}

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  authDomain: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  firestoreDatabaseId?: string;
}

interface PendingAuthCode {
  code: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  scope: string;
  uid: string;
  email: string;
  name: string;
  expiresAt: number;
}

const DEFAULT_ALLOWLIST_EMAILS = ['bruno.borghi@gmail.com'];
const ALLOWED_OAUTH_CLIENTS = new Set([
  'scalar-sandbox',
  'comprei-no-topo-web',
  'comprei-no-topo-flutter',
]);
const ALLOWED_SCOPES = new Set([
  'openid',
  'profile',
  'email',
  'market:read',
  'portfolio:read',
  'portfolio:write',
  'ai:analyze',
]);

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

const pendingAuthCodes = new Map<string, PendingAuthCode>();
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const fallback: FirebaseAppletConfig = {
    projectId: (process.env.FIREBASE_PROJECT_ID || 'manifest-camera-vlhpf').trim(),
    apiKey: '',
    authDomain: '',
    appId: '',
  };
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    return {
      projectId: (process.env.FIREBASE_PROJECT_ID || parsed.projectId || fallback.projectId).trim(),
      apiKey: parsed.apiKey || '',
      authDomain: parsed.authDomain || '',
      appId: parsed.appId || '',
      storageBucket: parsed.storageBucket || '',
      messagingSenderId: parsed.messagingSenderId || '',
      firestoreDatabaseId: parsed.firestoreDatabaseId || '',
    };
  } catch {
    return fallback;
  }
}

const firebaseWebConfig = loadFirebaseAppletConfig();

function getOAuthSigningKey(): Uint8Array {
  const configured = (process.env.OAUTH_JWT_SECRET || '').trim();
  const secret = configured.length >= 24 ? configured : EPHEMERAL_SIGNING_SECRET;
  return new TextEncoder().encode(secret);
}

export function getAllowedEmails(): Set<string> {
  const raw = (process.env.ALLOWED_EMAILS || '').trim();
  if (!raw) {
    return new Set(DEFAULT_ALLOWLIST_EMAILS);
  }
  const parsed = raw
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@') && e.length <= 160);
  return new Set(parsed.length > 0 ? parsed : DEFAULT_ALLOWLIST_EMAILS);
}

export function getConfiguredOrigins(): string[] {
  const origins = new Set<string>();
  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      origins.add(new URL(appUrl).origin);
    } catch {
      // ignore malformed APP_URL
    }
  }
  const raw = (process.env.CORS_ALLOWED_ORIGINS || '').trim();
  for (const item of raw.split(',')) {
    const clean = item.trim();
    if (!clean || clean === '*') continue;
    try {
      origins.add(new URL(clean).origin);
    } catch {
      // ignore invalid origin
    }
  }
  return Array.from(origins);
}

function getRequestBaseUrl(req: Request): string {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    typeof forwardedProto === 'string' && forwardedProto.trim()
      ? forwardedProto.split(',')[0].trim()
      : req.protocol || 'http';
  const host = req.get('host');
  if (host) {
    return `${proto}://${host}`;
  }
  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    return appUrl.replace(/\/+$/, '');
  }
  return 'http://127.0.0.1:3000';
}

function isAllowedOrigin(origin: string | undefined, req: Request): boolean {
  if (!origin) return false;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return true;
  }
  try {
    const reqOrigin = new URL(getRequestBaseUrl(req)).origin;
    if (origin === reqOrigin) return true;
  } catch {
    // ignore
  }
  const configured = getConfiguredOrigins();
  return configured.includes(origin);
}

function isAllowedRedirectUri(redirectUri: string, req: Request): boolean {
  if (!redirectUri || redirectUri.length > 512) return false;
  if (redirectUri.startsWith('compreinotopo://auth/callback')) {
    return true;
  }
  try {
    const parsed = new URL(redirectUri);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/i.test(parsed.hostname)) {
      return false;
    }
    return isAllowedOrigin(parsed.origin, req);
  } catch {
    return false;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeScopes(rawScope: string): string[] {
  const requested = rawScope
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => ALLOWED_SCOPES.has(s));
  return requested.length > 0 ? Array.from(new Set(requested)) : ['market:read', 'portfolio:read', 'ai:analyze'];
}

function cleanupExpiredCodes(): void {
  const now = Date.now();
  for (const [k, v] of pendingAuthCodes.entries()) {
    if (v.expiresAt <= now) {
      pendingAuthCodes.delete(k);
    }
  }
  if (pendingAuthCodes.size > 500) {
    const oldestKey = pendingAuthCodes.keys().next().value;
    if (oldestKey) pendingAuthCodes.delete(oldestKey);
  }
}

function verifyPkceS256(codeVerifier: string, expectedChallenge: string): boolean {
  if (!codeVerifier || codeVerifier.length < 43 || codeVerifier.length > 128) return false;
  if (!/^[A-Za-z0-9._~-]+$/.test(codeVerifier)) return false;
  const computed = crypto
    .createHash('sha256')
    .update(codeVerifier, 'ascii')
    .digest('base64url');
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(expectedChallenge, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function verifyFirebaseIdToken(
  token: string,
): Promise<{ uid: string; email: string; emailVerified: boolean; name: string; picture: string | null }> {
  const projectId = firebaseWebConfig.projectId;
  const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ['RS256'],
  });

  const uid = typeof payload.sub === 'string' && payload.sub.trim() ? payload.sub.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;
  const name =
    typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim()
      : email.split('@')[0] || 'Investidor';
  const picture = typeof payload.picture === 'string' ? payload.picture : null;

  if (!uid || !email) {
    throw new Error('Token Firebase sem identificação de usuário ou e-mail.');
  }

  return { uid, email, emailVerified, name, picture };
}

export async function verifyOAuthAccessToken(
  token: string,
): Promise<AuthenticatedInvestor> {
  const { payload } = await jwtVerify(token, getOAuthSigningKey(), {
    issuer: 'comprei-no-topo-oauth',
    audience: 'comprei-no-topo-api',
    algorithms: ['HS256'],
  });

  if (payload.token_use !== 'access') {
    throw new Error('Tipo de token inválido.');
  }
  const uid = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const name = typeof payload.name === 'string' ? payload.name.trim() : email.split('@')[0] || 'Investidor';
  const scopeStr = typeof payload.scope === 'string' ? payload.scope : 'market:read portfolio:read ai:analyze';

  if (!uid || !email) {
    throw new Error('Access token OAuth sem claims obrigatórias.');
  }

  return {
    uid,
    email,
    name,
    picture: null,
    authProvider: 'oauth2_pkce',
    scopes: sanitizeScopes(scopeStr),
  };
}

export async function authenticateBearerToken(
  token: string,
): Promise<{ status: 200; investor: AuthenticatedInvestor } | { status: 401 | 403; code: string; message: string; email?: string }> {
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 8192) {
    return {
      status: 401,
      code: 'MISSING_OR_INVALID_TOKEN',
      message: 'Autenticação obrigatória. Envie Authorization: Bearer <token>.',
    };
  }

  let investor: AuthenticatedInvestor | null = null;

  // 1. Try OAuth 2.0 PKCE Access Token first (fast local HS256 check)
  try {
    investor = await verifyOAuthAccessToken(trimmed);
  } catch {
    // 2. Fall back to Firebase OIDC ID Token (RS256 verified against Google JWKS)
    try {
      const fb = await verifyFirebaseIdToken(trimmed);
      if (!fb.emailVerified) {
        return {
          status: 403,
          code: 'EMAIL_NOT_VERIFIED',
          message: 'Seu e-mail precisa estar verificado na conta Google para acessar a API.',
          email: fb.email,
        };
      }
      investor = {
        uid: fb.uid,
        email: fb.email,
        name: fb.name,
        picture: fb.picture,
        authProvider: 'firebase_oidc',
        scopes: ['openid', 'profile', 'email', 'market:read', 'portfolio:read', 'portfolio:write', 'ai:analyze'],
      };
    } catch {
      return {
        status: 401,
        code: 'INVALID_OR_EXPIRED_TOKEN',
        message: 'Token de acesso inválido ou expirado. Faça login novamente ou reautorize no Scalar.',
      };
    }
  }

  // 3. Enforce strict server-side email allowlist
  const allowedEmails = getAllowedEmails();
  if (!allowedEmails.has(investor.email.toLowerCase())) {
    return {
      status: 403,
      code: 'EMAIL_NOT_ALLOWLISTED',
      message: 'Acesso restrito. Esta conta não está autorizada a acessar o Comprei no Topo.',
      email: investor.email,
    };
  }

  return { status: 200, investor };
}

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateLimitBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    if (rateLimitBuckets.size > 4000) {
      for (const [k, v] of rateLimitBuckets.entries()) {
        if (v.resetAt <= now) rateLimitBuckets.delete(k);
      }
    }
    return true;
  }
  bucket.count += 1;
  return bucket.count <= maxRequests;
}

export function createCorsMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && isAllowedOrigin(origin, req)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '86400');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}

export function createInvestorAuthMiddleware() {
  const PUBLIC_API_PATHS = new Set([
    '/health',
    '/oauth/authorize',
    '/oauth/authorize/issue',
    '/oauth/token',
  ]);

  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (req.method === 'OPTIONS' || PUBLIC_API_PATHS.has(req.path)) {
      next();
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(`api:${clientIp}`, 240, 60_000)) {
      res.status(429).json({
        error: 'Limite de requisições por minuto atingido. Aguarde alguns segundos.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      res.setHeader('WWW-Authenticate', 'Bearer realm="comprei-no-topo-api"');
      res.status(401).json({
        error: 'Autenticação obrigatória. Faça login para consumir as APIs.',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    const token = authHeader.slice(7).trim();
    const result = await authenticateBearerToken(token);
    if (result.status !== 200) {
      if (result.status === 401) {
        res.setHeader('WWW-Authenticate', 'Bearer realm="comprei-no-topo-api", error="invalid_token"');
      }
      res.status(result.status).json({
        error: result.message,
        code: result.code,
        ...(result.email ? { email: result.email } : {}),
      });
      return;
    }

    req.investor = result.investor;
    next();
  };
}

function loadOpenApiSpec(req: Request): Record<string, unknown> {
  const specPath = path.resolve(__dirname, 'openspec', 'contracts', 'openapi.yaml');
  const rawYaml = fs.readFileSync(specPath, 'utf-8');
  const doc = (parseYaml(rawYaml) as Record<string, unknown>) || {};
  const baseUrl = getRequestBaseUrl(req);

  const existingServers = Array.isArray(doc.servers) ? doc.servers : [];
  const filteredServers = existingServers.filter(
    (s) => typeof s === 'object' && s !== null && (s as { url?: string }).url !== baseUrl,
  );
  doc.servers = [
    { url: baseUrl, description: 'Servidor ativo (Preview / Cloud Run)' },
    ...filteredServers,
  ];

  // Dynamically align OAuth 2.0 PKCE URLs with the active origin so Scalar works out of the box
  const components = doc.components as Record<string, unknown> | undefined;
  const securitySchemes = components?.securitySchemes as Record<string, unknown> | undefined;
  const oauth2 = securitySchemes?.oauth2Pkce as {
    flows?: { authorizationCode?: { authorizationUrl?: string; tokenUrl?: string } };
  } | undefined;
  if (oauth2?.flows?.authorizationCode) {
    oauth2.flows.authorizationCode.authorizationUrl = `${baseUrl}/api/oauth/authorize`;
    oauth2.flows.authorizationCode.tokenUrl = `${baseUrl}/api/oauth/token`;
  }

  return doc;
}

function renderOAuthAuthorizePage(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  scope: string;
}): string {
  const safeClient = escapeHtml(params.clientId);
  const safeScope = escapeHtml(params.scope);
  const safeRedirectHost = escapeHtml(
    (() => {
      try {
        return new URL(params.redirectUri).origin;
      } catch {
        return params.redirectUri;
      }
    })(),
  );

  // Serialize public web firebase config & validated OAuth request params safely (no script-breakout)
  const bootstrapJson = JSON.stringify({
    firebaseConfig: {
      apiKey: firebaseWebConfig.apiKey,
      authDomain: firebaseWebConfig.authDomain,
      projectId: firebaseWebConfig.projectId,
      appId: firebaseWebConfig.appId,
    },
    oauthRequest: {
      clientId: params.clientId,
      redirectUri: params.redirectUri,
      state: params.state,
      codeChallenge: params.codeChallenge,
      scope: params.scope,
    },
  }).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Autorizar OAuth 2.0 — Comprei no Topo</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #0B1117;
      color: #F2F5F8;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: #121A22;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 16px;
      padding: 28px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 20px;
      font-weight: 700;
      font-size: 16px;
      letter-spacing: -0.02em;
    }
    .mark {
      width: 32px;
      height: 32px;
      border-radius: 9px;
      background: #0F8B66;
      color: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      font-weight: 800;
    }
    h1 { margin: 0 0 8px; font-size: 20px; font-weight: 600; letter-spacing: -0.02em; }
    p { margin: 0 0 18px; font-size: 13px; line-height: 1.55; color: #9BA7B4; }
    .meta {
      background: #0D141B;
      border: 1px solid rgba(255,255,255,0.07);
      border-radius: 12px;
      padding: 14px;
      margin-bottom: 20px;
      font-size: 12px;
      display: grid;
      gap: 8px;
    }
    .row { display: flex; justify-content: space-between; gap: 12px; }
    .k { color: #8694A3; }
    .v { color: #E8EEF4; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; text-align: right; word-break: break-all; }
    button {
      width: 100%;
      min-height: 44px;
      border: 0;
      border-radius: 10px;
      background: #0F8B66;
      color: #fff;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: background 150ms ease, opacity 150ms ease;
    }
    button:hover { background: #12A378; }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    .status {
      margin-top: 14px;
      font-size: 12px;
      line-height: 1.5;
      min-height: 18px;
      color: #9BA7B4;
    }
    .status.error { color: #F87171; }
    .status.ok { color: #34D399; }
    .foot {
      margin-top: 18px;
      font-size: 11px;
      color: #6B7886;
      text-align: center;
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="brand">
      <span class="mark">CT</span>
      <span>Comprei no Topo · OAuth 2.0 PKCE</span>
    </div>
    <h1>Autorizar acesso à API</h1>
    <p>Entre com sua conta Google autorizada para emitir um Access Token temporário (PKCE S256) para o cliente abaixo.</p>
    <div class="meta">
      <div class="row"><span class="k">Cliente</span><span class="v">${safeClient}</span></div>
      <div class="row"><span class="k">Destino</span><span class="v">${safeRedirectHost}</span></div>
      <div class="row"><span class="k">Escopos</span><span class="v">${safeScope}</span></div>
    </div>
    <button id="auth-btn" type="button">Entrar com Google e Autorizar</button>
    <div id="status" class="status" role="status"></div>
    <div class="foot">Protegido por PKCE (SHA-256) e lista de e-mails autorizados no servidor.</div>
  </main>

  <script type="module">
    import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
    import { getAuth, GoogleAuthProvider, signInWithPopup } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

    const BOOTSTRAP = ${bootstrapJson};
    const btn = document.getElementById('auth-btn');
    const statusEl = document.getElementById('status');

    function setStatus(msg, cls = '') {
      statusEl.textContent = msg;
      statusEl.className = 'status ' + cls;
    }

    const app = initializeApp(BOOTSTRAP.firebaseConfig);
    const auth = getAuth(app);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    btn.addEventListener('click', async () => {
      btn.disabled = true;
      setStatus('Abrindo autenticação Google...');
      try {
        const cred = await signInWithPopup(auth, provider);
        const idToken = await cred.user.getIdToken(true);
        setStatus('Validando permissão na allowlist do servidor...');
        const res = await fetch('/api/oauth/authorize/issue', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + idToken,
          },
          body: JSON.stringify(BOOTSTRAP.oauthRequest),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Conta não autorizada para emitir código OAuth.');
        }
        setStatus('Autorizado! Redirecionando para o Sandbox...', 'ok');
        window.location.assign(data.redirectUrl);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Falha na autenticação.';
        setStatus(message, 'error');
        btn.disabled = false;
      }
    });
  </script>
</body>
</html>`;
}

export function registerAuthAndScalarRoutes(app: Express): void {
  // Trust reverse proxy (Cloud Run / AI Studio) for accurate protocol & client IP
  app.set('trust proxy', 1);

  // Standard OAuth 2.0 Authorization Server Metadata (RFC 8414)
  app.get('/.well-known/oauth-authorization-server', (req, res) => {
    const baseUrl = getRequestBaseUrl(req);
    res.json({
      issuer: `${baseUrl}`,
      authorization_endpoint: `${baseUrl}/api/oauth/authorize`,
      token_endpoint: `${baseUrl}/api/oauth/token`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: Array.from(ALLOWED_SCOPES),
    });
  });

  // Dynamic OpenAPI 3.1 JSON & YAML endpoints
  app.get('/openapi.json', (req, res) => {
    try {
      const doc = loadOpenApiSpec(req);
      res.setHeader('Cache-Control', 'no-store');
      res.json(doc);
    } catch (err) {
      res.status(500).json({ error: 'Falha ao carregar contrato OpenAPI.', detail: String(err) });
    }
  });

  app.get('/openapi.yaml', (_req, res) => {
    try {
      const specPath = path.resolve(__dirname, 'openspec', 'contracts', 'openapi.yaml');
      const rawYaml = fs.readFileSync(specPath, 'utf-8');
      res.setHeader('Content-Type', 'application/yaml; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(rawYaml);
    } catch {
      res.status(404).json({ error: 'Contrato openapi.yaml não encontrado.' });
    }
  });

  // Scalar Interactive API Reference Sandbox (/scalar)
  app.use(
    '/scalar',
    Scalar({
      url: '/openapi.json',
      theme: 'kepler',
      darkMode: true,
      layout: 'modern',
      pageTitle: 'Comprei no Topo — API Sandbox (Scalar)',
      authentication: {
        preferredSecurityScheme: 'oauth2Pkce',
        securitySchemes: {
          oauth2Pkce: {
            flows: {
              authorizationCode: {
                'x-scalar-client-id': 'scalar-sandbox',
                selectedScopes: ['market:read', 'portfolio:read', 'ai:analyze'],
              },
            },
          },
        },
      },
    } as Record<string, unknown>),
  );

  // OAuth 2.0 Authorization Endpoint (GET /api/oauth/authorize)
  app.get('/api/oauth/authorize', (req, res) => {
    const responseType = typeof req.query.response_type === 'string' ? req.query.response_type.trim() : '';
    const clientId = typeof req.query.client_id === 'string' ? req.query.client_id.trim() : '';
    const redirectUri = typeof req.query.redirect_uri === 'string' ? req.query.redirect_uri.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim().slice(0, 256) : '';
    const codeChallenge = typeof req.query.code_challenge === 'string' ? req.query.code_challenge.trim() : '';
    const codeChallengeMethod =
      typeof req.query.code_challenge_method === 'string'
        ? req.query.code_challenge_method.trim().toUpperCase()
        : '';
    const rawScope = typeof req.query.scope === 'string' ? req.query.scope : 'market:read portfolio:read ai:analyze';

    if (responseType !== 'code') {
      res.status(400).json({ error: 'unsupported_response_type', error_description: 'Use response_type=code.' });
      return;
    }
    if (!ALLOWED_OAUTH_CLIENTS.has(clientId)) {
      res.status(400).json({ error: 'unauthorized_client', error_description: 'client_id não reconhecido.' });
      return;
    }
    if (!isAllowedRedirectUri(redirectUri, req)) {
      res.status(400).json({ error: 'invalid_request', error_description: 'redirect_uri não permitido.' });
      return;
    }
    if (codeChallengeMethod !== 'S256' || codeChallenge.length < 43 || codeChallenge.length > 128) {
      res.status(400).json({
        error: 'invalid_request',
        error_description: 'PKCE com code_challenge_method=S256 é obrigatório.',
      });
      return;
    }

    const scope = sanitizeScopes(rawScope).join(' ');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(
      renderOAuthAuthorizePage({
        clientId,
        redirectUri,
        state,
        codeChallenge,
        scope,
      }),
    );
  });

  // OAuth 2.0 Authorization Code Issuer (POST /api/oauth/authorize/issue)
  app.post('/api/oauth/authorize/issue', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(`oauth-issue:${clientIp}`, 30, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas de autorização. Aguarde 1 minuto.' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      res.status(401).json({ error: 'Token Firebase ausente.' });
      return;
    }

    const idToken = authHeader.slice(7).trim();
    const authResult = await authenticateBearerToken(idToken);
    if (authResult.status !== 200) {
      res.status(authResult.status).json({ error: authResult.message, code: authResult.code });
      return;
    }

    const body = (req.body || {}) as {
      clientId?: string;
      redirectUri?: string;
      state?: string;
      codeChallenge?: string;
      scope?: string;
    };

    const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : '';
    const redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri.trim() : '';
    const state = typeof body.state === 'string' ? body.state.trim().slice(0, 256) : '';
    const codeChallenge = typeof body.codeChallenge === 'string' ? body.codeChallenge.trim() : '';
    const scope = sanitizeScopes(typeof body.scope === 'string' ? body.scope : '').join(' ');

    if (!ALLOWED_OAUTH_CLIENTS.has(clientId) || !isAllowedRedirectUri(redirectUri, req) || codeChallenge.length < 43) {
      res.status(400).json({ error: 'Parâmetros OAuth 2.0 PKCE inválidos.' });
      return;
    }

    cleanupExpiredCodes();
    const code = crypto.randomBytes(32).toString('base64url');
    pendingAuthCodes.set(code, {
      code,
      clientId,
      redirectUri,
      codeChallenge,
      scope,
      uid: authResult.investor.uid,
      email: authResult.investor.email,
      name: authResult.investor.name,
      expiresAt: Date.now() + 2 * 60 * 1000,
    });

    const target = new URL(redirectUri);
    target.searchParams.set('code', code);
    if (state) target.searchParams.set('state', state);

    res.json({ redirectUrl: target.toString() });
  });

  // OAuth 2.0 Token Exchange Endpoint (POST /api/oauth/token)
  app.post('/api/oauth/token', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(`oauth-token:${clientIp}`, 30, 60_000)) {
      res.status(429).json({ error: 'temporarily_unavailable', error_description: 'Rate limit exceeded.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const grantType = typeof body.grant_type === 'string' ? body.grant_type.trim() : '';
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const clientId = typeof body.client_id === 'string' ? body.client_id.trim() : '';
    const redirectUri = typeof body.redirect_uri === 'string' ? body.redirect_uri.trim() : '';
    const codeVerifier = typeof body.code_verifier === 'string' ? body.code_verifier.trim() : '';

    if (grantType !== 'authorization_code') {
      res.status(400).json({ error: 'unsupported_grant_type' });
      return;
    }

    cleanupExpiredCodes();
    const entry = pendingAuthCodes.get(code);
    // Single-use code: delete immediately regardless of validation outcome
    if (code) pendingAuthCodes.delete(code);

    if (!entry || entry.expiresAt <= Date.now()) {
      res.status(400).json({ error: 'invalid_grant', error_description: 'Código inválido ou expirado.' });
      return;
    }
    if (entry.clientId !== clientId || entry.redirectUri !== redirectUri) {
      res.status(400).json({ error: 'invalid_grant', error_description: 'client_id ou redirect_uri divergente.' });
      return;
    }
    if (!verifyPkceS256(codeVerifier, entry.codeChallenge)) {
      res.status(400).json({ error: 'invalid_grant', error_description: 'Falha na validação PKCE (code_verifier).' });
      return;
    }

    // Re-verify allowlist at token issuance time
    if (!getAllowedEmails().has(entry.email.toLowerCase())) {
      res.status(403).json({ error: 'access_denied', error_description: 'E-mail não autorizado.' });
      return;
    }

    const expiresIn = 3600;
    const accessToken = await new SignJWT({
      email: entry.email,
      name: entry.name,
      scope: entry.scope,
      client_id: entry.clientId,
      token_use: 'access',
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(entry.uid)
      .setIssuer('comprei-no-topo-oauth')
      .setAudience('comprei-no-topo-api')
      .setIssuedAt()
      .setExpirationTime(`${expiresIn}s`)
      .sign(getOAuthSigningKey());

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: expiresIn,
      scope: entry.scope,
    });
  });

  // Protected Identity & Allowlist Check Endpoint (GET /api/auth/me)
  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    if (!req.investor) {
      res.status(401).json({ error: 'Não autenticado.', code: 'UNAUTHORIZED' });
      return;
    }
    res.json({
      authenticated: true,
      authorized: true,
      uid: req.investor.uid,
      email: req.investor.email,
      name: req.investor.name,
      picture: req.investor.picture || null,
      authProvider: req.investor.authProvider,
      scopes: req.investor.scopes,
      serverRuntime: 'node-express',
      serverVersion: '2.5.0',
      scalarUrl: '/scalar',
    });
  });
}
