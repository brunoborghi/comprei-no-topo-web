import React, { useState } from 'react';
import { ArrowUpRight, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { BrandMark } from './DesignSystem';

export type AuthGateState = 'checking' | 'unauthenticated' | 'forbidden' | 'authorized';

interface AuthGateScreenProps {
  gateState: Exclude<AuthGateState, 'authorized'>;
  forbiddenEmail: string | null;
  errorMessage: string | null;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function AuthGateScreen({
  gateState,
  forbiddenEmail,
  errorMessage,
  onSignInGoogle,
  onSignOut,
}: AuthGateScreenProps) {
  const [busy, setBusy] = useState(false);

  const handleSignIn = async () => {
    setBusy(true);
    try {
      await onSignInGoogle();
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await onSignOut();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[var(--cnt-bg)] text-[var(--cnt-text-primary)] flex flex-col justify-between px-6 py-8">
      {/* Minimal editorial header */}
      <header className="w-full max-w-[1120px] mx-auto flex items-center justify-between gap-6">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <BrandMark size={30} />
          <span className="text-[15px] font-semibold tracking-tight text-[var(--cnt-text-primary)]">
            Comprei no Topo
          </span>
        </div>

        <a
          href="/scalar"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cnt-text-secondary)] hover:text-[var(--cnt-text-primary)] transition-colors whitespace-nowrap shrink-0"
        >
          <span>API Sandbox (Scalar)</span>
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      </header>

      {/* Main centered Editorial Fintech access frame */}
      <main className="w-full max-w-[460px] mx-auto my-auto py-12">
        {gateState === 'checking' && (
          <section className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-8 text-center space-y-5">
            <div className="w-11 h-11 rounded-[12px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] mx-auto flex items-center justify-center">
              <div className="w-4 h-4 rounded-full border-2 border-[var(--cnt-primary)] border-t-transparent animate-spin" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold tracking-tight text-balance">
                Validando credenciais
              </h1>
              <p className="text-sm text-[var(--cnt-text-secondary)] leading-relaxed">
                Confirmando sua sessão Google e a permissão de acesso nas APIs privadas.
              </p>
            </div>
          </section>
        )}

        {gateState === 'unauthenticated' && (
          <section className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-8 space-y-6">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--cnt-text-secondary)]">
                <Lock className="w-3.5 h-3.5 text-[var(--cnt-primary)]" aria-hidden="true" />
                <span>Acesso privado · OAuth 2.0 PKCE + Firebase Auth</span>
              </div>
              <h1 className="text-[26px] leading-[1.2] font-semibold tracking-tight text-balance">
                Entre para acessar sua carteira e as APIs de mercado
              </h1>
              <p className="text-sm text-[var(--cnt-text-secondary)] leading-relaxed">
                O acesso direto sem autenticação está bloqueado. Somente contas Google previamente
                autorizadas podem consultar cotações, eventos corporativos e análises.
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-[12px] border border-[var(--cnt-danger)]/35 bg-[var(--cnt-danger)]/10 px-4 py-3 text-xs text-[var(--cnt-danger)] leading-relaxed"
              >
                {errorMessage}
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={busy}
                className="w-full min-h-[46px] px-5 rounded-[12px] bg-[var(--cnt-primary)] hover:opacity-95 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold transition-all flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
              >
                {busy ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    <span>Conectando conta Google...</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.72 4.34-5.27 4.34-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.16 14.69 3.25 12.17 3.25 7.21 3.25 3.2 7.26 3.2 12.22s4.01 8.97 8.97 8.97c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.14-1.32Z"
                      />
                    </svg>
                    <span>Entrar com Google</span>
                  </>
                )}
              </button>
            </div>

            <div className="pt-4 border-t border-[var(--cnt-border-subtle)] flex items-center justify-between gap-3 text-xs text-[var(--cnt-text-secondary)]">
              <span>Desenvolvedores & Flutter</span>
              <a
                href="/scalar"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--cnt-text-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Abrir Scalar Sandbox</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </section>
        )}

        {gateState === 'forbidden' && (
          <section className="rounded-[18px] bg-[var(--cnt-card)] border border-[var(--cnt-border-subtle)] p-8 space-y-6">
            <div className="space-y-2.5">
              <div className="w-11 h-11 rounded-[12px] bg-[var(--cnt-danger)]/12 text-[var(--cnt-danger)] flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </div>
              <h1 className="text-[22px] leading-[1.25] font-semibold tracking-tight text-balance">
                Conta sem permissão de acesso
              </h1>
              <p className="text-sm text-[var(--cnt-text-secondary)] leading-relaxed">
                {errorMessage ||
                  'Esta conta Google não está incluída na lista de e-mails autorizados no servidor.'}
              </p>
            </div>

            {forbiddenEmail && (
              <div className="rounded-[12px] bg-[var(--cnt-elevated)] border border-[var(--cnt-border-subtle)] px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <span className="text-[var(--cnt-text-secondary)]">Conta atual</span>
                <span className="font-mono text-[var(--cnt-text-primary)] truncate">
                  {forbiddenEmail}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="w-full min-h-[44px] px-5 rounded-[12px] bg-[var(--cnt-elevated)] hover:bg-[var(--cnt-border-subtle)] border border-[var(--cnt-border-strong)] text-sm font-semibold text-[var(--cnt-text-primary)] transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{busy ? 'Encerrando sessão...' : 'Sair e trocar de conta'}</span>
            </button>
          </section>
        )}
      </main>

      <footer className="w-full max-w-[1120px] mx-auto flex items-center justify-between gap-4 text-xs text-[var(--cnt-text-secondary)]">
        <span>Comprei no Topo</span>
        <span className="font-mono">Bearer JWT · Allowlist ativa</span>
      </footer>
    </div>
  );
}
