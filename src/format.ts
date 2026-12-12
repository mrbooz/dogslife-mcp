/* Turns a calc.ts result into the answer in the user's language, with the same strings and the same lane picture
   as the website calculators (strings.json is exported from the tools' front matter by content/export_mcp_strings.py). */
import S from './strings.json';
import { potty, sleep, fmt, Potty, Sleep, walk, feeding, adultSize, humanAge, Energy, calories, Activity, idealWeight, water,
  puppyAge, foodAmount, Analysis, vaccination, plusYear, VACC_W } from './calc';

type Lang = keyof typeof S;
export const LANGS = Object.keys(S) as Lang[];
const SITE = 'https://dogslifeapp.com';
const PLAN_LINK = true;

/** 'pt-BR' -> pt-br, 'es-MX' -> es-419, 'no' -> nb, 'zh-TW' -> zh-hant ... ; anything else -> en. */
export function pickLang(...cands: (string | undefined)[]): Lang {
  for (const c of cands) {
    if (!c) continue;
    const l = c.toLowerCase().replace('_', '-'), base = l.split('-')[0];
    if ((LANGS as string[]).includes(l)) return l as Lang;
    if (base === 'pt') return l === 'pt-pt' ? 'pt' : (l.startsWith('pt-') ? 'pt-br' : 'pt');
    if (base === 'es') return l === 'es' || l === 'es-es' ? 'es' : 'es-419';
    if (base === 'zh') return 'zh-hant';
    if (base === 'no' || base === 'nn') return 'nb';
    if (base === 'iw') return 'he';
    if (base === 'in') return 'id';
    if ((LANGS as string[]).includes(base)) return base as Lang;
  }
  return 'en';
}

const f = (s: string, o: Record<string, string | number>) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] != null ? String(o[k]) : ''));
const num = (x: number, dec: string) => String(Math.round(x * 10) / 10).replace('.', dec);
// The site's /get picks the phone's store (assistants can't tell us the device): content/build_content.py write_get_page. server.ts retags src per assistant.
const getApp = (tool: string) => `${SITE}/get?tool=${tool}&src=chatgpt`;
const utm = (campaign: string) => `utm_source=chatgpt&utm_medium=app&utm_campaign=${campaign}`;

export type Row = { label: string; value: string };
export type Lane = { lane: 'potty' | 'sleep' | 'move' | 'food'; title: string; sub: string; aria: string;
  segs: { head?: [string, string]; from: number; to: number; night?: boolean;
    dots?: { m: number; t: string; maybe?: boolean }[]; fills?: { a: number; b: number; soft?: boolean; mid?: boolean; open?: boolean }[];
    labels?: { m: number; t: string }[]; marks?: number[] }[];
  key?: { cls: string | null; t: string }[] };
export type Card = {
  tool: 'potty' | 'sleep' | 'walk' | 'feed' | 'size' | 'age' | 'kcal' | 'ideal' | 'water' | 'pupage' | 'food' | 'vacc'; language: Lang; dir: string; ok: boolean;
  title: string; rows: Row[]; lane?: Lane;
  listTitle?: string; list?: { time: string; label: string; night: boolean }[];
  pattern?: string; notes?: string[]; note: string; message?: string;
  links: { calculator: { label: string; url: string }; app: { label: string; url: string }; sources: string };
};

