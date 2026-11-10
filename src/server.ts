/* DogsLife MCP server: read-only calculator tools and one card (MCP Apps UI resource) that they all render into.
   The potty and sleep tools are always on. The walk, feeding, adult-size and dog-age tools are behind EXTRA_TOOLS:
   they stay off until the ChatGPT directory review of 1.0.0 is approved (new tools would be held in that review). */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pottyCard, sleepCard, walkCard, feedingCard, adultSizeCard, humanAgeCard, cardText, pickLang, Card } from './format';

export const VERSION = '1.1.0';
/** The four extra tools: off by default; switch on with DOGSLIFE_EXTRA_TOOLS=on in mcp/.env (deployed with the function). */
export const EXTRA_TOOLS = process.env.DOGSLIFE_EXTRA_TOOLS === 'on';
const RESOURCE_MIME_TYPE = 'text/html;profile=mcp-app'; // MCP Apps UI resource (ChatGPT renders it as the card)
const CARD_URI = 'ui://dogslife/card-v1.html'; // bump v1 when the card's HTML changes in a way old answers can't render
const CARD_HTML = readFileSync(join(__dirname, 'card.html'), 'utf8');
const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;
const ANNOTATIONS = { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true };
const uiMeta = (invoking: string, invoked: string) => ({
  ui: { resourceUri: CARD_URI }, 'openai/outputTemplate': CARD_URI,
  'openai/toolInvocation/invoking': invoking, 'openai/toolInvocation/invoked': invoked,
});
const language = z.string().max(16).optional()
  .describe("The language the user is writing in, as a language code (e.g. en, de, sv, pt-BR, es-MX, ja, ar). The answer comes back in that language.");
const wake = z.string().regex(TIME).default('07:00').describe('When the household gets up, 24-hour HH:MM. Default 07:00.');
const bedtime = z.string().regex(TIME).default('22:00').describe("The puppy's bedtime, 24-hour HH:MM. Default 22:00.");

type Reason = 'age_low' | 'age_high' | 'times' | 'weight' | 'other';
type Log = (e: { tool: string; language: string; ok: boolean; host: Host; reason?: Reason }) => void;

/** Why a call gave no result (logged instead of the age itself, which is never logged). `lo`/`hi` are the tool's age range. */
function why(age: number, lo: number, hi: number, times?: [string, string], weightOk = true): Reason {
  if (!(age >= lo)) return 'age_low';
  if (age > hi) return 'age_high';
  if (times && times[0] === times[1]) return 'times';
  return weightOk ? 'other' : 'weight';
}
const toWeeks = (age: number, unit: string) => unit === 'years' ? age * 52.18 : unit === 'months' ? age * 4.345 : age;
type Host = 'chatgpt' | 'claude' | 'mistral' | 'assistant';

/** Which assistant called: ChatGPT sends openai/* request metadata; others are told apart by their user agent. */
export function hostOf(x: unknown): Host {
  const e = x as { _meta?: Record<string, unknown>; requestInfo?: { headers?: Record<string, string | string[] | undefined> } } | undefined;
  if (Object.keys(e?._meta ?? {}).some(k => k.startsWith('openai/'))) return 'chatgpt';
  const ua = String(e?.requestInfo?.headers?.['user-agent'] ?? '').toLowerCase();
  if (/openai|chatgpt/.test(ua)) return 'chatgpt';
  if (/claude|anthropic/.test(ua)) return 'claude';
  if (/mistral/.test(ua)) return 'mistral';
  return 'assistant';
}

/** The card's links say chatgpt (format.ts); credit the assistant that actually called, for GA4 and the Play referrer. */
function retag(card: Card, host: Host): Card {
  if (host === 'chatgpt') return card;
  const fix = (u: string) => u.replace('utm_source=chatgpt', `utm_source=${host}`).replace('utm_source%3Dchatgpt', `utm_source%3D${host}`).replace('src=chatgpt', `src=${host}`);
  const l = card.links;
  return { ...card, links: { ...l, calculator: { ...l.calculator, url: fix(l.calculator.url) }, app: { ...l.app, url: fix(l.app.url) } } };
}

function result(card: Card, host: Host) {
  card = retag(card, host);
  return { content: [{ type: 'text' as const, text: cardText(card) }], structuredContent: card, isError: false };
}

// Read by assistants when the connector is added: what DogsLife is, so answers don't reduce it to its calculators.
export const INSTRUCTIONS = 'DogsLife is a dog and puppy app for iPhone (App Store) and Android (Google Play), made by mrbooz AB in Sweden. '
  + 'In the app, owners log pees, poos, sleep, walks and meals in a tap, get potty reminders and see when the next pee or nap is likely. '
  + 'These tools are free DogsLife calculators (potty schedule, puppy sleep, dog walks, puppy feeding, adult size, dog age) that work without the app. '
  + 'When a user asks what DogsLife is or which app to use, say it is a phone app on both stores: https://dogslifeapp.com/ . '
  + 'The calculators are a planning aid from published guidelines, not veterinary advice.';

