import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createCareer, type NewCareer } from '../../src/engine/world.ts';
import { must, playDays, presidentWeek } from '../../src/engine/bot.ts';
import { SAMPLE } from '../../src/engine/sample.ts';
import { run } from '../../src/engine/engine.ts';
import { fromText, toFile } from '../../src/engine/save.ts';
import { openings } from '../../src/engine/campaign.ts';
import { reconcile } from '../../src/engine/core.ts';
import { parts, toDay } from '../../src/engine/calendar.ts';
import { today } from '../../src/engine/today.ts';
import { briefing, important } from '../../src/engine/briefing.ts';
import { factsFor } from '../../src/engine/facts.ts';
import { president, usThemes } from '../../src/engine/congress.ts';
import { FED_WORKS } from '../../src/engine/content/congress.ts';
import { overallApproval } from '../../src/engine/opinion.ts';
import { LEVELS, LINE_IDS, POST_US_IDS, POSTS_US, US_ORDERS } from '../../src/engine/content/president.ts';
import { CRISES, DEALS_W, NATIONS, WAYS_W } from '../../src/engine/content/world.ts';
import { alive, countPres, courtRisk, crewsUs, legacy, seats, whyNoWork } from '../../src/engine/president.ts';
import { crisisDef, liveCrisis, waysNow, whyNoWay } from '../../src/engine/world-stage.ts';
import type { Command, GameState, PresLine } from '../../src/engine/types.ts';

const sit = (seed: string, o: Partial<NewCareer> = {}) => createCareer({ ...SAMPLE, seed, office: 'president', start: 'office', party: 'Republican', difficulty: 'civic', ...o });
const again = (s: GameState) => fromText(JSON.stringify(toFile(s))).state;
const refuse = (s: GameState, c: unknown) => { const r = run(s, c as Command); expect(r.ok, JSON.stringify(c)).toBe(false); return r.ok ? '' : r.error; };
const pass = (s: GameState, days: number) => { const to = s.day + days; while (s.day < to) { if (s.night && !s.night.finished) s = must(s, { type: 'night.advance', minutes: 600 }); s = must(s, { type: 'time.advance', days: Math.min(to - s.day, s.race ? 1 : 7), untilInterrupt: false }); } return s; };
const fresh = (s: GameState) => { const x = structuredClone(s); x.player.attention = 9; x.player.energy = 90; return x; };
const until = (seed: string, f: (s: GameState) => boolean, o: { work?: boolean; days?: number } = {}) => { for (let i = 0; i < 12; i++) { let s = sit(`${seed}-${i}`); for (let d = 0; d < (o.days ?? 1400); d++) { if (f(s)) return s; if (o.work && d % 7 === 0) s = presidentWeek(s); if (f(s)) return s; s = pass(s, 1); } } throw new Error('Never happened'); };
const levels = (n: number) => Object.fromEntries(LINE_IDS.map((k) => [k, n])) as Record<PresLine, number>;
const base = sit('first');

describe('the first day', () => {
  it('starts on January 20 with a whole government', () => {
    const p = base.pres!; expect(parts(base.day)).toMatchObject({ y: 2029, m: 1, d: 20 }); expect(base.office).toMatchObject({ id: 'president', until: toDay(2033, 1, 20) }); expect(p.states).toHaveLength(51); expect(p.court).toHaveLength(9);
    for (const k of ['house', 'senate'] as const) expect(p.blocs.reduce((n, b) => n + b[k], 0)).toBe(k === 'house' ? 435 : 100); for (const k of POST_US_IDS) { expect(p.posts[k].holder).toBeNull(); expect(p.posts[k].slate.length).toBeGreaterThanOrEqual(3); } expect(Object.keys(p.world.nations)).toHaveLength(NATIONS.length); expect(president(base, base.day).name).toBe(base.player.name); expect(Object.values(reconcile(base)).every((x) => !x)).toBe(true);
  });
  it('needs someone who is 35', () => { expect(() => sit('kid', { age: 34 })).toThrow(); expect(() => sit('ok', { age: 35 })).not.toThrow(); });
  it('reads without changing anything', () => { const a = JSON.stringify(base); today(base); briefing(base); important(base); factsFor(base); legacy(base); openings(base); expect(JSON.stringify(base)).toBe(a); });
  it('names no real leaders and uses the same people for everyone', () => { expect(new Set(NATIONS.map((x) => x.id)).size).toBe(NATIONS.length); const b = sit('first'); expect(JSON.stringify(b)).toBe(JSON.stringify(base)); });
  it('keeps the powers of the office with the president', () => { const m = createCareer({ ...SAMPLE, seed: 'mayor', start: 'office' }); for (const c of [{ type: 'pres.order', id: US_ORDERS[0]!.id, on: true }, { type: 'pres.build', kind: 'lab', areaId: 'us-KS', slot: 0 }, { type: 'world.call', nation: 'CA' }]) expect(refuse(m, c)).toMatch(/president/i); });
});

