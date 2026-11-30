'use client';

import { useState } from 'react';
import { ClerkLoading, SignIn, SignUp } from '@clerk/nextjs';
import { portalClerkAppearance } from '@/lib/portal-clerk-appearance';

export type AuthMode = 'sign-in' | 'sign-up';

const COPY: Record<AuthMode, { title: string; sub: string; switchText: string; switchLabel: string }> = {
  'sign-in': {
    title: 'Sign in',
    sub: 'Welcome back to the UPSA community.',
    switchText: 'New here?',
    switchLabel: 'Create an account',
  },
  'sign-up': {
    title: 'Create your account',
    sub: 'Join the UPSA community. It takes a minute.',
    switchText: 'Already a member?',
    switchLabel: 'Sign in',
  },
};

// Sign-in and sign-up share one page (/portal), so Clerk runs with hash
// routing: its in-between steps (verify code, second factor, OAuth callback)
// live in the URL hash instead of needing their own /portal/... routes.
export default function AuthPanel({ initialMode }: { initialMode: AuthMode }) {
  const [mode, setMode] = useState<AuthMode>(initialMode);

  function switchTo(next: AuthMode) {
    if (next === mode) return;
    setMode(next);
    // Keep the URL shareable (/portal?mode=sign-up) and drop any half-finished
    // step from the other flow that Clerk left in the hash.
    const url = new URL(window.location.href);
    if (next === 'sign-up') url.searchParams.set('mode', 'sign-up');
    else url.searchParams.delete('mode');
    url.hash = '';
    window.history.replaceState(null, '', url);
  }

  return (
    <>
      <h2 className="signin-box-title">{COPY[mode].title}</h2>
      <p className="signin-box-sub">{COPY[mode].sub}</p>

      <div className="portal-entry-clerk">
        <ClerkLoading>
          <div className="auth-skeleton" aria-hidden="true">
            <span className="auth-skeleton-pill" />
            <span className="auth-skeleton-line" />
            <span className="auth-skeleton-field" />
            <span className="auth-skeleton-pill" />
          </div>
        </ClerkLoading>
        {mode === 'sign-in' ? (
          <SignIn
            routing="hash"
            signUpUrl="/portal?mode=sign-up"
            forceRedirectUrl="/portal/dashboard"
            appearance={portalClerkAppearance}
          />
        ) : (
          <SignUp
            routing="hash"
            signInUrl="/portal"
            forceRedirectUrl="/portal/onboarding"
            appearance={portalClerkAppearance}
          />
        )}
      </div>

      <p className="portal-auth-foot">
        {COPY[mode].switchText}{' '}
        <button type="button" className="auth-switch-link" onClick={() => switchTo(mode === 'sign-in' ? 'sign-up' : 'sign-in')}>
          {COPY[mode].switchLabel}
        </button>
      </p>
    </>
  );
}
