/* End to end over HTTP: the deployed handler (lib/index.js `mcp`) behind express, driven by the MCP SDK client. */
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

async function client() {
  const c = new Client({ name: 'test', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(url));
  return c;
}

test('lists the read-only tools linked to the card (six with DOGSLIFE_EXTRA_TOOLS=on, else two)', async () => {
  const c = await client();
  const { tools } = await c.listTools();
  const base = ['calculate_puppy_potty_schedule', 'calculate_puppy_sleep_needs'];
  const extra = ['calculate_dog_human_age', 'calculate_dog_walk_needs', 'calculate_puppy_adult_weight', 'calculate_puppy_feeding_schedule'];
  assert.deepStrictEqual(tools.map(t => t.name).sort(), (process.env.DOGSLIFE_EXTRA_TOOLS === 'on' ? [...base, ...extra] : base).sort());
  for (const t of tools) {
    assert.deepStrictEqual(t.annotations, { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true, title: t.title });
    assert.strictEqual(t._meta.ui.resourceUri, 'ui://dogslife/card-v1.html');
    assert.strictEqual(t._meta['openai/outputTemplate'], 'ui://dogslife/card-v1.html');
    assert.ok(!/free|no ads|iphone/i.test(t.description), t.name);
  }
  const r = await c.readResource({ uri: 'ui://dogslife/card-v1.html' });
  assert.strictEqual(r.contents[0].mimeType, 'text/html;profile=mcp-app');
  assert.match(r.contents[0].text, /ui\/initialize/);
  await c.close();
});

test('potty schedule in German, with defaults', async () => {
  const c = await client();
  const r = await c.callTool({ name: 'calculate_puppy_potty_schedule', arguments: { age_weeks: 10, language: 'de-DE' } });
  const s = r.structuredContent;
  assert.strictEqual(s.ok, true); assert.strictEqual(s.language, 'de');
  assert.strictEqual(s.list[0].time, '07:00'); assert.strictEqual(s.list.at(-1).night, true);
  assert.match(s.links.calculator.url, /^https:\/\/dogslifeapp\.com\/de\/tools\/welpen-toilettenplan-rechner\/\?age=10&wake=07:00&bed=22:00&utm_source=assistant/);
  assert.strictEqual(s.links.app.label, 'Plan in DogsLife speichern');
  assert.strictEqual(s.links.app.url, 'https://dogslifeapp.com/plan?v=1&tool=potty&age_w=10&wake=07:00&bed=22:00&src=assistant');
  assert.match(r.content[0].text, /Toilettenplan|Welpe/);
  assert.ok(!r.content[0].text.includes('play.google.com') && !r.content[0].text.includes('/plan?'), 'no app link in the text answer');
  await c.close();
});

test('sleep needs: months, client locale fallback, invalid ages', async () => {
  const c = await client();
  let r = await c.callTool({ name: 'calculate_puppy_sleep_needs', arguments: { age: 4, unit: 'months', wake: '06:30', bedtime: '21:30' }, _meta: { 'openai/locale': 'pt-BR' } });
  assert.strictEqual(r.structuredContent.language, 'pt-br'); assert.strictEqual(r.structuredContent.ok, true);
  assert.match(r.structuredContent.links.app.url, /^https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.mrbooz\.dogslife&referrer=utm_source%3Dchatgpt/);
  r = await c.callTool({ name: 'calculate_puppy_sleep_needs', arguments: { age: 5, unit: 'weeks' } });
  assert.strictEqual(r.structuredContent.ok, false); assert.match(r.content[0].text, /8 weeks to 24 months/);
  r = await c.callTool({ name: 'calculate_puppy_potty_schedule', arguments: { age_weeks: 60, language: 'xx' } });
  assert.strictEqual(r.structuredContent.ok, false); assert.strictEqual(r.structuredContent.language, 'en');
  await c.close();
});

test('GET is refused (stateless server)', async () => {
  const res = await fetch(url);
  assert.strictEqual(res.status, 405);
});

test('card links credit the assistant that called', async () => {
  const links = r => [r.structuredContent.links.calculator.url, r.structuredContent.links.app.url].join(' ');
  const args = { name: 'calculate_puppy_potty_schedule', arguments: { age_weeks: 10 } };
  const claude = new Client({ name: 'test', version: '1' });
  await claude.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { 'User-Agent': 'Claude-User/1.0' } } }));
  const a = links(await claude.callTool(args));
  assert.match(a, /utm_source=claude|src=claude|utm_source%3Dclaude/); assert.doesNotMatch(a, /chatgpt/);
  await claude.close();
  const c = await client();
  assert.doesNotMatch(links(await c.callTool({ ...args, _meta: { 'openai/locale': 'en' } })), /claude|assistant/);
  const other = links(await c.callTool(args));
  assert.match(other, /assistant/); assert.doesNotMatch(other, /chatgpt/);
  await c.close();
});
