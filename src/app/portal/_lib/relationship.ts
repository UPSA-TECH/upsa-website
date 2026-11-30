import type { Connection, ConnectionRequest, Member } from './types';

export type Relationship =
  | { kind: 'self' }
  | { kind: 'connected'; connection: Connection }
  | { kind: 'incoming'; request: ConnectionRequest }
  | { kind: 'outgoing'; request: ConnectionRequest }
  | { kind: 'none' };

// Mirrors what the backend will actually allow: an active connection in
// either direction, or any pending request in either direction, blocks a new
// request. Declined/cancelled requests and cancelled connections don't - those
// people can be asked again - so only live rows are looked at, never "the
// first request found", which could be an old declined one.
export function relationshipWith(
  memberId: string,
  currentUserId: string,
  requests: ConnectionRequest[],
  connections: Connection[]
): Relationship {
  if (memberId === currentUserId) return { kind: 'self' };
  const connection = connections.find(
    c => c.status === 'active' && c.memberIds.includes(memberId) && c.memberIds.includes(currentUserId)
  );
  if (connection) return { kind: 'connected', connection };
  const pending = requests.filter(r => r.status === 'pending');
  const incoming = pending.find(r => r.fromId === memberId && r.toId === currentUserId);
  if (incoming) return { kind: 'incoming', request: incoming };
  const outgoing = pending.find(r => r.fromId === currentUserId && r.toId === memberId);
  if (outgoing) return { kind: 'outgoing', request: outgoing };
  return { kind: 'none' };
}

export const profileHref = (memberId: string) => `/portal/professionals/${memberId}`;

/** "Product Manager at Google", or "Computer Science at UIC" for a student. */
export function roleLine(m: Pick<Member, 'role' | 'company' | 'major' | 'university' | 'headline'>): string {
  if (m.role && m.company) return `${m.role} at ${m.company}`;
  if (m.major && m.university) return `${m.major} at ${m.university}`;
  return m.role || m.company || m.major || m.university || m.headline;
}

export type MemberStatus = 'student' | 'working' | 'both';

export function memberStatus(m: Pick<Member, 'isProfessional' | 'currentlyStudying'>): MemberStatus {
  if (!m.isProfessional) return 'student';
  return m.currentlyStudying ? 'both' : 'working';
}

export type ContextLine = { kind: 'work' | 'student'; text: string };

/** "Works at Google" and/or "Student at UIC", depending on the member's status. */
export function contextLines(
  m: Pick<Member, 'isProfessional' | 'currentlyStudying' | 'company' | 'university' | 'major'>
): ContextLine[] {
  const company = m.company?.trim();
  const university = m.university?.trim();
  const major = m.major?.trim();
  const status = memberStatus(m);
  const lines: ContextLine[] = [];
  if (status !== 'student' && company) lines.push({ kind: 'work', text: `Works at ${company}` });
  if (status === 'both' && university) {
    lines.push({ kind: 'student', text: major ? `Studying ${major} at ${university}` : `Studying at ${university}` });
  }
  if (status === 'student' && university) lines.push({ kind: 'student', text: `Student at ${university}` });
  return lines;
}

export const mutualLabel = (count: number) =>
  count > 0 ? `${count} mutual connection${count === 1 ? '' : 's'}` : '';