export function pottyCard(ageWeeks: number, wake: string, bed: string, lang: Lang): { card: Card; r: Potty | null } {
  const L = S[lang], t = L.potty.ui, dec = L.dec;
  const r = potty(ageWeeks, wake, bed);
  const q = r ? `age=${r.weeks}&wake=${fmt(r.wake)}&bed=${fmt(r.bed)}&` : '';
  // The /plan handoff (plan in the install referrer) is off on the site until the app reads it (site.json planLink);
  // set PLAN_LINK = true together with that flag. /plan keeps src (chatgpt; server.ts retags it per assistant) as utm_source.
  const plan = r && PLAN_LINK ? `${SITE}/plan?v=1&tool=potty&age_w=${r.weeks}&wake=${fmt(r.wake)}&bed=${fmt(r.bed)}&src=chatgpt`
    : getApp('potty');
  const card: Card = { tool: 'potty', language: lang, dir: L.dir, ok: !!r, title: L.potty.title, rows: [], note: t.note,
    links: { calculator: { label: L.open_calc, url: `${L.potty.url}?${q}${utm('potty')}` }, app: { label: r && PLAN_LINK ? L.plan_cta : L.get_app, url: plan }, sources: L.sources } };
  if (!r) { card.message = t.invalid; return { card, r }; }
  card.title = f(t.print_title, { w: r.weeks });
  const nb = r.nightBreaks;
  card.rows = [
    { label: t.r_age, value: f(t.r_age_v, { m: num(r.months, dec) }) },
    { label: t.r_hold, value: r.hold ? f(t.r_hold_v, { a: num(r.hold.low, dec), b: num(r.hold.high, dec) }) : t.r_hold_older },
    { label: t.r_day, value: f(t.r_day_v, { h: num(r.dayGapHours, dec) }) },
    { label: t.r_night, value: nb === null ? t.r_night_older : nb ? f(nb === 1 ? t.r_night_1 : t.r_night_n, { n: nb }) : t.r_night_0 },
  ];
  const lab = { first: t.first, regular: t.regular, last: t.last, night: t.night };
  card.listTitle = t.plan_title;
  card.list = r.breaks.map(b => ({ time: b.time, label: lab[b.kind], night: b.kind === 'night' }));
  const day = r.breaks.filter(b => b.kind !== 'night'), night = r.breaks.filter(b => b.kind === 'night');
  card.lane = { lane: 'potty', title: t.lane_potty, sub: f(t.viz_sub, { n: day.length }),
    aria: f(t.viz_aria, { n: day.length, a: fmt(r.wake), b: fmt(r.bed) }) + (night.length ? f(t.viz_aria_night, { n: night.length }) : ''),
    segs: [{ head: [t.seg_day, fmt(r.wake) + '–' + fmt(r.bed)], from: r.wake, to: r.bed, dots: day.map(b => ({ m: b.m, t: b.time })) },
      { head: [t.seg_night, night.length ? '' : t.viz_night_none], from: r.bed, to: r.wake + 1440, night: true, dots: night.map(b => ({ m: b.m, t: b.time, maybe: true })) }],
    key: [{ cls: null, t: t.regular } as { cls: string | null; t: string }].concat(night.length ? [{ cls: 'v-maybe', t: t.night }] : []) };
  return { card, r };
}

export function sleepCard(age: number, unit: 'weeks' | 'months', wake: string, bed: string, lang: Lang): { card: Card; r: Sleep | null } {
  const L = S[lang], t = L.sleep.ui as Record<string, string>, dec = L.dec;
  const r = sleep(age, unit, wake, bed);
  const card: Card = { tool: 'sleep', language: lang, dir: L.dir, ok: !!r, title: L.sleep.title, rows: [], note: t.note,
    links: { calculator: { label: L.open_calc, url: `${L.sleep.url}?${utm('sleep')}` },
      app: { label: L.get_app, url: getApp('sleep') }, sources: L.sources } };
  if (!r) { card.message = t.invalid; return { card, r }; }
  const b = r.band, n = (x: number) => num(x, dec);
  card.rows = [
    { label: t.r_stage, value: t['stage_' + b.key] },
    { label: t.r_total, value: f(t.r_total_v, { a: b.lo, b: b.hi }) },
    { label: t.r_night, value: f(t.r_night_v, { h: n(r.nightHours) }) },
    { label: t.r_day, value: r.napHi <= 0 ? t.r_day_none : f(t.r_day_v, { a: n(r.napLo), b: n(r.napHi) }) },
  ];
  card.pattern = t['pattern_' + b.key];
  // The 24 hours as one lane: night, the nap range, what is left awake (amounts, not clock times), as on the website.
  const N = r.nightHours * 60, naps = r.napHi > 0;
  const fills: NonNullable<Lane['segs'][0]['fills']> = [{ a: 0, b: N }], labels = [{ m: N / 2, t: f(t.v_night, { h: n(r.nightHours) }) }];
  if (naps) {
    fills.push({ a: N, b: N + r.napLo * 60, mid: true }); fills.push({ a: N + r.napLo * 60, b: N + r.napHi * 60, soft: true });
    labels.push({ m: N + r.napHi * 30, t: f(t.v_naps, { a: n(r.napLo), b: n(r.napHi) }) });
  }
  const aw = r.awakeLo === r.awakeHi ? f(t.v_awake1, { a: n(r.awakeLo) }) : f(t.v_awake, { a: n(r.awakeLo), b: n(r.awakeHi) });
  if (r.awakeHi > 0) labels.push({ m: ((naps ? N + r.napHi * 60 : N) + 1440) / 2, t: aw });
  card.lane = { lane: 'sleep', title: t.lane_sleep, sub: f(t.viz_sub, { a: b.lo, b: b.hi }),
    aria: naps ? f(t.viz_aria, { n: n(r.nightHours), a: n(r.napLo), b: n(r.napHi), c: n(r.awakeLo), d: n(r.awakeHi) })
      : f(t.viz_aria_nonap, { n: n(r.nightHours), c: n(r.awakeHi) }),
    segs: [{ head: [t.viz_24h, ''], from: 0, to: 1440, fills, labels }] };
  return { card, r };
}

