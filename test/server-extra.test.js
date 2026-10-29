/* The four extra tools, switched on with DOGSLIFE_EXTRA_TOOLS=on (off by default: test/server.test.js checks the default has 2). */
process.env.DOGSLIFE_EXTRA_TOOLS = 'on';
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { mcp } = require('../lib/index.js');

let srv, url;
test.before(async () => {
  const app = express(); app.use(express.json()); app.all('/mcp', (req, res) => mcp(req, res));
  await new Promise(ok => { srv = app.listen(0, ok); });
  url = new URL(`http://127.0.0.1:${srv.address().port}/mcp`);
});
test.after(() => srv.close());
async function client() { const c = new Client({ name: 'test', version: '1' }); await c.connect(new StreamableHTTPClientTransport(url)); return c; }

test('six tools, all read-only with titles and the card', async () => {
  const c = await client();
  const { tools } = await c.listTools();
  assert.deepStrictEqual(tools.map(t => t.name).sort(), ['calculate_dog_human_age', 'calculate_dog_walk_needs', 'calculate_puppy_adult_weight',
    'calculate_puppy_feeding_schedule', 'calculate_puppy_potty_schedule', 'calculate_puppy_sleep_needs']);
  for (const t of tools) {
    assert.strictEqual(t.annotations.readOnlyHint, true); assert.strictEqual(t.annotations.title, t.title);
    assert.strictEqual(t._meta.ui.resourceUri, 'ui://dogslife/card-v1.html');
    assert.ok(!/free|no ads|iphone|\bask\b|reply with/i.test(t.description), t.name);
  }
  await c.close();
});

test('each extra tool answers, in the asked language, with working links', async () => {
  const c = await client();
  const cases = [
    ['calculate_dog_walk_needs', { age: 4, unit: 'months', size: 'large', energy: 'high', language: 'sv' }, 'walk', 'sv'],
    ['calculate_puppy_feeding_schedule', { age: 10, unit: 'weeks', size: 'small', wake: '06:30', bedtime: '22:00', language: 'fr' }, 'feed', 'fr'],
    ['calculate_puppy_adult_weight', { age_months: 6, weight: 12, unit: 'kg', language: 'de' }, 'size', 'de'],
    ['calculate_dog_human_age', { years: 7, months: 6, language: 'ja' }, 'age', 'ja'],
  ];
  for (const [name, args, tool, lang] of cases) {
    const r = await c.callTool({ name, arguments: args }), s = r.structuredContent;
    assert.strictEqual(s.ok, true, name); assert.strictEqual(s.tool, tool); assert.strictEqual(s.language, lang);
    assert.ok(s.rows.length >= 2, name);
    assert.match(s.links.calculator.url, new RegExp(`^https://dogslifeapp\\.com/${lang}/tools/[a-z0-9-]+/\\?utm_source=assistant&utm_medium=app&utm_campaign=${tool}$`));
    assert.match(s.links.app.url, /^https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.mrbooz\.dogslife&referrer=/);
    assert.ok(!r.content[0].text.includes('play.google.com'), 'no app link in the text answer');
  }
  const bad = await c.callTool({ name: 'calculate_dog_human_age', arguments: { years: 0, months: 3 } });
  assert.strictEqual(bad.structuredContent.ok, false);
  await c.close();
});
