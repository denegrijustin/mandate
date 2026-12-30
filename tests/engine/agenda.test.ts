import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { town } from '../town.ts';
import { campaign, days, office, refused } from '../helpers.ts';
import { must, playDays } from '../../src/engine/bot.ts';
import { inPlay, makeAgenda, sort, subject, type Found } from '../../src/engine/agenda.ts';
import { THEME, THEMES } from '../../src/engine/content/themes.ts';
import { checksum, fromText, toFile } from '../../src/engine/save.ts';
import { localNews, lookUp, readNews, type Search } from '../../src/app/search.ts';
import { cleanTitle } from '../../src/app/news-file.ts';
import { TOWNS } from '../town.ts';
import { fold, type Town } from '../../src/app/places.ts';

const h = (title: string, i = 0) => ({ title, url: `https://site${i}.example/${i}`, site: `site${i}.example`, date: '20261229' });
const found: Found = { at: 'December 29, 2026', headlines: { local: ['City council approves water rate increase', 'Residents demand pothole repairs on Main Street', 'Rent prices climb as housing shortage grows', 'Water main breaks leave homes dry'].map(h), state: ['Lawmakers debate property tax relief at statehouse', 'Governor signs school funding bill'].map(h), federal: ['Congress weighs new tariffs on imports'].map(h) } };
const boise = town('Boise', 'ID'), agenda = makeAgenda(boise, found), first = agenda.items.filter((x) => x.level === 'local')[0]!, start = () => campaign('ag', { place: boise, agenda, stances: { [first.theme]: THEME[first.theme]!.approaches[0]!.id } });

