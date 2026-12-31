import { beforeAll, describe, expect, it } from 'vitest';
import { createCareer } from '../../src/engine/world.ts';
import { must, playDays } from '../../src/engine/bot.ts';
import { SAMPLE } from '../../src/engine/sample.ts';
import { run } from '../../src/engine/engine.ts';
import { fromText, toFile } from '../../src/engine/save.ts';
import { openings, skipCost } from '../../src/engine/campaign.ts';
import { reconcile } from '../../src/engine/core.ts';
import { parts, toDay } from '../../src/engine/calendar.ts';
import { today } from '../../src/engine/today.ts';
import { briefing, important } from '../../src/engine/briefing.ts';
import { factsFor } from '../../src/engine/facts.ts';
import { president } from '../../src/engine/congress.ts';
import { answerScene, openScene, sceneView } from '../../src/engine/cast.ts';
import { SCENES } from '../../src/engine/content/cast.ts';
import { MOMENTS } from '../../src/engine/content/moments.ts';
import { ALL_DELEGATES, ALL_ELECTORS, AT, BALLOT_BY, calendar, CLOSES, CODES, conventionDay, delegatesOf, ELECTORS, MAJORITY, OPENINGS, swearIn, TO_WIN } from '../../src/engine/content/run.ts';
import { codeOf, flight, freshNation, NATION_IDS } from '../../src/engine/nation.ts';
import { board, forecast, floorCount, lead, MAX_OFFICE, national, officeCost, openJobs, polls, rungs, startRun, support, worth } from '../../src/engine/run.ts';
import type { Command, GameState, Party } from '../../src/engine/types.ts';

const runFor = (seed: string, o: Partial<Parameters<typeof createCareer>[0]> = {}) => createCareer({ ...SAMPLE, seed, office: 'president', start: 'campaign', party: 'Republican', position: { tax: -0.3, growth: 0.2 }, difficulty: 'civic', ...o });
const again = (s: GameState) => fromText(JSON.stringify(toFile(s))).state;
const refuse = (s: GameState, c: Command) => { const r = run(s, c); expect(r.ok, JSON.stringify(c)).toBe(false); return r.ok ? '' : r.error; };
/** Lets time go by with nobody at the wheel, counting any election night to its end. */
const pass = (s: GameState, days: number) => { const to = s.day + days; while (s.day < to) { if (s.night && !s.night.finished) s = must(s, { type: 'night.advance', minutes: 600 }); s = must(s, { type: 'time.advance', days: s.race || to - s.day < 30 ? 1 : 30, untilInterrupt: false }); } return s; };
const rich = (s: GameState) => { const x = structuredClone(s); x.player.attention = 9; x.player.energy = 90; x.finance.balances.campaign += 90_000_000; x.finance.ledger.push({ ...x.finance.ledger.at(-1)!, account: 'campaign', amount: 90_000_000 }); return x; };
/** Plays with care until something happens. */
const until = (s: GameState, f: (s: GameState) => boolean, max = 620) => { for (let i = 0; i < max && !f(s); i++) s = playDays(s, 1, { run: false, capitol: false }); return s; };
const hunt = (p: Party, f: (s: GameState) => boolean, tries = 14) => { for (let i = 0; i < tries; i++) { const s = until(runFor(`hunt-${i}`, { party: p }), (x) => f(x) || x.run?.stage === 'lost' || x.office.id === 'president'); if (f(s)) return s; } throw new Error('Never happened'); };

