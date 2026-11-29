'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { usePortalData } from '../../_lib/PortalDataProvider';
import { useToast } from '../../_components/Toast';
import Avatar from '../../_components/Avatar';
import { ApiError } from '../../_lib/api';

export default function SettingsPage() {
  const { currentUser, state, updateProfile, setDeactivated, deleteAccount, unblockMember } = usePortalData();
  const { user } = useUser();
  const router = useRouter();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  async function handleUnblock(memberId: string, name: string) {
    setUnblockingId(memberId);
    try {
      await unblockMember(memberId);
      toast(`${name.split(' ')[0]} is unblocked.`, 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not unblock. Try again.', 'error');
    } finally {
      setUnblockingId(null);
    }
  }

  async function toggleOpenTo(field: 'mentoringAvailable' | 'referralsAvailable', value: boolean) {
    try {
      await updateProfile({ [field]: value });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not save that change. Try again.', 'error');
    }
  }

  async function handleDeactivate() {
    if (!window.confirm('Deactivate your account? Your profile will stop appearing in Discover.')) return;
    try {
      await setDeactivated(true);
      toast('Account deactivated.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not deactivate your account. Try again.', 'error');
    }
  }

  async function handleDeleteAccount() {
    if (
      !window.confirm(
        'Permanently delete your account? This removes your profile, connections, messages, resumes and photo. This cannot be undone.'
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      // Backend first: if this fails, nothing's gone and the user can retry.
      // Clerk's own account goes second and signs them out as part of it.
      await deleteAccount();
      await user?.delete();
      router.push('/');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not delete your account. Try again or contact us.', 'error');
      setDeleting(false);
    }
  }

  return (
    <div className="portal-narrow">
      <div className="portal-page-head">
        <h1>Settings</h1>
        <p>Control what other members can see and how you show up in Discover.</p>
      </div>

      <div className="settings-section">
        <h2>Account</h2>
        <p className="desc">Signed in as <strong>{user?.primaryEmailAddress?.emailAddress ?? '...'}</strong></p>
      </div>

      <div className="settings-section">
        <h2>Discoverability</h2>
        <p className="desc">
          {currentUser.onboardingComplete && currentUser.visible
            ? "Your profile is complete, so you're automatically visible in Discover."
            : <>Finish your profile from your <Link href="/portal/profile" className="text-link">Profile</Link> page to appear in Discover.</>}
        </p>
        <div className="settings-row" id="mentoring">
          <div className="copy">
            <strong>Open to mentoring</strong>
            <span>Shows a Mentoring pill on your profile, lists you under &ldquo;Open to mentoring&rdquo; in Discover, and lets members send you a mentorship request.</span>
          </div>
          <label className="switch">
            <input aria-label="Open to mentoring" type="checkbox" checked={currentUser.mentoringAvailable} onChange={e => toggleOpenTo('mentoringAvailable', e.target.checked)} />
            <span className="track" />
          </label>
        </div>
        {currentUser.isProfessional && (
          <div className="settings-row">
            <div className="copy">
              <strong>Open to referral conversations</strong>
              <span>Shown as a note on your profile and offered as a request reason. A referral is never guaranteed, this only signals you&apos;re open to the conversation.</span>
            </div>
            <label className="switch">
              <input aria-label="Open to referral conversations" type="checkbox" checked={currentUser.referralsAvailable} onChange={e => toggleOpenTo('referralsAvailable', e.target.checked)} />
              <span className="track" />
            </label>
          </div>
        )}
      </div>

      <div className="settings-section">
        <h2>Email notifications</h2>
        <p className="desc">We email you when someone sends you a connection request, accepts yours, or messages you. The email only says that something happened. It never includes what was written.</p>
        <div className="settings-row">
          <div className="copy">
            <strong>Email me about new activity</strong>
            <span>Message emails are sent at most once every 15 minutes per conversation.</span>
          </div>
          <label className="switch">
            <input
              aria-label="Email me about new activity"
              type="checkbox"
              checked={currentUser.emailNotifications}
              onChange={async e => {
                try {
                  await updateProfile({ emailNotifications: e.target.checked });
                } catch (err) {
                  toast(err instanceof ApiError ? err.message : 'Could not save that change. Try again.', 'error');
                }
              }}
            />
            <span className="track" />
          </label>
        </div>
      </div>

      <div className="settings-section">
        <h2>Privacy</h2>
        <p className="desc">These are built in and not something you need to manage.</p>
        <div className="settings-row">
          <div className="copy">
            <strong>Your email stays private</strong>
            <span>Other members never see your email address, even after a connection is accepted. They only see the profile details you add.</span>
          </div>
          <span className="switch"><input type="checkbox" defaultChecked disabled /><span className="track" /></span>
        </div>
        <div className="settings-row">
          <div className="copy">
            <strong>Resumes only go to who you send them to</strong>
            <span>Sent straight from your computer into a specific conversation - never stored on your profile or visible to anyone else.</span>
          </div>
          <span className="switch"><input type="checkbox" defaultChecked disabled /><span className="track" /></span>
        </div>
      </div>

      <div className="settings-section">
        <h2>Blocked members</h2>
        <p className="desc">
          People you&apos;ve blocked can&apos;t see your profile, send you requests or message you, and you won&apos;t see theirs.
          They aren&apos;t told. Unblocking doesn&apos;t restore a connection that ended; either of you can send a new request.
        </p>
        {state.blocked.length === 0 ? (
          <p className="desc">You haven&apos;t blocked anyone.</p>
        ) : (
          state.blocked.map(b => (
            <div className="settings-row" key={b.id}>
              <div className="blocked-member">
                <Avatar name={b.name} imageUrl={b.avatarUrl} size={40} />
                <strong>{b.name}</strong>
              </div>
              <button className="btn-outline" onClick={() => handleUnblock(b.id, b.name)} disabled={unblockingId === b.id}>
                {unblockingId === b.id ? 'Working…' : 'Unblock'}
              </button>
            </div>
          ))
        )}
      </div>

      <div className="settings-section danger-zone">
        <h2>Deactivate account</h2>
        <p className="desc">Your profile stops appearing in Discover. You can reactivate any time.</p>
        <button className="btn-outline btn-danger" onClick={handleDeactivate}>Deactivate account</button>
      </div>

      <div className="settings-section danger-zone">
        <h2>Delete account</h2>
        <p className="desc">
          Permanently removes your profile, education, experience, certifications, connections, requests, messages, resumes and
          photo from our systems, and deletes your sign-in account. There is no undo.
        </p>
        <button className="btn-outline btn-danger" onClick={handleDeleteAccount} disabled={deleting}>
          {deleting ? 'Deleting…' : 'Delete account permanently'}
        </button>
      </div>
    </div>
  );
}
