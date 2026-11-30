import { BriefcaseBusiness, Check, GraduationCap } from 'lucide-react';
import { REQUEST_TYPE_LABELS, type Member, type RequestType } from '../_lib/types';
import { contextLines } from '../_lib/relationship';

/** What a member is open to. Renders nothing when they're open to neither. */
export function MemberPills({ member }: { member: Pick<Member, 'mentoringAvailable' | 'referralsAvailable'> }) {
  if (!member.mentoringAvailable && !member.referralsAvailable) return null;
  return (
    <div className="tag-row">
      {member.mentoringAvailable && <span className="tag">Mentoring</span>}
      {member.referralsAvailable && <span className="tag">Referrals</span>}
    </div>
  );
}

/**
 * The ticked "Open to ..." lines on member cards and profiles. `emptyText`
 * shows when they're open to neither; null shows nothing at all.
 */
export function OpenToLines({
  member,
  emptyText = 'Looking to connect',
  className = '',
}: {
  member: Pick<Member, 'mentoringAvailable' | 'referralsAvailable' | 'isProfessional'>;
  emptyText?: string | null;
  className?: string;
}) {
  const lines = [
    member.mentoringAvailable && 'Open to mentoring',
    // Students can't offer referrals, even if an old setting says otherwise.
    member.referralsAvailable && member.isProfessional && 'Open to referrals',
  ].filter((line): line is string => Boolean(line));
  if (lines.length === 0 && emptyText === null) return null;

  return (
    <div className={`open-to ${className}`}>
      {lines.length === 0 ? (
        <span className="open-to-none">{emptyText}</span>
      ) : (
        lines.map(line => (
          <span key={line} className="open-to-line">
            <Check size={14} strokeWidth={2.5} aria-hidden="true" />
            {line}
          </span>
        ))
      )}
    </div>
  );
}

/** "Works at X" / "Student at Y" lines with their icons, for cards and profiles. */
export function ContextLines({ member, className }: { member: Member; className: string }) {
  return contextLines(member).map(line => {
    const Icon = line.kind === 'work' ? BriefcaseBusiness : GraduationCap;
    return (
      <p key={line.text} className={className}>
        <Icon size={15} aria-hidden="true" />
        <span>{line.text}</span>
      </p>
    );
  });
}

export function RequestTypePill({ type }: { type: RequestType }) {
  return <span className={`tag${type === 'connect' ? ' neutral' : ''}`}>{REQUEST_TYPE_LABELS[type]}</span>;
}