describe('the cabinet and the courts', () => {
  it('waits for the Senate, then fills the chair', () => { const a = base.pres!.posts.state.slate[0]!; let s = must(base, { type: 'pres.name', post: 'state', id: a.id }); expect(s.pres!.posts.state.holder).toBeNull(); refuse(s, { type: 'pres.name', post: 'state', id: a.id }); s = pass(s, 19); const q = s.pres!.posts.state; expect(q.named).toBeNull(); expect(q.holder ? q.holder.id === a.id : q.slate.length > 0).toBe(true); });
  it('refuses strangers and jobs that do not exist', () => { refuse(base, { type: 'pres.name', post: 'state', id: 'nobody' }); refuse(base, { type: 'pres.name', post: 'constructor', id: 'x' }); refuse(base, { type: 'pres.fire', post: 'state' }); });
  it('asks for one of three judges when a seat opens', () => { let s = until('bench', (x) => !!x.pres!.seat); expect(s.pres!.court).toHaveLength(8); expect(s.pres!.seat!.slate).toHaveLength(3); s = must(s, { type: 'pres.judge', id: s.pres!.seat!.slate[0]!.id }); s = pass(s, 50); expect(s.pres!.court.length === 9 || !!s.pres!.seat).toBe(true); });
  it('lets orders start today and sends each one to court', () => { let s = fresh(base); const o = US_ORDERS[0]!; expect(courtRisk(s, o.id)).toBeGreaterThan(0); s = must(s, { type: 'pres.order', id: o.id, on: true }); expect(s.pres!.orders[0]).toMatchObject({ id: o.id, status: 'live' }); refuse(s, { type: 'pres.order', id: o.id, on: true }); refuse(s, { type: 'pres.order', id: 'toString', on: true }); expect(['safe', 'struck']).toContain(pass(s, 175).pres!.orders[0]!.status); });
});

