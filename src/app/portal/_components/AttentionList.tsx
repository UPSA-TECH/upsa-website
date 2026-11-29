'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCheck } from 'lucide-react';
import { usePortalData } from '../_lib/PortalDataProvider';
import { useChatWidget } from '../_lib/ChatWidgetProvider';
import { ApiError } from '../_lib/api';
import { shortTime, useNow } from '../_lib/time';
import type { Connection, ConnectionRequest } from '../_lib/types';
import Avatar from './Avatar';
import { useToast } from './Toast';

export type AttentionItem =
  | { kind: 'request'; at: string; request: ConnectionRequest }
  | { kind: 'message'; at: string; connection: Connection };

/** What's waiting on me, newest first: requests to answer and conversations I haven't read. */
export function useAttentionItems(): AttentionItem[] {
  const { state, currentUserId, isConnectionUnread } = usePortalData();
  return [
    ...state.requests
      .filter(r => r.toId === currentUserId && r.status === 'pending')
      .map(request => ({ kind: 'request' as const, at: request.createdAtIso, request })),
    ...state.connections
      .filter(c => c.memberIds.includes(currentUserId) && c.status === 'active' && c.lastMessage && isConnectionUnread(c.id))
      .map(connection => ({ kind: 'message' as const, at: connection.lastMessage!.createdAtIso, connection })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

function requestLabel(r: ConnectionRequest, name: string): string {
  return r.requestType === 'referral' ? `${name} asked you for a referral` : `${name} asked to connect`;
}

/**
 * The list behind the dashboard's "Needs your attention" card and the top
 * bar's notifications dropdown. `onNavigate` lets the dropdown close itself
 * when a row takes the member somewhere.
 */
export default function AttentionList({
  items,
  limit,
  onNavigate,
}: {
  items: AttentionItem[];
  limit?: number;
  onNavigate?: () => void;
}) {
  const { state, currentUserId, respondToRequest } = usePortalData();
  const { openChat } = useChatWidget();
  const toast = useToast();
  const now = useNow();
  const [respondingId, setRespondingId] = useState<string | null>(null);

  async function handleRespond(requestId: string, decision: 'accepted' | 'declined') {
    setRespondingId(requestId);
    try {
      await respondToRequest(requestId, decision);
      toast(decision === 'accepted' ? 'Request accepted.' : 'Request declined.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update that request. Try again.', 'error');
    } finally {
      setRespondingId(null);
    }
  }

  if (items.length === 0) {
    return (
      <div className="attention-empty">
        <CheckCheck size={18} aria-hidden="true" />
        <div>
          <strong>You&apos;re all caught up</strong>
          <Link href="/portal/discover" className="text-link" onClick={onNavigate}>Find someone new in Discover &rarr;</Link>
        </div>
      </div>
    );
  }

  const shown = limit ? items.slice(0, limit) : items;
  return (
    <ul className="attention-list">
      {shown.map(item => {
        if (item.kind === 'request') {
          const r = item.request;
          const other = state.members[r.fromId];
          if (!other) return null;
          const busy = respondingId === r.id;
          return (
            <li className="attention-row" key={`r${r.id}`}>
              <Avatar name={other.name} initials={other.initials} color={other.avatarColor} imageUrl={other.avatarUrl} size="sm" />
              <div className="attention-row-body">
                <Link href={`/portal/professionals/${other.id}`} className="attention-row-title" onClick={onNavigate}>
                  {requestLabel(r, other.name)}
                </Link>
                <time className="attention-row-time" dateTime={r.createdAtIso}>{shortTime(r.createdAtIso, now)}</time>
              </div>
              <div className="attention-row-actions">
                <button className="btn-primary btn-sm" disabled={busy} onClick={() => handleRespond(r.id, 'accepted')}>Accept</button>
                <button className="btn-outline btn-sm" disabled={busy} onClick={() => handleRespond(r.id, 'declined')}>Decline</button>
              </div>
            </li>
          );
        }
        const c = item.connection;
        const other = state.members[c.memberIds.find(id => id !== currentUserId)!];
        if (!other) return null;
        return (
          <li key={`c${c.id}`}>
            <button
              type="button"
              className="attention-row attention-row-button"
              onClick={() => {
                openChat(c.id);
                onNavigate?.();
              }}
            >
              <Avatar name={other.name} initials={other.initials} color={other.avatarColor} imageUrl={other.avatarUrl} size="sm" />
              <div className="attention-row-body">
                <span className="attention-row-title">
                  {other.name}
                  <span className="thread-item-unread-dot" aria-label="Unread" />
                </span>
                <span className="attention-row-preview">{c.lastMessage!.text}</span>
              </div>
              <time className="attention-row-time" dateTime={item.at}>{shortTime(item.at, now)}</time>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
