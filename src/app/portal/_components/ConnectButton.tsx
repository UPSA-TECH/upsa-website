'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePortalData } from '../_lib/PortalDataProvider';
import { useChatWidget } from '../_lib/ChatWidgetProvider';
import { relationshipWith } from '../_lib/relationship';
import type { Member } from '../_lib/types';
import SendRequestModal from './SendRequestModal';

/** The button on a member card. What it does depends on where the two of us already stand. */
export default function ConnectButton({ member }: { member: Member }) {
  const { state, currentUserId } = usePortalData();
  const { openChat } = useChatWidget();
  const [modalOpen, setModalOpen] = useState(false);
  const relationship = relationshipWith(member.id, currentUserId, state.requests, state.connections);

  switch (relationship.kind) {
    case 'self':
      return <Link href="/portal/profile" className="btn-outline">Your profile</Link>;
    case 'connected':
      return <button className="btn-outline" onClick={() => openChat(relationship.connection.id)}>Message</button>;
    case 'incoming':
      return <Link href="/portal/requests" className="btn-outline">Respond</Link>;
    case 'outgoing':
      return <button className="btn-outline" disabled>Pending</button>;
    case 'none':
      return (
        <>
          <button className="btn-outline" onClick={() => setModalOpen(true)}>Connect</button>
          {modalOpen && (
            <SendRequestModal professional={member} onClose={() => setModalOpen(false)} onSent={() => setModalOpen(false)} />
          )}
        </>
      );
  }
}
