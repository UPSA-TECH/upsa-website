'use client';

import { useEffect, useState } from 'react';

export type UpcomingEvent = {
  slug: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
  location: string;
};

type ApiEvent = UpcomingEvent & { status: 'upcoming' | 'past' };

// The public site's own events feed (src/app/api/events), not the portal
// backend. Fetched once per page load and shared by every caller.
let cached: Promise<UpcomingEvent[]> | null = null;

function fetchUpcoming(): Promise<UpcomingEvent[]> {
  cached ??= fetch('/api/events')
    .then(res => (res.ok ? (res.json() as Promise<ApiEvent[]>) : []))
    .then(events => events.filter(e => e.status === 'upcoming').sort((a, b) => a.date.localeCompare(b.date)))
    .catch(() => {
      cached = null;
      return [];
    });
  return cached;
}

/** The next UPSA events, soonest first. `null` while loading. */
export function useUpcomingEvents(limit: number): UpcomingEvent[] | null {
  const [events, setEvents] = useState<UpcomingEvent[] | null>(null);
  useEffect(() => {
    let live = true;
    fetchUpcoming().then(list => {
      if (live) setEvents(list.slice(0, limit));
    });
    return () => {
      live = false;
    };
  }, [limit]);
  return events;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Read straight from the string: new Date('YYYY-MM-DD') is UTC and would show
// the day before for anyone west of Greenwich.
export function eventMonthDay(date: string): { month: string; day: string } {
  const [, month, day] = date.split('-');
  return { month: MONTHS[Number(month) - 1] ?? '', day: String(Number(day)) };
}
