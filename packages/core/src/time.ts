// Local calendar periods (reporting years and months start at local midnight,
// e.g. Europe/Berlin) expressed as UTC instants. Data is stored in UTC.

const offsetCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = offsetCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    offsetCache.set(timeZone, f);
  }
  return f;
}

/** Offset of the time zone at a UTC instant, in milliseconds (local - UTC). */
export function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = formatter(timeZone).formatToParts(new Date(utcMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** UTC instant of local midnight at the start of the given local date. */
export function localMidnightUtcMs(year: number, month: number, day: number, timeZone: string): number {
  const guess = Date.UTC(year, month - 1, day);
  let result = guess - zoneOffsetMs(guess, timeZone);
  // second pass handles a DST switch between guess and result
  result = guess - zoneOffsetMs(result, timeZone);
  return result;
}

export function toIsoUtc(ms: number): string {
  return new Date(ms).toISOString().replace('.000Z', 'Z');
}

export function parseIsoUtc(iso: string): number {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new RangeError(`invalid timestamp: ${iso}`);
  return ms;
}

export interface YearCalendar {
  year: number;
  startMs: number;
  endMs: number;
  /** 13 boundaries: start of each local month plus the end of the year. */
  monthStartsMs: number[];
}

export function yearCalendar(year: number, timeZone: string): YearCalendar {
  const monthStartsMs: number[] = [];
  for (let m = 1; m <= 12; m++) monthStartsMs.push(localMidnightUtcMs(year, m, 1, timeZone));
  const endMs = localMidnightUtcMs(year + 1, 1, 1, timeZone);
  monthStartsMs.push(endMs);
  return { year, startMs: monthStartsMs[0]!, endMs, monthStartsMs };
}

/** 'YYYY-MM' of the local month that contains the instant (must lie inside the year). */
export function monthKey(cal: YearCalendar, ms: number): string {
  let m = 0;
  while (m < 11 && ms >= cal.monthStartsMs[m + 1]!) m++;
  return `${cal.year}-${String(m + 1).padStart(2, '0')}`;
}

/**
 * Share of a period [startMs, endMs) that lies inside [fromMs, toMs).
 * Used to pro-rate records that cross a year boundary.
 */
export function overlapShare(startMs: number, endMs: number, fromMs: number, toMs: number): number {
  const overlap = Math.min(endMs, toMs) - Math.max(startMs, fromMs);
  if (overlap <= 0) return 0;
  return overlap / (endMs - startMs);
}
