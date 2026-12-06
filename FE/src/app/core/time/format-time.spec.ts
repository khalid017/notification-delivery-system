import { formatRelative, formatUtc, formatUtcTime } from './format-time';

describe('format-time', () => {
  const now = Date.parse('2026-11-26T14:22:10Z');
  const ago = (milliseconds: number) => new Date(now - milliseconds).toISOString();

  it('formats relative times from "just now" to days', () => {
    expect(formatRelative(ago(3_000), now)).toBe('just now');
    expect(formatRelative(ago(12_000), now)).toBe('12s ago');
    expect(formatRelative(ago(5 * 60_000 + 30_000), now)).toBe('5m ago');
    expect(formatRelative(ago(3 * 3_600_000 + 60_000), now)).toBe('3h ago');
    expect(formatRelative(ago(4 * 86_400_000), now)).toBe('4d ago');
  });

  it('shows the date from 30 days on', () => {
    expect(formatRelative('2026-10-01T09:00:00Z', now)).toBe('Oct 1, 2026');
  });

  it('treats a time slightly in the future (clock skew) as "just now"', () => {
    expect(formatRelative(ago(-5_000), now)).toBe('just now');
  });

  it('formats exact UTC date-times and times', () => {
    expect(formatUtc('2026-11-26T14:22:10.583Z')).toBe('Nov 26, 2026, 14:22:10 UTC');
    expect(formatUtc('2026-01-05T03:04:05Z')).toBe('Jan 5, 2026, 03:04:05 UTC');
    expect(formatUtcTime('2026-11-26T00:07:09Z')).toBe('00:07:09 UTC');
  });
});
