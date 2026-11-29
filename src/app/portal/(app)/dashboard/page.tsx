'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PLACEHOLDER_NAME, usePortalData } from '../../_lib/PortalDataProvider';
import type { Member } from '../../_lib/types';
import AttentionList, { useAttentionItems } from '../../_components/AttentionList';
import CardSkeleton from '../../_components/CardSkeleton';
import MemberCard, { BrowseFooter } from '../../_components/MemberCard';

const ATTENTION_LIMIT = 4;

export default function DashboardPage() {
  const { currentUser, currentUserId, state, loadProfessionals, getCachedProfessionals } = usePortalData();
  const attentionItems = useAttentionItems();

  function pickSuggested(list: Member[]): Member[] {
    const alreadyInTouch = new Set([
      ...state.requests.map(r => (r.fromId === currentUserId ? r.toId : r.fromId)),
      ...state.connections.flatMap(c => c.memberIds),
    ]);
    return list.filter(m => m.id !== currentUserId && !alreadyInTouch.has(m.id)).slice(0, 3);
  }

  // Dashboard and Discover both start from the same unfiltered query, so if
  // Discover (or an earlier Dashboard visit) already fetched it this
  // session, show that immediately instead of blanking to a skeleton and
  // re-fetching every time you switch back here.
  const cached = getCachedProfessionals();
  const [suggested, setSuggested] = useState<Member[]>(() => (cached ? pickSuggested(cached) : []));
  const [suggestedLoading, setSuggestedLoading] = useState(() => cached === null);

  useEffect(() => {
    // Still refreshes in the background even when cached data was shown
    // right away, so the suggestions don't go stale for the rest of the
    // session - it just doesn't flash a loading state to do it.
    loadProfessionals({})
      .then(({ members: list }) => setSuggested(pickSuggested(list)))
      .finally(() => setSuggestedLoading(false));
    // Only ever needs to run once on mount, against whatever's already loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const incomingPending = state.requests.filter(r => r.toId === currentUserId && r.status === 'pending').length;
  const outgoingPending = state.requests.filter(r => r.fromId === currentUserId && r.status === 'pending').length;
  const activeConnections = state.connections.filter(
    c => c.memberIds.includes(currentUserId) && c.status === 'active'
  ).length;
  const stats = [
    { href: '/portal/requests?tab=incoming', value: incomingPending, label: 'Incoming requests' },
    { href: '/portal/requests?tab=outgoing', value: outgoingPending, label: 'Awaiting reply' },
    { href: '/portal/connections', value: activeConnections, label: 'Connections' },
  ];

  // Mirrors the backend's Profile.is_actually_complete(): photo, name, bio,
  // location, and either the student or the professional fields filled in.
  const hasType = Boolean((currentUser.university && currentUser.major) || (currentUser.company && currentUser.role));
  const completenessUnits = [
    currentUser.hasAvatar,
    Boolean(currentUser.name && currentUser.name !== PLACEHOLDER_NAME),
    Boolean(currentUser.bio.trim()),
    Boolean(currentUser.location?.trim()),
    hasType,
  ];
  const completeness = Math.round((completenessUnits.filter(Boolean).length / completenessUnits.length) * 100);

  return (
    <>
      <div className="portal-page-head">
        <h1>Welcome back, {currentUser.name.split(' ')[0]}</h1>
        <p>Here&apos;s what&apos;s happening in your UPSA network.</p>
      </div>

      <nav className="stat-strip" aria-label="Your numbers">
        {stats.map(s => (
          <Link key={s.label} href={s.href} className="stat-link">
            <span className="stat-num">{s.value}</span>
            <span className="stat-label">{s.label}</span>
          </Link>
        ))}
      </nav>

      <div className="dashboard-attention">
        {completeness < 100 ? (
          <div className="detail-card">
            <h3>Profile completeness</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${completeness}%` }} />
              </div>
              <span style={{ fontFamily: "'Geist Mono', monospace", fontSize: 13, color: 'var(--ink-2)' }}>{completeness}%</span>
            </div>
            <p style={{ marginTop: 12 }}>
              <Link href="/portal/profile" style={{ color: 'var(--moss)', fontWeight: 600 }}>Finish your profile &rarr;</Link>
            </p>
          </div>
        ) : (
          <div className="detail-card">
            <h3>Needs your attention</h3>
            <AttentionList items={attentionItems} limit={ATTENTION_LIMIT} />
            {attentionItems.length > ATTENTION_LIMIT && (
              <p className="attention-more">
                +{attentionItems.length - ATTENTION_LIMIT} more &middot; <Link href="/portal/requests" className="text-link">Requests</Link>
                {' '}&middot; <Link href="/portal/messages" className="text-link">Messages</Link>
              </p>
            )}
          </div>
        )}
      </div>

      <div className="portal-page-head-row" style={{ marginBottom: 14 }}>
        <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: 19, color: 'var(--ink)' }}>Suggested for you</h2>
        <Link href="/portal/discover" className="btn-ghost" style={{ padding: 0 }}>See all &rarr;</Link>
      </div>
      {suggestedLoading ? (
        <div className="member-grid" style={{ marginBottom: 32 }}>
          {Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
      ) : suggested.length === 0 ? (
        <div className="empty-state" style={{ marginBottom: 32 }}>
          <span>No new suggestions right now, check back soon or browse everyone in Discover.</span>
        </div>
      ) : (
        <div className="member-grid" style={{ marginBottom: 32 }}>
          {suggested.map(pro => (
            <MemberCard key={pro.id} member={pro} href={`/portal/professionals/${pro.id}`} footer={<BrowseFooter />} />
          ))}
        </div>
      )}
    </>
  );
}