describe('the country', () => {
  it('has 538 electoral votes, 2,152 delegates and 51 places on the map', () => {
    expect(CODES).toHaveLength(51); expect(CODES.reduce((n, c) => n + ELECTORS[c]!, 0)).toBe(ALL_ELECTORS); expect(CODES.reduce((n, c) => n + delegatesOf(c), 0)).toBe(ALL_DELEGATES); expect(MAJORITY * 2).toBeGreaterThan(ALL_DELEGATES); expect([ELECTORS.CA, ELECTORS.KS, ELECTORS.DC]).toEqual([54, 6, 3]);
    for (const c of CODES) { expect(AT[c], c).toBeTruthy(); expect(CLOSES[c], c).toBeGreaterThanOrEqual(0); } const pop = freshNation().reduce((n, a) => n + a.pop, 0); expect(pop).toBeGreaterThan(335e6); expect(pop).toBeLessThan(345e6);
  });
  it('gives every state one primary, in order, in any year', () => { for (const y of [2028, 2032, 2036, 2060]) { const c = calendar(y); expect(c.flatMap((x) => x.states).sort()).toEqual([...CODES].sort()); for (let i = 1; i < c.length; i++) expect(c[i]!.day).toBeGreaterThan(c[i - 1]!.day); expect(c.at(-1)!.day).toBeLessThan(conventionDay(y)); expect(parts(swearIn(y))).toMatchObject({ y: y + 1, m: 1, d: 20 }); } });
  it('takes a day to a neighbor and two across the country', () => { expect([flight('us-KS', 'us-MO'), flight('us-ME', 'us-CA'), flight('us-KS', 'us-HI'), flight('us-KS', 'us-KS')]).toEqual([1, 2, 2, 0]); });
});

describe('entering the race', () => {
  it('is open to anyone 35 or older, once every four years', () => {
    expect(() => runFor('young', { age: 32 })).toThrow(); expect(() => runFor('sit', { start: 'office', age: 34 })).toThrow(); const s = runFor('enter'); expect(s.race).toMatchObject({ office: 'president', phase: 'primary', year: 2028 }); expect(s.race!.areaIds).toHaveLength(51); expect(s.run!.foe!.party).toBe('Democratic');
    const m = createCareer({ ...SAMPLE, seed: 'mayor', start: 'office' }), o = openings(m).find((x) => x.office === 'president')!; expect((o.year % 4)).toBe(0); expect(skipCost(m, 'president').length).toBeGreaterThan(0);
  });
  it('helps to have climbed', () => { const a = runFor('climb'), b = structuredClone(a); b.powers.held = ['mayor', 'state-house', 'governor', 'us-senate']; b.race = null; b.run = null; startRun(b, 2028); expect(rungs(b)).toBe(4); expect(national(b).player!).toBeGreaterThan(national(a).player! * 2); });
  it('sends an independent for signatures instead of primaries', () => { let s = rich(runFor('indie', { party: 'Independent' })); expect(s.race!.phase).toBe('general'); expect(s.race!.candidates).toHaveLength(3); expect(support(s)['us-CA']!.player).toBe(0); s = must(s, { type: 'run.sign', areaId: 'us-IA' }); s = must(s, { type: 'run.sign', areaId: 'us-IA' }); expect(s.run!.ballots!.IA).toBe(1); expect(support(s)['us-IA']!.player).toBeGreaterThan(0); refuse(s, { type: 'run.sign', areaId: 'us-IA' }); s.day = BALLOT_BY(2028) + 1; refuse(s, { type: 'run.sign', areaId: 'us-NH' }); refuse(runFor('party'), { type: 'run.sign', areaId: 'us-IA' }); });
});

