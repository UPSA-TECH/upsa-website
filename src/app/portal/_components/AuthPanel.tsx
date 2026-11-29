'use client';

import { useState } from 'react';
import { ClerkLoading, SignIn, SignUp } from '@clerk/nextjs';
import { portalClerkAppearance } from '@/lib/portal-clerk-appearance';

export type AuthMode = 'sign-in' | 'sign-up';

const SWITCH: Record<AuthMode, { text: string; label: string }> = {
  'sign-in': { text: 'New to the UPSA portal?', label: 'Create an account' },
  'sign-up': { text: 'Already a member?', label: 'Sign in' },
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
      <div className="auth-switch" role="tablist" aria-label="Sign in or create an account">
        <button type="button" role="tab" aria-selected={mode === 'sign-in'} onClick={() => switchTo('sign-in')}>
          Sign in
        </button>
        <button type="button" role="tab" aria-selected={mode === 'sign-up'} onClick={() => switchTo('sign-up')}>
          Create account
        </button>
      </div>

      <div className="portal-entry-clerk" role="tabpanel">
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
        {SWITCH[mode].text}{' '}
        <button type="button" className="auth-switch-link" onClick={() => switchTo(mode === 'sign-in' ? 'sign-up' : 'sign-in')}>
          {SWITCH[mode].label}
        </button>
      </p>
    </>
  );
}
