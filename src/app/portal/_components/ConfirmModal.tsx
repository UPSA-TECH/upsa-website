'use client';

import { useEffect, useRef } from 'react';

export default function ConfirmModal({
  title,
  message,
  confirmLabel,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel();
    }
    document.addEventListener('keydown', onKeyDown);
    cancelRef.current?.focus();
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="modal-panel confirm-panel" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message">
        <div className="modal-head">
          <h2 id="confirm-title">{title}</h2>
          <button className="modal-close" onClick={onCancel} aria-label="Close">&times;</button>
        </div>
        <p id="confirm-message" className="confirm-message">{message}</p>
        <div className="modal-actions">
          <button ref={cancelRef} type="button" className="btn-outline btn-quiet" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn-outline" onClick={onConfirm} disabled={busy}>
            {busy ? 'Saving…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