describe('the campaign', () => {
  const base = rich(runFor('work'));
  it('opens offices, courts leaders and aims ads', () => {
    let s = base; const before = s.finance.balances.campaign, cost = officeCost(s, 'IA'); s = must(s, { type: 'run.office', areaId: 'us-IA' }); expect(s.finance.balances.campaign).toBe(before - cost); expect(officeCost(s, 'IA')).toBeGreaterThan(cost); while (s.run!.offices.IA! < MAX_OFFICE) s = must(s, { type: 'run.office', areaId: 'us-IA' }); refuse(s, { type: 'run.office', areaId: 'us-IA' });
    expect(support(s)['us-IA']!.player!).toBeGreaterThan(support(base)['us-IA']!.player!); for (let i = 0; i < 6 && !s.run!.leaders.IA?.by; i++) s = must(s, { type: 'run.leader', areaId: 'us-IA' }); expect(s.run!.leaders.IA!.by).toBe('player');
    s = must(s, { type: 'run.ads', targets: ['us-IA', 'us-NH'], weekly: 50_000 }); expect(s.run!.targets).toEqual(['IA', 'NH']); s = must(s, { type: 'run.rhythm', id: 'media' }); expect(again(s).run).toEqual(s.run);
  });
  it('refuses what makes no sense', () => {
    for (const c of [{ type: 'run.office', areaId: 'us-ZZ' }, { type: 'run.office', areaId: 'downtown' }, { type: 'run.ads', targets: ['us-IA', 'us-IA'], weekly: 0 }, { type: 'run.ads', targets: [], weekly: -5 }, { type: 'run.ads', targets: [], weekly: 1e12 }, { type: 'run.ads', targets: NATION_IDS, weekly: 0 }, { type: 'run.rhythm', id: 'toString' }, { type: 'run.debate', way: 'calm' }, { type: 'run.mate', id: 'x' }, { type: 'run.speech', id: 'home' }, { type: 'run.group', id: 'x', job: null }, { type: 'run.call', id: 'x', job: null }] as Command[]) refuse(base, c);
    const m = createCareer({ ...SAMPLE, seed: 'other', start: 'office' }); for (const c of [{ type: 'run.dinner' }, { type: 'run.office', areaId: 'us-IA' }] as Command[]) expect(refuse(m, c)).toMatch(/running for president/); const tired = structuredClone(base); tired.player.attention = 0; refuse(tired, { type: 'run.dinner' }); refuse(tired, { type: 'run.leader', areaId: 'us-IA' }); const broke = structuredClone(base); broke.finance.balances.campaign = 0; refuse(broke, { type: 'run.office', areaId: 'us-CA' });
  });
  it('pays less for each dinner in a week', () => { let s = base; const got: number[] = []; for (let i = 0; i < 3; i++) { const b = s.finance.balances.campaign; s = must(s, { type: 'run.dinner' }); got.push(s.finance.balances.campaign - b); } expect(got[2]!).toBeLessThan(got[0]! * 0.7); });
  it('moves teams from state to state', () => { let s = must(base, { type: 'field.order', unitId: 'crew-1', areaId: 'us-IA', order: 'canvass' }); s = pass(s, 6); expect(s.field.units.find((u) => u.id === 'crew-1')!.at).toBe('us-IA'); expect(s.field.ground['us-IA'] ?? 0).toBeGreaterThan(0); });
  it('reads polls without changing anything', () => { const a = JSON.stringify(base); polls(base); forecast(base); national(base); today(base); briefing(base); important(base); factsFor(base); expect(JSON.stringify(base)).toBe(a); const f = forecast(base); expect(f.mine + f.close + f.theirs).toBe(ALL_ELECTORS); expect(NATION_IDS.every((id) => Number.isFinite(lead(base, id)) && Number.isFinite(worth(base, id)))).toBe(true); });
  it('has moments and scenes of its own', () => {
    expect(MOMENTS.filter((m) => m.id.startsWith('ur-')).length).toBeGreaterThanOrEqual(12);
    const s = structuredClone(runFor('scenes')); for (const t of SCENES.filter((x) => ['a-iowa', 'r-bus', 'p-plane'].includes(x.id))) for (const o of t.options) { const x = structuredClone(s); x.story!.scenes.unshift({ id: `scene-${t.id}`, template: t.id, opened: x.day, expires: x.day + 9, status: 'open', choice: null, result: '' }); expect(sceneView(x, openScene(x)!).text).not.toMatch(/[{}]/); answerScene(x, `scene-${t.id}`, o.id); expect(again(x).story!.scenes[0]!.choice).toContain(o.id); }
  });
});

describe('debates', () => {
  it('rewards the answer that fits', () => { let good = 0, bad = 0; for (let i = 0; i < 6; i++) { let s = until(runFor(`debate-${i}`), (x) => x.run!.debates.some((d) => !d.done && d.day === x.day + 1)); s = pass(s, 1); const d = s.run!.debates.find((x) => !x.done)!; expect(d.rounds).toHaveLength(3); expect(today(s)[0]!.link).toBe('run-debate'); const right = [0, 1, 2].reduce((x, n) => must(x, { type: 'run.debate', way: OPENINGS[d.rounds[n]!.opening]!.way }), s), wrong = [0, 1, 2].reduce((x, n) => must(x, { type: 'run.debate', way: OPENINGS[d.rounds[n]!.opening]!.way === 'calm' ? 'strike' : 'calm' }), s); const hits = (x: GameState) => x.run!.debates.find((y) => y.day === d.day)!.rounds.filter((y) => y.hit).length; good += hits(right); bad += hits(wrong); refuse(right, { type: 'run.debate', way: 'calm' }); } expect(good).toBeGreaterThan(bad * 2); });
  it('notices an empty podium', () => { let s = until(runFor('absent'), (x) => x.run!.debates.some((d) => !d.done && d.day === x.day + 1)); const v = s.race!.candidates[0]!.valence; s = pass(s, 3); expect(s.run!.debates[0]!.note).toMatch(/did not show/); expect(s.race!.candidates[0]!.valence).toBeLessThan(v); });
});

