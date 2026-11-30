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
  // "YYYY-MM": when they started the job that saving adds to Work experience.
  jobStartMonth: string;
  // When they started the studies that saving adds to Education.
  studyStartYear: string;
};

const CHOICES: { value: MemberStatus; label: string; Icon: typeof GraduationCap }[] = [
  { value: 'student', label: 'Student', Icon: GraduationCap },
  { value: 'working', label: 'Working', Icon: BriefcaseBusiness },
  { value: 'both', label: 'Working and studying', Icon: Layers },
];

const MIN_START_YEAR = 1950;
const same = (a: string | undefined, b: string | undefined) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
const thisYear = () => new Date().getFullYear();

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** The education entry the graduation year lives on: the current one for their university. */
export function graduationEntry(education: Education[], university: string): Education | undefined {
  if (!university.trim()) return undefined;
  return education.find(e => same(e.school, university) && (e.currentlyStudying || (e.endYear ?? 0) > thisYear()));
}

/** The years a graduation year may be: last year up to six years ahead, as on the server. */
export function graduationYearRange() {
  return { min: thisYear() - 1, max: thisYear() + 6 };
}

const isCurrentJob = (job: WorkExperience) => job.currentlyWorking || !job.endDate;
const endedThisMonth = (job: WorkExperience) => Boolean(job.endDate?.startsWith(currentMonth()));

/** Their current experience entry at this company, if there is one. */
export function currentJobAt(member: Member, company: string): WorkExperience | undefined {
  return company.trim() ? member.experience.find(job => isCurrentJob(job) && same(job.company, company)) : undefined;
}

// Mirrors the server (serializers._sync_history): a switch keeps, ends or
// reopens entries it already has, and only adds one, which then needs a start
// date, when there's nothing to reuse.
function history(member: Member, v: StatusValues) {
  const first = !member.isProfessional && !member.currentlyStudying;
  const wasWorking = !first && member.isProfessional;
  const wasStudying = !first && (!member.isProfessional || member.currentlyStudying);
  const nowWorking = v.status !== 'student';
  const nowStudying = v.status !== 'working';
  const hasJobAt = (company: string) =>
    member.experience.some(job => same(job.company, company) && (isCurrentJob(job) || endedThisMonth(job)));
  const hasStudyAt = (school: string) =>
    Boolean(graduationEntry(member.education, school)) ||
    member.education.some(
      e => same(e.school, school) && !e.currentlyStudying && e.endYear === thisYear() && (!v.major.trim() || same(e.fieldOfStudy, v.major))
    );

  const movesJob = wasWorking && !nowWorking && Boolean(member.company?.trim());
  const switchedJob = wasWorking && nowWorking && !same(member.company, v.company);
  const startsJob = nowWorking && Boolean(v.company.trim()) && (!wasWorking || switchedJob);
  const switchedSchool = wasStudying && nowStudying && !same(member.university, v.university);
  // A student's graduation year also adds their current education if it's missing.
  const startsStudy =
    nowStudying && Boolean(v.university.trim()) && (!wasStudying || switchedSchool || v.status === 'student');

  return {
    movesJob,
    // The company whose start date saving needs, or null.
    jobStartFor: movesJob && !hasJobAt(member.company ?? '') ? member.company ?? '' : startsJob && !hasJobAt(v.company) ? v.company : null,
    studyStartFor: startsStudy && !hasStudyAt(v.university) ? v.university : null,
  };
}

/** Saving as a student moves their current job to Work experience as a past role. */
export function movesJob(member: Member, v: StatusValues): boolean {
  return history(member, v).movesJob;
}

export function initialStatusValues(member: Member): StatusValues {
  const unfinished = !member.isProfessional && !member.university && !member.major;
  // Pre-fills the job fields for someone switching back from student.
  const recentJob = member.experience.find(isCurrentJob) ?? member.experience[0];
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
    studyStartYear: '',
  };
}

/** The first thing missing for the chosen status, or null when it's all there. */
export function validateStatus(v: StatusValues, member: Member): string | null {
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
  const { jobStartFor, studyStartFor } = history(member, v);
  if (jobStartFor !== null) {
    if (!v.jobStartMonth) return `Add when you started at ${jobStartFor.trim()}.`;
    if (v.jobStartMonth > currentMonth()) return 'Your start date can’t be in the future.';
  }
  if (studyStartFor !== null) {
    const start = Number(v.studyStartYear);
    if (!v.studyStartYear.trim() || !Number.isInteger(start)) return `Add the year you started at ${studyStartFor.trim()}.`;
    if (start < MIN_START_YEAR || start > thisYear() + 1) return 'Check the year you started.';
    if (v.status === 'student' && Number(v.gradYear) < start) return 'Graduation can’t be before you started.';
  }
  return null;
}

/** Profile fields to send for the chosen status. */
export function statusPayload(v: StatusValues, member: Member) {
  const { jobStartFor, studyStartFor } = history(member, v);
  const dates = {
    ...(jobStartFor !== null ? { jobStartedOn: `${v.jobStartMonth}-01` } : {}),
    ...(studyStartFor !== null ? { studyStartYear: Number(v.studyStartYear) } : {}),
  };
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
      ...dates,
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
    ...dates,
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
  const { movesJob: moving, jobStartFor, studyStartFor } = history(member, values);
  const id = (name: string) => `${idPrefix}-${name}`;
  const field = (
    name: keyof StatusValues,
    label: string,
    placeholder: string,
    extra?: { hint?: string; type?: string; min?: number; max?: number | string }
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
  const jobStart =
    jobStartFor !== null && field('jobStartMonth', `When did you start at ${jobStartFor.trim()}?`, '', { type: 'month', max: currentMonth() });
  const studyStart =
    studyStartFor !== null &&
    field('studyStartYear', `What year did you start at ${studyStartFor.trim()}?`, `${thisYear() - 2}`, {
      type: 'number',
      min: MIN_START_YEAR,
      max: thisYear() + 1,
    });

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
        {moving && (
          <p className="hint status-note">Your current job will move to your Work experience as a past role, ending today.</p>
        )}
      </fieldset>

      {values.status === 'student' && (
        <>
          <div className="field-row">
            {field('university', 'University', 'e.g. UCF')}
            {field('major', 'Major', 'e.g. Computer Science')}
          </div>
          <div className="field-row">
            {studyStart}
            {field('gradYear', 'Graduation year', `${graduationYearRange().min + 2}`, { type: 'number', ...graduationYearRange() })}
          </div>
          {jobStart}
        </>
      )}

      {values.status === 'working' && (
        <>
          {job}
          {jobStart}
          {field('university', 'University', 'e.g. UCF', { hint: 'alma mater, optional' })}
        </>
      )}

      {values.status === 'both' && (
        <>
          {job}
          {jobStart}
          <div className="field-row">
            {field('university', 'University', 'e.g. UCF')}
            {field('major', 'Degree / major', 'e.g. MBA')}
          </div>
          {studyStart}
        </>
      )}
    </>
  );
}