type ToolKey = 'walk' | 'feed' | 'size' | 'age' | 'kcal' | 'ideal' | 'water' | 'pupage' | 'food' | 'vacc';
function baseCard(tool: ToolKey, lang: Lang, note: string, calcQuery = ''): Card {
  const L = S[lang];
  return { tool, language: lang, dir: L.dir, ok: true, title: L[tool].title, rows: [], note,
    links: { calculator: { label: L.open_calc, url: `${L[tool].url}?${calcQuery}${utm(tool)}` },
      app: { label: L.get_app, url: getApp(tool) }, sources: L.sources } };
}
const fail = (c: Card, message: string) => { c.ok = false; c.message = message; c.rows = []; return c; };

export function walkCard(age: number, unit: 'weeks' | 'months' | 'years', size: 'small' | 'large', energy: Energy, lang: Lang): Card {
  const t = S[lang].walk.ui as Record<string, string>;
  const r = walk(age, unit, size, energy), adult = t['adult_' + energy];
  const c = baseCard('walk', lang, r?.puppy === false ? t.note_adult : t.note_puppy);
  if (!r) return fail(c, t.invalid);
  if (r.puppy) {
    c.rows.push({ label: t.r_stage, value: f(t.stage_puppy, { m: r.ageMonths }) });
    if (r.capped) c.rows.push({ label: t.r_day, value: f(t.walk_capped, { c: r.cap! }) });
    else c.rows.push({ label: t.r_walk, value: f(t.walk_puppy, { p: r.perWalk }) }, { label: t.r_day, value: f(t.day_puppy, { d: r.perDay }) });
    c.rows.push({ label: t.r_grown, value: size === 'large' ? t.grown_large : t.grown_small }, { label: t.r_adult, value: adult });
  } else {
    c.rows.push({ label: t.r_stage, value: r.months < 24 && size === 'large' ? t.stage_young_large : t.stage_adult },
      { label: t.r_exercise, value: adult }, { label: t.r_walks, value: t.walks_adult });
  }
  // Scale 0-150 min/day: the adult band for the energy level, and the puppy's daily minutes marked (as on the website).
  const MAXV = 150, band = ({ low: [0, 30], moderate: [0, 60], high: [120, MAXV] } as const)[energy], mark = r.mark;
  c.lane = { lane: 'move', title: t.viz_title, sub: '',
    aria: mark != null ? f(t.viz_aria_puppy, { d: mark, adult }) : f(t.viz_aria_adult, { adult: t.r_adult + ': ' + adult }),
    segs: [{ from: 0, to: MAXV, fills: [{ a: band[0], b: band[1], open: energy === 'high' }], marks: mark != null ? [mark] : [],
      labels: [0, 30, 60, 90, 120].map(v => ({ m: v, t: v === 0 ? '0 ' + t.viz_unit : v === 120 ? '120+' : String(v) })) }],
    key: [{ cls: 'v-sq', t: t.r_adult + ': ' + adult } as { cls: string | null; t: string }].concat(mark != null ? [{ cls: 'v-bar', t: f(t.viz_you, { d: mark }) }] : []) };
  return c;
}