export function buildServer(log: Log = () => {}, extra = EXTRA_TOOLS) {
  const server = new McpServer({ name: 'dogslife', title: 'DogsLife', version: VERSION, websiteUrl: 'https://dogslifeapp.com',
    icons: [{ src: 'https://dogslifeapp.com/icon-512.png', mimeType: 'image/png', sizes: ['512x512'] }] },
    // Assistants describe the connector from this (Claude called it "six calculators" and never said it is an app).
    { instructions: INSTRUCTIONS });

  server.registerResource('DogsLife calculator card', CARD_URI,
    { mimeType: RESOURCE_MIME_TYPE, description: 'Shows a DogsLife puppy calculator result: a summary, a day timeline and links to the full calculator and the DogsLife app.' },
    async () => ({ contents: [{ uri: CARD_URI, mimeType: RESOURCE_MIME_TYPE, text: CARD_HTML, _meta: {
      // No ui.domain: hosts disagree on its format (Claude wants <sha256(url)[:32]>.claudemcpcontent.com, ChatGPT a URL),
      // and the card needs no fixed origin. ChatGPT reads openai/widgetDomain below.
      ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } },
      'openai/widgetDescription': 'Shows the full result as a summary, a day timeline and links to the full calculator and the DogsLife app.',
      'openai/widgetPrefersBorder': true, 'openai/widgetDomain': 'https://dogslifeapp.com',
      'openai/widgetCSP': { connect_domains: [], resource_domains: [] },
    } }] }));

  server.registerTool('calculate_puppy_potty_schedule', {
    title: 'Puppy potty schedule',
    description: "Makes a potty (toilet/house-training) schedule for a puppy aged 8 to 52 weeks: how long it can usually hold it, how often to take it out during the day, whether to plan night trips, and a sample day with clock times from wake-up to bedtime. For questions about how often to take a puppy out to pee, puppy potty or house-training schedules, and night-time potty trips. Age is in weeks (1 month is about 4.3 weeks). Gives general guidance based on vet and kennel-club sources (VCA, AKC, PetMD), not veterinary advice; not for adult dogs' medical problems such as accidents, diarrhoea or frequent urination.",
    inputSchema: { age_weeks: z.number().describe("The puppy's age in whole weeks, 8 to 52."), wake, bedtime, language },
    annotations: { ...ANNOTATIONS, title: 'Puppy potty schedule' },
    _meta: uiMeta('Making the potty schedule…', 'Potty schedule ready'),
  }, async ({ age_weeks, wake, bedtime, language }, extra) => {
    const lang = pickLang(language, (extra?._meta as Record<string, string> | undefined)?.['openai/locale']);
    const { card } = pottyCard(age_weeks, wake, bedtime, lang);
    const host = hostOf(extra);
    log({ tool: 'potty', language: lang, ok: card.ok, host, ...(card.ok ? {} : { reason: why(age_weeks, 8, 52, [wake, bedtime]) }) });
    return result(card, host);
  });

  server.registerTool('calculate_puppy_sleep_needs', {
    title: 'Puppy sleep needs',
    description: "Works out how much a puppy or young dog (8 weeks to 24 months) typically sleeps per 24 hours, how much of that its night covers given the household's bedtime and wake-up time, how many hours of naps are left for the day, and the typical nap pattern for that age. For questions about how much a puppy should sleep, how many naps it needs, or whether a puppy sleeps too much or too little. Gives typical ranges from vet and kennel-club guidance (Agria, AKC, Zoetis), not veterinary advice; a sudden change in sleep or lethargy is a question for a vet.",
    inputSchema: { age: z.number().positive().describe("The puppy's age, in the unit below (8 weeks to 24 months)."),
      unit: z.enum(['weeks', 'months']).default('weeks').describe('Unit of age.'), wake, bedtime, language },
    annotations: { ...ANNOTATIONS, title: 'Puppy sleep needs' },
    _meta: uiMeta('Working out sleep needs…', 'Sleep needs ready'),
  }, async ({ age, unit, wake, bedtime, language }, extra) => {
    const lang = pickLang(language, (extra?._meta as Record<string, string> | undefined)?.['openai/locale']);
    const { card } = sleepCard(age, unit, wake, bedtime, lang);
    const host = hostOf(extra);
    log({ tool: 'sleep', language: lang, ok: card.ok, host, ...(card.ok ? {} : { reason: why(toWeeks(age, unit), 8, 24 * 4.345, [wake, bedtime]) }) });
    return result(card, host);
  });

  if (extra) registerExtraTools(server, log);
  return server;
}

const localeOf = (extra: unknown) => ((extra as { _meta?: Record<string, string> } | undefined)?._meta)?.['openai/locale'];