describe('from Iowa to the White House', () => {
  let named: GameState, won: GameState; beforeAll(() => { named = hunt('Republican', (s) => s.run!.stage === 'mate' && !s.run!.mate); won = hunt('Republican', (s) => s.office.id === 'president'); }, 90_000);
  it('counts every ballot and hands out every delegate', () => { const q = named.run!; for (const c of q.contests) for (const [code, t] of Object.entries(c.states)) { expect(Object.values(t.delegates).reduce((a, b) => a + b, 0)).toBe(delegatesOf(code)); expect(Object.values(t.shares).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6); } expect(Object.values(q.delegates).reduce((a, b) => a + b, 0)).toBe(q.contests.flatMap((c) => Object.keys(c.states)).reduce((n, c) => n + delegatesOf(c), 0)); expect(q.delegates.player!).toBeGreaterThanOrEqual(MAJORITY); expect(named.race!.phase).toBe('general'); expect(named.race!.candidates.filter((c) => !c.eliminated)).toHaveLength(2); });
  it('lets you check a running mate before you ask', () => { let s = rich(named); const m = s.run!.mates[0]!; s = must(s, { type: 'run.check', id: m.id }); expect(s.run!.mates[0]!.found).toBeTruthy(); refuse(s, { type: 'run.check', id: m.id }); s = must(s, { type: 'run.mate', id: m.id }); expect(s.run!.mate!.id).toBe(m.id); refuse(s, { type: 'run.mate', id: s.run!.mates[1]!.id }); refuse(s, { type: 'run.speech', id: 'home' }); s = pass(s, conventionDay(2028) - s.day); s = must(s, { type: 'run.speech', id: 'work' }); expect(s.run!.stage).toBe('general'); expect(again(s).run).toEqual(s.run); });
  it('moves on if you never choose', () => { const s = pass(named, conventionDay(2028) + 5 - named.day); expect(s.run!.mate).toBeTruthy(); expect(s.run!.speech).toBeTruthy(); expect(s.run!.stage).toBe('general'); });
  it('calls states one by one, never wrongly, and never before the polls close', () => {
    let s = until(named, (x) => x.day === x.race!.general - 1); s = pass(s, 1); const n = s.night!; expect(n.office).toBe('president'); let calls = 0; while (!s.night!.finished) { s = must(s, { type: 'night.advance', minutes: 15 }); const b = board(s, s.night!); for (const c of Object.keys(b.states)) expect(s.night!.minute).toBeGreaterThanOrEqual(CLOSES[c]!); expect(Object.keys(b.states).length).toBeGreaterThanOrEqual(calls); calls = Object.keys(b.states).length; if (!s.night!.finished) expect(again(s).night).toEqual(s.night); }
    expect(calls).toBe(51); const q = s.run!, e = s.elections.at(-1)!; expect(Object.values(q.electors!).reduce((a, b) => a + b, 0)).toBe(ALL_ELECTORS); for (const [id, v] of Object.entries(e.byArea)) expect(Object.entries(v).sort((a, b) => b[1] - a[1])[0]![0], id).toBe(q.winners[codeOf(id)]); expect(e.totals.reduce((a, t) => a + t.votes, 0)).toBe(e.ballots); if (n.calledFor) expect(e.winnerIds).toEqual([n.calledFor]);
  });
  it('swears you in and opens the White House', () => { expect(parts(won.day)).toMatchObject({ y: 2029, m: 1, d: 20 }); expect(won.run!.electors!.player! >= TO_WIN || /House/.test(won.run!.note)).toBe(true); expect(president(won, won.day).name).toBe(won.player.name); expect(won.pres).toMatchObject({ seated: true, terms: 1 }); expect(won.pres!.vice.name).toBe(won.run!.mate!.name); expect(won.interrupts.some((i) => i.link === 'oath')).toBe(true); expect(pass(won, 1).day).toBe(won.day + 1); const s = again(won); expect(s.office.id).toBe('president'); expect(Object.values(reconcile(s)).every((x) => !x)).toBe(true); expect(() => { today(s); briefing(s); factsFor(s); openings(s); }).not.toThrow(); });
});

