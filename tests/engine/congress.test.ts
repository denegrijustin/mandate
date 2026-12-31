import { describe, expect, it } from 'vitest';
import { createCareer } from '../../src/engine/world.ts';
import { attempt, congressWeek, electionNight, must, playDays } from '../../src/engine/bot.ts';
import { SAMPLE } from '../../src/engine/sample.ts';
import { run } from '../../src/engine/engine.ts';
import { fromText, toFile, validate } from '../../src/engine/save.ts';
import { STATES } from '../../src/engine/content/states.ts';
import { stateMap } from '../../src/engine/statemap.ts';
import { openings, skipCost } from '../../src/engine/campaign.ts';
import { fieldAreas } from '../../src/engine/field.ts';
import { reconcile } from '../../src/engine/core.ts';
import { today } from '../../src/engine/today.ts';
import { factsFor } from '../../src/engine/facts.ts';
import { parts, toDay } from '../../src/engine/calendar.ts';
import { BLOC } from '../../src/engine/content/capitol.ts';
import { THEME } from '../../src/engine/content/themes.ts';
import { FED_WORK, FED_WORKS, HOUSE_SEATS, NATIONAL, PANELS, SENATE_CLASS, senateRems, TELLS, TOPICS, usInfo } from '../../src/engine/content/congress.ts';
import { districtOf, fedCost, fedNames, fedSites, inWashington, mood, president, slice, usDesk, usDistrict, usExpected, usLive, usSeats, usThemes, voteOf, whyNoBill, whyNoFed, yearMoney } from '../../src/engine/congress.ts';
import type { Command, GameState } from '../../src/engine/types.ts';

const place = (state: string) => ({ id: `${state}/Testville`, name: 'Testville', state, county: 'Test', pop: 80_000, lon: -100, lat: 40, shape: [], near: ['Eastfield', 'Westfield'] });
const us = (seed: string, o: Partial<Parameters<typeof createCareer>[0]> = {}) => createCareer({ ...SAMPLE, seed, office: 'us-house', start: 'office', party: 'Republican', ...o });
const again = (s: GameState) => fromText(JSON.stringify(toFile(s))).state;
const refuse = (s: GameState, c: Command) => { const r = run(s, c); expect(r.ok).toBe(false); return r.ok ? '' : r.error; };
const pass = (s: GameState, days: number) => must(s, { type: 'time.advance', days, untilInterrupt: false });
const until = (s: GameState, f: (s: GameState) => boolean, max = 400) => { for (let i = 0; i < max && !f(s); i++) s = pass(s, 1); expect(f(s)).toBe(true); return s; };
const fresh = (s: GameState) => { const x = structuredClone(s); x.player.attention = 9; return x; };

