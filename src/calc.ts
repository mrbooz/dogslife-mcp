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

/* ---- Six more website calculators (2026-12-12): content/tools/dog-calorie-calculator.js, dog-ideal-weight-calculator.js,
   dog-water-intake-calculator.js, puppy-age-calculator.js, puppy-food-amount-calculator.js,
   puppy-vaccination-schedule-calculator.js. Same 1:1 rule; test/parity3.test.js runs both over a wide grid. ---- */

// WSAVA calorie table: kg -> [low, high] kcal/day, 2..49 kg (dog-calorie-calculator.js)
const WSAVA: Record<number, [number, number]> = {2:[140,177],3:[190,239],4:[240,297],5:[280,351],6:[320,403],7:[360,452],8:[400,499],9:[440,546],10:[470,590],11:[510,634],12:[540,677],13:[580,719],
  14:[610,760],15:[640,800],16:[670,840],17:[700,879],18:[730,918],19:[760,956],20:[790,993],21:[820,1030],22:[850,1067],23:[880,1103],24:[910,1139],25:[940,1174],
  26:[970,1209],27:[1000,1244],28:[1020,1278],29:[1050,1312],30:[1080,1346],31:[1100,1397],32:[1130,1413],33:[1160,1446],34:[1180,1478],35:[1210,1511],36:[1240,1543],
  37:[1260,1575],38:[1290,1607],39:[1310,1639],40:[1340,1670],41:[1360,1701],42:[1390,1732],43:[1410,1763],44:[1440,1794],45:[1460,1824],46:[1480,1855],47:[1510,1885],
  48:[1530,1915],49:[1560,1945]};
export type Activity = 'low' | 'mid' | 'high';
export function calories(weight: number, unit: 'kg' | 'lb', act: Activity): { range: [number, number]; start: number; meal: number } | null {
  const kg = unit === 'lb' ? weight * LB : weight;
  if (!(kg >= 2) || kg > 49) return null;
  const a = Math.floor(kg), b = Math.min(49, a + 1), fr = kg - a;
  const lo = WSAVA[a][0] + (WSAVA[b][0] - WSAVA[a][0]) * fr, hi = WSAVA[a][1] + (WSAVA[b][1] - WSAVA[a][1]) * fr;
  const r10 = (x: number) => Math.round(x / 10) * 10;
  return { range: [r10(lo), r10(hi)], start: r10(act === 'low' ? lo : act === 'high' ? hi : (lo + hi) / 2),
    meal: r10(act === 'low' ? lo / 2 : act === 'high' ? hi / 2 : (lo + hi) / 4) };
}

export type Ideal = { score: number; cls: 'under' | 'ideal' | 'over'; overPct?: number; ideal?: number; diff?: number };
export function idealWeight(weight: number, unit: 'kg' | 'lb', score: number): Ideal | null {
  const kg = unit === 'lb' ? weight * LB : weight, s = Math.trunc(score);
  if (!(kg >= 1 && kg <= 100) || !(s >= 1 && s <= 9)) return null;
  if (s <= 3) return { score: s, cls: 'under' };
  if (s <= 5) return { score: s, cls: 'ideal', ideal: weight };
  const n = s - 5, ideal = weight / (1 + 0.1 * n);
  return { score: s, cls: 'over', overPct: 10 * n, ideal, diff: weight - ideal };
}

export type Water = { lo: number; hi: number; vet: number; perKg?: number; verdict?: 'v_low' | 'v_ok' | 'v_high' | 'v_over' };
export function water(weight: number, unit: 'kg' | 'lb', drankMl?: number): Water | 'weight' | 'drank' {
  const kg = unit === 'lb' ? weight * LB : weight;
  if (!(kg >= 0.5) || kg > 100) return 'weight';
  const r: Water = { lo: 40 * kg, hi: 60 * kg, vet: 100 * kg };
  if (drankMl != null) {
    if (!(drankMl > 0)) return 'drank';
    const p = drankMl / kg; r.perKg = p; r.verdict = p > 100 ? 'v_over' : p > 60 ? 'v_high' : p < 40 ? 'v_low' : 'v_ok';
  }
  return r;
}

/** Whole UTC day number of an ISO date (YYYY-MM-DD), or null if it isn't a real date. */
export function dayOf(v: string | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); if (!m) return null;
  const y = +m[1], mo = +m[2] - 1, d = +m[3], x = new Date(Date.UTC(y, mo, d));
  return x.getUTCMonth() === mo && x.getUTCDate() === d ? Date.UTC(y, mo, d) / 86400000 : null;
}
export const todayDay = (now = new Date()) => Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86400000;

const PUP_SLEEP = [{ maxW: 8, lo: 20, hi: 22 }, { maxW: 16, lo: 18, hi: 20 }, { maxW: 6 * WPM, lo: 16, hi: 18 }, { maxW: 12 * WPM, lo: 14, hi: 16 }, { maxW: 1e9, lo: 12, hi: 14 }];
export type PupAge = { days: number; weeks: number; wk: number; months: number; sleep: { lo: number; hi: number };
  pee: 'pee_litter' | 'pee_young' | 'pee_mid' | 'pee_older'; vacc: 'vacc_0' | 'vacc_1' | 'vacc_2' | 'vacc_3' | 'vacc_adult' };
