'use client';

import { MessageSquareOff } from 'lucide-react';
import Link from 'next/link';
import { usePortalData } from '../../_lib/PortalDataProvider';
import { useChatWidget } from '../../_lib/ChatWidgetProvider';
import { profileHref } from '../../_lib/relationship';
import { byLatestMessage, shortTime, useNow } from '../../_lib/time';
import Avatar from '../../_components/Avatar';

export default function MessagesIndexPage() {
  const { state, currentUserId, isConnectionUnread, isBlocked } = usePortalData();
  const { openChat } = useChatWidget();
  const now = useNow();
  const connections = state.connections
    .filter(c => c.memberIds.includes(currentUserId) && !c.memberIds.some(id => id !== currentUserId && isBlocked(id)))
    .sort(byLatestMessage);

  return (
    <div className="portal-narrow">
      <div className="portal-page-head">
        <h1>Messages</h1>
        <p>Conversations with your connections. Opening one puts it in a window at the bottom of the screen, so you can keep browsing while you talk.</p>
      </div>

      {connections.length === 0 ? (
        <div className="empty-state">
          <MessageSquareOff className="empty-state-icon" aria-hidden="true" />
          <span>No conversations yet. They start once a connection is accepted.</span>
        </div>
      ) : (
        <div className="thread-list">
          {connections.map(c => {
            const otherId = c.memberIds.find(id => id !== currentUserId)!;
            const other = state.members[otherId];
            if (!other) return null;
            const last = c.lastMessage;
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
                    {last ? <>{last.senderId === currentUserId && 'You: '}{last.text}</> : 'Say hello'}
                  </button>
                </div>
                {last && <time className="thread-time" dateTime={last.createdAtIso}>{shortTime(last.createdAtIso, now)}</time>}
                {unread && <span className="unread-dot" aria-label="Unread" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
