'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { PLACEHOLDER_NAME, usePortalData } from '../_lib/PortalDataProvider';
import { ApiError } from '../_lib/api';
import Avatar from '../_components/Avatar';
import BrandMark from '../_components/BrandMark';
import { useToast } from '../_components/Toast';
import StatusFields, {
  initialStatusValues,
  statusPayload,
  validateStatus,
} from '../_components/StatusFields';

const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function OnboardingPage() {
  const router = useRouter();
  const { currentUser, updateProfile, uploadAvatar } = usePortalData();
  const toast = useToast();
  const [step, setStep] = useState(() => {
    if (!currentUser.hasAvatar || !currentUser.name) return 1;
    return validateStatus(initialStatusValues(currentUser), currentUser) ? 2 : 3;
  });
  const [uploading, setUploading] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { user } = useUser();
  const [name, setName] = useState(currentUser.name === PLACEHOLDER_NAME ? (user?.fullName ?? '') : currentUser.name);
  const [statusValues, setStatusValues] = useState(() => initialStatusValues(currentUser));
  const [location, setLocation] = useState(currentUser.location ?? '');
  const [bio, setBio] = useState(currentUser.bio);
  const [skillsText, setSkillsText] = useState(currentUser.skills.join(', '));
  const [agreedToTerms, setAgreedToTerms] = useState(currentUser.termsAccepted);

  const statusProblem = validateStatus(statusValues, currentUser);
  const typeReady = statusProblem === null;
  const skills = skillsText.split(',').map(s => s.trim()).filter(Boolean);
  const canFinish = name.trim() && typeReady && bio.trim() && location.trim() && agreedToTerms;

  // Mirrors the backend's Profile.is_actually_complete() field set, for the
  // progress bar - photo, name, bio, location, and either type's fields.
  const progressUnits = [
    Boolean(currentUser.hasAvatar || previewUrl),
    Boolean(name.trim()),
    Boolean(bio.trim()),
    Boolean(location.trim()),
    typeReady,
  ];
  const progressPercent = Math.round((progressUnits.filter(Boolean).length / progressUnits.length) * 100);

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      toast('Please upload a JPG, PNG, or WEBP image.', 'error');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast('Profile photos are limited to 20 MB.', 'error');
      return;
    }
    setPreviewUrl(URL.createObjectURL(file));
    setUploading(true);
    try {
      await uploadAvatar(file);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not upload that photo. Try again.', 'error');
      setPreviewUrl(null);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function finish() {
    setFinishing(true);
    try {
      await updateProfile({
        name,
        ...statusPayload(statusValues, currentUser),
        bio,
        location,
        skills,
        acceptTerms: agreedToTerms,
      });
      router.push('/portal/dashboard');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not save your profile. Try again.', 'error');
    } finally {
      setFinishing(false);
    }
  }

  return (
    <div className="portal-guest">
      <header className="portal-guest-header">
        <span className="portal-guest-brand"><BrandMark /></span>
        <Link href="/portal" className="portal-guest-back">Save &amp; exit</Link>
      </header>

      <div className="portal-auth-wrap">
        <div className="portal-auth-card wide">
          <div className="onboarding-steps">
            <span className={step >= 1 ? 'done' : ''} />
            <span className={step >= 2 ? 'done' : ''} />
            <span className={step >= 3 ? 'done' : ''} />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
            </div>
            <span className="progress-label">{progressPercent}% complete</span>
          </div>

          {step === 1 && (
            <>
              <h1>Add a profile photo</h1>
              <p className="sub">Required so other members know who they&apos;re talking to. JPG, PNG, or WEBP, up to 20 MB.</p>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, margin: '10px 0 26px' }}>
                <Avatar
                  name={name || 'You'}
                  size={128}
                  imageUrl={previewUrl ?? currentUser.avatarUrl}
                />
                <button type="button" className="btn-outline" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                  {uploading ? 'Uploading…' : currentUser.hasAvatar || previewUrl ? 'Replace photo' : 'Choose photo'}
                </button>
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handlePhotoPick} />
              </div>

              <div className="field">
                <label htmlFor="name">Full name</label>
                <input id="name" value={name} onChange={e => setName(e.target.value)} />
              </div>

              <button
                className="btn-outline btn-block"
                onClick={() => setStep(2)}
                disabled={(!currentUser.hasAvatar && !previewUrl) || !name.trim()}
              >
                Continue
              </button>
              {(!currentUser.hasAvatar && !previewUrl) || !name.trim() ? (
                <p className="hint" style={{ marginTop: 10, textAlign: 'center' }}>A photo and your name are required to continue.</p>
              ) : null}
            </>
          )}

          {step === 2 && (
            <>
              <h1>About you</h1>
              <p className="sub">This decides what shows on your card, so members can find you right away.</p>

              <StatusFields
                idPrefix="ob"
                member={currentUser}
                values={statusValues}
                onChange={patch => setStatusValues(v => ({ ...v, ...patch }))}
              />

              {statusProblem && <p className="hint" style={{ marginBottom: 14 }}>{statusProblem}</p>}

              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn-outline btn-quiet" onClick={() => setStep(1)}>Back</button>
                <button className="btn-outline" style={{ flex: 1 }} onClick={() => setStep(3)} disabled={!typeReady}>
                  Continue
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h1>Tell people about yourself</h1>
              <p className="sub">A short bio and your location so members know why and where to reach out.</p>

              <div className="field">
                <label htmlFor="bio">Bio</label>
                <textarea id="bio" value={bio} onChange={e => setBio(e.target.value)} rows={4} maxLength={2000} placeholder="A couple sentences about your background and what you're looking for or can help with." />
              </div>
              <div className="field">
                <label htmlFor="location">Location</label>
                <input id="location" value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Seattle, WA" />
              </div>
              <div className="field">
                <label htmlFor="skills">Skills &amp; interests <span className="hint" style={{ fontWeight: 400 }}>(optional, comma separated)</span></label>
                <input id="skills" value={skillsText} onChange={e => setSkillsText(e.target.value)} placeholder="e.g. React, Product Management, Finance" />
              </div>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, margin: '18px 0', cursor: 'pointer' }}>
                <input type="checkbox" checked={agreedToTerms} onChange={e => setAgreedToTerms(e.target.checked)} style={{ marginTop: 3 }} />
                <span className="sub" style={{ margin: 0 }}>
                  I agree to the <Link href="/terms" target="_blank" className="text-link">Terms of Service</Link> and{' '}
                  <Link href="/privacy" target="_blank" className="text-link">Privacy Policy</Link>.
                </span>
              </label>

              {!canFinish && (bio.trim() || location.trim()) && (
                <p className="hint" style={{ marginBottom: 14 }}>A bio, your location, and agreeing to the terms are all required.</p>
              )}

              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn-outline btn-quiet" onClick={() => setStep(2)}>Back</button>
                <button className="btn-outline" style={{ flex: 1 }} onClick={finish} disabled={!canFinish || finishing}>
                  {finishing ? 'Finishing…' : 'Finish setup'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