export function puppyAge(birth: string, today: number): PupAge | null {
  const b = dayOf(birth), days = b === null ? NaN : today - b;
  if (!(days >= 0 && days <= 728)) return null;
  const weeks = days / 7, wk = Math.floor(days / 7), months = weeks / WPM;
  let s = PUP_SLEEP[PUP_SLEEP.length - 1]; for (const x of PUP_SLEEP) { if (weeks < x.maxW) { s = x; break; } }
  return { days, weeks, wk, months, sleep: { lo: s.lo, hi: s.hi },
    pee: weeks < 8 ? 'pee_litter' : weeks < 3 * WPM ? 'pee_young' : weeks < 6 * WPM ? 'pee_mid' : 'pee_older',
    vacc: weeks < 6 ? 'vacc_0' : weeks < 16 ? 'vacc_1' : weeks < 26 ? 'vacc_2' : weeks < 12 * WPM ? 'vacc_3' : 'vacc_adult' };
}

export type Analysis = { protein: number; fat: number; fibre: number; ash: number; moisture: number };
export type FoodAmount = { share: number; kcal: number; per100: number; estimated: boolean; grams: number; meals: [number, number] };
export function foodAmount(weight: number, adult: number, unit: 'kg' | 'lb', age: number, ageUnit: 'weeks' | 'months',
  energyPer100g: number | undefined, analysis: Analysis | undefined): FoodAmount | 'invalid' | 'energy' | 'calc' {
  const weeks = ageUnit === 'months' ? age * WPM : age, kg = unit === 'lb' ? weight * LB : weight, akg = unit === 'lb' ? adult * LB : adult;
  if (!(weeks >= 8 - 1e-9) || weeks > 52.143 + 1e-9 || !(kg > 0) || !(akg > kg) || akg > 100 + 1e-9) return 'invalid';
  let per100: number, est = false;
  if (energyPer100g == null) {
    if (!analysis) return 'energy';
    const { protein: P, fat: F, fibre: CF, ash: A, moisture: M } = analysis;
    if (!(P > 0 && F >= 0 && CF >= 0 && A >= 0 && M >= 0 && M < 90 && P + F + CF + A + M <= 100)) return 'calc';
    const NFE = 100 - P - F - CF - A - M, GE = 5.7 * P + 9.4 * F + 4.1 * (NFE + CF), dig = 91.2 - 1.43 * (CF / (100 - M) * 100);
    per100 = GE * dig / 100 - 1.04 * P; est = true;
  } else per100 = energyPer100g;
  if (!(per100 >= 50 && per100 <= 700)) return est ? 'calc' : 'energy';
  const p = kg / akg, kcal = (254.1 - 135.0 * p) * Math.pow(kg, 0.75), g = kcal / per100 * 100;
  const meals: [number, number] = weeks < 4 * WPM ? [3, 4] : weeks < 6 * WPM ? [3, 3] : weeks < 10 * WPM ? [2, 3] : [2, 2];
  return { share: p, kcal, per100, estimated: est, grams: g, meals };
}

const W6 = 42, W8 = 56, W12 = 84, W16 = 112, W26 = 182;
export function plusYear(day: number): number {
  const d = new Date(day * 86400000), y = d.getUTCFullYear() + 1, m = d.getUTCMonth(); let x = d.getUTCDate();
  if (m === 1 && x === 29) x = 28; return Date.UTC(y, m, x) / 86400000;
}
export type Vacc =
  | { kind: 'window'; b: number; firstFrom: number; firstTo: number; final: number; example: [number, number, number]; last: number }
  | { kind: 'plan'; b: number; doses: number[]; last: number }
  | { kind: 'late'; b: number; first: number };
export function vaccination(birth: string, first: string | undefined, today: number): Vacc | 'invalid' | 'invalid_first' | 'early_first' {
  const b = dayOf(birth), fv = (first || '').trim(), fd = fv ? dayOf(fv) : null;
  if (b === null || b > today || today - b > 728 || (fv && fd === null)) return 'invalid';
  if (fd !== null && fd < b) return 'invalid_first';
  if (fd === null) return { kind: 'window', b, firstFrom: b + W6, firstTo: b + W8, final: b + W16, example: [b + W8, b + W12, b + W16], last: W16 };
  const d1 = fd - b;
  if (d1 < W6) return 'early_first';
  if (d1 > W16) return { kind: 'late', b, first: fd };
  const doses = [d1];
  while (doses[doses.length - 1] < W16) { const p = doses[doses.length - 1]; doses.push(p + 28 >= W16 ? Math.max(W16, p + 14) : p + 28); }
  return { kind: 'plan', b, doses, last: doses[doses.length - 1] };
}
export const VACC_W = { W26 };
