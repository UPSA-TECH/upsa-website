import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import AuthPanel, { type AuthMode } from './_components/AuthPanel';
import { US_MAP_DOTS, US_MAP_LAND } from '@/lib/us-map';

export const metadata = { title: 'Sign in' };

const POINTS = [
  'Find a mentor in your field',
  'Ask for a referral',
  'Share your resume privately',
  'Discover fellow students and professionals',
];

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
      {/* The land stretches to fill the screen; the dots sit on top so they stay round. */}
      <div className="signin-map" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/portal/us-map.svg" alt="" className="signin-map-land" />
        {US_MAP_DOTS.map(dot => (
          <span
            key={`${dot.x},${dot.y}`}
            className="signin-map-dot"
            style={{
              left: `${((dot.x - US_MAP_LAND.x) / US_MAP_LAND.width) * 100}%`,
              top: `${((dot.y - US_MAP_LAND.y) / US_MAP_LAND.height) * 100}%`,
              animationDelay: `${dot.pulse}s`,
            }}
          />
        ))}
      </div>

      <div className="signin-wrap">
        <div className="signin-intro">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logos/upsa-logo.png" alt="UPSA" className="signin-logo" />
          <h1>UPSA Mentor Portal</h1>
          <p className="signin-lede">A free network built for Pakistani students, alumni and professionals across the US.</p>
          <ul className="signin-points">
            {POINTS.map(point => <li key={point}>{point}</li>)}
          </ul>
        </div>

        <div className="signin-box">
          <AuthPanel key={initialMode} initialMode={initialMode} />
        </div>

        <p className="signin-fine">
          Free, always. A referral is never guaranteed. &middot; <Link href="/">Back to unitedpsa.org</Link>
        </p>
      </div>
    </div>
  );
}
