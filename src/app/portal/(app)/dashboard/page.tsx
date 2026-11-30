'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useClerk } from '@clerk/nextjs';
import { BriefcaseBusiness, ChevronLeft, Heart, LogOut, UserRound } from 'lucide-react';
import { usePortalData } from '../../_lib/PortalDataProvider';
import { useChatWidget } from '../../_lib/ChatWidgetProvider';
import { ApiError } from '../../_lib/api';
import { useUpcomingEvents } from '../../_lib/events';
import { profileHref, relationshipWith, roleLine } from '../../_lib/relationship';
import { byLatestMessage, shortTime, useNow } from '../../_lib/time';
import type { HomeData, Member } from '../../_lib/types';
import EventListItem from '@/components/EventListItem';
import Avatar from '../../_components/Avatar';
import { REPORT_PROBLEM_EVENT } from '../../_components/BugReportWidget';
import CardSkeleton from '../../_components/CardSkeleton';
import MemberCard from '../../_components/MemberCard';
import MemberRow from '../../_components/MemberRow';
import { MemberPills, RequestTypePill } from '../../_components/Pills';
import { useToast } from '../../_components/Toast';

const WAITING_LIMIT = 3;
const MESSAGES_LIMIT = 3;
const EVENTS_LIMIT = 3;
const SUGGESTION_LIMIT = 8;
const SKELETONS = 3;

const countLabel = (count: number | undefined, label: string) => (count === undefined ? label : `${count} ${label}`);

