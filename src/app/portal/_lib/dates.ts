// Month/year values as the pickers use them: "YYYY-MM" for a month, a plain
// year number for a year. The API stores months as the first of the month
// ("YYYY-MM-01"). Everything here works on the strings themselves; parsing
// "2024-06-01" with new Date() would read it as UTC midnight and show May in
// the Americas.

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function thisYear(): number {
  return new Date().getFullYear();
}

/** The member's current month, in their own time zone. */
export function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** "2024-06" or "2024-06-15" -> "2024-06"; anything else -> "". */
export function toMonth(date: string | undefined | null): string {
  const m = /^(\d{4})-(\d{2})/.exec(date ?? '');
  return m ? `${m[1]}-${m[2]}` : '';
}

/** "2024-06" -> "2024-06-01", the date the API stores for a month. */
export function monthToDate(month: string): string {
  return `${month}-01`;
}

/**
 * The date to save for a picked month. A date saved with a specific day keeps
 * it unless its month changes, so editing an entry doesn't rewrite it.
 */
export function keepDay(month: string, saved: string | undefined): string {
  return saved && toMonth(saved) === month ? saved : monthToDate(month);
}

/** "2024-06" or "2024-06-01" -> "Jun 2024". */
export function formatMonth(date: string | undefined | null): string {
  const month = toMonth(date);
  if (!month) return '';
  const [year, m] = month.split('-');
  return `${MONTHS[Number(m) - 1]} ${year}`;
}

/** "2024-06" -> "June 2024", for screen readers. */
export function spokenMonth(month: string): string {
  const [year, m] = month.split('-');
  return `${FULL_MONTHS[Number(m) - 1]} ${year}`;
}

/** "Jun 2024 – Present", "Jun 2024 – Aug 2025", or "" when there's nothing to show. */
export function monthRange(start: string | undefined, end: string | undefined, current: boolean): string {
  const from = formatMonth(start);
  const to = current ? 'Present' : formatMonth(end);
  if (from && to) return `${from} – ${to}`;
  return from || to;
}
