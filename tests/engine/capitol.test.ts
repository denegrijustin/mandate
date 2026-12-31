import { describe, expect, it } from 'vitest';
import { attempt, must, playDays } from '../../src/engine/bot.ts';
import { bargain, bench, castVote, expected, fileBill, live, meetBloc, needed, stateThemes, view } from '../../src/engine/capitol.ts';
import { BLOCS, chamberOf, limitOf } from '../../src/engine/content/capitol.ts';
import { STATES } from '../../src/engine/content/states.ts';
import { openings, skipCost } from '../../src/engine/campaign.ts';
import { reconcile } from '../../src/engine/core.ts';
import { fromText, toFile } from '../../src/engine/save.ts';
import { SAMPLE } from '../../src/engine/sample.ts';
import { createCareer, firstDay, restartOptions } from '../../src/engine/world.ts';
import { isQuiet } from '../../src/engine/pace.ts';
import { run } from '../../src/engine/engine.ts';
import { parts } from '../../src/engine/calendar.ts';
import type { GameState } from '../../src/engine/types.ts';

const seat = (seed: string, o: Partial<Parameters<typeof createCareer>[0]> = {}) => createCareer({ ...SAMPLE, seed, start: 'office', office: 'state-house', party: 'Republican', ...o });
const place = (state: string) => ({ id: `${state}/Testville`, name: 'Testville', state, county: 'Test', pop: 40_000, lon: -100, lat: 40, shape: [], near: ['Elsewhere'] });
const pass = (s: GameState, days: number) => { for (let i = 0; i < days; i++) { s = must(s, { type: 'time.advance', days: 1, untilInterrupt: false }); if (s.night && !s.night.finished) while (!s.night!.finished) s = must(s, { type: 'night.advance', minutes: 60 }); } return s; };
const refuse = (s: GameState, c: Parameters<typeof run>[1]) => { const r = run(s, c); expect(r.ok).toBe(false); return r.ok ? '' : r.error; };