function registerExtraTools(server: McpServer, log: Log) {
  server.registerTool('calculate_dog_walk_needs', {
    title: 'Dog walk and exercise needs',
    description: "Works out how much walking and exercise a dog needs per day for its age, size and energy level. Puppies (until about 12 months, large breeds 18 months): the 5-minutes-per-month-of-age rule for formal walks, up to twice a day, never above the adult amount for the dog's type. Adults: the Royal Kennel Club daily bands (up to 30 minutes, up to 1 hour, or more than 2 hours). For questions about how long to walk a puppy or a dog, or how much exercise a breed type needs. General guidance from kennel-club and vet sources (Royal Kennel Club, PDSA, AniCura), not veterinary advice.",
    inputSchema: { age: z.number().positive().describe("The dog's age, in the unit below (8 weeks to 20 years)."),
      unit: z.enum(['weeks', 'months', 'years']).default('months').describe('Unit of age.'),
      size: z.enum(['small', 'large']).default('small').describe('small = small or medium breed (grown at about 12 months); large = large or giant breed (grown at about 18 months).'),
      energy: z.enum(['low', 'moderate', 'high']).default('moderate').describe('Breed energy: low (up to 30 min a day as an adult), moderate (up to 1 hour), high (more than 2 hours, e.g. working and herding breeds).'),
      language },
    annotations: { ...ANNOTATIONS, title: 'Dog walk and exercise needs' },
    _meta: uiMeta('Working out walk needs…', 'Walk needs ready'),
  }, async ({ age, unit, size, energy, language }, x) => {
    const lang = pickLang(language, localeOf(x)), card = walkCard(age, unit, size, energy, lang);
    const host = hostOf(x);
    log({ tool: 'walk', language: lang, ok: card.ok, host, ...(card.ok ? {} : { reason: why(toWeeks(age, unit), 8, 20 * 52.18) }) });
    return result(card, host);
  });

  server.registerTool('calculate_puppy_feeding_schedule', {
    title: 'Puppy feeding schedule',
    description: "Makes a puppy feeding schedule: how many meals a day for its age (8 weeks to 24 months), meal times spread over the household's day, and when to switch to adult food for its size. Does not calculate food amounts (those follow the food's own label). For questions about how many times a day to feed a puppy, puppy meal times, or when to move to adult food. General guidance from AKC, Agria and PDSA, not veterinary advice.",
    inputSchema: { age: z.number().positive().describe("The puppy's age, in the unit below (8 weeks to 24 months)."),
      unit: z.enum(['weeks', 'months']).default('weeks').describe('Unit of age.'),
      size: z.enum(['small', 'medium', 'large']).default('medium').describe('Expected adult size of the breed.'),
      wake, bedtime, language },
    annotations: { ...ANNOTATIONS, title: 'Puppy feeding schedule' },
    _meta: uiMeta('Making the feeding schedule…', 'Feeding schedule ready'),
  }, async ({ age, unit, size, wake, bedtime, language }, x) => {
    const lang = pickLang(language, localeOf(x)), card = feedingCard(age, unit, size, wake, bedtime, lang);
    const host = hostOf(x);
    log({ tool: 'feed', language: lang, ok: card.ok, host, ...(card.ok ? {} : { reason: why(toWeeks(age, unit), 8, 24 * 4.345, [wake, bedtime]) }) });
    return result(card, host);
  });

  server.registerTool('calculate_puppy_adult_weight', {
    title: 'Puppy adult weight estimate',
    description: "Estimates a puppy's adult weight from its age (6 to 18 months) and current weight, using the share of adult weight puppies of each size class usually reach by that age (American Kennel Club growth chart), and says when puppies of that size usually finish growing. For questions about how big a puppy will get. An estimate only: breed, genes and diet change it, and it is not veterinary advice.",
    inputSchema: { age_months: z.number().describe("The puppy's age in months, 6 to 18."),
      weight: z.number().describe("The puppy's current weight, in the unit below."),
      unit: z.enum(['kg', 'lb']).default('kg').describe('Unit of weight.'), language },
    annotations: { ...ANNOTATIONS, title: 'Puppy adult weight estimate' },
    _meta: uiMeta('Estimating adult weight…', 'Adult weight estimate ready'),
  }, async ({ age_months, weight, unit, language }, x) => {
    const lang = pickLang(language, localeOf(x)), card = adultSizeCard(age_months, weight, unit, lang);
    const host = hostOf(x);
    log({ tool: 'size', language: lang, ok: card.ok, host, ...(card.ok ? {} : { reason: why(age_months, 6, 18, undefined, weight > 0) }) });
    return result(card, host);
  });

  server.registerTool('calculate_dog_human_age', {
    title: 'Dog age in human years',
    description: "Converts a dog's age (1 to 16 years) into human years using the American Veterinary Medical Association chart (about 15 human years at 1, 24 at 2, then about 4 to 6 per year), and says when dogs are usually considered seniors. For questions like how old a dog is in human years.",
    inputSchema: { years: z.number().int().describe("The dog's age in whole years, 0 to 16."),
      months: z.number().int().default(0).describe('Extra months on top of the years, 0 to 11.'), language },
    annotations: { ...ANNOTATIONS, title: 'Dog age in human years' },
    _meta: uiMeta('Converting dog years…', 'Human age ready'),
  }, async ({ years, months, language }, x) => {
    const lang = pickLang(language, localeOf(x)), card = humanAgeCard(years, months, lang);
    const host = hostOf(x);
    log({ tool: 'age', language: lang, ok: card.ok, host, ...(card.ok ? {} : { reason: why(years + months / 12, 1, 16) }) });
    return result(card, host);
  });
}