describe('sorting headlines', () => {
  it('reads subjects and skips crime reports and sports', () => { expect(subject('Residents demand pothole repairs on Main Street', 'local')).toBe('street-repair'); expect(subject('Congress weighs new tariffs on imports', 'federal')).toBe('us-tariffs'); expect(sort(['Man arrested after downtown shooting on Friday', 'Tigers score late to win football playoff'].map(h), 'local')).toEqual([]); });
  it('fills gaps with general concerns and marks them', () => { for (const l of ['local', 'state', 'federal']) expect(agenda.items.filter((x) => x.level === l).length).toBeGreaterThanOrEqual(4); expect(agenda.items.every((x) => x.live === x.sources.length > 0)).toBe(true); const none = makeAgenda(boise, null); expect(none.searched).toBeNull(); expect(none.items.some((x) => x.live)).toBe(false); });
  it('gives every subject at least two answers that cost someone something', () => { for (const t of THEMES) { expect(t.approaches.length).toBeGreaterThan(1); for (const a of t.approaches) { expect(a.upside && a.downside).toBeTruthy(); expect(Math.max(...Object.values(a.likes))).toBeGreaterThan(0); } } });
});
describe('positions', () => {
  it('keeps to four, and only on subjects in this race', () => {
    let s = start(); const l = inPlay(s, 'mayor'); for (const x of l.slice(1, 4)) s = must(s, { type: 'race.stance', theme: x.theme, approach: THEME[x.theme]!.approaches[0]!.id }); expect(refused(s, { type: 'race.stance', theme: l[4]!.theme, approach: THEME[l[4]!.theme]!.approaches[0]!.id })).toBe('limit');
    const fed = s.agenda!.items.find((x) => x.level === 'federal')!; expect(refused(s, { type: 'race.stance', theme: fed.theme, approach: THEME[fed.theme]!.approaches[0]!.id })).toBe('invalid'); expect(refused(s, { type: 'race.stance', theme: '__proto__', approach: null })).toBe('not-found');
  });
  it('costs credibility to flip after the first week', () => { const t = first.theme, to = THEME[t]!.approaches[1]!.id, a = must(start(), { type: 'race.stance', theme: t, approach: to }), late = days(start(), 9), b = must(late, { type: 'race.stance', theme: t, approach: to }); expect(a.race!.candidates[0]!.valence).toBe(start().race!.candidates[0]!.valence); expect(b.race!.candidates[0]!.valence).toBeLessThan(late.race!.candidates[0]!.valence); });
  it('gives rivals positions of their own', () => { expect(start().race!.candidates.slice(1).every((c) => Object.keys(c.stances ?? {}).length > 0)).toBe(true); });
});
it('brings state subjects after months in office and national ones later', () => {
  const level = (s: ReturnType<typeof office>, l: string) => s.agenda!.items.some((x) => x.level === l && s.agenda!.surfaced.includes(x.theme)); let s = office('up', { place: boise, agenda }); s = playDays(s, 60); expect([level(s, 'state'), level(s, 'federal')]).toEqual([false, false]); s = playDays(s, 120); expect([level(s, 'state'), level(s, 'federal')]).toEqual([true, false]); s = playDays(s, 280); expect(level(s, 'federal')).toBe(true);
});
describe('saves', () => {
  const bad = (f: (s: any) => void) => { const o = JSON.parse(JSON.stringify(toFile(start()))); f(o.state); o.checksum = checksum(o.state); return JSON.stringify(o); };
  it('upgrades a version 2 save to the Olathe scenario', () => { const r = fromText((() => { const o = JSON.parse(JSON.stringify(toFile(campaign('v2')))); o.schema = o.state.schema = 2; for (const k of ['place', 'agenda', 'stances']) delete o.state[k]; o.checksum = checksum(o.state); return JSON.stringify(o); })()); expect(r.migratedFrom).toBe(2); expect(r.state.place).toBeNull(); expect(r.state.agenda).toBeNull(); days(r.state, 10); });
  it.each([['a script link', (s: any) => { s.agenda.items[0].sources[0].url = 'javascript:alert(1)'; }], ['an unknown subject', (s: any) => { s.agenda.items[0].theme = 'constructor'; }], ['an unknown state', (s: any) => { s.place.state = 'ZZ'; }], ['a giant town', (s: any) => { s.place.pop = 1e12; }], ['a broken outline', (s: any) => { s.place.shape = [5]; }]])('refuses %s', (_n, f) => { expect(() => fromText(bad(f))).toThrow(); });
});
describe('headline lists', () => {
  const towns = TOWNS.map(([name, state, county, pop, x, y], i): Town => ({ i, name, state, county, pop, x, y, key: fold(name) })), eagle = towns.find((t) => t.name === 'Eagle' && t.state === 'ID')!, r = (t: string, i = 0) => [t, `https://a${i}.example/${i}`, '20261220'], file = (o = {}) => JSON.stringify({ updated: '2026-12-30', towns: {}, counties: {}, state: [], ...o });
  it('drops anything that is not a plain headline', () => { const n = readNews(file({ towns: { Boise: [r('Boise council approves water plan'), ['x', 'javascript:alert(1)', '20261220'], ['y', 'https://a.example', 'soon'], 5, null] }, state: 'no' })); expect(n.towns.get('Boise')).toHaveLength(1); expect(n.state).toEqual([]); expect(() => readNews('{"a":1}')).toThrow(); expect(() => readNews('<html>')).toThrow(); });
  it('fills a quiet town from its county and closest neighbors, and says so', () => {
    const rich = ['Boise council approves new water system', 'Pothole repairs delayed again in Boise', 'Boise rents climb as housing shortage grows', 'Boise property tax rate debate heats up', 'Boise bus service cuts proposed', 'Boise police staffing shortage worries council'].map(r), n = readNews(file({ towns: { Eagle: [r('Eagle library hours may shrink')], Boise: rich, 'Idaho Falls': [r('Idaho Falls school closures proposed')] }, counties: { Ada: [r('Ada County weighs data center rules')] } })), l = localNews(n, eagle, towns);
    expect(l.headlines[0]!.title).toContain('Eagle'); expect(l.nearby).toEqual(['Ada County', 'Boise']); expect(l.headlines.some((x) => x.title.includes('Idaho Falls'))).toBe(false); const b = localNews(n, towns.find((t) => t.name === 'Boise' && t.state === 'ID')!, towns); expect(b.nearby).toEqual([]);
  });
  it('cleans titles', () => { expect(cleanTitle('City weighs new &#x201C;tiny home&#x201D; rules for lots | KTVB 7')).toBe('City weighs new “tiny home” rules for lots'); expect(cleanTitle('School board votes on closing two schools - The Daily Times')).toBe('School board votes on closing two schools'); });
  afterEach(() => { vi.unstubAllGlobals(); });
  it('uses the packed copy when the daily one is out of reach, and asks only by state', async () => {
    const asked: string[] = []; vi.stubGlobal('navigator', { onLine: true }); vi.stubGlobal('fetch', async (u: string) => { asked.push(u); if (u.startsWith('https:')) throw new Error('blocked'); return new Response(file({ towns: { Eagle: [r('Eagle library hours may shrink')] }, state: [r('Lawmakers debate state budget')] })); });
    let last: Search | null = null; await lookUp(eagle, towns, new AbortController().signal, (s) => { last = s; }); expect(last!.stages).toEqual({ local: 'done', state: 'done', federal: 'done' }); expect(last!.found.at).toBe('December 30, 2026'); expect(asked.map((u) => u.split('/').at(-1)).sort()).toEqual(['ID.json', 'ID.json', 'US.json', 'US.json']); expect(asked.join()).not.toMatch(/Eagle/i);
  });
  it('reports a failure when nothing can be read', async () => { vi.stubGlobal('navigator', { onLine: true }); vi.stubGlobal('fetch', async () => new Response('no', { status: 404 })); let last: Search | null = null; await lookUp(eagle, towns, new AbortController().signal, (s) => { last = s; }); expect(last!.stages).toEqual({ local: 'failed', state: 'failed', federal: 'failed' }); });
});
it('ships a readable list for every state and the country', () => { let full = 0; for (const st of [...new Set(TOWNS.map((t) => t[1])), 'US']) { const n = readNews(readFileSync(`static/news/${st}.json`, 'utf8')); if (n.state.length) full++; for (const t of n.towns.keys()) expect(TOWNS.some((x) => x[0] === t && x[1] === st), `${t}, ${st}`).toBe(true); } expect(full).toBeGreaterThan(45); });
