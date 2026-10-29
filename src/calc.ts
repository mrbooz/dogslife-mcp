/* The maths of the two website calculators, ported 1:1 from content/tools/puppy-potty-schedule.js and
   content/tools/puppy-sleep-calculator.js (rules and sources are in those files' header comments).
   test/parity.test.js runs both the browser scripts and this port over every age and requires identical output:
   change the maths in both places or that test fails. */

export const WPM = 52.143 / 12; // weeks per month

export function toMin(v: string | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v || '');
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
}
const pad = (n: number) => (n < 10 ? '0' : '') + n;
export function fmt(min: number): string {
  min = Math.round(min); min = ((min % 1440) + 1440) % 1440;
  return pad(Math.floor(min / 60)) + ':' + pad(min % 60);
}
const half = (x: number) => Math.round(x * 2) / 2;
const q15 = (min: number) => Math.round(min / 15) * 15;

export type Break = { m: number; time: string; kind: 'first' | 'regular' | 'last' | 'night' };
export type Potty = {
  weeks: number; months: number; wake: number; bed: number;
  hold: { low: number; high: number } | null;  // null from 26 weeks: the adult guide (3-5 trips a day)
  dayGapHours: number;
  nightBreaks: number | null;                  // null from 22 weeks: no planned night trip
  breaks: Break[];
};

export function potty(ageWeeks: number, wakeS: string, bedS: string): Potty | null {
  let weeks = ageWeeks; const wake = toMin(wakeS); let bed = toMin(bedS);
  if (!(weeks >= 8 && weeks <= 52) || wake === null || bed === null || bed === wake) return null;
  weeks = Math.round(weeks);
  const months = weeks / WPM;
  const low = Math.max(1, half(months)), high = half(months + 1);
  const cap = weeks < 26 ? 4 : 5;
  const dayGap = Math.min(low, cap);
  if (bed <= wake) bed += 1440;
  const dayLen = bed - wake, nightLen = 1440 - dayLen;
  let nightBreaks = 0;
  if (weeks < 22) nightBreaks = Math.max(0, Math.ceil(nightLen / (high * 60) - 1e-9) - 1);
  const breaks: Break[] = [{ m: wake, time: '', kind: 'first' }];
  for (let m = wake + dayGap * 60; m <= bed - 45; m += dayGap * 60) breaks.push({ m: q15(m), time: '', kind: 'regular' });
  breaks.push({ m: bed, time: '', kind: 'last' });
  for (let i = 1; i <= nightBreaks; i++) breaks.push({ m: q15(bed + nightLen * i / (nightBreaks + 1)), time: '', kind: 'night' });
  breaks.forEach(b => { b.time = fmt(b.m); });
  return { weeks, months, wake, bed, hold: weeks < 26 ? { low, high } : null, dayGapHours: dayGap,
    nightBreaks: weeks < 22 ? nightBreaks : null, breaks };
}

export const BANDS = [
  { maxW: 16, lo: 18, hi: 20, key: 'young' },
  { maxW: 26.07, lo: 16, hi: 18, key: 'older' },
  { maxW: 52.143, lo: 14, hi: 16, key: 'teen' },
  { maxW: 1e9, lo: 12, hi: 14, key: 'adult' },
] as const;

export type Sleep = {
  weeks: number; band: typeof BANDS[number];
  nightHours: number; napLo: number; napHi: number; awakeLo: number; awakeHi: number;
};

export function sleep(age: number, unit: 'weeks' | 'months', wakeS: string, bedS: string): Sleep | null {
  const wake = toMin(wakeS); let bed = toMin(bedS);
  const weeks = unit === 'months' ? age * WPM : age;
  if (!(age > 0) || !(weeks >= 8 - 1e-9) || weeks > 104.3 || wake === null || bed === null || bed === wake) return null;
  let band: typeof BANDS[number] = BANDS[0];
  for (const b of BANDS) { if (weeks < b.maxW) { band = b; break; } }
  if (bed <= wake) bed += 1440;
  const night = (1440 - (bed - wake)) / 60;
  const napLo = Math.max(0, band.lo - night), napHi = Math.max(0, band.hi - night);
  return { weeks, band, nightHours: night, napLo, napHi,
    awakeLo: Math.max(0, 24 - night - napHi), awakeHi: Math.max(0, 24 - night - napLo) };
}

/* ---- The four other website calculators (content/tools/dog-walk-calculator.js, puppy-feeding-schedule.js,
   puppy-adult-size-estimator.js, dog-age-calculator.js), same 1:1 rule and parity test. ---- */

export const WALK_ADULT_MAX = { low: 30, moderate: 60, high: null } as const; // minutes per day; null = more than 2 hours
export type Energy = keyof typeof WALK_ADULT_MAX;
export type Walk = { months: number; grown: number; puppy: boolean; ageMonths: number; perWalk: number; perDay: number;
  capped: boolean; cap: number | null; mark: number | null };

