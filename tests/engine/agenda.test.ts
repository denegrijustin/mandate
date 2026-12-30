import { afterEach, describe, expect, it, vi } from 'vitest';
import { town } from '../town.ts';
import { campaign, days, office, refused } from '../helpers.ts';
import { must, playDays } from '../../src/engine/bot.ts';
import { inPlay, makeAgenda, sort, subject, type Found } from '../../src/engine/agenda.ts';
import { THEME, THEMES } from '../../src/engine/content/themes.ts';
import { checksum, fromText, toFile } from '../../src/engine/save.ts';
import { read, searches, validAsk } from '../../src/app/issue-query.ts';
import { handleIssues } from '../../worker-issues.js';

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
describe('search', () => {
  it('sends only place names, and drops anything unsafe in the answer', () => {
    const a = validAsk({ level: 'local', place: 'Coeur d’Alene" OR x', county: 'Kootenai', state: 'ID' })!, u = new URL(searches(a)[0]!); expect(u.host).toBe('api.gdeltproject.org'); expect(u.searchParams.get('query')).not.toContain('" OR x'); expect(validAsk({ level: 'local', place: 'x', county: '', state: 'constructor' })).toBeNull();
    const l = read(JSON.stringify({ articles: [{ title: 'Road plan &amp; budget , now', url: 'https://a.example/1', domain: 'a.example', seendate: '20261229T101500Z' }, { title: 'x', url: 'javascript:alert(1)' }, { title: 5 }, null] }), a); expect(l).toEqual([{ title: 'Road plan & budget, now', url: 'https://a.example/1', site: 'a.example', date: '20261229' }]); expect(() => read('Please limit requests', a)).toThrow();
  });
  it('builds a valid question for every town', () => { for (const [n, st] of [['Ely', 'NV'], ['New York', 'NY'], ['Cañon City', 'CO']] as const) for (const u of searches(validAsk({ level: 'local', place: n, county: 'Some', state: st })!)) { const q = new URL(u).searchParams.get('query')!; expect(q.split('"').length % 2).toBe(1); expect(q).toMatch(/^[\x20-\x7e]+$/); } });
  afterEach(() => { vi.unstubAllGlobals(); });
  it('relays only its own questions', async () => {
    const get = vi.fn(async (_u: string) => new Response(JSON.stringify({ articles: found.headlines.local.concat(found.headlines.state).map((x) => ({ title: x.title, url: x.url, domain: x.site, seendate: x.date })) }))); vi.stubGlobal('fetch', get); const at = (q: string, method = 'GET') => handleIssues(new Request(`https://game.example/mandate/api/issues?${q}`, { method }));
    const ok = await at('level=local&place=Boise&county=Ada&state=ID&url=https://evil.example'); expect(ok.status).toBe(200); expect((await ok.json()).articles).toHaveLength(6); expect(new URL(get.mock.calls[0]![0]).host).toBe('api.gdeltproject.org'); expect((await at('level=local&place=&state=ID')).status).toBe(400); expect((await at('level=state&state=ID', 'POST')).status).toBe(405); expect(get).toHaveBeenCalledTimes(1);
    get.mockResolvedValueOnce(new Response('Please limit requests')); expect((await at('level=state&state=ID')).status).toBe(502);
  });
});
