import { auth } from '../firebase';

export interface BackendAuthMe {
  authenticated: boolean;
  authorized: boolean;
  uid: string;
  email: string;
  name: string;
  picture?: string | null;
  authProvider: 'firebase_oidc' | 'oauth2_pkce';
  scopes: string[];
  serverRuntime?: string;
  serverVersion?: string;
  scalarUrl?: string;
}

type ForbiddenListener = (email: string | null, message: string) => void;
const forbiddenListeners = new Set<ForbiddenListener>();

export function onApiForbidden(listener: ForbiddenListener): () => void {
  forbiddenListeners.add(listener);
  return () => {
    forbiddenListeners.delete(listener);
  };
}

function notifyForbidden(email: string | null, message: string): void {
  for (const listener of forbiddenListeners) {
    listener(email, message);
  }
}

export async function getActiveBearerToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

/**
 * Authenticated fetch wrapper for all protected /api/* backend routes.
 * - Injects Authorization: Bearer <Firebase ID Token>
 * - Automatically retries once with a refreshed token on 401
 * - Broadcasts allowlist rejection on 403
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const origin = auth.currentUser;
  const ensureSession = () => {
    if ((input.includes('/ai/') || input.includes('/portfolio/tax-report') || input.includes('/api/v1/portfolio')) && auth.currentUser !== origin)
      throw new DOMException('Sessão alterada', 'AbortError');
  };
  const token = await getActiveBearerToken(false);
  ensureSession();
  if (!token) {
    return new Response(
      JSON.stringify({ error: 'Sessão não autenticada.', code: 'UNAUTHENTICATED' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const buildHeaders = (bearer: string): Headers => {
    const headers = new Headers(init.headers || {});
    headers.set('Authorization', `Bearer ${bearer}`);
    return headers;
  };

  let res = await fetch(input, {
    ...init,
    headers: buildHeaders(token),
  });

  if (res.status === 401) {
    ensureSession();
    const refreshed = await getActiveBearerToken(true);
    ensureSession();
    if (refreshed && refreshed !== token) {
      res = await fetch(input, {
        ...init,
        headers: buildHeaders(refreshed),
      });
    }
  }

  ensureSession();
  if (res.status === 403) {
    try {
      const clone = res.clone();
      const body = (await clone.json()) as { code?: string; error?: string; email?: string };
      if (body.code === 'EMAIL_NOT_ALLOWLISTED' || body.code === 'EMAIL_NOT_VERIFIED') {
        notifyForbidden(
          body.email || auth.currentUser?.email || null,
          body.error || 'Conta sem permissão de acesso.',
        );
      }
    } catch {
      // ignore non-json 403 bodies
    }
  }

  return res;
}

export async function verifyBackendAccess(): Promise<
  | { status: 'authorized'; data: BackendAuthMe }
  | { status: 'forbidden'; email: string | null; message: string }
  | { status: 'unauthenticated'; message: string }
> {
  const token = await getActiveBearerToken(true);
  if (!token) {
    return { status: 'unauthenticated', message: 'Nenhuma conta conectada.' };
  }

  try {
    const res = await fetch('/api/auth/me', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    });

    if (res.ok) {
      const data = (await res.json()) as BackendAuthMe;
      return { status: 'authorized', data };
    }

    const body = (await res.json().catch(() => ({}))) as { error?: string; email?: string };
    if (res.status === 403) {
      return {
        status: 'forbidden',
        email: body.email || auth.currentUser?.email || null,
        message: body.error || 'Este e-mail não está na lista de acesso autorizado.',
      };
    }

    return {
      status: 'unauthenticated',
      message: body.error || 'Não foi possível validar sua sessão no servidor.',
    };
  } catch {
    return {
      status: 'unauthenticated',
      message: 'Falha ao conectar ao servidor de autenticação.',
    };
  }
}

/* ============================================================================
 * Protected Logo Blob Cache (keeps /api/market/logo/:ticker behind Bearer Auth)
 * ============================================================================ */
const logoBlobUrlCache = new Map<string, string>();
const logoFailedKeys = new Set<string>();
const logoInflight = new Map<string, Promise<string | null>>();

export function getCachedProtectedLogoUrl(ticker: string): string | null {
  return logoBlobUrlCache.get(ticker) || null;
}

export function isProtectedLogoKnownFailed(ticker: string): boolean {
  return logoFailedKeys.has(ticker);
}

export function clearProtectedLogoCache(): void {
  for (const blobUrl of logoBlobUrlCache.values()) {
    try {
      URL.revokeObjectURL(blobUrl);
    } catch {
      // ignore
    }
  }
  logoBlobUrlCache.clear();
  logoFailedKeys.clear();
  logoInflight.clear();
}

export async function fetchProtectedLogoUrl(ticker: string): Promise<string | null> {
  if (logoFailedKeys.has(ticker)) return null;
  const cached = logoBlobUrlCache.get(ticker);
  if (cached) return cached;

  const existing = logoInflight.get(ticker);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await apiFetch(`/api/market/logo/${encodeURIComponent(ticker)}`);
      if (!res.ok) {
        if (res.status === 404 || res.status === 400) {
          logoFailedKeys.add(ticker);
        }
        return null;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.startsWith('image/')) {
        logoFailedKeys.add(ticker);
        return null;
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      logoBlobUrlCache.set(ticker, objectUrl);
      return objectUrl;
    } catch {
      return null;
    } finally {
      logoInflight.delete(ticker);
    }
  })();

  logoInflight.set(ticker, promise);
  return promise;
}