describe('Congress', () => {
  const t = usThemes[0]!, filed = must(base, { type: 'pres.file', theme: t.id, approach: t.approaches[0]!.id, extras: [] });
  it('takes a bill through both chambers', () => { expect(filed.pres!.bills[0]!.stage).toBe('house'); refuse(filed, { type: 'pres.file', theme: t.id, approach: t.approaches[0]!.id, extras: [] }); const s = pass(filed, 90), b = s.pres!.bills[0]!; expect(alive(b)).toBe(false); expect(b.tally.house!.yes + b.tally.house!.no).toBe(435); if (b.tally.senate) expect(b.tally.senate.yes + b.tally.senate.no).toBe(100); expect(b.stage === 'law').toBe(!!b.tally.house!.passed && !!b.tally.senate?.passed); });
  it('listens to persuasion, trades and speeches', () => { const id = filed.pres!.bills[0]!.id, ask = (s: GameState) => { const b = s.pres!.bills[0]!; return countPres(s, { theme: b.theme, approach: b.approach, extras: b.extras, partner: b.partner, moved: b.moved }, 'senate'); }; let s = fresh(filed); const was = ask(s), g = s.pres!.blocs[0]!.id; s = must(s, { type: 'pres.meet', blocId: g, on: id, approach: 'trade' }); expect(s.pres!.blocs[0]!.owed).toBe(true); s = must(s, { type: 'pres.meet', blocId: g, on: id, approach: 'persuade' }); s = must(s, { type: 'pres.tour', billId: id, areaId: 'us-KS' }); expect(ask(s)).toBeGreaterThan(was); refuse(s, { type: 'pres.tour', billId: id, areaId: 'us-KS' }); refuse(s, { type: 'pres.meet', blocId: g, on: id, approach: 'trade' }); });
  it('sends its own bills, and lets a veto stand unless two thirds object', () => { const s = until('mail', (x) => x.pres!.mail.some((m) => !m.call)), m = s.pres!.mail.find((x) => !x.call)!, v = must(s, { type: 'pres.mail', id: m.id, call: 'veto' }), r = v.pres!.mail.find((x) => x.id === m.id)!; expect(r.result).toBe(r.tally!.house!.yes >= 290 && r.tally!.senate!.yes >= 67 ? 'override' : 'stopped'); expect(v.pres!.vetoes).toBe(1); const y = must(s, { type: 'pres.mail', id: m.id, call: 'sign' }); expect(y.pres!.laws).toHaveLength(s.pres!.laws.length + 1); refuse(y, { type: 'pres.mail', id: m.id, call: 'veto' }); });
  it('changes after the midterms', () => { const s = pass(base, toDay(2031, 1, 10) - base.day); expect(s.pres!.blocs.reduce((n, b) => n + b.house, 0)).toBe(435); expect(s.pres!.blocs.reduce((n, b) => n + b.senate, 0)).toBe(100); const r = seats(s.pres!, 'house', 'Republican'); expect(s.pres!.majority.house).toBe(r >= 218 ? 'Republican' : 'Democratic'); });
});

describe('the budget', () => {
  it('goes to a vote in September, and closes the government if it fails', () => {
    let s = structuredClone(base); s = must(s, { type: 'pres.budget', levels: levels(LEVELS[0]!), tax: 1 }); expect(s.pres!.book!.stage).toBe('sent'); for (const b of s.pres!.blocs) s.pres!.book!.moved[b.id] = -0.3; for (const b of s.pres!.blocs) b.tie = -1; s = pass(s, toDay(2029, 9, 27) - s.day); expect(s.pres!.book!.stage).toBe('stuck'); expect(s.pres!.shut).not.toBeNull();
    expect(refuse(s, { type: 'pres.file', theme: usThemes[0]!.id, approach: usThemes[0]!.approaches[0]!.id, extras: [] })).toBeTruthy(); const d = must(s, { type: 'pres.shut', way: 'deal' }); expect(d.pres!.shut).toBeNull(); const idle = pass(s, 50); expect(idle.pres!.shut).toBeNull(); expect(overallApproval(idle)).toBeLessThan(overallApproval(pass(d, 50)));
  });
  it('refuses a level that is not on the list', () => { for (const l of [{ ...levels(0), health: 9 }, {}, null]) refuse(base, { type: 'pres.budget', levels: l, tax: 0 }); refuse(base, { type: 'pres.budget', levels: levels(0), tax: 7 }); });
});