export function walk(age: number, unit: 'weeks' | 'months' | 'years', size: 'small' | 'large', energy: Energy): Walk | null {
  const months = unit === 'weeks' ? age / WPM : unit === 'years' ? age * 12 : age;
  if (!(age > 0) || !(months >= 8 / WPM - 1e-9) || months > 240) return null;
  const grown = size === 'large' ? 18 : 12;
  if (months < grown) {
    const cm = Math.max(2, Math.floor(months + 1e-9)), per = 5 * cm, day = 2 * per, cap = WALK_ADULT_MAX[energy];
    const capped = cap !== null && day > cap;
    return { months, grown, puppy: true, ageMonths: cm, perWalk: per, perDay: day, capped, cap, mark: capped ? cap : day };
  }
  return { months, grown, puppy: false, ageMonths: Math.floor(months), perWalk: 0, perDay: 0, capped: false, cap: WALK_ADULT_MAX[energy], mark: null };
}

export type Feeding = { months: number; lo: number; hi: number; wake: number; bed: number; meals: { m: number; time: string }[] };

export function feeding(age: number, unit: 'weeks' | 'months', wakeS: string, bedS: string): Feeding | null {
  const wake = toMin(wakeS); let bed = toMin(bedS);
  const weeks = unit === 'months' ? age * WPM : age;
  if (!(age > 0) || !(weeks >= 8 - 1e-9) || weeks > 104.3 || wake === null || bed === null || bed === wake) return null;
  const m = weeks / WPM; let lo: number, hi: number;
  if (m < 4) { lo = 3; hi = 4; } else if (m < 6) { lo = 3; hi = 3; } else if (m < 10) { lo = 2; hi = 3; } else { lo = 2; hi = 2; }
  if (bed <= wake) bed += 1440;
  const n = hi, gap = (bed - wake) / (n - 0.5); // even gaps, the last meal half a gap before bedtime
  const meals = Array.from({ length: n }, (_, i) => { const at = q15(wake + gap * i); return { m: at, time: fmt(at) }; });
  return { months: m, lo, hi, wake, bed, meals };
}

const SIZE_AGES = [6, 9, 12, 15, 18], LB = 0.45359237;
export const SIZE_CLASSES = [
  { k: 'small', max: 20, p: [75, 90, 100, 100, 100] }, { k: 'medium', max: 50, p: [66, 85, 95, 100, 100] },
  { k: 'large', max: 100, p: [60, 75, 85, 95, 100] }, { k: 'xlarge', max: 1e9, p: [50, 65, 80, 90, 100] },
] as const;
function grownPct(c: typeof SIZE_CLASSES[number], m: number) {
  for (let i = 0; i < SIZE_AGES.length - 1; i++) if (m <= SIZE_AGES[i + 1]) { const fr = (m - SIZE_AGES[i]) / (SIZE_AGES[i + 1] - SIZE_AGES[i]); return c.p[i] + (c.p[i + 1] - c.p[i]) * fr; }
  return 100;
}
export type AdultSize = { error?: 'age' | 'weight'; estimate?: number; unit?: 'kg' | 'lb'; cls?: typeof SIZE_CLASSES[number]['k']; pct?: number };

export function adultSize(ageMonths: number, weight: number, unit: 'kg' | 'lb'): AdultSize {
  const m = ageMonths, w = weight, lb = unit === 'lb';
  if (!(m >= 6) || m > 18) return { error: 'age' };
  if (!(w > 0) || w > (lb ? 250 : 115)) return { error: 'weight' };
  const wlb = lb ? w : w / LB; let pick: typeof SIZE_CLASSES[number] | null = null, est = 0;
  for (const c of SIZE_CLASSES) { est = wlb / (grownPct(c, m) / 100); if (est <= c.max + 0.5) { pick = c; break; } }
  if (!pick) { pick = SIZE_CLASSES[3]; est = wlb / (grownPct(pick, m) / 100); }
  return { estimate: lb ? est : est * LB, unit, cls: pick.k, pct: grownPct(pick, m) };
}

const AVMA = [15, 24, 28, 32, 36, 42, 47, 51, 56, 60, 65, 69, 74, 78, 83, 87]; // index 0 = 1 year
export function humanAge(years: number, months: number): number | null {
  const y = years || 0, m = months || 0, age = y + m / 12;
  if (!(y >= 0) || !(m >= 0) || m > 11 || age < 1 || age > 16) return null;
  const i = Math.floor(age), fr = age - i;
  return i >= 16 ? AVMA[15] : AVMA[i - 1] + (AVMA[i] - AVMA[i - 1]) * fr;
}
