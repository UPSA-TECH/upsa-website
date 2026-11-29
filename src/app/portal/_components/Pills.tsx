import { REQUEST_TYPE_LABELS, type Member, type RequestType } from '../_lib/types';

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

export function RequestTypePill({ type }: { type: RequestType }) {
  return <span className={`tag${type === 'connect' ? ' neutral' : ''}`}>{REQUEST_TYPE_LABELS[type]}</span>;
}
