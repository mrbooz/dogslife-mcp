/* Parity for the six calculators added 2026-12-12 (calories, ideal weight, water, puppy age, puppy food amount, vaccination):
   the website scripts (content/tools/*.js in jsdom) and lib/format.js must give the same rows and paragraphs for every
   input in a wide grid, in four languages. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const F = require('../lib/format.js');
const S = require('../lib/strings.json');
const TOOLS = path.join(__dirname, '../../content/tools');
const LANGS = ['en', 'de', 'ar', 'ja'];
const DAY = 86400000, now = new Date(), TODAY = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY; // the site's "today"
const iso = d => new Date(d * DAY).toISOString().slice(0, 10);

function site(slug, key, lang) {
  const L = S[lang];
  const dom = new JSDOM(`<!doctype html><html dir="${L.dir}"><body><div id="dl-tool" data-tool="${slug}" data-lang="${lang}" data-dec="${L.dec}"></div></body></html>`,
    { runScripts: 'outside-only', url: 'https://dogslifeapp.com/tools/x/' });
  const w = dom.window;
  w.document.getElementById('dl-tool').setAttribute('data-ui', JSON.stringify(L[key].ui));
  w.eval(fs.readFileSync(path.join(TOOLS, slug + '.js'), 'utf8'));
  return function run(vals) {
    for (const [id, v] of Object.entries(vals)) { const e = w.document.getElementById(id); e.value = v; e.dispatchEvent(new w.Event('change')); }
    w.document.querySelector('form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true }));
    const out = w.document.querySelector('.t-out'), lis = [...out.querySelectorAll('ol > li')];
    if (!lis.length) return { invalid: out.textContent };
    return { rows: lis.map(li => ({ label: li.children[0].textContent, value: li.children[1].textContent })),
      paras: [...out.querySelectorAll(':scope > p')].map(p => p.textContent) };
  };
}
const ours = c => c.ok ? { rows: c.rows, paras: [...(c.notes || []), c.note] } : { invalid: c.message };

for (const lang of LANGS) {
  test(`calories parity (${lang})`, () => {
    const run = site('dog-calorie-calculator', 'kcal', lang);
    for (const unit of ['kg', 'lb']) for (let w = 0; w <= 115; w += 0.7) for (const act of ['low', 'mid', 'high']) {
      const v = Math.round(w * 10) / 10;
      assert.deepStrictEqual(ours(F.caloriesCard(v, unit, act, lang)), run({ 't-w': String(v), 't-unit': unit, 't-act': act }), `${v} ${unit} ${act}`);
    }
  });
  test(`ideal weight parity (${lang})`, () => {
    const run = site('dog-ideal-weight-calculator', 'ideal', lang);
    for (const unit of ['kg', 'lb']) for (const w of [0.5, 1, 2.3, 7.5, 12, 20, 33.3, 45, 70, 100, 150, 220, 230]) for (let s = 0; s <= 10; s++) {
      assert.deepStrictEqual(ours(F.idealWeightCard(w, unit, s, lang)), run({ 't-w': String(w), 't-unit': unit, 't-bcs': s >= 1 && s <= 9 ? String(s) : '' }), `${w} ${unit} ${s}`);
    }
  });
  test(`water parity (${lang})`, () => {
    const run = site('dog-water-intake-calculator', 'water', lang);
    for (const unit of ['kg', 'lb']) for (const w of [0.2, 0.5, 1, 3.3, 8, 16.7, 25, 40, 60, 100, 120, 220]) for (const d of [undefined, -5, 0, 50, 300, 700, 1500, 4000]) {
      assert.deepStrictEqual(ours(F.waterCard(w, unit, d, lang)), run({ 't-w': String(w), 't-unit': unit, 't-drank': d == null ? '' : String(d) }), `${w} ${unit} ${d}`);
    }
  });
  test(`puppy age parity (${lang})`, () => {
    const run = site('puppy-age-calculator', 'pupage', lang);
    for (let back = -3; back <= 740; back += lang === 'en' ? 1 : 3) {
      const b = iso(TODAY - back);
      assert.deepStrictEqual(ours(F.puppyAgeCard(b, TODAY, lang)), run({ 't-birth': b }), `birth ${b}`);
    }
  });
  test(`food amount parity (${lang})`, () => {
    const run = site('puppy-food-amount-calculator', 'food', lang);
    const A = [[25, 10, 4, 2, 10], [30, 18, 3, 7, 8], [22, 12, 2.5, 6.5, 78], [0, 10, 2, 5, 10], [40, 30, 5, 10, 20], [26, 15, 3, 7, 95]];
    for (const unit of ['kg', 'lb']) for (const [w, a] of [[2, 10], [5, 20], [9, 30], [15, 40], [30, 70], [5, 5], [50, 120], [60, 110]])
      for (const [age, au] of [[7, 'w'], [8, 'w'], [12, 'w'], [20, 'w'], [30, 'w'], [45, 'w'], [52, 'w'], [3, 'm'], [6, 'm'], [11, 'm'], [12, 'm'], [13, 'm']]) {
        for (const e of [30, 350, 380, 700, 800]) for (const eu of ['g', 'kg']) {
          const per = eu === 'kg' ? e * 10 : e;
          assert.deepStrictEqual(ours(F.foodAmountCard(w, a, unit, age, au === 'm' ? 'months' : 'weeks', eu === 'kg' ? per / 10 : per, undefined, lang)),
            run({ 't-w': String(w), 't-adult': String(a), 't-unit': unit, 't-age': String(age), 't-aunit': au, 't-eunit': eu, 't-e': String(per) }), `${w} ${a} ${unit} ${age}${au} ${per}${eu}`);
        }
        for (const [P, Fa, CF, Ash, M] of A) {
          const an = { protein: P, fat: Fa, fibre: CF, ash: Ash, moisture: M };
          assert.deepStrictEqual(ours(F.foodAmountCard(w, a, unit, age, au === 'm' ? 'months' : 'weeks', undefined, an, lang)),
            run({ 't-w': String(w), 't-adult': String(a), 't-unit': unit, 't-age': String(age), 't-aunit': au, 't-eunit': 'calc', 't-p': String(P), 't-f': String(Fa), 't-cf': String(CF), 't-ash': String(Ash), 't-m': String(M) }), `calc ${w} ${a} ${age}${au} ${P}`);
        }
      }
  });
  test(`vaccination parity (${lang})`, () => {
    const run = site('puppy-vaccination-schedule-calculator', 'vacc', lang);
    for (const back of [-2, 0, 1, 30, 50, 60, 100, 200, 400, 728, 729, 800]) {
      const b = TODAY - back;
      for (const off of [null, -1, 0, 30, 41, 42, 50, 56, 63, 70, 84, 97, 100, 112, 113, 140]) {
        const first = off === null ? undefined : iso(b + off);
        assert.deepStrictEqual(ours(F.vaccinationCard(iso(b), first, TODAY, lang)), run({ 't-birth': iso(b), 't-first': first || '' }), `birth ${iso(b)} first ${first}`);
      }
    }
  });
}
