import type { ReactNode } from 'react';
import Link from 'next/link';
import type { Member } from '../_lib/types';
import { profileHref, roleLine } from '../_lib/relationship';
import Avatar from './Avatar';
import ConnectButton from './ConnectButton';
import { MemberPills } from './Pills';

/**
 * The one member card used on Home suggestions, Discover and Connections.
 * The photo and name link to the profile. `note` replaces the "N mutual"
 * line, and `footer` replaces the Connect button.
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
  const mutual = member.mutualCount > 0 ? `${member.mutualCount} mutual` : '';

  return (
    <article className={`member-card ${className}`}>
      <Avatar name={member.name} imageUrl={member.avatarUrl} size={88} href={href} />
      <h3 className="member-card-name"><Link href={href}>{member.name}</Link></h3>
      <p className="member-card-sub">{roleLine(member)}</p>
      <p className="member-card-mutual">{note ?? mutual}</p>
      <MemberPills member={member} />
      <div className="member-card-foot">{footer ?? <ConnectButton member={member} />}</div>
    </article>
  );
}
