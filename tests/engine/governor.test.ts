import { describe, expect, it } from 'vitest';
import { createCareer, restartOptions } from '../../src/engine/world.ts';
import { attempt, electionNight, governorWeek, must, playDays } from '../../src/engine/bot.ts';
import { SAMPLE } from '../../src/engine/sample.ts';
import { run } from '../../src/engine/engine.ts';
import { fromText, toFile } from '../../src/engine/save.ts';
import { STATES } from '../../src/engine/content/states.ts';
import { govInfo, POST_IDS, SERVICE_IDS } from '../../src/engine/content/governor.ts';
import { stateMap } from '../../src/engine/statemap.ts';
import { openings, skipCost } from '../../src/engine/campaign.ts';
import { badBook, chambers, crewsLeft, desk, passed, seatsIn, stateMoney, strike } from '../../src/engine/governor.ts';
import { stateThemes } from '../../src/engine/capitol.ts';
import { fieldAreas, statewide } from '../../src/engine/field.ts';
import { readFileSync } from 'node:fs';
import { favors, freeSites, worksIn, worksLeft, worksRun } from '../../src/engine/works.ts';
import { STATE_WORK, STATE_WORKS } from '../../src/engine/content/works.ts';
import { bookNet } from '../../src/engine/governor.ts';
import { BLOC } from '../../src/engine/content/capitol.ts';
import type { Command, GameState } from '../../src/engine/types.ts';

const place = (state: string) => ({ id: `${state}/Testville`, name: 'Testville', state, county: 'Test', pop: 80_000, lon: -100, lat: 40, shape: [], near: ['Eastfield', 'Westfield'] });
const gov = (seed: string, o: Partial<Parameters<typeof createCareer>[0]> = {}) => createCareer({ ...SAMPLE, seed, office: 'governor', start: 'office', ...o });
const again = (s: GameState) => fromText(JSON.stringify(toFile(s))).state;
const refuse = (s: GameState, c: Command) => { const r = run(s, c); expect(r.ok).toBe(false); return r.ok ? '' : r.error; };
const pass = (s: GameState, days: number) => must(s, { type: 'time.advance', days, untilInterrupt: false });
const until = (s: GameState, f: (s: GameState) => boolean, max = 400) => { for (let i = 0; i < max && !f(s); i++) s = pass(s, 1); expect(f(s)).toBe(true); return s; };

