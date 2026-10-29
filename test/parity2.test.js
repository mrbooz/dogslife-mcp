/* Parity for the walk, feeding, adult-size and dog-age calculators: the website scripts (content/tools/*.js in jsdom)
   and lib/format.js must give the same rows, plan, lane texts and notes for every input in a wide grid, in three languages. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const F = require('../lib/format.js');
const S = require('../lib/strings.json');
const TOOLS = path.join(__dirname, '../../content/tools');
const LANGS = ['en', 'de', 'ar'];

function site(slug, key, lang) {
  const L = S[lang];
  const dom = new JSDOM(`<!doctype html><html dir="${L.dir}"><body><div id="dl-tool" data-tool="${slug}" data-lang="${lang}" data-dec="${L.dec}"></div></body></html>`,
    { runScripts: 'outside-only', url: 'https://dogslifeapp.com/tools/x/' });
  const w = dom.window;
  w.document.getElementById('dl-tool').setAttribute('data-ui', JSON.stringify(L[key].ui));
  w.eval(fs.readFileSync(path.join(TOOLS, slug + '.js'), 'utf8'));
  return function run(vals) {
    for (const [id, v] of Object.entries(vals)) w.document.getElementById(id).value = v;
    w.document.querySelector('form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true }));
    const out = w.document.querySelector('.t-out'), ols = [...out.querySelectorAll(':scope > ol')];
    if (!ols.length) return { invalid: out.textContent };
    const fig = out.querySelector('figure');
    return {
      rows: [...ols[0].children].map(li => ({ label: li.children[0].textContent, value: li.children[1].textContent })),
      list: ols[1] ? [...ols[1].children].map(li => li.children[0].textContent + ' ' + li.children[1].textContent) : null,
      listTitle: out.querySelector(':scope > p > strong')?.textContent || null,
      lane: fig ? { aria: fig.getAttribute('aria-label'), labels: [...fig.querySelectorAll('.v-t')].map(x => x.textContent),
        key: [...fig.querySelectorAll('.v-key span')].map(x => x.textContent), sub: fig.querySelector('.v-lh small')?.textContent || null } : null,
      notes: [...out.querySelectorAll(':scope > p.t-note')].map(p => p.textContent),
    };
  };
}

function ours(c) {
  if (!c.ok) return { invalid: c.message };
  const l = c.lane;
  return {
    rows: c.rows, list: c.list ? c.list.map(x => x.time + ' ' + x.label) : null, listTitle: c.listTitle || null,
    lane: l ? { aria: l.aria, labels: l.segs.flatMap(s => (s.dots || []).map(d => d.t).concat((s.labels || []).map(x => x.t))),
      key: (l.key || []).map(k => k.t), sub: l.sub || null } : null,
    notes: [...(c.notes || []), c.note],
  };
}

const DAYS = [['07:00', '22:00'], ['06:30', '21:00'], ['08:00', '00:30'], ['22:00', '06:00'], ['07:00', '07:00']];

for (const lang of LANGS) {
  test(`walk parity (${lang})`, () => {
    const run = site('dog-walk-calculator', 'walk', lang);
    const ages = [];
    for (let w = 6; w <= 60; w += 3) ages.push([w, 'weeks', 'w']);
    for (let m = 1; m <= 30; m++) ages.push([m, 'months', 'm']);
    for (let y = 1; y <= 21; y++) ages.push([y, 'years', 'y']);
    ages.push([2.5, 'months', 'm'], [11.99, 'months', 'm']);
    for (const [age, unit, u] of ages) for (const size of ['small', 'large']) for (const energy of ['low', 'moderate', 'high']) {
      const a = run({ 't-age': String(age), 't-unit': u, 't-size': size, 't-energy': energy });
      assert.deepStrictEqual(ours(F.walkCard(age, unit, size, energy, lang)), a, `walk ${lang} ${age} ${unit} ${size} ${energy}`);
    }
  });
  test(`feeding parity (${lang})`, () => {
    const run = site('puppy-feeding-schedule', 'feed', lang);
    const ages = [];
    for (let w = 6; w <= 106; w += 2) ages.push([w, 'weeks', 'w']);
    for (let m = 1; m <= 25; m++) ages.push([m, 'months', 'm']);
    for (const [age, unit, u] of ages) for (const size of ['small', 'medium', 'large']) for (const [wake, bed] of DAYS) {
      const a = run({ 't-age': String(age), 't-unit': u, 't-size': size, 't-wake': wake, 't-bed': bed });
      assert.deepStrictEqual(ours(F.feedingCard(age, unit, size, wake, bed, lang)), a, `feed ${lang} ${age} ${unit} ${size} ${wake}-${bed}`);
    }
  });
  test(`adult size parity (${lang})`, () => {
    const run = site('puppy-adult-size-estimator', 'size', lang);
    for (let m = 5; m <= 19; m++) for (const unit of ['kg', 'lb']) for (const w of [0, 1.2, 3, 5.5, 8, 12, 18, 25, 32, 45, 60, 80, 120, 260]) {
      const a = run({ 't-age': String(m), 't-w': String(w), 't-unit': unit });
      assert.deepStrictEqual(ours(F.adultSizeCard(m, w, unit, lang)), a, `size ${lang} ${m}m ${w}${unit}`);
    }
  });
  test(`dog age parity (${lang})`, () => {
    const run = site('dog-age-calculator', 'age', lang);
    for (let y = 0; y <= 17; y++) for (const m of [0, 1, 5, 6, 11, 12]) {
      const a = run({ 't-years': String(y), 't-months': String(m) });
      assert.deepStrictEqual(ours(F.humanAgeCard(y, m, lang)), a, `age ${lang} ${y}y ${m}m`);
    }
  });
}