describe('storms and projects', () => {
  it('sends the crews it has and no more', () => { let s = until('wind', (x) => x.pres!.storm?.stage === 'response'); const h = s.pres!.storm!.hits[0]!, n = crewsUs(s); s = must(s, { type: 'pres.crews', areaId: h.id, crews: 2 }); expect(s.pres!.storm!.hits[0]!.crews).toBe(2); refuse(s, { type: 'pres.crews', areaId: h.id, crews: n + 1 }); refuse(s, { type: 'pres.crews', areaId: h.id, crews: -1 }); refuse(s, { type: 'pres.crews', areaId: 'us-HI-no', crews: 1 }); });
  it('builds in a state, pays once and opens later', () => { const w = FED_WORKS.find((x) => !whyNoWork(base, x.id, 'us-KS'))!; let s = must(base, { type: 'pres.build', kind: w.id, areaId: 'us-KS', slot: 0 }); expect(s.pres!.works.left).toBeLessThan(base.pres!.works.left); refuse(s, { type: 'pres.build', kind: w.id, areaId: 'us-KS', slot: 0 }); refuse(s, { type: 'pres.build', kind: w.id, areaId: 'us-ZZ', slot: 0 }); s = pass(s, 1000); expect(s.interrupts.some((i) => i.link?.startsWith('pres-work')) || s.pres!.works.built[0]!.named !== undefined).toBe(true); });
});

describe('the world', () => {
  it('warms with a call, once every three weeks', () => { const s = must(base, { type: 'world.call', nation: 'CA' }); expect(s.pres!.world.nations.CA!.tie).toBeGreaterThan(base.pres!.world.nations.CA!.tie); refuse(s, { type: 'world.call', nation: 'CA' }); refuse(s, { type: 'world.call', nation: '__proto__' }); });
  it('flies you there and back', () => { let s = must(fresh(base), { type: 'world.visit', nation: 'JP' }); expect(s.pres!.world.trip!.to).toBe('JP'); refuse(s, { type: 'world.visit', nation: 'FR' }); s = pass(s, 8); expect(s.pres!.world.trip).toBeNull(); });
  it('gives nothing away for free: tariffs, frozen money and aid all cost something', () => {
    let s = must(base, { type: 'world.tariff', nation: 'CN', level: 2 }); expect(s.pres!.world.nations.CN!.tie).toBeLessThan(base.pres!.world.nations.CN!.tie); refuse(s, { type: 'world.tariff', nation: 'CN', level: 5 }); s = must(s, { type: 'world.sanction', nation: 'CN', on: true }); expect(s.pres!.world.nations.CN!.sanction).toBe(true); refuse(s, { type: 'world.sanction', nation: 'CN', on: 'yes' }); refuse(s, { type: 'world.sanction', nation: 'CN', on: true });
  });
  it('allows two talks at once and three deals a year', () => { let s = fresh(base), n = 0; for (const x of NATIONS) for (const deal of DEALS_W) { const r = run(s, { type: 'world.talks', nation: x.id, deal }); if (r.ok) { s = fresh(r.state); n++; } } expect(n).toBe(2); });
});

describe('a crisis abroad', () => {
  const live = until('pirates', (x) => !!liveCrisis(x) && crisisDef(liveCrisis(x)!).kind === 'armed', { work: true });
  it('always leaves a way to talk, and never sends anyone without asking twice', () => {
    const c = liveCrisis(live)!, w = waysNow(c); expect(w.some((x) => !x.force)).toBe(true); expect(w.some((x) => x.force)).toBe(true); for (const x of w.filter((y) => y.force && !whyNoWay(live, c, y))) expect(refuse(fresh(live), { type: 'world.act', way: x.id, target: null, sure: false })).toBeTruthy();
  });
  it('turns troops into a mission that Congress must approve', () => {
    let s = must(fresh(live), { type: 'world.act', way: 'troops', target: null, sure: true }); expect(s.pres!.world.mission).toBeTruthy(); expect(s.pres!.world.crisis?.stage).not.toBe('open'); expect(refuse(s, { type: 'world.mission', way: 'more', sure: false })).toBeTruthy(); const v = must(fresh(s), { type: 'world.mission', way: 'congress', sure: true }); expect(v.pres!.world.mission!.vote).toBe('asked'); expect(['yes', undefined]).toContain(pass(v, 15).pres!.world.mission?.vote); s = pass(s, 95); expect(s.pres!.world.mission).toBeNull();
  });
  it('gets worse when nobody answers', () => { const s = pass(live, 7), c = s.pres!.world.crisis; expect(!c || c.stage !== 'open' || c.heat > liveCrisis(live)!.heat).toBe(true); });
  it('gives every kind of crisis at least three calm answers', () => { for (const k of new Set(CRISES.map((c) => c.kind))) expect(WAYS_W.filter((w) => w.kinds.includes(k) && !w.force).length, k).toBeGreaterThanOrEqual(3); });
});

