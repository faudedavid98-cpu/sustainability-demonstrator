// Helpers for the demo data generator (AP6): seeded randomness, calendar, time zone.
// No dependencies, deterministic: the same seed always yields the same data.

/** Seeded PRNG (mulberry32). Returns a function yielding floats in [0, 1). */
export function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Approximately normal noise (Irwin-Hall with 6 draws), mean 0, sd 1. */
export function gauss(rand) {
  let s = 0;
  for (let i = 0; i < 6; i++) s += rand();
  return (s - 3) * Math.SQRT2;
}

export const HOUR_MS = 3600 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
export const utc = (y, m, d = 1, h = 0) => Date.UTC(y, m - 1, d, h);

/** Last Sunday of a month (1-based month), as UTC day-of-month. */
function lastSunday(year, month) {
  const last = new Date(Date.UTC(year, month, 0));
  return last.getUTCDate() - last.getUTCDay();
}

/** Offset of Europe/Berlin to UTC in hours for a UTC instant (EU DST rule). */
export function berlinOffset(ms) {
  const y = new Date(ms).getUTCFullYear();
  const start = utc(y, 3, lastSunday(y, 3), 1);
  const end = utc(y, 10, lastSunday(y, 10), 1);
  return ms >= start && ms < end ? 2 : 1;
}

/** Local wall-clock parts (Europe/Berlin) for a UTC instant. */
export function local(ms) {
  const d = new Date(ms + berlinOffset(ms) * HOUR_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    weekday: d.getUTCDay(), // 0 = Sunday
    dateKey: d.toISOString().slice(0, 10),
  };
}

/** Easter Sunday (Gregorian, Anonymous algorithm). */
function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(year, month, day);
}

/** Public holidays (nationwide plus Corpus Christi, as in most industrial states). */
export function holidays(year) {
  const e = easter(year);
  const rel = (days) => iso(e + days * DAY_MS).slice(0, 10);
  const fixed = (m, d) => `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return new Set([
    fixed(1, 1), rel(-2), rel(1), fixed(5, 1), rel(39), rel(50), rel(60),
    fixed(10, 3), fixed(11, 1), fixed(12, 25), fixed(12, 26),
  ]);
}

/**
 * Plant calendar: kind of day for production.
 * 'work' Mon-Fri, 'sat' Saturday half shift, 'off' Sunday, holiday or company holidays
 * (two weeks in August, 24 Dec to 1 Jan).
 */
export function dayKind(parts, holidaySet) {
  const { month, day, weekday, dateKey } = parts;
  if (holidaySet.has(dateKey)) return 'off';
  if ((month === 12 && day >= 24) || (month === 1 && day === 1)) return 'off';
  if (month === 8 && day >= 5 && day <= 16) return 'off';
  if (weekday === 0) return 'off';
  if (weekday === 6) return 'sat';
  return 'work';
}

/** Solar elevation sine for latitude 49 deg N at a UTC instant (simple model, enough for a demo). */
export function solarSine(ms, latDeg = 49, lonDeg = 9.2) {
  const d = new Date(ms);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  const doy = Math.floor((ms - start) / DAY_MS) + 1;
  const decl = (23.44 * Math.PI / 180) * Math.sin((2 * Math.PI * (284 + doy)) / 365);
  const solarHour = d.getUTCHours() + 0.5 + lonDeg / 15; // middle of the hour
  const ha = (Math.PI / 12) * (solarHour - 12);
  const lat = (latDeg * Math.PI) / 180;
  return Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
}

export const round = (x, digits = 1) => {
  const f = 10 ** digits;
  return Math.round(x * f) / f;
};
