'use client';

import { BriefcaseBusiness, GraduationCap, Layers } from 'lucide-react';
import type { Education, Member, WorkExperience } from '../_lib/types';
import { memberStatus, type MemberStatus } from '../_lib/relationship';

export type StatusValues = {
  status: MemberStatus;
  university: string;
  major: string;
  gradYear: string;
  company: string;
  role: string;
  industry: string;
  // "YYYY-MM", only asked for when switching to student adds a past role.
  jobStartMonth: string;
};

const CHOICES: { value: MemberStatus; label: string; Icon: typeof GraduationCap }[] = [
  { value: 'student', label: 'Student', Icon: GraduationCap },
  { value: 'working', label: 'Working', Icon: BriefcaseBusiness },
  { value: 'both', label: 'Working and studying', Icon: Layers },
];

/** The education entry the graduation year lives on: the current one for their university. */
export function graduationEntry(education: Education[], university: string): Education | undefined {
  const school = university.trim().toLowerCase();
  const thisYear = new Date().getFullYear();
  return school
    ? education.find(e => e.school.trim().toLowerCase() === school && (e.currentlyStudying || (e.endYear ?? 0) > thisYear))
    : undefined;
}

/** The years a graduation year may be: last year up to six years ahead, as on the server. */
export function graduationYearRange() {
  const thisYear = new Date().getFullYear();
  return { min: thisYear - 1, max: thisYear + 6 };
}

const isCurrent = (job: WorkExperience) => job.currentlyWorking || !job.endDate;
const sameCompany = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Their current experience entry at this company, if there is one. */
export function currentJobAt(member: Member, company: string): WorkExperience | undefined {
  return company.trim() ? member.experience.find(job => isCurrent(job) && sameCompany(job.company, company)) : undefined;
}

export function initialStatusValues(member: Member): StatusValues {
  const unfinished = !member.isProfessional && !member.university && !member.major;
  // Pre-fills the job fields for someone switching back from student.
  const recentJob = member.experience.find(isCurrent) ?? member.experience[0];
  return {
    // Someone half-way through who only filled in a job is working.
    status: unfinished && (member.company || member.role) ? 'working' : memberStatus(member),
    university: member.university,
    major: member.major ?? '',
    gradYear: graduationEntry(member.education, member.university)?.endYear?.toString() ?? '',
    company: member.company || recentJob?.company || '',
    role: member.company ? member.role ?? '' : recentJob?.jobTitle ?? '',
    industry: member.industry ?? '',
    jobStartMonth: '',
  };
}

/** The first thing missing for the chosen status, or null when it's all there. */
export function validateStatus(v: StatusValues): string | null {
  const has = (s: string) => s.trim().length > 0;
  if (v.status !== 'student') {
    if (!has(v.company)) return 'Add your company.';
    if (!has(v.role)) return 'Add your job title.';
  }
  if (v.status !== 'working') {
    if (!has(v.university)) return 'Add your university.';
    if (!has(v.major)) return v.status === 'both' ? 'Add your degree or major.' : 'Add your major.';
  }
  if (v.status === 'student') {
    const year = Number(v.gradYear);
    const { min, max } = graduationYearRange();
    if (!v.gradYear.trim() || !Number.isInteger(year)) return 'Add your graduation year.';
    if (year < min || year > max) return `Graduation year must be from ${min} to ${max}.`;
  }
  return null;
}

/** Saving as a student moves their saved job to Work experience as a past role. */
export function movesJob(member: Member, v: StatusValues): boolean {
  return member.isProfessional && v.status === 'student' && Boolean(member.company?.trim());
}

/** No experience entry to end, so one gets created and its start date is asked for. */
export function needsJobStart(member: Member, v: StatusValues): boolean {
  return movesJob(member, v) && !currentJobAt(member, member.company ?? '');
}

