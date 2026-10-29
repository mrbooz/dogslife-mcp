/* Parity: the website calculators (content/tools/*.js, run in jsdom) and the ChatGPT port (lib/format.js) must give
   identical summaries, sample days, patterns and lane labels for every age, several days and three languages. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { pottyCard, sleepCard } = require('../lib/format.js');
const S = require('../lib/strings.json');

const TOOLS = path.join(__dirname, '../../content/tools');
const DAYS = [['07:00', '22:00'], ['06:30', '21:00'], ['05:45', '23:30'], ['08:00', '00:30'], ['22:00', '06:00'], ['07:00', '07:00'], ['07:15', '19:45']];
const LANGS = ['en', 'de', 'ar'];

function site(slug, lang, fill) {
  const L = S[lang], key = slug.includes('potty') ? 'potty' : 'sleep';
  const dom = new JSDOM(`<!doctype html><html dir="${L.dir}"><body><div id="dl-tool" data-tool="${slug}" data-lang="${lang}" data-dec="${L.dec}"></div></body></html>`,
    { runScripts: 'outside-only', url: 'https://dogslifeapp.com/tools/x/' });
  const w = dom.window;
  w.document.getElementById('dl-tool').setAttribute('data-ui', JSON.stringify(L[key].ui));
  w.eval(fs.readFileSync(path.join(TOOLS, slug + '.js'), 'utf8'));
  return function run(vals) {
    for (const [id, v] of Object.entries(vals)) w.document.getElementById(id).value = v;
    w.document.querySelector('form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true }));
    const out = w.document.querySelector('.t-out');
    const ols = [...out.querySelectorAll(':scope > ol')];
    const rows = ols[0] ? [...ols[0].children].map(li => ({ label: li.children[0].textContent, value: li.children[1].textContent })) : [];
    const list = ols[1] ? [...ols[1].children].map(li => li.children[0].textContent + ' ' + li.children[1].textContent) : null;
    const fig = out.querySelector('figure');
    const lane = fig ? { aria: fig.getAttribute('aria-label'), labels: [...fig.querySelectorAll('.v-t')].map(x => x.textContent),
      heads: [...fig.querySelectorAll('.v-seg-h span')].map(x => x.textContent), sub: fig.querySelector('.v-lh small')?.textContent } : null;
    const pattern = [...out.querySelectorAll(':scope > p:not(.t-note)')].map(p => p.textContent).filter(t => key === 'sleep')[0] || null;
    const invalid = out.querySelector(':scope > p.t-note') && !ols.length ? out.textContent : null;
    return { rows, list, lane, pattern, invalid };
  };
}

function ours(card) {
  if (!card.ok) return { rows: [], list: null, lane: null, pattern: null, invalid: card.message };
  const l = card.lane;
  const labels = l.segs.flatMap(s => (s.dots || []).filter(d => d.t).map(d => ({ m: d.m, t: d.t })).concat(s.labels || []).map(x => x.t));
  return { rows: card.rows, list: card.list ? card.list.map(x => x.time + ' ' + x.label) : null,
    lane: { aria: l.aria, labels, heads: l.segs.flatMap(s => s.head.map(h => h || '')), sub: l.sub }, pattern: card.pattern || null, invalid: null };
}

for (const lang of LANGS) {
  test(`potty parity (${lang})`, () => {
    const run = site('puppy-potty-schedule', lang);
    let n = 0;
    for (let w = 6; w <= 54; w++) for (const [wake, bed] of DAYS) {
      const a = run({ 't-age': String(w), 't-wake': wake, 't-bed': bed }), b = ours(pottyCard(w, wake, bed, lang).card);
      assert.deepStrictEqual(b, a, `potty ${lang} ${w}w ${wake}-${bed}`); n++;
    }
    assert.ok(n > 300);
  });
  test(`sleep parity (${lang})`, () => {
    const run = site('puppy-sleep-calculator', lang);
    const ages = [];
    for (let w = 6; w <= 106; w++) ages.push([w, 'weeks']);
    for (let m = 1; m <= 25; m++) ages.push([m, 'months']);
    ages.push([1.9, 'months'], [3.5, 'months'], [6.05, 'months']);
    for (const [age, unit] of ages) for (const [wake, bed] of DAYS) {
      const a = run({ 't-age': String(age), 't-unit': unit === 'months' ? 'm' : 'w', 't-wake': wake, 't-bed': bed });
      const b = ours(sleepCard(age, unit, wake, bed, lang).card);
      assert.deepStrictEqual(b, a, `sleep ${lang} ${age} ${unit} ${wake}-${bed}`);
    }
  });
}