export function feedingCard(age: number, unit: 'weeks' | 'months', size: 'small' | 'medium' | 'large', wake: string, bed: string, lang: Lang): Card {
  const t = S[lang].feed.ui as Record<string, string>;
  const r = feeding(age, unit, wake, bed), c = baseCard('feed', lang, t.note);
  if (!r) return fail(c, t.invalid);
  let sw = size === 'small' ? t.switch_small : size === 'large' ? t.switch_large : t.switch_medium;
  if (r.months >= 12) sw = t.switch_adult;
  c.rows = [{ label: t.r_meals, value: r.lo === r.hi ? f(t.r_meals_v1, { n: r.lo }) : f(t.r_meals_v2, { a: r.lo, b: r.hi }) },
    { label: t.r_switch, value: sw }, { label: t.r_amount, value: t.amount }];
  c.listTitle = f(t.plan_title, { n: r.hi });
  c.list = r.meals.map((x, i) => ({ time: x.time, label: f(t.meal, { i: i + 1 }), night: false }));
  c.lane = { lane: 'food', title: t.lane_food, sub: f(t.viz_sub, { n: r.hi }),
    aria: f(t.viz_aria, { list: r.meals.map((d, i) => f(t.meal, { i: i + 1 }) + ' ' + d.time).join(', ') }),
    segs: [{ head: [t.seg_day, fmt(r.wake) + '–' + fmt(r.bed)], from: r.wake, to: r.bed, dots: r.meals.map(d => ({ m: d.m, t: d.time })) }] };
  if (r.lo !== r.hi) c.notes = [f(t.fewer, { n: r.lo })];
  return c;
}

export function adultSizeCard(ageMonths: number, weight: number, unit: 'kg' | 'lb', lang: Lang): Card {
  const L = S[lang], t = L.size.ui as Record<string, string>;
  const r = adultSize(ageMonths, weight, unit), c = baseCard('size', lang, t.note);
  if (r.error) return fail(c, r.error === 'age' ? t.invalid_age : t.invalid);
  const x = r.estimate!, shown = x >= 20 ? String(Math.round(x)) : x.toFixed(1).replace('.', L.dec);
  c.rows = [{ label: t.r_estimate, value: f(t.estimate_v, { n: shown, u: r.unit! }) }, { label: t.r_class, value: t['class_' + r.cls] },
    { label: t.r_grown, value: f(t.grown_v, { p: Math.round(r.pct!) }) }, { label: t.r_done, value: t['done_' + r.cls] }];
  return c;
}

export function humanAgeCard(years: number, months: number, lang: Lang): Card {
  const t = S[lang].age.ui as Record<string, string>;
  const h = humanAge(years, months), c = baseCard('age', lang, t.note);
  if (h === null) return fail(c, t.invalid);
  c.rows = [{ label: t.r_human, value: f(t.human_v, { n: Math.round(h) }) }, { label: t.r_senior, value: t.senior_v }];
  return c;
}

/* ---- The six calculators added 2026-12-12: rows and paragraphs exactly as the website scripts render them. ---- */
type T = Record<string, string>;
const ui = (lang: Lang, k: ToolKey) => (S[lang] as unknown as Record<string, { ui: T }>)[k].ui;
// {k|one|other}: 'one' when the value is 1 (puppy-age-calculator.js), then the plain {k}.
const fp = (s: string, o: Record<string, string | number>) => f(String(s).replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (_, k, a, b) => (+o[k] === 1 ? a : b)), o);

export function caloriesCard(weight: number, unit: 'kg' | 'lb', act: Activity, lang: Lang): Card {
  const t = ui(lang, 'kcal'), r = calories(weight, unit, act), c = baseCard('kcal', lang, t.note);
  if (!r) return fail(c, t.invalid);
  c.rows = [{ label: t.r_range, value: f(t.kcal_v, { a: r.range[0], b: r.range[1] }) },
    { label: t.r_start, value: f(t['start_' + act], { n: r.start }) }, { label: t.r_meals, value: f(t.meals_v, { n: r.meal }) }];
  return c;
}