describe('chambers', () => {
  it('cover every state, with a senate everywhere but Nebraska and none in the capital district', () => {
    for (const st of Object.keys(STATES)) { const h = chamberOf(st, 'state-house', 'x'), u = chamberOf(st, 'state-senate', 'x'); if (st === 'DC') { expect(h).toBeNull(); expect(u).toBeNull(); continue; } expect(h!.seats).toBeGreaterThan(39); expect(h!.age).toBeGreaterThan(17); if (st === 'NE') expect(u).toBeNull(); else expect(u!.seats).toBeGreaterThan(19); }
    expect(chamberOf('KS', 'state-house', 'x')!.seats).toBe(125); expect(chamberOf('NH', 'state-house', 'x')!.seats).toBe(400); expect(limitOf('KS')).toBeNull();
  });
  it('seat every member exactly once', () => { for (const st of ['AK', 'HI', 'NH', 'CA', 'NE', 'WY']) for (const office of ['state-house', 'state-senate'] as const) { const k = chamberOf(st, office, `${st}/Testville`); if (!k) continue; const s = seat('count', { place: place(st), office, age: 45 }); expect(s.capitol!.blocs.reduce((n, b) => n + b.seats, 0)).toBe(k.seats - 1); expect(s.capitol!.blocs.every((b) => b.seats > 0)).toBe(true); fromText(JSON.stringify(toFile(s))); } });
});
describe('starting above city hall', () => {
  it('begins in office or in the race, with a short past and nothing city hall teaches', () => {
    const s = seat('skip'); expect(s.office.id).toBe('state-house'); expect(parts(s.day)).toMatchObject({ y: 2027, m: 1 }); expect(s.powers.held).toEqual(['state-house']); expect(s.careerLog[0]!.text).toMatch(/neighborhood board/);
    const r = createCareer({ ...SAMPLE, seed: 'skip', office: 'state-senate', start: 'campaign', party: 'Democratic' }); expect(r.race!.office).toBe('state-senate'); expect(r.race!.year).toBe(firstDay(null, 'state-senate', 'campaign').year); expect(r.race!.candidates).toHaveLength(2);
    expect(createCareer(restartOptions(s)).capitol).toEqual(s.capitol);
  });
  it('enforces the state’s minimum age', () => { expect(() => seat('young', { place: place('TX'), office: 'state-senate', age: 24 })).toThrow(/26/); expect(() => seat('none', { place: place('NE'), office: 'state-senate' })).toThrow(/does not exist/); });
  it('lets a resident file for any open level and says what they would miss', () => {
    let s = createCareer({ ...SAMPLE, seed: 'jump', start: 'office' }); s = pass(s, 40); const list = openings(s); expect(list.map((o) => o.office).sort()).toEqual(['council', 'governor', 'mayor', 'president', 'state-house', 'state-senate', 'us-house', 'us-senate']);
    const u = list.find((o) => o.office === 'state-senate')!; expect(skipCost(s, 'state-senate')).toHaveLength(1); if (u.eligible) { s = must(s, { type: 'race.file', office: 'state-senate' }); expect(s.race!.office).toBe('state-senate'); }
    const r = seat('res'); r.powers.held = []; r.office = { id: 'resident', since: r.day, until: null }; expect(skipCost(r, 'state-senate')).toHaveLength(2);
  });
});
describe('bills', () => {
  it('follow every step in order and end by the close of the session', () => {
    let s = seat('path'); const seen = new Set<string>(); s = must(s, { type: 'capitol.file', theme: stateThemes[0]!.id, approach: stateThemes[0]!.approaches[0]!.id, extras: ['phase'] }); expect(refuse(s, { type: 'capitol.file', theme: stateThemes[0]!.id, approach: stateThemes[0]!.approaches[1]!.id, extras: [] })).toMatch(/already carry/);
    for (let i = 0; i < 160; i++) { seen.add(s.capitol!.bills[0]!.stage); s = pass(s, 1); } expect(live(s.capitol!.bills[0]!)).toBe(false); expect(seen.has('committee')).toBe(true); expect(s.capitol!.filed).toBe(0);
  });
  it('move with bargaining, and a trade is remembered', () => {
    let s = seat('trade'); s = must(s, { type: 'capitol.file', theme: 'st-roads', approach: stateThemes.find((t) => t.id === 'st-roads')!.approaches[0]!.id, extras: [] }); const b = s.capitol!.bills[0]!, g = s.capitol!.blocs.find((x) => x.id === 'd-city')!, was = expected(s, bargain(b), true);
    s = must(s, { type: 'capitol.meet', blocId: g.id, billId: b.id, approach: 'persuade' }); s = must(s, { type: 'capitol.meet', blocId: g.id, billId: b.id, approach: 'trade' }); expect(expected(s, bargain(s.capitol!.bills[0]!), true)).toBeGreaterThan(was); expect(s.capitol!.blocs.find((x) => x.id === g.id)!.owed).toBe(true); expect(refuse(s, { type: 'capitol.meet', blocId: g.id, billId: b.id, approach: 'trade' })).toMatch(/already owe/);
  });
  it('collects on a trade, and breaking your word costs you with everyone', () => {
    const play = (aye: boolean) => { let s = seat('owe'); s = must(s, { type: 'capitol.file', theme: 'st-roads', approach: stateThemes.find((t) => t.id === 'st-roads')!.approaches[0]!.id, extras: [] }); s = must(s, { type: 'capitol.meet', blocId: 'r-tax', billId: s.capitol!.bills[0]!.id, approach: 'trade' }); for (let i = 0; i < 60 && !s.capitol!.votes.some((v) => v.owed); i++) s = pass(s, 1); const v = s.capitol!.votes.find((x) => x.owed)!; expect(v.sponsor).toBe('r-tax'); s = must(s, { type: 'capitol.vote', voteId: v.id, aye }); return pass(s, 11); };
    const kept = play(true), broke = play(false), tie = (s: GameState, id: string) => s.capitol!.blocs.find((b) => b.id === id)!.tie; expect(tie(kept, 'r-tax')).toBeGreaterThan(tie(broke, 'r-tax') + 0.3); expect(tie(kept, 'r-biz')).toBeGreaterThan(tie(broke, 'r-biz')); expect(kept.capitol!.blocs.some((b) => b.owed)).toBe(false); expect(broke.capitol!.blocs.some((b) => b.owed)).toBe(false);
  });
  it('refuse bad input and people without a seat', () => {
    const s = seat('bad'), mayor = createCareer({ ...SAMPLE, seed: 'bad', start: 'office' }); expect(refuse(mayor, { type: 'capitol.file', theme: 'st-roads', approach: 'x', extras: [] })).toMatch(/seat in the legislature/); for (const c of [{ type: 'capitol.file', theme: 'constructor', approach: 'x', extras: [] }, { type: 'capitol.file', theme: 'rent', approach: 'build-more', extras: [] }, { type: 'capitol.committee', id: 'toString' }, { type: 'capitol.vote', voteId: 'none', aye: true }, { type: 'capitol.meet', blocId: 'none', billId: null, approach: 'listen' }, { type: 'capitol.ask', ask: 'roads', press: 'quiet' }]) refuse(s, c as never);
    expect(() => fileBill(structuredClone(s), 'st-roads', stateThemes.find((t) => t.id === 'st-roads')!.approaches[0]!.id, ['phase', 'phase'])).toThrow(); expect(() => castVote(structuredClone(s), 'x', true)).toThrow(); expect(() => meetBloc(structuredClone(s), 'r-tax', null, 'shout' as never)).toThrow();
  });
  it('explain every lean with reasons that add up', () => { const s = seat('why'); for (const b of s.capitol!.blocs) { const v = view(s, b, { theme: 'st-roads', approach: stateThemes.find((t) => t.id === 'st-roads')!.approaches[0]!.id }); expect(v.reasons.reduce((n, r) => n + r.by, 0)).toBeCloseTo(v.yes); } expect(needed(s)).toBe(63); expect(new Set(BLOCS.map((b) => b.id)).size).toBe(14); });
});
describe('a term at the statehouse', () => {
  it('fair to both parties, and hard for someone who never bargains', () => {
    const laws = { Democratic: 0, Republican: 0 }, lazy = { n: 0 }; for (const party of ['Democratic', 'Republican'] as const) for (let i = 0; i < 6; i++) { const o = { party, position: { tax: party === 'Democratic' ? 0.4 : -0.4, growth: 0.1 } }; laws[party] += playDays(seat(`fair${i}`, o), 160, { run: false }).capitol!.laws.length; let s = seat(`fair${i}`, o); for (const t of ['st-roads', 'st-housing']) s = attempt(s, { type: 'capitol.file', theme: t, approach: stateThemes.find((x) => x.id === t)!.approaches[0]!.id, extras: [] }); lazy.n += playDays(s, 160, { run: false, capitol: false }).capitol!.laws.length; }
    expect(laws.Democratic).toBeGreaterThanOrEqual(3); expect(laws.Republican).toBeGreaterThanOrEqual(3); expect(lazy.n).toBeLessThan(laws.Democratic + laws.Republican);
  });
  it('plays, saves and reloads to the same future, with every dollar accounted for', () => {
    const mid = playDays(seat('same'), 100, { run: false }), copy = fromText(JSON.stringify(toFile(mid))).state, a = pass(mid, 200), b = pass(copy, 200); expect(a).toEqual(b); expect(Object.values(reconcile(a)).every((x) => x === 0)).toBe(true); expect(a.capitol!.votes.length).toBeGreaterThan(3); expect(Object.values(a.proposals).some((p) => p.payload.kind === 'decision' && p.payload.templateId.startsWith('home-'))).toBe(true);
  });
  it('ends with the term and keeps the record', () => { let s = seat('end'); s = playDays(s, 365 * 2 + 20, { run: false }); expect(s.office.id).toBe('resident'); expect(bench(s)).toBeNull(); expect(s.capitol!.seated).toBe(false); expect(s.capitol!.served['state-house']).toBeGreaterThan(700); fromText(JSON.stringify(toFile(s))); });
  it('stops at the term limit', () => { const s = seat('limit', { place: place('MO'), age: 40 }); s.capitol!.served['state-house'] = Math.round(365.25 * 8); s.office.until = s.day + 1; expect(openings(s).find((o) => o.office === 'state-house')!.why).toMatch(/term limit/); });
});
describe('quiet years', () => {
  it('hold small news for the season and never anything that needs an answer', () => {
    let s = createCareer({ ...SAMPLE, seed: 'calm', start: 'office' }), held = 0; s = playDays(s, 700, { run: false, check: (x) => { held = Math.max(held, x.pace.held.length); for (const i of x.pace.held) { expect(['notice', 'auto', 'result', 'expiring', 'urgent']).toContain(i.level); if (i.level === 'notice') expect(i.link ?? '').not.toMatch(/^(proposal|offer|deal|floor|bill)/); } } }); expect(held).toBeGreaterThan(0); s = must(s, { type: 'pace.read' }); expect(s.pace.held).toEqual([]);
    s = must(s, { type: 'pace.set', quiet: false }); expect(isQuiet(s)).toBe(false);
  });
});
describe('older saves', () => {
  it('from 0.6.0 open with a full statehouse the next day', () => {
    const f = JSON.parse(JSON.stringify(toFile(seat('old')))); for (const k of ['pace', 'capitol', 'origin']) delete f.state[k]; f.schema = f.state.schema = 8; f.checksum = toFile(f.state).checksum; const s = fromText(JSON.stringify(f)).state; expect(s.capitol).toBeNull(); expect(s.pace.held).toEqual([]); expect(pass(s, 1).capitol!.seated).toBe(true);
  });
  it('with a damaged statehouse are refused', () => { for (const harm of [(s: any) => { s.capitol.blocs[0].id = 'constructor'; }, (s: any) => { s.capitol.governor.tie = 9; }, (s: any) => { s.capitol.chamber = 'moon'; }, (s: any) => { s.capitol.bills = [{ id: 'b', theme: 'rent' }]; }, (s: any) => { s.pace.held = [{ id: 4 }]; }, (s: any) => { s.origin.office = 'king'; }, (s: any) => { s.capitol.committee = 'toString'; }]) { const s = seat('hurt'); harm(s); expect(() => fromText(JSON.stringify(toFile(s)))).toThrow(); } });
});
