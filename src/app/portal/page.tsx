import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import AuthPanel, { type AuthMode } from './_components/AuthPanel';

export const metadata = { title: 'Sign in' };

// /portal is both the landing page and the sign-in/sign-up page.
// /portal/sign-in and /portal/sign-up redirect here (see their page.tsx).
export default async function PortalEntryPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  const { userId } = await auth();
  if (userId) redirect('/portal/dashboard');

  const { mode } = await searchParams;
  const initialMode: AuthMode = mode === 'sign-up' ? 'sign-up' : 'sign-in';

  return (
    // A div, not <main>: the root layout already wraps every page in <main>.
    <div className="portal-guest signin">
      <div className="p-card signin-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logos/upsa-logo.png" alt="UPSA" className="signin-logo" />
        <h1>UPSA Mentor Portal</h1>
        <p className="signin-lede">Pakistani students and professionals finding mentors, referrals and connections.</p>
        <AuthPanel key={initialMode} initialMode={initialMode} />
      </div>

      <p className="signin-fine">
        <strong>Free, always.</strong> No subscription, donation, or payment is ever required. A referral is never
        guaranteed, providing one is entirely at that member&apos;s discretion.
      </p>
      <Link href="/" className="signin-back">Back to unitedpsa.org</Link>
    </div>
  );
}
