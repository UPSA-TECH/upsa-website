'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useClerk } from '@clerk/nextjs';
import { Home, Compass, Inbox, Users, MessageSquare, UserX, LogOut } from 'lucide-react';
import { usePortalData } from '../_lib/PortalDataProvider';
import { ApiError } from '../_lib/api';
import BrandMark from './BrandMark';
import BugReportWidget from './BugReportWidget';
import MemberSearch from './MemberSearch';
import NotificationsBell from './NotificationsBell';
import { useToast } from './Toast';

const TABS = [
  { href: '/portal/dashboard', label: 'Home', icon: Home },
  { href: '/portal/discover', label: 'Discover', icon: Compass },
  { href: '/portal/requests', label: 'Requests', icon: Inbox, count: 'requests' as const },
  { href: '/portal/connections', label: 'Connections', icon: Users },
  { href: '/portal/messages', label: 'Messages', icon: MessageSquare, count: 'messages' as const },
];

function LogoutButton() {
  const { signOut } = useClerk();
  const router = useRouter();
  return (
    <button type="button" className="topbar-logout" aria-label="Log out" onClick={() => signOut(() => router.push('/portal'))}>
      <LogOut size={18} aria-hidden="true" />
      <span className="topbar-logout-label">Log out</span>
    </button>
  );
}

export default function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, currentUserId, state, setDeactivated, unreadMessageCount } = usePortalData();
  const toast = useToast();
  const [reactivating, setReactivating] = useState(false);

  // Signing in (unlike signing up) skips onboarding, so send anyone who never
  // finished it there instead of showing an empty "New member" profile - and
  // send anyone whose profile predates the mandatory fields (bio, skills,
  // photo) added later back through it too, since onboardingComplete covers
  // both cases. Not a one-time thing: it stays enforced on every visit until
  // the profile actually is complete.
  const needsOnboarding = !currentUser.onboardingComplete;
  useEffect(() => {
    if (needsOnboarding) router.replace('/portal/onboarding');
  }, [needsOnboarding, router]);

  const counts = {
    requests: state.requests.filter(r => r.toId === currentUserId && r.status === 'pending').length,
    messages: unreadMessageCount,
  };

  async function handleReactivate() {
    setReactivating(true);
    try {
      await setDeactivated(false);
      toast('Account reactivated.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not reactivate your account. Try again.', 'error');
    } finally {
      setReactivating(false);
    }
  }

  return (
    <div className="portal-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/portal/dashboard" className="topbar-brand" aria-label="UPSA Mentor Portal home">
            <BrandMark />
          </Link>
          <nav className="topbar-tabs" aria-label="Main">
            {TABS.map(tab => {
              const on = pathname === tab.href || Boolean(pathname?.startsWith(`${tab.href}/`));
              const count = tab.count ? counts[tab.count] : 0;
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`tab${on ? ' on' : ''}`}
                  aria-current={on ? 'page' : undefined}
                  aria-label={count > 0 ? `${tab.label}, ${count} new` : tab.label}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span className="tab-label">{tab.label}</span>
                  {count > 0 && <span className="tab-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
                </Link>
              );
            })}
          </nav>
          <div className="topbar-right">
            <Suspense fallback={null}>
              <MemberSearch className="topbar-search" />
            </Suspense>
            <NotificationsBell />
            <LogoutButton />
          </div>
        </div>
      </header>

      <div className="portal-content">
        {currentUser.visible || needsOnboarding ? children : currentUser.suspended ? (
          <div className="empty-state">
            <UserX className="empty-state-icon" aria-hidden="true" />
            <span>Your account has been suspended.</span>
            <p className="empty-state-note">If you think this is a mistake, contact the UPSA team.</p>
          </div>
        ) : (
          <div className="empty-state">
            <UserX className="empty-state-icon" aria-hidden="true" />
            <span>Your account is deactivated.</span>
            <div className="empty-state-actions">
              <button className="btn-outline" onClick={handleReactivate} disabled={reactivating}>
                {reactivating ? 'Working…' : 'Reactivate account'}
              </button>
            </div>
          </div>
        )}
      </div>

      <BugReportWidget />
    </div>
  );
}