/** Profile fields to send for the chosen status. */
export function statusPayload(v: StatusValues, member: Member) {
  if (v.status === 'student') {
    return {
      isProfessional: false,
      currentlyStudying: true,
      university: v.university,
      major: v.major,
      company: '',
      role: '',
      referralsAvailable: false,
      graduationYear: Number(v.gradYear),
      ...(needsJobStart(member, v) && v.jobStartMonth ? { jobStartedOn: `${v.jobStartMonth}-01` } : {}),
    };
  }
  return {
    isProfessional: true,
    currentlyStudying: v.status === 'both',
    company: v.company,
    role: v.role,
    industry: v.industry,
    university: v.university,
    ...(v.status === 'both' ? { major: v.major } : {}),
  };
}

/**
 * "What best describes you right now?" and the fields that answer needs.
 * Used in onboarding and at the top of Edit profile.
 */
export default function StatusFields({
  idPrefix,
  member,
  values,
  onChange,
}: {
  idPrefix: string;
  member: Member;
  values: StatusValues;
  onChange: (patch: Partial<StatusValues>) => void;
}) {

  const id = (name: string) => `${idPrefix}-${name}`;
  const field = (
    name: keyof StatusValues,
    label: string,
    placeholder: string,
    extra?: { hint?: string; type?: string; min?: number; max?: number }
  ) => (
    <div className="field">
      <label htmlFor={id(name)}>
        {label}
        {extra?.hint && <span className="hint" style={{ fontWeight: 400 }}> ({extra.hint})</span>}
      </label>
      <input
        id={id(name)}
        type={extra?.type ?? 'text'}
        inputMode={extra?.type === 'number' ? 'numeric' : undefined}
        min={extra?.min}
        max={extra?.max}
        value={values[name]}
        onChange={e => onChange({ [name]: e.target.value })}
        placeholder={placeholder}
      />
    </div>
  );

  const job = (
    <>
      <div className="field-row">
        {field('company', 'Company', 'e.g. Microsoft')}
        {field('role', 'Job title', 'e.g. Software Engineer')}
      </div>
      {field('industry', 'Industry', 'e.g. Technology', { hint: 'optional' })}
    </>
  );

  return (
    <>
      <fieldset className="type-choice-field kind-choice">
        <legend>What best describes you right now?</legend>
        <div className="type-choice-group">
          {CHOICES.map(({ value, label, Icon }) => (
            <label key={value} className={`type-choice${values.status === value ? ' active' : ''}`}>
              <input
                type="radio"
                name={id('status')}
                checked={values.status === value}
                onChange={() => onChange({ status: value })}
              />
              <Icon size={16} aria-hidden="true" /> {label}
            </label>
          ))}
        </div>
        {movesJob(member, values) && (
          <p className="hint status-note">Your current job will move to your Work experience as a past role, ending today.</p>
        )}
      </fieldset>

      {values.status === 'student' && (
        <>
          <div className="field-row">
            {field('university', 'University', 'e.g. UCF')}
            {field('major', 'Major', 'e.g. Computer Science')}
          </div>
          {field('gradYear', 'Graduation year', `${graduationYearRange().min + 2}`, { type: 'number', ...graduationYearRange() })}
          {needsJobStart(member, values) && (
            <div className="field">
              <label htmlFor={id('job-start')}>
                When did you start at {member.company}?
                <span className="hint" style={{ fontWeight: 400 }}> (optional)</span>
              </label>
              <input
                id={id('job-start')}
                type="month"
                max={currentMonth()}
                value={values.jobStartMonth}
                onChange={e => onChange({ jobStartMonth: e.target.value })}
              />
            </div>
          )}
        </>
      )}

      {values.status === 'working' && (
        <>
          {job}
          {field('university', 'University', 'e.g. UCF', { hint: 'alma mater, optional' })}
        </>
      )}

      {values.status === 'both' && (
        <>
          {job}
          <div className="field-row">
            {field('university', 'University', 'e.g. UCF')}
            {field('major', 'Degree / major', 'e.g. MBA')}
          </div>
        </>
      )}
    </>
  );
}