describe('losing, leaving and running again', () => {
  it('finishes the race without you and lets you come back', () => { let s = must(pass(runFor('leave'), 40), { type: 'race.withdraw' }); expect(s.race).toBeNull(); expect(s.run!.stage).toBe('lost'); expect(s.finance.balances.campaign).toBe(0); s = pass(s, toDay(2029, 2, 1) - s.day); expect(s.run!.winner).toBeTruthy(); expect(president(s, s.day).name).toBe(s.run!.winner); expect(s.office.id).toBe('resident'); s = pass(s, toDay(2031, 2, 1) - s.day); const o = openings(s).find((x) => x.office === 'president')!; expect(o).toMatchObject({ year: 2032, eligible: true }); s = must(s, { type: 'race.file', office: 'president' }); expect(s.run!.year).toBe(2032); again(s); });
  it('loses quietly for a player who does nothing', () => { for (const p of ['Republican', 'Democratic', 'Independent'] as Party[]) { const s = pass(runFor('idle', { party: p, difficulty: 'politician' }), toDay(2029, 2, 1) - toDay(2027, 6, 1)); expect(s.office.id, p).toBe('resident'); expect(s.race).toBeNull(); expect(s.run!.winner).toBeTruthy(); } });
  it('bargains in the House when nobody has 270', () => { const s = rich(hunt('Independent', (x) => x.run!.stage === 'house')); expect(s.run!.groups.reduce((n, g) => n + g.votes, 0)).toBe(50); expect(floorCount(s).needed).toBe(26); const g = s.run!.groups.find((x) => !x.promised)!, before = floorCount(s).mine, job = openJobs(s)[0]!; let x = must(s, { type: 'run.group', id: g.id, job }); expect(floorCount(x).mine).toBeGreaterThanOrEqual(before); expect(x.run!.owed.at(-1)!.job).toBe(job); refuse(x, { type: 'run.group', id: g.id, job: openJobs(x)[0]! }); refuse(x, { type: 'run.group', id: g.id, job }); again(x); x = pass(x, toDay(2029, 1, 25) - x.day); expect(x.run!.note).toMatch(/House chose/); expect(['won', 'lost']).toContain(x.run!.stage); }, 60_000);
});

describe('saves', () => {
  it('opens a save from before the race existed', () => { const old = structuredClone(createCareer({ ...SAMPLE, seed: 'old', office: 'us-house', start: 'office' })) as unknown as Record<string, unknown>; delete old.run; delete old.chiefs; old.schema = 11; const r = fromText(JSON.stringify({ ...toFile(old as unknown as GameState), schema: 11 })); expect(r.migratedFrom).toBe(11); expect(r.state.run).toBeNull(); expect(r.state.chiefs).toEqual([]); pass(r.state, 30); });
  it('refuses a changed race', () => { const s = rich(runFor('tamper')), bad = (f: (x: GameState) => void) => { const x = structuredClone(s); f(x); expect(() => again(x), String(f)).toThrow(); }; bad((x) => { x.run!.offices.IA = 99; }); bad((x) => { x.run!.targets = ['ZZ']; }); bad((x) => { x.run!.stage = 'crowned' as never; }); bad((x) => { x.run!.delegates.player = -4; }); bad((x) => { x.run!.rhythm = 'nap'; }); bad((x) => { x.run = null; }); });
  it('plays the same from the same seed at any speed', () => { const a = must(runFor('same'), { type: 'time.advance', days: 230, untilInterrupt: false }), b = Array.from({ length: 230 }).reduce<GameState>((s) => pass(s, 1), runFor('same')); expect(b.run).toEqual(a.run); expect(b.finance.balances).toEqual(a.finance.balances); });
});
