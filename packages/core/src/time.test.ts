import { describe, expect, it } from 'vitest';
import { localMidnightUtcMs, monthKey, overlapShare, toIsoUtc, yearCalendar } from './time.ts';

describe('local calendar (Europe/Berlin)', () => {
  it('starts the year at local midnight (UTC+1 in winter)', () => {
    expect(toIsoUtc(localMidnightUtcMs(2023, 1, 1, 'Europe/Berlin'))).toBe('2022-12-31T23:00:00Z');
  });

  it('handles summer time (UTC+2)', () => {
    expect(toIsoUtc(localMidnightUtcMs(2025, 7, 1, 'Europe/Berlin'))).toBe('2025-06-30T22:00:00Z');
  });

  it('handles the DST switch day in March', () => {
    expect(toIsoUtc(localMidnightUtcMs(2025, 3, 30, 'Europe/Berlin'))).toBe('2025-03-29T23:00:00Z');
    expect(toIsoUtc(localMidnightUtcMs(2025, 3, 31, 'Europe/Berlin'))).toBe('2025-03-30T22:00:00Z');
  });

  it('assigns instants to local months', () => {
    const cal = yearCalendar(2025, 'Europe/Berlin');
    expect(cal.monthStartsMs).toHaveLength(13);
    expect(monthKey(cal, Date.parse('2025-01-31T22:59:00Z'))).toBe('2025-01');
    expect(monthKey(cal, Date.parse('2025-01-31T23:00:00Z'))).toBe('2025-02');
    expect(monthKey(cal, Date.parse('2025-12-31T22:00:00Z'))).toBe('2025-12');
  });

  it('computes overlap shares', () => {
    expect(overlapShare(0, 10, 5, 20)).toBe(0.5);
    expect(overlapShare(0, 10, 10, 20)).toBe(0);
    expect(overlapShare(0, 10, -5, 20)).toBe(1);
  });
});
