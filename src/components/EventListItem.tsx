// One row of the events list, shared by the public calendar's phone view and
// the portal's Home page.
import Link from 'next/link';
import '@/styles/event-list.css';

export const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

const EVENT_PALETTE = [
  '#2a7d4f',  // green
  '#b87d0e',  // yellow
  '#c95f1a',  // orange
  '#b84c8a',  // pink
  '#6b7268',  // gray
  '#1a6dbf',  // light blue
  '#7244b8',  // light purple
];

export function eventColor(slug: string): string {
  const n = slug.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return EVENT_PALETTE[n % EVENT_PALETTE.length];
}

// Read straight from the string: new Date('YYYY-MM-DD') is UTC and would
// show the day before for anyone west of Greenwich.
export function parseDay(iso: string): { y: number; m: number; d: number } | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return { y: +m[1], m: +m[2] - 1, d: +m[3] };
}

export type EventListEntry = {
  slug: string;
  title: string;
  date: string;
  location?: string;
  category?: string;
  time?: string;
  status?: 'upcoming' | 'past';
};

export default function EventListItem({
  event,
  onClick,
  href,
  showTime = false,
}: {
  event: EventListEntry;
  onClick?: () => void;
  href?: string;
  showTime?: boolean;
}) {
  const p = parseDay(event.date);
  const color = eventColor(event.slug);
  const isPast = event.status === 'past';
  const details = [showTime ? event.time : '', event.location].filter(Boolean).join(' · ');

  const body = (
    <>
      <div className="cli-date-col">
        <span className="cli-day">{p?.d}</span>
        <span className="cli-mon">{MONTHS[p?.m ?? 0]?.slice(0, 3)}</span>
      </div>
      <div className="cli-dot" style={{ background: isPast ? undefined : color }} />
      <div className="cli-body">
        {event.category && <span className="cli-cat" style={{ color: isPast ? undefined : color }}>{event.category}</span>}
        <span className="cli-title">{event.title}</span>
        {details && <span className="cli-loc">{details}</span>}
      </div>
      <span className="cli-arrow" aria-hidden="true">→</span>
    </>
  );

  const className = `cal-list-item${isPast ? ' cal-list-item--past' : ''}`;
  if (href) return <Link href={href} className={className}>{body}</Link>;
  return <button className={className} onClick={onClick} type="button">{body}</button>;
}