describe('the shape of Congress', () => {
  it('has 435 House seats and two senators from different classes in every state', () => {
    expect(Object.values(HOUSE_SEATS).reduce((a, b) => a + b, 0)).toBe(435); expect(Object.keys(HOUSE_SEATS).sort()).toEqual(Object.keys(STATES).filter((x) => x !== 'DC').sort());
    expect(Object.values(SENATE_CLASS).map((x) => x.split(' ').length)).toEqual([33, 33, 34]); for (const st of Object.keys(HOUSE_SEATS)) { expect(senateRems(st), st).toHaveLength(2); expect(new Set(senateRems(st)).size).toBe(2); }
    expect(usInfo('DC', 'us-house')).toBeNull(); const ks = usInfo('KS', 'us-senate')!; expect([2026, 2028, 2030].map(ks.votes)).toEqual([true, true, false]);
  });
  it('gives every county a district of at least one region that contains home', () => { for (const st of Object.keys(HOUSE_SEATS)) { const m = stateMap(st)!; for (const c of [m.counties[0]!, m.counties.at(-1)!]) { const d = usDistrict(st, c.name); expect(d.length, st).toBeGreaterThan(0); expect(d.every((r) => m.regions.some((x) => x.id === r))).toBe(true); if (HOUSE_SEATS[st] === 1) expect(d).toHaveLength(m.regions.length); } } });
  it('fills both chambers with invented groups, and a national mood that no one controls', () => {
    const s = us('shape'), c = s.congress!; expect(c.blocs.map((b) => b.id)).toEqual(NATIONAL); expect(c.blocs.reduce((n, b) => n + b.house, 0)).toBe(434); expect(c.blocs.reduce((n, b) => n + b.senate, 0)).toBe(100); expect(usSeats(c, 'house', 'Democratic') + usSeats(c, 'house', 'Republican')).toBe(434);
    const sen = us('shape', { office: 'us-senate' }).congress!; expect(sen.blocs.reduce((n, b) => n + b.senate, 0)).toBe(99); let up = 0; for (let i = 0; i < 60; i++) { const m = mood(us(`m${i}`), 2026); expect(Math.abs(m)).toBeLessThanOrEqual(0.22); if (m > 0) up++; } expect(up).toBeGreaterThan(12); expect(up).toBeLessThan(48);
    for (const d of [toDay(2027, 3, 1), toDay(2040, 3, 1)]) expect(president({ seed: 'x' }, d)).toEqual(president({ seed: 'x' }, d));
  });
  it('points every hearing, committee and project at something real in the game', () => { for (const t of Object.values(TOPICS)) expect(PANELS[t.panel]).toBeDefined(); for (const id of Object.keys(PANELS)) expect(Object.values(TOPICS).filter((t) => t.panel === id).length).toBeGreaterThan(1); for (const p of Object.values(PANELS)) for (const t of p.themes) expect(THEME[t]?.level).toBe('federal'); for (const w of FED_WORKS) expect(FED_WORK[w.pair]).toBeDefined(); expect(new Set(Object.values(TELLS).map((t) => t.way)).size).toBe(3); });
});
describe('getting there', () => {
  it('can be the first office, with the legal ages and none for the District of Columbia', () => {
    expect(us('a').office.id).toBe('us-house'); expect(us('b', { office: 'us-senate' }).congress!.chamber).toBe('us-senate'); expect(() => us('c', { age: 24 })).toThrow(/25/); expect(us('d', { age: 25 }).office.id).toBe('us-house'); expect(() => us('e', { office: 'us-senate', age: 29 })).toThrow(/30/); expect(() => us('f', { place: place('DC') })).toThrow(/does not exist/);
    const r = us('run', { start: 'campaign' }); expect(r.race!.office).toBe('us-house'); expect(fieldAreas(r)).toEqual(districtOf(r)); expect(slice(r, 'us-house')).toBeLessThanOrEqual(1);
  });
  it('is open from city hall, and says what a skip costs', () => {
    const m = pass(createCareer({ ...SAMPLE, seed: 'jump', start: 'office' }), 20), l = openings(m), h = l.find((x) => x.office === 'us-house')!, u = l.find((x) => x.office === 'us-senate')!; expect(h.year % 2).toBe(0); expect([4, 0]).toContain(u.year % 6); expect(skipCost(m, 'us-house').length).toBeGreaterThan(0); expect(skipCost(m, 'us-senate').length).toBeGreaterThan(skipCost(m, 'us-house').length); expect(skipCost(us('none'), 'us-house')).toEqual([]);
  });
  it('counts an election, swears you in on January 3, and sends losers home', () => {
    let won = false, lost = false; for (let i = 0; i < 16 && !(won && lost); i++) { let s = us(`n${i}`, { start: 'campaign', difficulty: 'civic' }); for (let d = 0; d < 60 && !s.night; d++) s = playDays(s, 7); s = electionNight(s); const e = s.elections.at(-1)!; expect(e.totals.reduce((n, t) => n + t.votes, 0)).toBe(e.ballots); expect(e.registered).toBeGreaterThan(300_000); expect(e.registered).toBeLessThan(700_000);
      if (e.winnerIds[0] === 'player') { won = true; s = until(s, (x) => x.office.id === 'us-house', 120); const p = parts(s.day); expect([p.m, p.d]).toEqual([1, 3]); expect(usDesk(s)).not.toBeNull(); expect(s.congress!.works.left).toBeGreaterThan(0); expect(parts(s.office.until!).y - p.y).toBe(2); } else { lost = true; s = pass(s, 90); expect(s.office.id).toBe('resident'); expect(usDesk(s)).toBeNull(); } }
    expect(won).toBe(true); expect(lost).toBe(true);
  }, 120_000);
  it('lets a governor move up and hands the state to someone else', () => { let s = createCareer({ ...SAMPLE, seed: 'up', office: 'governor', start: 'office', party: 'Republican' }); s = structuredClone(s); s.elected = { office: 'us-senate', start: s.day + 3, areaIds: [] }; s = pass(s, 5); expect(s.office.id).toBe('us-senate'); expect(s.gov!.seated).toBe(false); expect(s.congress!.name).toBeGreaterThan(us('none', { office: 'us-senate' }).congress!.name); expect(again(s)).toEqual(s); });
});
describe('a seat in Congress', () => {
  it('trades time in Washington for time at home', () => {
    const go = (id: 'washington' | 'home') => pass(must(pass(us('week'), 5), { type: 'us.rhythm', id }), 100), w = go('washington'), h = go('home'); expect(h.congress!.touch).toBeGreaterThan(w.congress!.touch + 10); expect(w.congress!.party).toBeGreaterThan(h.congress!.party); expect(refuse(w, { type: 'us.rhythm', id: 'washington' })).toMatch(/already/);
  });
  it('moves a bill through committee, floor, the other chamber and the president', () => {
    const seen = new Set<string>(); let law = 0, dead = 0; for (let i = 0; i < 5; i++) { let s = us(`bill${i}`, { party: i % 2 ? 'Democratic' : 'Republican' }); for (let w = 0; w < 50; w++) { s = attempt(congressWeek(s), { type: 'time.advance', days: 7, untilInterrupt: false }); for (const b of s.congress!.bills) seen.add(b.stage); } law += s.congress!.laws.filter((l) => l.mine).length; dead += s.congress!.bills.filter((b) => b.stage === 'dead').length; expect(s.congress!.bills.length).toBe(2); }
    for (const k of ['committee', 'floor', 'other', 'president', 'law', 'dead']) expect([...seen]).toContain(k); expect(law).toBeGreaterThan(0); expect(dead).toBeGreaterThan(0);
  }, 60_000);
  it('limits bills, subjects and extras', () => {
    const t = usThemes[0]!, a = t.approaches[0]!.id; let s = must(us('limit'), { type: 'us.file', theme: t.id, approach: a, extras: ['cap'] }); expect(refuse(s, { type: 'us.file', theme: t.id, approach: a, extras: [] })).toMatch(/already/); expect(refuse(s, { type: 'us.file', theme: 'st-roads', approach: 'x', extras: [] })).toMatch(/Pick/); s = must(s, { type: 'us.file', theme: usThemes[1]!.id, approach: usThemes[1]!.approaches[0]!.id, extras: [] }); expect(whyNoBill(s)).toMatch(/2 bills/);
    const id = s.congress!.bills[0]!.id, g = s.congress!.blocs.find((b) => BLOC[b.id]!.party === 'Democratic')!; s = fresh(s); s = must(s, { type: 'us.meet', blocId: g.id, billId: id, approach: 'trade' }); expect(s.congress!.blocs.find((b) => b.id === g.id)!.owed).toBe(true); expect(refuse(s, { type: 'us.meet', blocId: g.id, billId: id, approach: 'trade' })).toMatch(/owe/); expect(whyNoBill(until(us('late'), (x) => parts(x.day).m === 9, 300))).toMatch(/too late/);
  });
  it('ends unfinished bills when a new Congress opens', () => { let s = us('new'); const start = parts(s.day).y; s = structuredClone(s); s.office.until = toDay(start + 4, 1, 3); s = until(s, (x) => parts(x.day).y === start + 1 && parts(x.day).m === 12 && parts(x.day).d === 20, 800); s = structuredClone(s); s.congress!.bills = [{ id: 'usbill-x', theme: usThemes[0]!.id, approach: usThemes[0]!.approaches[0]!.id, extras: [], partner: null, filed: s.day, stage: 'floor', day: s.day + 30, moved: {}, met: {}, asks: { other: 0, president: 0 }, tally: null, note: '' }]; s = pass(s, 20); expect(s.congress!.bills.some(usLive)).toBe(false); expect(s.congress!.filed).toBe(0); });
  it('calls votes, remembers how you voted, and counts the ones you miss', () => {
    const base = until(us('votes'), (x) => x.congress!.votes.some((v) => !v.tally), 90), v = base.congress!.votes.find((x) => !x.tally)!, day = v.day + 1 - base.day, end = (s: GameState) => pass(s, day), idle = end(base); expect(idle.congress!.missed).toBe(1); expect(refuse(idle, { type: 'us.vote', voteId: v.id, aye: true })).toMatch(/over/);
    const yes = end(must(must(base, { type: 'us.there', voteId: v.id }), { type: 'us.vote', voteId: v.id, aye: true })), no = end(must(must(base, { type: 'us.there', voteId: v.id }), { type: 'us.vote', voteId: v.id, aye: false })), tie = (s: GameState) => s.congress!.blocs.find((b) => b.id === v.sponsor)!.tie; expect(yes.congress!.missed).toBe(0); expect(tie(yes)).toBeGreaterThan(tie(no)); const t = yes.congress!.votes.find((x) => x.id === v.id)!.tally!; expect(t.yes + t.no).toBe(435); expect(t.passed).toBe(t.yes >= 218);
  });
  it('needs 60 votes in the Senate', () => { let s = until(us('sixty', { office: 'us-senate' }), (x) => x.congress!.votes.some((v) => !v.tally), 90); s = until(s, (x) => !!x.congress!.votes[0]!.tally, 20); const t = s.congress!.votes[0]!.tally!; expect(t.needed).toBe(60); expect(t.yes + t.no).toBe(100); });
  it('lets you hold out only when your vote matters, and then you must keep your word', () => {
    let held = 0; for (let i = 0; i < 12 && !held; i++) { let s = until(us(`hold${i}`), (x) => x.congress!.votes.some((v) => !v.tally), 90); const v = s.congress!.votes.find((x) => !x.tally)!; s = fresh(s); const gap = Math.abs(usExpected(s, voteOf(v)) - 218), left = s.congress!.works.left; if (gap > 14) { expect(refuse(s, { type: 'us.hold', voteId: v.id })).toMatch(/not close/); continue; } if (gap > 11) continue; s = must(s, { type: 'us.hold', voteId: v.id }); const now = s.congress!.votes.find((x) => x.id === v.id)!; if (now.held === 'won') { held++; expect(s.congress!.works.left).toBeGreaterThan(left); expect(refuse(s, { type: 'us.vote', voteId: v.id, aye: false })).toMatch(/word/); } else expect(s.congress!.works.left).toBe(left); expect(refuse(s, { type: 'us.hold', voteId: v.id })).toMatch(/answer/); }
    expect(held).toBeGreaterThan(0);
  });
  it('brings project money each fall, sometimes after a shutdown', () => {
    let shut = 0, clean = 0; for (let i = 0; i < 12 && !(shut && clean); i++) { let s = until(us(`money${i}`), (x) => x.congress!.spending?.stage === 'open', 200); s = must(fresh(s), { type: 'us.spend', press: 'quiet' }); expect(refuse(s, { type: 'us.spend', press: 'public' })).toMatch(/already/); const left = s.congress!.works.left; s = until(s, (x) => x.congress!.spending!.stage !== 'open', 130); if (s.congress!.spending!.stage === 'shut') { shut++; expect(today(s).some((x) => x.id === 'us-shut')).toBe(true); s = must(fresh(s), { type: 'us.stand', stand: 'deal' }); expect(refuse(s, { type: 'us.stand', stand: 'fight' })).toMatch(/already/); s = until(s, (x) => x.congress!.spending!.stage === 'done', 120); } else clean++; expect(s.congress!.works.left).toBeGreaterThan(Math.min(left, yearMoney(s))); }
    expect(shut).toBeGreaterThan(0); expect(clean).toBeGreaterThan(0);
  });
  it('rewards a hearing for reading the witness, not for one favorite question', () => {
    let s = must(us('hear'), { type: 'us.panel', id: 'defense' }); s = fresh(until(s, (x) => !!x.congress!.hearing, 120)); const h = s.congress!.hearing!; let good = s, bad = s; for (const r of h.rounds) { const way = TELLS[r.tell]!.way; good = must(good, { type: 'us.ask', way }); bad = must(bad, { type: 'us.ask', way: way === 'facts' ? 'press' : 'facts' }); } expect(good.congress!.hearing).toBeNull(); expect(good.congress!.name).toBeGreaterThan(bad.congress!.name + 3); expect(refuse(good, { type: 'us.ask', way: 'facts' })).toMatch(/no hearing/); const skip = pass(s, 14); expect(skip.congress!.hearing).toBeNull(); expect(skip.congress!.name).toBeLessThanOrEqual(s.congress!.name);
  });
  it('builds, opens, names and grows a project, and only inside the district', () => {
    let s = structuredClone(us('works')); s.congress!.works.left = 2e8; const at = s.congress!.district[0]!, out = s.gov!.regions.find((r) => !s.congress!.district.includes(r.id))!.id, cost = fedCost(s, FED_WORK.refuge!); expect(whyNoFed(s, 'refuge', out)).toMatch(/outside/); expect(refuse(s, { type: 'us.build', kind: 'refuge', areaId: out, slot: 0 })).toMatch(/outside/); const left = s.congress!.works.left; s = must(s, { type: 'us.build', kind: 'refuge', areaId: at, slot: 0 }); expect(s.congress!.works.left).toBe(left - cost); expect(refuse(s, { type: 'us.build', kind: 'refuge', areaId: at, slot: 1 })).toMatch(/already/); s = must(s, { type: 'us.build', kind: 'levee', areaId: at, slot: 1 }); expect(fedSites(s.congress!, at)).toEqual([2]);
    const id = s.congress!.works.built[0]!.id; expect(refuse(s, { type: 'us.ribbon', id, name: 'you' })).toMatch(/ribbon/); s = pass(s, FED_WORK.refuge!.days + 1); expect(s.interrupts.some((i) => i.link === `us-work:${id}`)).toBe(true); const name = s.congress!.name; s = must(s, { type: 'us.ribbon', id, name: 'you' }); expect(s.congress!.works.built[0]!.named).toBe(fedNames(s, s.congress!.works.built[0]!).find((x) => x.id === 'you')!.label); expect(s.congress!.name).toBeGreaterThan(name); s = structuredClone(s); s.congress!.works.left = 2e8; s = must(s, { type: 'us.grow', id }); expect(refuse(s, { type: 'us.grow', id })).toMatch(/opens|big/); s = pass(s, FED_WORK.refuge!.days); expect(s.congress!.works.built[0]).toMatchObject({ level: 2, open: true });
  });
  it('moves you up with time and party standing, and never an independent', () => { const go = (party: 'Republican' | 'Independent') => { let s = must(structuredClone(us('rank', { party })), { type: 'us.panel', id: 'works' }); s = structuredClone(s); s.office.until = toDay(parts(s.day).y + 6, 1, 3); for (let y = 0; y < 5; y++) { s = structuredClone(s); s.congress!.party = 80; s = pass(s, 365); } return s.congress!.rank; }; expect(go('Republican')).toBeGreaterThan(1); expect(go('Independent')).toBe(0); }, 30_000);
  it('gives each office two abilities, and stops a bill by talking all night', () => {
    let s = fresh(until(us('talk', { office: 'us-senate' }), (x) => x.congress!.votes.some((v) => !v.tally), 90)); s.powers.clout = 10; const v = s.congress!.votes.find((x) => !x.tally)!; s = must(s, { type: 'power.use', id: 'hold', target: null }); expect(s.congress!.votes.some((x) => x.id === v.id)).toBe(false); expect(s.interrupts.some((i) => i.link === `us-vote:${v.id}`)).toBe(false); s = structuredClone(s); s.powers.clout = 10; const left = s.congress!.works.left; s = must(s, { type: 'power.use', id: 'delegation', target: null }); expect(s.congress!.works.left).toBeGreaterThan(left);
    let h = structuredClone(pass(us('home'), 3)); h.powers.clout = 10; const t = h.congress!.touch; h = must(h, { type: 'power.use', id: 'casework', target: null }); expect(h.congress!.touch).toBeGreaterThan(t); h = structuredClone(h); h.powers.clout = 10; expect(refuse(h, { type: 'power.use', id: 'hold', target: null })).toMatch(/senator/);
  });
  it('keeps everyone home in August, and offers something to do each week in session', () => { expect(inWashington(toDay(2027, 8, 10))).toBe(false); expect(inWashington(toDay(2027, 3, 10))).toBe(true); expect(inWashington(toDay(2028, 10, 10))).toBe(false); const s = us('todo'), ids = today(s).map((x) => x.id); expect(ids).toContain('us-panel'); expect(ids).toContain('us-bill'); expect(factsFor(s).some((f) => f.id === 'us-seats')).toBe(true); });
});
describe('keeping it safe', () => {
  it('saves, reloads and repeats exactly, with the money adding up', () => { let s = playDays(us('save'), 420, { office: 'us-house' }); expect(again(s)).toEqual(s); expect(Object.values(reconcile(s)).every((x) => x === 0)).toBe(true); expect(playDays(us('save'), 420, { office: 'us-house' })).toEqual(s); s = pass(s, 366); expect(again(s)).toEqual(s); }, 60_000);
  it('opens a save from before Congress existed', () => { const old = structuredClone(createCareer({ ...SAMPLE, seed: 'old', office: 'governor', start: 'office' })) as unknown as Record<string, unknown>; delete old.congress; old.schema = 10; const f = { ...toFile(old as unknown as GameState), schema: 10 }, r = fromText(JSON.stringify(f)); expect(r.migratedFrom).toBe(10); expect(r.state.congress).toBeNull(); expect(r.state.schema).toBe(13); });
  it('rejects saves that name things the game does not have', () => {
    const s = playDays(us('bad'), 120, { office: 'us-house' }), bad = (f: (x: GameState) => void) => { const x = structuredClone(s); f(x); expect(() => validate(x as never)).toThrow(/Congress|office/); }; expect(() => validate(s as never)).not.toThrow();
    bad((x) => { x.congress = null; }); bad((x) => { x.congress!.blocs.pop(); }); bad((x) => { x.congress!.touch = 400; }); bad((x) => { x.congress!.district = ['rg-nowhere']; }); bad((x) => { x.congress!.works.left = -5; }); bad((x) => { x.congress!.bills[0]!.theme = '__proto__'; }); bad((x) => { x.congress!.bills[0]!.partner = 'd-lead'; }); bad((x) => { x.congress!.rank = 9; }); bad((x) => { x.congress!.panel = 'constructor' as never; }); bad((x) => { x.congress!.works.built = [{ id: 'fed-1', kind: 'army', areaId: x.congress!.district[0]!, slot: 7, level: 1, started: 0, opens: 1, open: true, cost: 1, named: null }]; });
  });
});
