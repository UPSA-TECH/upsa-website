'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserSearch, Flag, MessageSquare, Ban } from 'lucide-react';
import { usePortalData } from '../../../_lib/PortalDataProvider';
import { useChatWidget } from '../../../_lib/ChatWidgetProvider';
import { ApiError } from '../../../_lib/api';
import { mutualLabel, relationshipWith, roleLine } from '../../../_lib/relationship';
import { formatMonth, monthRange } from '../../../_lib/dates';
import Avatar from '../../../_components/Avatar';
import StatusPill from '../../../_components/StatusPill';
import { ContextLines, OpenToLines } from '../../../_components/Pills';
import SendRequestModal from '../../../_components/SendRequestModal';
import { useToast } from '../../../_components/Toast';

export default function ProfessionalDetail({ id }: { id: string }) {
  const { state, currentUserId, loadMember, reportMember, respondToRequest, blockMember, unblockMember, isBlocked } = usePortalData();
  const { openChat, closeChat } = useChatWidget();
  const router = useRouter();
  const toast = useToast();
  const [blocking, setBlocking] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [responding, setResponding] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reported, setReported] = useState(false);
  const [reporting, setReporting] = useState(false);

  const professional = state.members[id];
  const blocked = isBlocked(id);

  useEffect(() => {
    if (professional || blocked) return;
    loadMember(id).then(member => {
      if (!member) setNotFound(true);
    });
  }, [id, professional, blocked, loadMember]);

  async function handleUnblock() {
    setBlocking(true);
    try {
      await unblockMember(id);
      toast('Unblocked.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not unblock. Try again.', 'error');
    } finally {
      setBlocking(false);
    }
  }

  // Profiles are hidden both ways while a block is in place - even one that's
  // still cached from before - so show the block itself, with the way out.
  if (blocked) {
    return (
      <div className="empty-state">
        <Ban className="empty-state-icon" aria-hidden="true" />
        <span>You&apos;ve blocked this member.</span>
        <p className="empty-state-note">You can&apos;t see each other&apos;s profiles or message each other.</p>
        <div className="empty-state-actions">
          <button className="btn-outline" onClick={handleUnblock} disabled={blocking}>
            {blocking ? 'Working…' : 'Unblock'}
          </button>
          <Link href="/portal/discover" className="btn-outline">Back to Discover</Link>
        </div>
      </div>
    );
  }

  if (!professional) {
    if (!notFound) return null;
    return (
      <div className="empty-state">
        <UserSearch className="empty-state-icon" aria-hidden="true" />
        <span>We couldn&apos;t find that profile.</span>
        <div className="empty-state-actions"><Link href="/portal/discover" className="btn-outline">Back to Discover</Link></div>
      </div>
    );
  }

  const relationship = relationshipWith(id, currentUserId, state.requests, state.connections);
  const firstName = professional.name.split(' ')[0];

  async function handleReport() {
    if (!window.confirm(`Report ${firstName}'s profile as fake or suspicious?`)) return;
    setReporting(true);
    try {
      await reportMember(id);
      setReported(true);
      toast('Reported. Thanks for flagging it.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not send that report. Try again.', 'error');
    } finally {
      setReporting(false);
    }
  }

  async function handleBlock() {
    if (
      !window.confirm(
        `Block ${firstName}? You won't see each other's profiles or be able to message each other, and any connection or request between you ends. ${firstName} won't be told. You can unblock them in Settings.`
      )
    ) {
      return;
    }
    setBlocking(true);
    try {
      const shared = state.connections.find(c => c.memberIds.includes(id) && c.memberIds.includes(currentUserId));
      await blockMember(id);
      if (shared) closeChat(shared.id);
      toast(`${firstName} is blocked. You can unblock them in Settings.`, 'success');
      router.push('/portal/discover');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not block. Try again.', 'error');
      setBlocking(false);
    }
  }

  async function handleRespond(requestId: string, decision: 'accepted' | 'declined') {
    setResponding(true);
    try {
      await respondToRequest(requestId, decision);
      toast(decision === 'accepted' ? `You're now connected with ${firstName}.` : 'Request declined.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update that request. Try again.', 'error');
    } finally {
      setResponding(false);
    }
  }

  let actions: React.ReactNode;
  switch (relationship.kind) {
    case 'self':
      actions = <Link href="/portal/profile" className="btn-outline">Edit your profile</Link>;
      break;
    case 'connected':
      actions = (
        <button className="btn-outline" onClick={() => openChat(relationship.connection.id)}>
          <MessageSquare size={15} /> Message
        </button>
      );
      break;
    case 'incoming':
      actions = (
        <>
          <span className="pf-detail-actions-note">{firstName} sent you a request.</span>
          <button className="btn-outline btn-quiet" disabled={responding} onClick={() => handleRespond(relationship.request.id, 'declined')}>
            Decline
          </button>
          <button className="btn-outline" disabled={responding} onClick={() => handleRespond(relationship.request.id, 'accepted')}>
            Accept
          </button>
        </>
      );
      break;
    case 'outgoing':
      actions = <StatusPill status="pending" />;
      break;
    case 'none':
      actions = <button className="btn-outline" onClick={() => setModalOpen(true)}>Connect</button>;
      break;
  }

  return (
    <div className="portal-narrow">
      <div className="pf-detail-head">
        <Avatar
          name={professional.name}
          imageUrl={professional.avatarUrl}
          size={128}
        />
        <div className="pf-detail-info">
          <h1>{professional.name}</h1>
          <div className="headline">{professional.headline?.trim() || roleLine(professional)}</div>
          <ContextLines member={professional} className="profile-context" />
          <div className="meta-line">
            {[professional.location, mutualLabel(professional.mutualCount)].filter(Boolean).join(' · ')}
          </div>
          <OpenToLines member={professional} emptyText={null} className="profile-open-to" />
        </div>
        <div className="pf-detail-actions">{actions}</div>
      </div>

      {relationship.kind !== 'self' && (
        <div className="pf-detail-safety">
          <button className="btn-ghost danger" onClick={handleReport} disabled={reported || reporting}>
            <Flag size={15} /> {reported ? 'Reported' : reporting ? 'Reporting…' : 'Report this profile'}
          </button>
          <button className="btn-ghost danger" onClick={handleBlock} disabled={blocking}>
            <Ban size={15} /> {blocking ? 'Blocking…' : `Block ${firstName}`}
          </button>
        </div>
      )}

      <div className="profile-stack">
        <div className="detail-card">
          <h3>About</h3>
          <p>{professional.bio}</p>
        </div>

        {professional.referralsAvailable && (
          <div className="detail-card">
            <h3>Referrals</h3>
            <p className="hint">
              {firstName} is open to referral conversations. A referral is never guaranteed. It&apos;s entirely {firstName}&apos;s discretion.
            </p>
          </div>
        )}

        {professional.experience.length > 0 && (
          <div className="detail-card">
            <h3>Experience</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {professional.experience.map(exp => (
                <div key={exp.id} className="entry-row">
                  <div>
                    <strong>{exp.jobTitle}</strong>
                    <div className="sub">{exp.company}{exp.employmentType ? ` · ${exp.employmentType}` : ''}</div>
                    <div className="sub">{monthRange(exp.startDate, exp.endDate, exp.currentlyWorking)}</div>
                    {exp.description && <p style={{ marginTop: 6, fontSize: 13 }}>{exp.description}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {professional.education.length > 0 && (
          <div className="detail-card">
            <h3>Education</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {professional.education.map(edu => (
                <div key={edu.id} className="entry-row">
                  <div>
                    <strong>{edu.school}</strong>
                    {(edu.degree || edu.fieldOfStudy) && <div className="sub">{[edu.degree, edu.fieldOfStudy].filter(Boolean).join(', ')}</div>}
                    <div className="sub">{edu.startYear ?? ''}{edu.startYear || edu.endYear ? ' - ' : ''}{edu.currentlyStudying ? (edu.endYear ? `${edu.endYear} (expected)` : 'Present') : edu.endYear ?? ''}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {professional.certifications.length > 0 && (
          <div className="detail-card">
            <h3>Licenses &amp; certifications</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {professional.certifications.map(cert => (
                <div key={cert.id} className="entry-row">
                  <div>
                    <strong>{cert.name}</strong>
                    {cert.issuingOrganization && <div className="sub">{cert.issuingOrganization}</div>}
                    {cert.issueDate && <div className="sub">Issued {formatMonth(cert.issueDate)}{cert.expirationDate ? ` · Expires ${formatMonth(cert.expirationDate)}` : ''}</div>}
                    {cert.credentialUrl && <a href={cert.credentialUrl} target="_blank" rel="noopener noreferrer" className="text-link">View credential</a>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {professional.skills.length > 0 && (
          <div className="detail-card">
            <h3>Skills &amp; expertise</h3>
            <div className="skill-pills">
              {professional.skills.map(s => <span key={s}>{s}</span>)}
            </div>
          </div>
        )}
      </div>

      {modalOpen && (
        <SendRequestModal
          professional={professional}
          onClose={() => setModalOpen(false)}
          onSent={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
