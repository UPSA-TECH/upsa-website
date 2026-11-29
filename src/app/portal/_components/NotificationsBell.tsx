'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import AttentionList, { useAttentionItems } from './AttentionList';

/**
 * The top bar's bell: pending incoming requests (answerable inline) and
 * unread conversations (open the chat). Shares its rows with the
 * dashboard's "Needs your attention" card.
 */
export default function NotificationsBell() {
  const items = useAttentionItems();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const count = items.length;

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const close = () => setOpen(false);
  const label = count === 0 ? 'Notifications' : `Notifications, ${count} new`;

  return (
    <div className="notif" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="notif-button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
      >
        <Bell size={18} strokeWidth={2} aria-hidden="true" />
        {count > 0 && <span className="notif-badge" aria-hidden="true">{count > 9 ? '9+' : count}</span>}
      </button>
      {open && (
        <div className="notif-pop" role="dialog" aria-label="Notifications">
          <div className="notif-pop-head">
            <span>Notifications</span>
            {count > 0 && <span className="notif-pop-count">{count} new</span>}
          </div>
          <div className="notif-pop-body">
            <AttentionList items={items} onNavigate={close} />
          </div>
          <div className="notif-pop-foot">
            <Link href="/portal/requests" onClick={close}>All requests</Link>
            <Link href="/portal/messages" onClick={close}>All messages</Link>
          </div>
        </div>
      )}
    </div>
  );
}
