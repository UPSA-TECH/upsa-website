'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { PLACEHOLDER_NAME, usePortalData } from '../../_lib/PortalDataProvider';
import type { Education, WorkExperience, Certification } from '../../_lib/types';
import { ApiError } from '../../_lib/api';
import { roleLine } from '../../_lib/relationship';
import { formatMonth, monthRange } from '../../_lib/dates';
import Avatar from '../../_components/Avatar';
import { ContextLines, OpenToLines } from '../../_components/Pills';
import StatusFields, {
  initialStatusValues,
  statusPayload,
  validateStatus,
} from '../../_components/StatusFields';
import EducationModal from '../../_components/EducationModal';
import ExperienceModal from '../../_components/ExperienceModal';
import CertificationModal from '../../_components/CertificationModal';
import { useToast } from '../../_components/Toast';
import { Pencil, Camera, Plus, Trash2 } from 'lucide-react';

export default function ProfilePage() {
  const { currentUser, updateProfile, uploadAvatar, removeAvatar, removeEducation, removeExperience, removeCertification } = usePortalData();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [addingEducation, setAddingEducation] = useState(false);
  const [editingEducation, setEditingEducation] = useState<Education | null>(null);
  const [addingExperience, setAddingExperience] = useState(false);
  const [editingExperience, setEditingExperience] = useState<WorkExperience | null>(null);
  const [addingCertification, setAddingCertification] = useState(false);
  const [editingCertification, setEditingCertification] = useState<Certification | null>(null);

  async function handleDeleteEducation(id: string) {
    if (!window.confirm('Remove this education entry?')) return;
    try {
      await removeEducation(id);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not remove that. Try again.', 'error');
    }
  }
  async function handleDeleteExperience(id: string) {
    if (!window.confirm('Remove this experience entry?')) return;
    try {
      await removeExperience(id);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not remove that. Try again.', 'error');
    }
  }
  async function handleDeleteCertification(id: string) {
    if (!window.confirm('Remove this certification?')) return;
    try {
      await removeCertification(id);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not remove that. Try again.', 'error');
    }
  }

  const [name, setName] = useState(currentUser.name === PLACEHOLDER_NAME ? '' : currentUser.name);
  const [headline, setHeadline] = useState(currentUser.headline);
  const [bio, setBio] = useState(currentUser.bio);
  const [skillsText, setSkillsText] = useState(currentUser.skills.join(', '));
  const [location, setLocation] = useState(currentUser.location ?? '');
  const [statusValues, setStatusValues] = useState(() => initialStatusValues(currentUser));
  const [saving, setSaving] = useState(false);

  async function save() {
    const missing = validateStatus(statusValues, currentUser) ?? (location.trim() ? null : 'Add your location.');
    if (missing) {
      toast(missing, 'error');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        name,
        headline,
        bio,
        skills: skillsText.split(',').map(s => s.trim()).filter(Boolean),
        location,
        ...statusPayload(statusValues, currentUser),
      });
      toast('Profile saved.', 'success');
      setEditing(false);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not save your profile. Try again.', 'error');
    } finally {
      setSaving(false);
    }
  }

  // Saves straight away, like the same switches in Settings.
  async function toggleOpenTo(field: 'mentoringAvailable' | 'referralsAvailable', value: boolean) {
    try {
      await updateProfile({ [field]: value });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not save that change. Try again.', 'error');
    }
  }

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast('Please upload a JPG, PNG, or WEBP image.', 'error');
      e.target.value = '';
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast('Profile photos are limited to 20 MB.', 'error');
      e.target.value = '';
      return;
    }
    setPhotoBusy(true);
    try {
      await uploadAvatar(file);
      toast('Photo updated.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not upload that photo. Try again.', 'error');
    } finally {
      setPhotoBusy(false);
      e.target.value = '';
    }
  }

  async function handlePhotoRemove() {
    setPhotoBusy(true);
    try {
      await removeAvatar();
      toast('Photo removed.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not remove your photo. Try again.', 'error');
    } finally {
      setPhotoBusy(false);
    }
  }

  return (
    <div className="portal-narrow">
      <div className="profile-head">
        <Avatar
          name={currentUser.name}
          imageUrl={currentUser.avatarUrl}
          size={128}
        />
        <div className="profile-head-info">
          <h1>{currentUser.name}</h1>
          <div className="sub">{currentUser.headline || roleLine(currentUser)}</div>
          <ContextLines member={currentUser} className="profile-context" />
          {currentUser.location && <div className="meta-line">{currentUser.location}</div>}
          <OpenToLines
            member={currentUser}
            emptyText="Not open to mentoring or referrals right now"
            className="profile-open-to"
          />
          <div className="open-to-switches">
            <label className="open-to-switch">
              <span className="switch">
                <input
                  type="checkbox"
                  checked={currentUser.mentoringAvailable}
                  onChange={e => toggleOpenTo('mentoringAvailable', e.target.checked)}
                />
                <span className="track" />
              </span>
              Open to mentoring
            </label>
            {currentUser.isProfessional && (
              <label className="open-to-switch">
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={currentUser.referralsAvailable}
                    onChange={e => toggleOpenTo('referralsAvailable', e.target.checked)}
                  />
                  <span className="track" />
                </span>
                Open to referrals
              </label>
            )}
          </div>
          <p className="profile-head-note">This is what other members see when they view your profile.</p>
        </div>
        <div className="profile-head-actions">
          {!editing && (
            <button className="btn-outline" onClick={() => setEditing(true)}>
              <Pencil size={15} /> Edit profile
            </button>
          )}
          <Link href="/portal/settings" className="btn-outline btn-quiet">Settings</Link>
        </div>
      </div>

      {editing ? (
        <div className="detail-card">
          <h3>Edit details</h3>
          <StatusFields
            idPrefix="p"
            member={currentUser}
            values={statusValues}
            onChange={patch => setStatusValues(v => ({ ...v, ...patch }))}
          />

          <div className="field">
            <label>Profile photo</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <div className="avatar-edit-wrap">
                <Avatar name={currentUser.name} imageUrl={currentUser.avatarUrl} size={128} />
                <button type="button" className="avatar-edit-btn" onClick={() => photoInputRef.current?.click()} disabled={photoBusy} aria-label="Change profile photo">
                  <Camera size={16} />
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn-outline" onClick={() => photoInputRef.current?.click()} disabled={photoBusy}>
                  {photoBusy ? 'Working…' : currentUser.hasAvatar ? 'Replace photo' : 'Upload photo'}
                </button>
                {currentUser.hasAvatar && (
                  <button type="button" className="btn-ghost danger" onClick={handlePhotoRemove} disabled={photoBusy}>Remove photo</button>
                )}
              </div>
              <input ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handlePhotoPick} />
            </div>
            <span className="hint">JPG, PNG, or WEBP, up to 20 MB. Photo changes save right away, no need to click Save changes.</span>
          </div>
          <div className="field">
            <label htmlFor="p-name">Full name</label>
            <input id="p-name" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="p-headline">Headline <span className="hint" style={{ fontWeight: 400 }}>(shown right under your name)</span></label>
            <input
              id="p-headline"
              value={headline}
              onChange={e => setHeadline(e.target.value)}
              placeholder="e.g. CS Junior @ UCF, or Software Engineer @ Microsoft"
            />
          </div>
          <div className="field">
            <label htmlFor="p-location">Location</label>
            <input id="p-location" value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Seattle, WA" />
          </div>
          <div className="field">
            <label htmlFor="p-bio">About</label>
            <textarea id="p-bio" value={bio} onChange={e => setBio(e.target.value)} rows={4} maxLength={2000} />
            <span className="hint">Required to stay visible in Discover.</span>
          </div>
          <div className="field">
            <label htmlFor="p-skills">Skills &amp; interests <span className="hint" style={{ fontWeight: 400 }}>(comma separated)</span></label>
            <input id="p-skills" value={skillsText} onChange={e => setSkillsText(e.target.value)} />
          </div>

          <div className="modal-actions" style={{ justifyContent: 'flex-start' }}>
            <button className="btn-outline" onClick={save} disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            <button className="btn-outline btn-quiet" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="profile-stack">
          <div className="detail-card">
            <h3>About</h3>
            <p>{currentUser.bio}</p>
          </div>
          <div className="detail-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ marginBottom: 0 }}>Experience</h3>
              <button type="button" className="btn-ghost" onClick={() => setAddingExperience(true)}><Plus size={15} /> Add</button>
            </div>
            {currentUser.experience.length === 0 ? (
              <p style={{ color: 'var(--ink-3)', marginTop: 10 }}>None added yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
                {currentUser.experience.map(exp => (
                  <div key={exp.id} className="entry-row">
                    <div>
                      <strong>{exp.jobTitle}</strong>
                      <div className="sub">{exp.company}{exp.employmentType ? ` · ${exp.employmentType}` : ''}</div>
                      <div className="sub">{monthRange(exp.startDate, exp.endDate, exp.currentlyWorking)}</div>
                      {exp.description && <p style={{ marginTop: 6, fontSize: 13 }}>{exp.description}</p>}
                    </div>
                    <div className="entry-row-actions">
                      <button type="button" className="btn-icon" aria-label={`Edit ${exp.jobTitle} at ${exp.company}`} onClick={() => setEditingExperience(exp)}><Pencil size={15} aria-hidden="true" /></button>
                      <button type="button" className="btn-icon danger" aria-label={`Delete ${exp.jobTitle} at ${exp.company}`} onClick={() => handleDeleteExperience(exp.id)}><Trash2 size={15} aria-hidden="true" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="detail-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ marginBottom: 0 }}>Education</h3>
              <button type="button" className="btn-ghost" onClick={() => setAddingEducation(true)}><Plus size={15} /> Add</button>
            </div>
            {currentUser.education.length === 0 ? (
              <p style={{ color: 'var(--ink-3)', marginTop: 10 }}>None added yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
                {currentUser.education.map(edu => (
                  <div key={edu.id} className="entry-row">
                    <div>
                      <strong>{edu.school}</strong>
                      {(edu.degree || edu.fieldOfStudy) && <div className="sub">{[edu.degree, edu.fieldOfStudy].filter(Boolean).join(', ')}</div>}
                      <div className="sub">{edu.startYear ?? ''}{edu.startYear || edu.endYear ? ' - ' : ''}{edu.currentlyStudying ? (edu.endYear ? `${edu.endYear} (expected)` : 'Present') : edu.endYear ?? ''}</div>
                    </div>
                    <div className="entry-row-actions">
                      <button type="button" className="btn-icon" aria-label={`Edit ${edu.school}`} onClick={() => setEditingEducation(edu)}><Pencil size={15} aria-hidden="true" /></button>
                      <button type="button" className="btn-icon danger" aria-label={`Delete ${edu.school}`} onClick={() => handleDeleteEducation(edu.id)}><Trash2 size={15} aria-hidden="true" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="detail-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ marginBottom: 0 }}>Licenses &amp; certifications</h3>
              <button type="button" className="btn-ghost" onClick={() => setAddingCertification(true)}><Plus size={15} /> Add</button>
            </div>
            {currentUser.certifications.length === 0 ? (
              <p style={{ color: 'var(--ink-3)', marginTop: 10 }}>None added yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
                {currentUser.certifications.map(cert => (
                  <div key={cert.id} className="entry-row">
                    <div>
                      <strong>{cert.name}</strong>
                      {cert.issuingOrganization && <div className="sub">{cert.issuingOrganization}</div>}
                      {cert.issueDate && <div className="sub">Issued {formatMonth(cert.issueDate)}{cert.expirationDate ? ` · Expires ${formatMonth(cert.expirationDate)}` : ''}</div>}
                      {cert.credentialUrl && <a href={cert.credentialUrl} target="_blank" rel="noopener noreferrer" className="text-link">View credential</a>}
                    </div>
                    <div className="entry-row-actions">
                      <button type="button" className="btn-icon" aria-label={`Edit ${cert.name}`} onClick={() => setEditingCertification(cert)}><Pencil size={15} aria-hidden="true" /></button>
                      <button type="button" className="btn-icon danger" aria-label={`Delete ${cert.name}`} onClick={() => handleDeleteCertification(cert.id)}><Trash2 size={15} aria-hidden="true" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="detail-card">
            <h3>Skills &amp; interests</h3>
            <div className="skill-pills">
              {currentUser.skills.length ? currentUser.skills.map(s => <span key={s}>{s}</span>) : <span style={{ color: 'var(--ink-3)' }}>None added yet</span>}
            </div>
          </div>
          <div className="detail-card">
            <h3>Discoverability</h3>
            <div className="pf-card-avail">
              {currentUser.onboardingComplete && currentUser.visible ? (
                <span className="tag">Visible in Discover</span>
              ) : (
                <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>
                  {currentUser.visible ? 'Finish your profile to appear in Discover.' : 'Your account is deactivated - reactivate it in Settings to appear in Discover.'}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {(addingEducation || editingEducation) && (
        <EducationModal existing={editingEducation} onClose={() => { setAddingEducation(false); setEditingEducation(null); }} />
      )}
      {(addingExperience || editingExperience) && (
        <ExperienceModal existing={editingExperience} onClose={() => { setAddingExperience(false); setEditingExperience(null); }} />
      )}
      {(addingCertification || editingCertification) && (
        <CertificationModal existing={editingCertification} onClose={() => { setAddingCertification(false); setEditingCertification(null); }} />
      )}
    </div>
  );
}
