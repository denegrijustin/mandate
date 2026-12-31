import { describe, expect, it } from 'vitest';
import { attempt, must, playDays } from '../../src/engine/bot.ts';
import { area, reconcile } from '../../src/engine/core.ts';
import { BUILDING, BUILDINGS, FACTION_IDS, FACTIONS, ORDERS } from '../../src/engine/content/town.ts';
import { run } from '../../src/engine/engine.ts';
import { SAMPLE } from '../../src/engine/sample.ts';
import { fromText, toFile } from '../../src/engine/save.ts';
import { createDaily } from '../../src/engine/daily.ts';
import { ANGRY, fundLeft, hometown, marching, price, residents, tip, whyNotBuild, whyNotPledge, yearlyFund } from '../../src/engine/town.ts';
import { metro, town } from '../town.ts';
import type { GameState } from '../../src/engine/types.ts';
import { createCareer } from '../../src/engine/world.ts';

const mayor = (seed = 'town') => createCareer({ ...SAMPLE, seed, start: 'office' }), days = (s: GameState, n: number) => must(s, { type: 'time.advance', days: n, untilInterrupt: false });
const at = (s: GameState) => s.areas[0]!.id, text = (s: GameState, c: Parameters<typeof run>[1]) => { const r = run(s, c); return r.ok ? 'ok' : r.error; };
describe('building', () => {
  it('costs what it says, opens on time and helps only then', () => {
    let s = mayor(); const id = at(s), cost = price(s, BUILDING.park!), cash = s.finance.balances.general, fund = fundLeft(s); s = must(s, { type: 'town.build', kind: 'park', areaId: id, slot: 0 });
    expect(s.finance.balances.general).toBe(cash - cost); expect(fundLeft(s)).toBe(fund - cost); const twin = days(mayor(), 60), before = days(s, 59), open = days(before, 1);
    expect(before.town!.built[0]!.open).toBe(false); expect(area(before, id).parks).toBeCloseTo(area(days(mayor(), 59), id).parks, 6); expect(open.town!.built[0]!.open).toBe(true); expect(area(open, id).parks - area(twin, id).parks).toBeGreaterThan(4); expect(Object.values(reconcile(open)).every((x) => x === 0)).toBe(true);
  });
  it('refuses a taken lot, a second copy, an empty fund and anything not unlocked', () => {
    let s = must(mayor(), { type: 'town.build', kind: 'park', areaId: at(mayor()), slot: 0 }); const id = at(s), go = (kind: string, slot: number, areaId = id) => text(s, { type: 'town.build', kind, areaId, slot });
    expect(go('crossing', 0)).toMatch(/taken/); expect(go('park', 1)).toMatch(/already one/); expect(go('school', 1)).toMatch(/state office/); expect(go('constructor', 1)).not.toBe('ok'); expect(go('crossing', 9)).not.toBe('ok'); expect(go('crossing', 1, 'nowhere')).not.toBe('ok');
    s = structuredClone(s); s.town!.fund.left = 10; expect(go('crossing', 1)).toMatch(/has \$10 left/); s.town!.fund.left = yearlyFund(s); s.finance.balances.general = 1000; expect(go('crossing', 1)).toMatch(/reserves are too low/);
  });
  it('works better beside its pair, grows, and can come down', () => {
    let s = must(mayor(), { type: 'town.build', kind: 'crossing', areaId: at(mayor()), slot: 0 }); const id = at(s); s = days(s, 50); const alone = days(must(structuredClone(mayor()), { type: 'town.build', kind: 'library', areaId: id, slot: 1 }), 200), pair = days(must(s, { type: 'town.build', kind: 'library', areaId: id, slot: 1 }), 150);
    expect(pair.town!.mood.porch).toBeGreaterThan(alone.town!.mood.porch); const w = pair.town!.built[1]!; expect(w.open).toBe(true); pair.town!.fund.left = yearlyFund(pair); let up = must(pair, { type: 'town.add', id: w.id }); expect(text(up, { type: 'town.add', id: w.id })).toMatch(/still being built/); up = days(up, 110); expect(up.town!.built[1]).toMatchObject({ level: 2, open: true });
    const down = must(up, { type: 'town.clear', id: w.id }); expect(down.town!.built).toHaveLength(1); expect(area(down, id).parks).toBeLessThan(area(up, id).parks);
  });
  it('gets a name once, and a sponsor pays for it', () => {
    let s = days(must(mayor(), { type: 'town.build', kind: 'park', areaId: at(mayor()), slot: 0 }), 60); const b = s.town!.built[0]!, cash = s.finance.balances.general; s = must(s, { type: 'town.name', id: b.id, name: 'sponsor' }); expect(s.finance.balances.general - cash).toBe(Math.round(b.cost * 0.2)); expect(text(s, { type: 'town.name', id: b.id, name: 'you' })).toMatch(/already has a name/);
  });
});
describe('orders', () => {
  it('change the town while they stand, clash, and only the mayor signs them', () => {
    let s = must(mayor(), { type: 'town.order', order: 'patrol', on: true }); expect(area(days(s, 180), at(s)).safety).toBeGreaterThan(area(days(mayor(), 180), at(s)).safety + 0.5); s = must(s, { type: 'town.order', order: 'quiet', on: true }); expect(text(s, { type: 'town.order', order: 'nights', on: true })).toMatch(/Clashes/); expect(text(s, { type: 'town.order', order: 'quiet', on: false })).toMatch(/month/);
    s = must(s, { type: 'town.order', order: 'books', on: true }); expect(text(s, { type: 'town.order', order: 'trees', on: true })).toMatch(/3 orders/); const run_ = createCareer({ ...SAMPLE, seed: 'x', start: 'campaign' }); expect(text(run_, { type: 'town.order', order: 'books', on: true })).not.toBe('ok');
  });
});
describe('groups', () => {
  const ask = (s: GameState) => { s = structuredClone(s); s.town!.ask = { id: 'ask-1', who: 'greens', want: 'sign', ref: 'trees', areaId: null, opened: s.day, due: s.day + 45, promised: false }; return s; };
  it('thank you for keeping your word, and their rivals mind', () => { let s = must(ask(mayor()), { type: 'town.answer', promise: true }); const clout = s.powers.clout; s = must(s, { type: 'town.order', order: 'trees', on: true }); expect(s.town).toMatchObject({ ask: null, kept: 1 }); expect(s.powers.clout).toBe(clout + 1); expect(s.town!.mood.greens).toBeGreaterThan(0.4); expect(s.town!.mood[FACTIONS.greens.foe]).toBeLessThan(0); });
  it('remember a broken word, then march', () => { let s = days(must(ask(mayor()), { type: 'town.answer', promise: true }), 181); expect(s.town!.broken).toBe(1); expect(s.town!.mood.greens).toBeLessThan(-0.3); s = structuredClone(s); let marched = false; for (let i = 0; i < 12 && !marched; i++) { s.town!.mood.greens = ANGRY - 0.3; s = days(s, 14); marched = marching(s).size > 0; } expect(marched).toBe(true); });
  it('only ask for things that can be done', () => { let s = mayor('asks'); for (let i = 0; i < 60; i++) { const a = s.town!.ask; if (a && a.opened === s.day && a.want === 'build') { expect(BUILDING[a.ref]!.mood[a.who]).toBeGreaterThan(0); expect(s.town!.built.some((b) => b.areaId === a.areaId && b.kind === a.ref)).toBe(false); } s = days(s, 10); if (s.office.id !== 'mayor') break; } });
});
describe('the career', () => {
  it('lets a candidate promise three buildings and holds the winner to them', () => {
    let s = createCareer({ ...SAMPLE, seed: 'vow', start: 'campaign' }); const ids = s.areas.map((a) => a.id), was = s.race!.candidates[0]!.persuasion[ids[0]!]!; for (const id of ids.slice(0, 3)) s = must(s, { type: 'town.pledge', kind: 'park', areaId: id }); expect(s.race!.candidates[0]!.persuasion[ids[0]!]).toBeGreaterThan(was); expect(whyNotPledge(s, 'park', ids[3]!)).toMatch(/limit/); expect(whyNotBuild(s, 'park', ids[0]!)).toMatch(/promise it now/);
    let m = mayor('vow'); m = structuredClone(m); m.town!.pledges = structuredClone(s.town!.pledges); m = days(m, 1); expect(m.town!.pledges.every((p) => p.due! > m.day)).toBe(true); m = must(m, { type: 'town.build', kind: 'park', areaId: ids[0]!, slot: 0 }); expect(m.town).toMatchObject({ kept: 1 }); expect(m.town!.pledges).toHaveLength(2); m.town!.pledges[0]!.due = m.day + 1; expect(days(m, 1).town!.broken).toBe(1);
  });
  it('opens state buildings after a state office, and good works lift the next race', () => { const s = mayor(), id = at(s); s.powers.held.push('mayor', 'state-house'); expect(whyNotBuild(s, 'clinic', id)).toBeNull(); expect(hometown(s)).toBe(0); s.town!.mood.porch = 1; expect(hometown(s)).toBeGreaterThan(0); });
  it('plays the same from a save, and the aide never points at something impossible', () => {
    const s = playDays(mayor('same'), 400, { town: true }); expect(s.town!.built.length).toBeGreaterThan(1); const copy = fromText(JSON.stringify(toFile(s))).state; expect(playDays(copy, 120, { town: true })).toEqual(playDays(s, 120, { town: true })); const x = tip(s); if (x?.kind) expect(attempt(s, { type: 'town.build', kind: x.kind, areaId: x.areaId!, slot: [0, 1, 2, 3].find((i) => !s.town!.built.some((b) => b.areaId === x.areaId && b.slot === i))! })).not.toBe(s);
  });
  it('refuses a damaged town, opens an older save, and stays out of daily challenges', () => {
    const s = days(must(mayor(), { type: 'town.build', kind: 'park', areaId: at(mayor()), slot: 0 }), 2), bad = (f: (t: NonNullable<GameState['town']>) => void) => { const c = structuredClone(s); f(c.town!); return () => fromText(JSON.stringify(toFile(c))); };
    expect(bad((t) => { t.built[0]!.kind = 'castle'; })).toThrow(/town/); expect(bad((t) => { t.built.push({ ...t.built[0]!, id: 'b' }); })).toThrow(/town/); expect(bad((t) => { t.mood.main = 4; })).toThrow(/town/); const old = structuredClone(s); delete old.town; expect(days(fromText(JSON.stringify(toFile(old))).state, 1).town!.built).toEqual([]);
    const d = createDaily('2026-12-31', town('Boise', 'ID'), metro('Boise', 'ID')); expect(days(d, 40).town).toBeUndefined();
  });
});
describe('the script', () => {
  it('names only real groups and pairs that point both ways, with no em dashes', () => { for (const b of BUILDINGS) { if (b.pair) expect(BUILDING[b.pair]!.pair).toBe(b.id); for (const f of Object.keys(b.mood)) expect(FACTION_IDS).toContain(f); } for (const f of FACTION_IDS) expect(FACTIONS[FACTIONS[f].foe].foe).toBe(f); expect(JSON.stringify([BUILDINGS, ORDERS, FACTIONS])).not.toMatch(/—/); });
  it('gives every street five people with something to say', () => { const s = mayor(); for (const a of s.areas) { const l = residents(s, a.id); expect(new Set(l.map((x) => x.says)).size).toBe(5); expect(residents(s, a.id)).toEqual(l); } });
});
