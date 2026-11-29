'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Check, X, Ban, Inbox, ChevronDown } from 'lucide-react';
import { usePortalData } from '../../_lib/PortalDataProvider';
import { REQUEST_TYPE_LABELS, type ConnectionRequest } from '../../_lib/types';
import { ApiError } from '../../_lib/api';
import { shortTime, useNow } from '../../_lib/time';
import Avatar from '../../_components/Avatar';
import StatusPill from '../../_components/StatusPill';
import { useToast } from '../../_components/Toast';

type Tab = 'incoming' | 'outgoing';

// Accepted requests aren't listed anywhere here - they live on as connections.
const HISTORY_STATUSES = new Set<ConnectionRequest['status']>(['declined', 'cancelled', 'expired']);

const newestFirst = (key: 'createdAtIso' | 'updatedAtIso') => (a: ConnectionRequest, b: ConnectionRequest) =>
  b[key].localeCompare(a[key]);

function historyNote(r: ConnectionRequest, tab: Tab): string {
  if (r.status === 'expired') return tab === 'incoming' ? 'Expired without a reply' : 'No reply within 30 days - you can ask again';
  if (r.status === 'cancelled') return tab === 'incoming' ? 'Withdrawn' : 'You cancelled this request';
  return tab === 'incoming' ? 'You declined' : 'This member isn’t able to connect right now';
}

export default function RequestsPage() {
  // useSearchParams needs a Suspense boundary to keep the page statically buildable.
  return (
    <Suspense fallback={null}>
      <Requests />
    </Suspense>
  );
}

function Requests() {
  const { state, currentUserId, respondToRequest, cancelRequest } = usePortalData();
  const toast = useToast();
  const now = useNow();
  const router = useRouter();
  const pathname = usePathname();
  const tab: Tab = useSearchParams().get('tab') === 'outgoing' ? 'outgoing' : 'incoming';
  const [busyId, setBusyId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const mine = state.requests.filter(r => (tab === 'incoming' ? r.toId : r.fromId) === currentUserId);
  const pending = mine.filter(r => r.status === 'pending').sort(newestFirst('createdAtIso'));
  const history = mine.filter(r => HISTORY_STATUSES.has(r.status)).sort(newestFirst('updatedAtIso'));
  const countFor = (t: Tab) =>
    state.requests.filter(r => (t === 'incoming' ? r.toId : r.fromId) === currentUserId && r.status === 'pending').length;

  function selectTab(next: Tab) {
    setHistoryOpen(false);
    router.replace(`${pathname}?tab=${next}`, { scroll: false });
  }

  async function handleRespond(id: string, decision: 'accepted' | 'declined') {
    setBusyId(id);
    try {
      await respondToRequest(id, decision);
      toast(decision === 'accepted' ? 'Request accepted. They’re now in Connections.' : 'Request declined.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update that request. Try again.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(id: string) {
    setBusyId(id);
    try {
      await cancelRequest(id);
      toast('Request cancelled.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not cancel that request. Try again.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  function card(r: ConnectionRequest, inHistory: boolean) {
    const other = state.members[tab === 'incoming' ? r.fromId : r.toId];
    if (!other) return null;
    const busy = busyId === r.id;
    const at = inHistory ? r.updatedAtIso : r.createdAtIso;
    return (
      <div className={`req-card${inHistory ? ' req-card-static req-card-past' : ''}`} key={r.id}>
        <Link href={`/portal/professionals/${other.id}`}>
          <Avatar name={other.name} initials={other.initials} color={other.avatarColor} imageUrl={other.avatarUrl} size={inHistory ? 'sm' : 'md'} />
        </Link>
        <div className="req-card-body">
          <div className="req-card-top">
            <Link href={`/portal/professionals/${other.id}`} className="req-card-name">{other.name}</Link>
            {/* "Not available" is the sender's wording; the person who declined just sees "Declined". */}
            {inHistory && <StatusPill status={r.status} label={tab === 'incoming' && r.status === 'declined' ? 'Declined' : undefined} />}
          </div>
          <div className="req-card-sub">
            {other.role ? `${other.role} · ${other.company}` : other.headline} &middot;{' '}
            <time dateTime={at}>{shortTime(at, now)}</time>
          </div>
          {inHistory ? (
            <p className="req-card-msg">{historyNote(r, tab)}</p>
          ) : (
            <>
              <div className="req-card-tags"><span>{REQUEST_TYPE_LABELS[r.requestType]}</span></div>
              {r.message && <p className="req-card-msg">&ldquo;{r.message}&rdquo;</p>}
              <div className="req-card-actions">
                {tab === 'incoming' ? (
                  <>
                    <button className="btn-primary btn-sm" onClick={() => handleRespond(r.id, 'accepted')} disabled={busy}>
                      <Check size={15} /> Accept
                    </button>
                    <button className="btn-outline btn-sm" onClick={() => handleRespond(r.id, 'declined')} disabled={busy}>
                      <X size={15} /> Decline
                    </button>
                  </>
                ) : (
                  <button className="btn-ghost danger" onClick={() => handleCancel(r.id)} disabled={busy}>
                    <Ban size={15} /> Cancel request
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="portal-page-head">
        <h1>Requests</h1>
        <p>
          Requests waiting on an answer. Declines are private, you&apos;ll never be asked for a reason, and requests with no
          reply after 30 days expire on their own.
        </p>
      </div>

      <div className="tabs" role="tablist">
        {(['incoming', 'outgoing'] as const).map(t => {
          const count = countFor(t);
          return (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => selectTab(t)}>
              {t === 'incoming' ? 'Incoming' : 'Outgoing'} {count > 0 && <span className="count">{count}</span>}
            </button>
          );
        })}
      </div>

      {pending.length === 0 ? (
        <div className="empty-state compact">
          <Inbox className="empty-state-icon" aria-hidden="true" />
          <span>{tab === 'incoming' ? 'No requests waiting on you.' : 'No requests waiting on a reply.'}</span>
          {tab === 'outgoing' && (
            <div className="empty-state-actions"><Link href="/portal/discover" className="btn-outline btn-sm">Browse Discover</Link></div>
          )}
        </div>
      ) : (
        <div className="req-list">{pending.map(r => card(r, false))}</div>
      )}

      {history.length > 0 && (
        <section className="req-history">
          <button
            type="button"
            className="req-history-toggle"
            aria-expanded={historyOpen}
            aria-controls="req-history-list"
            onClick={() => setHistoryOpen(o => !o)}
          >
            <ChevronDown size={16} aria-hidden="true" className={historyOpen ? 'open' : ''} />
            History <span className="count">{history.length}</span>
          </button>
          {historyOpen && (
            <div className="req-list" id="req-history-list">{history.map(r => card(r, true))}</div>
          )}
        </section>
      )}
    </>
  );
}
