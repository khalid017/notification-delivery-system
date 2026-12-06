const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// All absolute times are shown in UTC, matching the API, so every user sees the same value.
const DATE = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** "just now", "12s ago", "5m ago", "3h ago", "4d ago", then the date ("Nov 26, 2026") from 30 days on. */
export function formatRelative(iso: string, now: number): string {
  const elapsed = now - Date.parse(iso);

  // Under 10 seconds, or in the future because of a small clock difference between server and browser.
  if (elapsed < 10 * SECOND) return 'just now';
  if (elapsed < MINUTE) return `${Math.floor(elapsed / SECOND)}s ago`;
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h ago`;
  if (elapsed < 30 * DAY) return `${Math.floor(elapsed / DAY)}d ago`;
  return DATE.format(new Date(iso));
}

/** "Nov 26, 2026, 14:22:10 UTC". */
export function formatUtc(iso: string): string {
  const date = new Date(iso);
  return `${DATE.format(date)}, ${TIME.format(date)} UTC`;
}

/** "14:22:10 UTC". */
export function formatUtcTime(iso: string): string {
  return `${TIME.format(new Date(iso))} UTC`;
}