export function idealWeightCard(weight: number, unit: 'kg' | 'lb', score: number, lang: Lang): Card {
  const L = S[lang], t = ui(lang, 'ideal'), r = idealWeight(weight, unit, score);
  const c = baseCard('ideal', lang, r ? t['note_' + r.cls] : t.note_ideal);
  if (!r) return fail(c, t.invalid);
  const wt = (x: number) => (Math.round(x * 10) / 10).toFixed(1).replace('.', L.dec) + ' ' + t[unit];
  if (r.cls === 'under') c.rows = [{ label: t.r_class, value: f(t.c_under, { s: r.score }) }, { label: t.r_ideal, value: t.under_v }];
  else if (r.cls === 'ideal') c.rows = [{ label: t.r_class, value: f(t.c_ideal, { s: r.score }) }, { label: t.r_ideal, value: f(t.ideal_same, { w: wt(r.ideal!) }) }];
  else c.rows = [{ label: t.r_class, value: f(t.c_over, { s: r.score }) }, { label: t.r_over, value: f(t.over_v, { p: r.overPct! }) },
    { label: t.r_ideal, value: f(t.ideal_v, { w: wt(r.ideal!) }) }, { label: t.r_diff, value: f(t.diff_v, { w: wt(r.diff!) }) }];
  return c;
}

export function waterCard(weight: number, unit: 'kg' | 'lb', drankMl: number | undefined, lang: Lang): Card {
  const L = S[lang], t = ui(lang, 'water'), r = water(weight, unit, drankMl), c = baseCard('water', lang, t.note);
  if (r === 'weight') return fail(c, t.invalid);
  if (r === 'drank') return fail(c, t.invalid_drank);
  const ml = (x: number) => x >= 1000 ? (x / 1000).toFixed(1).replace('.', L.dec) + ' l' : String(Math.round(x / 10) * 10) + ' ml';
  c.rows = [{ label: t.r_range, value: f(t.range_v, { a: ml(r.lo), b: ml(r.hi), oa: Math.round(r.lo / 29.5735), ob: Math.round(r.hi / 29.5735) }) },
    { label: t.r_vet, value: f(t.vet_v, { v: ml(r.vet) }) }];
  if (r.verdict) c.rows.push({ label: t.r_yours, value: f(t.yours_v, { n: Math.round(r.perKg!) }) }, { label: t.r_verdict, value: t[r.verdict] });
  return c;
}

export function puppyAgeCard(birth: string, today: number, lang: Lang): Card {
  const L = S[lang], t = ui(lang, 'pupage'), r = puppyAge(birth, today), c = baseCard('pupage', lang, t.note);
  if (!r) return fail(c, t.invalid);
  c.rows = [{ label: t.r_age, value: fp(t.age_v, { w: r.wk, d: r.days - r.wk * 7 }) },
    { label: t.r_months, value: r.months < 1 ? t.months_under : f(t.months_v, { m: String(Math.round(r.months * 10) / 10).replace('.', L.dec) }) },
    { label: t.r_sleep, value: f(t.sleep_v, { a: r.sleep.lo, b: r.sleep.hi }) }, { label: t.r_pee, value: t[r.pee] }, { label: t.r_vacc, value: t[r.vacc] }];
  if (r.days < 56) c.rows.push({ label: t.r_home, value: fp(t.home_wait, { n: 56 - r.days }) });
  else if (r.weeks < 12) c.rows.push({ label: t.r_home, value: t.home_ok });
  return c;
}