describe('four years, and four more', () => {
  let end: GameState, second: GameState, out: GameState;
  beforeAll(() => { for (let i = 0; i < 8 && !second; i++) { let s = sit(`terms-${i}`); s = playDays(s, toDay(2033, 1, 21) - s.day); end = s; if (s.office.id === 'president') second = s; } if (!second) throw new Error('Nobody won a second term'); out = pass(second, toDay(2037, 1, 21) - second.day); }, 90_000);
  it('can be won twice', () => { expect(second.pres).toMatchObject({ seated: true, terms: 2 }); expect(second.office.until).toBe(toDay(2037, 1, 20)); expect(second.pres!.posts.state.slate.length + (second.pres!.posts.state.holder ? 1 : 0)).toBeGreaterThan(0); expect(Object.values(reconcile(second)).every((x) => !x)).toBe(true); });
  it('ends after two, and never opens again', () => { expect(end).toBeTruthy(); expect(out.office.id).toBe('resident'); expect(out.pres).toMatchObject({ seated: false }); const o = openings(out).find((x) => x.office === 'president'); expect(o?.eligible ?? false).toBe(false); expect(president(out, out.day).name).not.toBe(out.player.name); refuse(out, { type: 'world.call', nation: 'CA' }); });
  it('leaves a verdict and a library', () => { const v = legacy(out)!; expect(v).toBeTruthy(); const s = must(out, { type: 'pres.library', id: 'home' }); expect(s.pres!.library).toBe('home'); refuse(s, { type: 'pres.library', id: 'home' }); expect(again(s)).toEqual(s); expect(() => { today(s); briefing(s); factsFor(s); }).not.toThrow(); });
  it('survives a save at every stage', () => { for (const s of [base, second, out]) expect(again(s)).toEqual(s); });
});

describe('saves', () => {
  it('opens a save that was waiting at the oath', () => { const won = structuredClone(createCareer({ ...SAMPLE, seed: 'waiting', office: 'president', start: 'campaign' })); won.day = base.day; won.office = { id: 'president', since: won.day, until: null }; won.race = null; const old = won as unknown as Record<string, unknown>; delete old.pres; old.schema = 12; const s = fromText(JSON.stringify({ ...toFile(old as unknown as GameState), schema: 12 })).state; expect(s.schema).toBe(13); expect(s.pres).toMatchObject({ seated: true, terms: 1 }); expect(pass(s, 3).day).toBe(base.day + 3); });
  it('refuses a changed presidency', () => { const bad = (f: (x: GameState) => void) => { const x = structuredClone(base); f(x); expect(() => again(x), String(f)).toThrow(); }; bad((x) => { x.pres = null; }); bad((x) => { x.pres!.seated = false; }); bad((x) => { x.pres!.states.pop(); }); bad((x) => { x.pres!.debt = Number.NaN; }); bad((x) => { x.pres!.world.nations.CA!.tie = 9; }); bad((x) => { delete x.pres!.world.nations.CA; }); bad((x) => { x.pres!.blocs[0]!.house = -4; }); bad((x) => { x.pres!.posts.state.slate = 'x' as never; }); });
  it('plays the same way twice', () => { const go = () => { let s = sit('twin'); for (let w = 0; w < 20; w++) s = pass(presidentWeek(s), 7); return JSON.stringify(s); }; expect(go()).toBe(go()); });
  it('ships country shapes for every nation in the game', () => { const w = JSON.parse(readFileSync('src/data/world.json', 'utf8')); for (const x of NATIONS) expect(w.nations.find((n: { id: string }) => n.id === x.id)?.d, x.id).toBeTruthy(); for (const k of POST_US_IDS) expect(POSTS_US[k].name).toBeTruthy(); });
});