describe('the state map', () => {
  it('covers all 50 states, and its outlines match the engine’s counties', () => {
    for (const st of Object.keys(STATES)) { const m = stateMap(st); if (st === 'DC') { expect(m).toBeNull(); expect(govInfo(st)).toBeNull(); continue; }
      expect(m, st).not.toBeNull(); const d = JSON.parse(readFileSync(`src/data/us/states/${st}.json`, 'utf8')) as { regions: string[]; counties: string[] }; expect(d.regions, st).toHaveLength(m!.regions.length); expect(d.counties, st).toHaveLength(m!.counties.length);
      expect(new Set(m!.regions.map((r) => r.id)).size, st).toBe(m!.regions.length); for (const r of m!.regions) { expect(r.counties.length, `${st} ${r.name}`).toBeGreaterThan(0); for (const n of r.near) expect(m!.regions.find((x) => x.id === n)?.near, `${st} ${r.name}`).toContain(r.id); } }
  });
  it('uses real numbers for Kansas', () => { const m = stateMap('KS')!; expect(m.counties).toHaveLength(105); expect(m.pop).toBeGreaterThan(2_900_000); expect(m.pop).toBeLessThan(3_050_000); expect(m.lean).toBeLessThan(0); });
});
describe('the race for governor', () => {
  it('can be the first office, or a jump from city hall that names what it costs', () => {
    const s = createCareer({ ...SAMPLE, seed: 'run', office: 'governor', start: 'campaign' }); expect(s.race!.office).toBe('governor'); expect(statewide(s)).toBe(true); expect(fieldAreas(s)).toEqual(stateMap('KS')!.regions.map((r) => r.id)); expect(createCareer(restartOptions(s)).race).toEqual(s.race);
    let m = createCareer({ ...SAMPLE, seed: 'jump', start: 'office' }); m = pass(m, 20); const o = openings(m).find((x) => x.office === 'governor')!; expect(o.year % 4).toBe(2); expect(skipCost(m, 'governor').length).toBeGreaterThan(0); expect(skipCost(gov('none'), 'governor')).toEqual([]);
  });
  it('enforces the minimum age and has none in the District of Columbia', () => { expect(() => gov('young', { place: place('TX'), age: 29 })).toThrow(/30/); expect(() => gov('dc', { place: place('DC') })).toThrow(/does not exist/); });
  it('counts every county on election night and lets the winner choose a cabinet early', () => {
    let won = false, lost = false; for (let i = 0; i < 14 && !(won && lost); i++) { let s = createCareer({ ...SAMPLE, seed: `n${i}`, office: 'governor', start: 'campaign', party: 'Republican', difficulty: 'civic' }); for (let d = 0; d < 60 && !s.night; d++) s = playDays(s, 7);
      expect(s.night!.precincts).toHaveLength(105); s = electionNight(s); const e = s.elections.at(-1)!; expect(e.totals.reduce((n, t) => n + t.votes, 0)).toBe(e.ballots); expect(e.registered).toBeGreaterThan(1_200_000);
      if (e.winnerIds[0] === 'player') { won = true; s = until(s, (x) => !!x.elected, 30); s = must(s, { type: 'gov.name', post: 'money', id: s.gov!.posts.money.slate[0]!.id }); s = until(s, (x) => x.office.id === 'governor', 120); expect(desk(s)).not.toBeNull(); expect(s.gov!.posts.money.named).not.toBeNull(); } else { lost = true; s = pass(s, 90); expect(s.office.id).toBe('resident'); expect(desk(s)).toBeNull(); } }
    expect(won).toBe(true); expect(lost).toBe(true);
  }, 120_000);
});
describe('the governor’s office', () => {
  it('fills six jobs only after lawmakers vote', () => {
    let s = gov('cab'); expect(POST_IDS.every((k) => !s.gov!.posts[k].holder && s.gov!.posts[k].slate.length === 3)).toBe(true); for (const k of POST_IDS) s = must(s, { type: 'gov.name', post: k, id: s.gov!.posts[k].slate[0]!.id }); expect(POST_IDS.some((k) => s.gov!.posts[k].holder)).toBe(false);
    s = pass(s, 16); const n = POST_IDS.filter((k) => s.gov!.posts[k].holder).length; expect(n).toBeGreaterThan(2); for (const k of POST_IDS) { const p = s.gov!.posts[k]; expect(p.holder ? p.slate.length : p.slate.length === 3).toBe(p.holder ? 0 : true); }
    const k = POST_IDS.find((x) => s.gov!.posts[x].holder)!; s = must(s, { type: 'gov.dismiss', post: k }); expect(s.gov!.posts[k].holder).toBeNull(); expect(refuse(s, { type: 'gov.dismiss', post: k })).toMatch(/Nobody/);
  });
  it('writes a budget that must balance, and always ends the spring with one', () => {
    let s = until(gov('book'), (x) => x.gov!.book?.stage === 'draft', 40); const bad = { schools: 2, health: 2, roads: 2, safety: 2 }; expect(badBook(s, bad, -2)).toMatch(/balance/); expect(refuse(s, { type: 'gov.budget', levels: bad, tax: -2 })).toMatch(/balance/); expect(refuse(s, { type: 'gov.budget', levels: { ...bad, schools: 9 }, tax: 0 })).toMatch(/every part/);
    s = must(s, { type: 'gov.budget', levels: { schools: 1, health: 0, roads: 0, safety: 0 }, tax: 1 }); expect(s.gov!.levels.schools).toBe(0); s = until(s, (x) => ['law', 'theirs'].includes(x.gov!.book!.stage), 130); const b = s.gov!.book!; expect(passed(b.tally!)).toBe(b.stage === 'law'); expect(s.gov!.levels).toEqual(b.levels); expect(s.gov!.reserve).toBeGreaterThanOrEqual(0);
    let idle = until(gov('idle'), (x) => ['law', 'theirs'].includes(x.gov!.book?.stage ?? ''), 160); idle = pass(idle, 80); expect(idle.gov!.reserve).toBeGreaterThanOrEqual(0); expect(idle.gov!.reserve).toBeLessThan(stateMoney(idle));
  });
  it('allows one big plan a year, and only votes make it law', () => {
    let s = until(gov('plan'), (x) => x.day >= x.gov!.opens, 40); const t = stateThemes[0]!; s = must(s, { type: 'gov.plan', theme: t.id, approach: t.approaches[0]!.id, extras: ['phase'] }); expect(refuse(s, { type: 'gov.plan', theme: stateThemes[1]!.id, approach: stateThemes[1]!.approaches[0]!.id, extras: [] })).toMatch(/one big plan/);
    const r = s.gov!.regions[0]!.id; s = must(s, { type: 'gov.tour', areaId: r }); expect(refuse(s, { type: 'gov.tour', areaId: r })).toMatch(/already/); s = until(s, (x) => x.gov!.plan!.stage !== 'talks', 130); const p = s.gov!.plan!; expect(p.stage === 'law').toBe(passed(p.tally!)); expect(s.gov!.laws.some((l) => l.mine && l.theme === p.theme)).toBe(p.stage === 'law');
    for (const c of chambers(s.gov!)) expect(p.tally![c]!.yes + p.tally![c]!.no).toBe(seatsIn(s.gov!, c));
  });
  it('signs, vetoes and remembers a promised signature', () => {
    let s = until(gov('desk'), (x) => x.gov!.desk.some((b) => !b.result), 90), b = s.gov!.desk[0]!; const veto = must(s, { type: 'gov.bill', billId: b.id, call: 'veto' }); expect(['stopped', 'overridden']).toContain(veto.gov!.desk[0]!.result); expect(veto.gov!.vetoes).toBe(1); const sign = must(s, { type: 'gov.bill', billId: b.id, call: 'sign' }); expect(sign.gov!.laws.at(-1)).toMatchObject({ theme: b.theme, mine: true }); expect(refuse(sign, { type: 'gov.bill', billId: b.id, call: 'veto' })).toMatch(/settled/);
    const late = pass(s, 11); expect(late.gov!.desk.find((x) => x.id === b.id)).toMatchObject({ call: null, result: 'law' });
    s = sign; const g = s.gov!.blocs[0]!; g.owed = true; const tie = g.tie; s = until(s, (x) => x.gov!.desk.some((y) => y.owed), 60); b = s.gov!.desk.find((y) => y.owed)!; expect(b.sponsor).toBe(g.id); s = must(s, { type: 'gov.bill', billId: b.id, call: 'veto' }); expect(s.gov!.blocs.find((x) => x.id === g.id)!.tie).toBeLessThan(tie - 0.2);
  });
  it('rewards a fast answer to a disaster', () => {
    const go = (act: boolean) => { let s = structuredClone(gov('storm')); strike(s, 0.7); expect(refuse(s, { type: 'gov.crews', areaId: s.gov!.disaster!.hits[0]!.id, crews: 1 })).toMatch(/Declare/); if (act) { s = must(s, { type: 'gov.call', call: 'declare' }); s = must(s, { type: 'gov.call', call: 'aid' }); }
      for (let i = 0; i < 20 && s.gov!.disaster?.stage === 'response'; i++) { if (act) { const d = s.gov!.disaster!; for (const h of d.hits) if (h.need <= 2 && h.crews) s = attempt(s, { type: 'gov.crews', areaId: h.id, crews: 0 }); const d2 = s.gov!.disaster!, w = [...d2.hits].sort((a, b) => b.need - a.need)[0]!; if (crewsLeft(d2)) s = must(s, { type: 'gov.crews', areaId: w.id, crews: w.crews + crewsLeft(d2) }); } s = pass(s, 1); } expect(s.gov!.disaster!.stage).toBe('rebuild'); return s; };
    const quick = go(true), slow = go(false); expect(quick.day).toBeLessThan(slow.day); expect(quick.gov!.disaster!.note).toMatch(/Everyone/); expect(slow.gov!.disaster!.note).toMatch(/waited/); const s = must(quick, { type: 'gov.rebuild', share: 0 }); expect(s.gov!.disaster).toBeNull(); expect(s.gov!.past).toHaveLength(1);
  });
  it('plays a full term and survives saving, in one chamber or two', () => {
    for (const st of ['NE', 'VA']) { let s = gov(`term-${st}`, { place: place(st), age: 45 }); expect(chambers(s.gov!)).toHaveLength(st === 'NE' ? 1 : 2); for (let w = 0; w < 60; w++) { s = governorWeek(s); s = attempt(s, { type: 'time.advance', days: 7, untilInterrupt: false }); } expect(s.gov!.plans + s.gov!.laws.length).toBeGreaterThan(0); expect(again(s).gov).toEqual(s.gov); for (const k of SERVICE_IDS) expect(s.gov!.marks[k]).toBeGreaterThanOrEqual(0); }
  }, 120_000);
  it('leaves the desk to the next governor and keeps the record', () => {
    let s = gov('leave', { place: place('NH'), age: 45 }); const end = s.office.until!; for (let i = 0; i < 80 && s.day <= end + 5; i++) s = attempt(s, { type: 'time.advance', days: 14, untilInterrupt: false }); if (s.night) s = electionNight(s); expect(s.office.id).toBe('resident'); expect(desk(s)).toBeNull(); expect(s.gov!.terms).toBe(1); expect(refuse(s, { type: 'gov.call', call: 'speak' })).toMatch(/Only the governor/); expect(again(s).gov!.seated).toBe(false);
  });
});
describe('governor saves', () => {
  it('rejects a changed record', () => { const s = gov('tamper'), t = structuredClone(s); (t.gov as unknown as { posts: Record<string, unknown> }).posts = {}; expect(() => again(t)).toThrow(/file|save/i); const u = structuredClone(s); u.gov!.regions[0]!.id = 'rg-nowhere'; expect(() => again(u)).toThrow(); });
});