export function foodAmountCard(weight: number, adult: number, unit: 'kg' | 'lb', age: number, ageUnit: 'weeks' | 'months',
  energyPer100g: number | undefined, analysis: Analysis | undefined, lang: Lang): Card {
  const t = ui(lang, 'food'), r = foodAmount(weight, adult, unit, age, ageUnit, energyPer100g, analysis), c = baseCard('food', lang, t.note);
  if (r === 'invalid') return fail(c, t.invalid);
  if (r === 'energy') return fail(c, t.invalid_energy);
  if (r === 'calc') return fail(c, t.invalid_calc);
  const rg = (x: number) => x < 100 ? Math.round(x) : Math.round(x / 5) * 5, m = r.meals;
  c.rows = [{ label: t.r_share, value: f(t.share_v, { p: Math.round(r.share * 100) }) }, { label: t.r_kcal, value: f(t.kcal_v, { n: Math.round(r.kcal / 10) * 10 }) }];
  if (r.estimated) c.rows.push({ label: t.r_food_energy, value: f(t.food_energy_v, { n: Math.round(r.per100) }) });
  c.rows.push({ label: t.r_grams, value: f(t.grams_v, { g: rg(r.grams) }) },
    { label: t.r_meals, value: m[0] === m[1] ? f(t.meals_v1, { g: rg(r.grams / m[0]), n: m[0] }) : f(t.meals_v2, { a: rg(r.grams / m[1]), b: rg(r.grams / m[0]), m: m[0], n: m[1] }) });
  c.notes = [t.check];
  return c;
}

export function vaccinationCard(birth: string, first: string | undefined, today: number, lang: Lang): Card {
  const t = ui(lang, 'vacc'), r = vaccination(birth, first, today), c = baseCard('vacc', lang, t.note);
  if (typeof r === 'string') return fail(c, t[r]);
  let df: Intl.DateTimeFormat | null = null;
  try { df = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); } catch { /* ISO dates */ }
  const ds = (day: number) => { const d = new Date(day * 86400000); return df ? df.format(d) : d.toISOString().slice(0, 10); };
  const b = r.b, dose = (day: number) => f(t.dose_v, { d: ds(day), w: Math.floor((day - b) / 7) });
  if (r.kind === 'late') {
    c.rows = [{ label: t.r_first_given, value: dose(r.first) }, { label: t.r_year, value: f(t.year_v, { d: ds(plusYear(b)) }) }];
    c.notes = [t.late_first];
    return c;
  }
  const notes: string[] = [];
  if (r.kind === 'window') {
    c.rows = [{ label: t.r_first_window, value: f(t.first_window_v, { a: ds(r.firstFrom), b: ds(r.firstTo) }) }, { label: t.r_repeat, value: t.repeat_v },
      { label: t.r_final, value: f(t.final_v, { d: ds(r.final) }) }, { label: t.r_example, value: f(t.example_v, { a: ds(r.example[0]), b: ds(r.example[1]), c: ds(r.example[2]) }) }];
  } else {
    notes.push(t.plan_title);
    c.rows = [{ label: t.r_first_given, value: dose(b + r.doses[0]) }];
    for (let i = 1; i < r.doses.length; i++) c.rows.push({ label: f(t[i === r.doses.length - 1 ? 'dose_last' : 'dose_n'], { i: i + 1 }), value: dose(b + r.doses[i]) });
  }
  c.rows.push({ label: t.r_26, value: f(t.v26, { d: ds(b + VACC_W.W26), e: ds(b + Math.max(140, r.last + 28)) }) },
    { label: t.r_year, value: f(t.year_v, { d: ds(plusYear(b)) }) }, { label: t.r_walks, value: f(t.walks_v, { a: ds(b + r.last + 14), b: ds(b + r.last + 28) }) });
  if (r.kind === 'plan') notes.push(t.plan_note);
  notes.push(t.walks_note);
  c.notes = notes;
  return c;
}

/** Plain-text version of the card for the model's reply (and for hosts without the card). */
export function cardText(c: Card): string {
  if (!c.ok) return `${c.message}\n${c.links.calculator.label}: ${c.links.calculator.url}`;
  const out = [c.title, ...c.rows.map(r => `- ${r.label}: ${r.value}`)];
  if (c.list) out.push('', c.listTitle + ':', ...c.list.map(x => `- ${x.time} ${x.label}`));
  if (c.pattern) out.push('', c.pattern);
  if (c.notes) out.push('', ...c.notes);
  // The Google Play button lives only on the card: the text answer stays an answer, not an ad.
  out.push('', c.note, '', `${c.links.calculator.label}: ${c.links.calculator.url}`);
  return out.join('\n');
}
