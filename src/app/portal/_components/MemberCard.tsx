import type { ReactNode } from 'react';
import Link from 'next/link';
import type { Member } from '../_lib/types';
import { mutualLabel, profileHref, roleLine } from '../_lib/relationship';
import Avatar from './Avatar';
import ConnectButton from './ConnectButton';
import { ContextLines, OpenToLines } from './Pills';

/**
 * The one member card used on Home, Discover and Connections: photo on the
 * left, details on the right. The photo and name link to the profile.
 * `note` replaces the mutual connections line, and `footer` replaces the
 * Connect button.
 */
export default function MemberCard({
  member,
  note,
  footer,
  className = '',
}: {
  member: Member;
  note?: string;
  footer?: ReactNode;
  className?: string;
}) {
  const href = profileHref(member.id);

  return (
    <article className={`member-card ${className}`}>
      <Avatar name={member.name} imageUrl={member.avatarUrl} size={84} href={href} />
      <div className="member-card-body">
        <h3 className="member-card-name"><Link href={href}>{member.name}</Link></h3>
        <p className="member-card-sub">{member.headline?.trim() || roleLine(member)}</p>
        <ContextLines member={member} className="member-card-context" />
        <OpenToLines member={member} />
        <div className="member-card-foot">
          <span className="member-card-mutual">{note ?? mutualLabel(member.mutualCount)}</span>
          <div className="member-card-actions">{footer ?? <ConnectButton member={member} />}</div>
        </div>
      </div>
    </article>
  );
}