describe('state works', () => {
  const at = (s: GameState, n = 0) => s.gov!.regions[n]!.id, build = (s: GameState, kind: string, areaId: string, slot = 0) => must(s, { type: 'gov.build', kind, areaId, slot }), home = (s: GameState) => s.gov!.regions.find((r) => { const one = structuredClone(s); one.gov!.works.built = [{ id: 'x', kind: 'fair', areaId: r.id, slot: 0, level: 1, started: 0, opens: 0, open: true, cost: 0, named: null }]; return favors(one, r.id); })!.id;
  it('lists works that lawmakers can both like and dislike, with real pairs', () => {
    const cares = new Set(Object.values(BLOC).flatMap((b) => b.cares)); for (const w of STATE_WORKS) { expect(STATE_WORK[w.pair], w.id).toBeTruthy(); expect(w.pair).not.toBe(w.id); for (const i of [...w.likes, ...w.minds]) expect(cares.has(i), `${w.id} ${i}`).toBe(true); }
  });
  it('spends the year’s money, opens on time, improves the region and takes a name', () => {
    let s = gov('works-open'); const id = at(s), left = worksLeft(s), was = s.gov!.regions[0]!.parks, net = bookNet(s, s.gov!.levels, 0); s = build(s, 'statepark', id); expect(worksLeft(s)).toBeLessThan(left); const b = s.gov!.works.built[0]!; expect(b.open).toBe(false);
    s = until(s, (x) => x.gov!.works.built[0]!.open, 260); expect(s.day).toBe(b.opens); expect(s.gov!.regions[0]!.parks).toBeGreaterThan(was + 5); expect(worksRun(s)).toBeGreaterThan(0); expect(bookNet(s, s.gov!.levels, 0)).not.toBe(net); expect(s.interrupts.some((i) => i.link === `state-work:${b.id}`)).toBe(true);
    s = must(s, { type: 'gov.ribbon', id: b.id, name: 'local' }); expect(s.gov!.works.built[0]!.named).toMatch(/State Park$/); expect(s.interrupts.some((i) => i.link === `state-work:${b.id}`)).toBe(false); expect(refuse(s, { type: 'gov.ribbon', id: b.id, name: 'you' })).toMatch(/already/);
    expect(again(s)).toEqual(s);
  });
  it('refuses what the money, the sites or the office do not allow', () => {
    let s = gov('works-no'); const id = at(s); expect(refuse(s, { type: 'gov.build', kind: 'castle', areaId: id, slot: 0 })).toMatch(/list/); expect(refuse(s, { type: 'gov.build', kind: 'fair', areaId: s.areas[0]!.id, slot: 0 })).toMatch(/region/); expect(refuse(s, { type: 'gov.build', kind: 'fair', areaId: id, slot: 7 })).toMatch(/taken/);
    s = build(s, 'statepark', id); expect(refuse(s, { type: 'gov.build', kind: 'statepark', areaId: id, slot: 1 })).toMatch(/already has/); s = build(s, 'troopers', id, 1); expect(freeSites(s.gov!, id)).toHaveLength(0); expect(refuse(s, { type: 'gov.build', kind: 'fair', areaId: id, slot: 0 })).toMatch(/taken/); expect(refuse(s, { type: 'gov.build', kind: 'hospital', areaId: at(s, 1), slot: 0 })).toMatch(/left to place/);
    expect(refuse(createCareer({ ...SAMPLE, seed: 'works-mayor', start: 'office' }), { type: 'gov.build', kind: 'fair', areaId: id, slot: 0 })).toMatch(/governor/);
  });
  it('moves lawmakers both ways, and the state minds a governor who builds only at home', () => {
    let s = gov('works-ties'); const ties = Object.fromEntries(s.gov!.blocs.map((b) => [b.id, b.tie])), h = home(s); s = build(s, 'statepark', h); expect(s.gov!.blocs.some((b) => b.tie > ties[b.id]!)).toBe(true); expect(s.gov!.blocs.some((b) => b.tie < ties[b.id]!)).toBe(true);
    const other = s.gov!.regions.find((r) => r.id !== h)!; const before = other.approval.families; s = build(s, 'fair', h, 1); expect(s.gov!.regions.find((r) => r.id === other.id)!.approval.families).toBeLessThan(before);
  });
  it('lets regions ask, rewards the answer and remembers silence', () => {
    let s = until(gov('works-ask'), (x) => !!x.gov!.works.ask, 90); const a = s.gov!.works.ask!, clout = s.powers.clout; s.gov!.works.left = 1e10; const yes = build(s, a.kind, a.areaId, freeSites(s.gov!, a.areaId)[0]!); expect(yes.gov!.works.ask).toBeNull(); expect(yes.powers.clout).toBe(Math.min(Math.max(10, clout), clout + 1)); expect(yes.interrupts.some((i) => i.link === 'state-works')).toBe(false);
    const no = until(s, (x) => !x.gov!.works.ask, 210); expect(no.history.some((e) => /passed over/.test(e.title))).toBe(true);
  });
  it('adds money for clout once a year, and starts fresh in January', () => {
    let s = gov('works-more'); s.powers.clout = 8; const left = worksLeft(s); s = must(s, { type: 'gov.more' }); expect(worksLeft(s)).toBeGreaterThan(left); expect(s.powers.clout).toBe(5); expect(refuse(s, { type: 'gov.more' })).toMatch(/already asked/); s = pass(s, 366); expect(s.gov!.works.extra).toBe(false);
  });
  it('rejects damaged works in a save', () => {
    const s = build(gov('works-save'), 'fair', gov('works-save').gov!.regions[0]!.id); for (const f of [(x: GameState) => { x.gov!.works.built[0]!.kind = 'toString'; }, (x: GameState) => { x.gov!.works.built[0]!.slot = 5; }, (x: GameState) => { x.gov!.works.built.push({ ...x.gov!.works.built[0]! }); }, (x: GameState) => { x.gov!.works.ask = { areaId: 'nowhere', kind: 'fair', opened: 0, due: 0 }; }]) { const bad = structuredClone(s); f(bad); expect(() => again(bad)).toThrow(/damaged/); }
  });
  it('spreads works around the state when the aide’s advice is followed', () => { let s = gov('works-bot'); for (let i = 0; i < 100; i++) s = governorWeek(playDays(s, 7)); expect(s.gov!.regions.filter((r) => worksIn(s.gov!, r.id).length).length).toBeGreaterThan(3); });
});