export default function HomePage() {
  const {
    currentUser,
    currentUserId,
    state,
    loadHome,
    getCachedHome,
    loadProfessionals,
    getCachedProfessionals,
    respondToRequest,
    isConnectionUnread,
    isBlocked,
  } = usePortalData();
  const { openChat } = useChatWidget();
  const { signOut } = useClerk();
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const events = useUpcomingEvents(EVENTS_LIMIT);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Shown from the last visit straight away, then refreshed quietly, so
  // coming back to Home never blanks out and reloads.
  const [home, setHome] = useState<HomeData | null>(() => getCachedHome());
  const [homeFailed, setHomeFailed] = useState(false);
  useEffect(() => {
    loadHome().then(setHome).catch(() => setHomeFailed(true));
  }, [loadHome]);

  // With nobody to suggest, Home shows a few members from Discover instead.
  const noSuggestions = home !== null && home.suggestions.length === 0;
  const [discoverList, setDiscoverList] = useState<Member[] | null>(() => getCachedProfessionals());
  useEffect(() => {
    if (!noSuggestions) return;
    loadProfessionals({})
      .then(res => setDiscoverList(res.members))
      .catch(() => setDiscoverList(list => list ?? []));
  }, [noSuggestions, loadProfessionals]);
  const discoverPicks = (discoverList ?? [])
    .filter(m => !isBlocked(m.id) && relationshipWith(m.id, currentUserId, state.requests, state.connections).kind === 'none')
    .slice(0, SUGGESTION_LIMIT);

  const firstName = currentUser.name.split(' ')[0];
  const connectionCount = state.connections.filter(c => c.memberIds.includes(currentUserId) && c.status === 'active').length;

  const waiting = state.requests
    .filter(r => r.toId === currentUserId && r.status === 'pending')
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

  const otherIdOf = (memberIds: [string, string]) => memberIds.find(id => id !== currentUserId)!;
  const conversations = state.connections
    .filter(c => c.memberIds.includes(currentUserId) && c.lastMessage && !isBlocked(otherIdOf(c.memberIds)))
    .sort(byLatestMessage)
    .slice(0, MESSAGES_LIMIT);

  async function handleRespond(requestId: string, decision: 'accepted' | 'declined') {
    setBusyId(requestId);
    try {
      await respondToRequest(requestId, decision);
      toast(decision === 'accepted' ? 'Request accepted. They’re now in Connections.' : 'Request declined.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update that request. Try again.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="home-grid">
      <aside className="home-col">
        <section className="p-card me-card">
          <Avatar name={currentUser.name} imageUrl={currentUser.avatarUrl} size={96} ring href="/portal/profile" />
          <p className="me-card-name"><Link href="/portal/profile">{currentUser.name}</Link></p>
          <p className="t-sub">{roleLine(currentUser)}</p>
          <p className="t-sub">{[currentUser.university, currentUser.location].filter(Boolean).join(' · ')}</p>
          <MemberPills member={currentUser} />
          <div className="me-stats">
            <Link href="/portal/connections">
              <div className="me-stat-num">{connectionCount}</div>
              <div className="me-stat-label">Connections</div>
            </Link>
          </div>
          <Link href="/portal/profile" className="btn-outline btn-block me-card-view">View profile</Link>
        </section>

        <nav className="p-card side-menu" aria-label="Account">
          <Link href="/portal/profile">My profile</Link>
          <Link href="/portal/settings">Settings</Link>
          <button type="button" onClick={() => window.dispatchEvent(new Event(REPORT_PROBLEM_EVENT))}>Report a problem</button>
          <hr />
          <Link href="/" className="muted"><ChevronLeft size={15} aria-hidden="true" /> Back to unitedpsa.org</Link>
          <button type="button" className="danger" onClick={() => signOut(() => router.push('/portal'))}>
            <LogOut size={15} aria-hidden="true" /> Log out
          </button>
        </nav>
      </aside>

      <div className="home-col">
        <section className="p-card welcome">
          <h1>Welcome back, {firstName}</h1>
          <p>What are you looking for today?</p>
          <div className="intents">
            <Link href="/portal/discover?mentoring=1" className="intent">
              <span className="intent-icon"><UserRound size={18} aria-hidden="true" /></span>
              <span>
                <span className="t-title">Find a mentor</span>
                <span className="t-sub">{countLabel(home?.mentoringCount, 'open to mentoring')}</span>
              </span>
            </Link>
            <Link href="/portal/discover?referrals=1" className="intent">
              <span className="intent-icon"><BriefcaseBusiness size={18} aria-hidden="true" /></span>
              <span>
                <span className="t-title">Get a referral</span>
                <span className="t-sub">{countLabel(home?.referralsCount, 'open to referrals')}</span>
              </span>
            </Link>
            <Link href="/portal/settings#mentoring" className="intent">
              <span className="intent-icon"><Heart size={18} aria-hidden="true" /></span>
              <span>
                <span className="t-title">Give back</span>
                <span className="t-sub">{currentUser.mentoringAvailable ? 'You’re open to mentoring' : 'Offer to mentor'}</span>
              </span>
            </Link>
          </div>
        </section>

        <section className="p-card">
          <div className="p-card-head">
            <h2>Waiting on you</h2>
            {waiting.length > 0 && <Link href="/portal/requests" className="p-card-link">See all {waiting.length}</Link>}
          </div>
          {waiting.length === 0 ? (
            <p className="p-card-empty">No requests waiting on you.</p>
          ) : (
            waiting.slice(0, WAITING_LIMIT).map(r => {
              const from = state.members[r.fromId];
              if (!from) return null;
              const note = r.message.trim().split('\n')[0];
              return (
                <div className="p-row wrap" key={r.id}>
                  <Avatar name={from.name} imageUrl={from.avatarUrl} size={56} href={profileHref(from.id)} />
                  <div className="row-main">
                    <p className="t-title">
                      <Link href={profileHref(from.id)}>{from.name}</Link> <RequestTypePill type={r.requestType} />
                    </p>
                    <p className="t-sub t-clip">{roleLine(from)}</p>
                    <p className="row-note t-clip">
                      {note && <>&ldquo;{note}&rdquo; &middot; </>}
                      <time dateTime={r.createdAtIso}>{shortTime(r.createdAtIso, now)}</time>
                    </p>
                  </div>
                  <div className="row-actions">
                    <button className="btn-outline btn-quiet" disabled={busyId === r.id} onClick={() => handleRespond(r.id, 'declined')}>
                      Decline
                    </button>
                    <button className="btn-outline" disabled={busyId === r.id} onClick={() => handleRespond(r.id, 'accepted')}>
                      Accept
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>

        {noSuggestions ? (
          <section className="p-card suggest">
            <div className="suggest-head">
              <div>
                <h2 className="hd">Discover members</h2>
                <p className="t-sub">Students and professionals across UPSA</p>
              </div>
            </div>
            {discoverList === null ? (
              <MemberRow label="Loading members">
                {Array.from({ length: SKELETONS }).map((_, i) => <CardSkeleton key={i} />)}
              </MemberRow>
            ) : discoverPicks.length > 0 ? (
              <MemberRow label="Members to discover">
                {discoverPicks.map(member => <MemberCard key={member.id} member={member} />)}
              </MemberRow>
            ) : null}
            <div className="suggest-foot">
              <Link href="/portal/discover" className="btn-outline">Go to Discover to find more connections</Link>
            </div>
          </section>
        ) : (
          <section className="p-card suggest">
            <div className="suggest-head">
              <div>
                <h2 className="hd">People you may know</h2>
                <p className="t-sub">People connected to your connections</p>
              </div>
              <Link href="/portal/discover" className="p-card-link">See all</Link>
            </div>
            {home === null && !homeFailed ? (
              <MemberRow label="Loading members">
                {Array.from({ length: SKELETONS }).map((_, i) => <CardSkeleton key={i} />)}
              </MemberRow>
            ) : !home ? (
              <p className="t-sub">Could not load suggestions. Browse everyone in <Link href="/portal/discover" className="text-link">Discover</Link>.</p>
            ) : (
              <MemberRow label="People you may know">
                {home.suggestions.map(({ member }) => <MemberCard key={member.id} member={member} />)}
              </MemberRow>
            )}
          </section>
        )}
      </div>

      <aside className="home-col">
        <section className="p-card clip">
          <div className="p-card-head">
            <h2>Messages</h2>
            <Link href="/portal/messages" className="p-card-link">Open</Link>
          </div>
          {conversations.length === 0 ? (
            <p className="p-card-empty">No conversations yet.</p>
          ) : (
            conversations.map(c => {
              const other = state.members[otherIdOf(c.memberIds)];
              if (!other) return null;
              const last = c.lastMessage!;
              const unread = isConnectionUnread(c.id);
              return (
                <div className="p-row" key={c.id}>
                  <Avatar name={other.name} imageUrl={other.avatarUrl} size={44} href={profileHref(other.id)} />
                  <div className="row-main">
                    <p className="t-title t-clip"><Link href={profileHref(other.id)}>{other.name}</Link></p>
                    <button
                      type="button"
                      className={`stretch-btn thread-preview t-clip${unread ? ' unread' : ''}`}
                      onClick={() => openChat(c.id)}
                      aria-label={`Open chat with ${other.name}`}
                    >
                      {last.senderId === currentUserId && 'You: '}{last.text}
                    </button>
                  </div>
                  {unread && <span className="unread-dot" aria-label="Unread" />}
                </div>
              );
            })
          )}
        </section>

        <section className="p-card clip">
          <div className="event-head">
            <h2>Upcoming UPSA events</h2>
            <p>From unitedpsa.org</p>
          </div>
          {events === null ? null : events.length === 0 ? (
            <div className="p-row"><p className="t-sub">No upcoming events right now.</p></div>
          ) : (
            <div className="home-events">
              {events.map(event => <EventListItem key={event.slug} event={event} href="/events" showTime />)}
            </div>
          )}
          <Link href="/events" className="p-row more">See all events</Link>
        </section>

        <p className="home-foot">
          <Link href="/about">About</Link> &middot; <Link href="/privacy">Privacy</Link> &middot; <Link href="/terms">Terms</Link> &middot;{' '}
          <Link href="/contact">Help</Link>
          <br />
          United Pakistani Students Association
        </p>
      </aside>
    </div>
  );
}
