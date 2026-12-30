import { describe, expect, it } from 'vitest';
import { approve, campaign, days, hires, office, refused } from '../helpers.ts';
import { town } from '../town.ts';
import { must } from '../../src/engine/bot.ts';
import { assistAll, FUNDING, startingFunds } from '../../src/engine/assist.ts';
import { inbox } from '../../src/engine/briefing.ts';
import { reconcile } from '../../src/engine/core.ts';
import { checksum, fromText, toFile } from '../../src/engine/save.ts';
import { decidedForYou, today } from '../../src/engine/today.ts';
import { createCareer, restartOptions } from '../../src/engine/world.ts';
import { strike } from '../../src/engine/storm.ts';
import type { Funding, GameState } from '../../src/engine/types.ts';
const on = assistAll(true), off = assistAll(false);
describe('help the player asked for', () => {
  it('runs a campaign but never signs anything for the player', () => {
    const s = days(campaign('help', { assist: on, funding: 'backed' }), 60); expect(s.race!.plan.length).toBeGreaterThan(0); expect(s.race!.polls.length).toBeGreaterThan(1); expect(s.race!.debates[0]!.done).toBe(true); expect(s.race!.adSpend.weekly).toBeGreaterThan(0);
    expect(hires(s)).toEqual([]); expect(s.audit.filter((a) => a.action === 'approved' || a.action === 'executed')).toEqual([]);
  });
  it('leaves every big city decision waiting for a year in office', () => {
    const s = days(office('help-office', { assist: on }), 365); expect(hires(s)).toEqual([]); expect(s.projects).toEqual({});
    for (const p of Object.values(s.proposals)) if (p.kind !== 'routine') expect(p.approval, p.title).toBeNull();
    expect(Object.values(s.proposals).filter((p) => p.approval)).toEqual([]); // No adviser is hired, so staff may not spend either.
  });
  it('lets staff spend only inside the limits, and stops when it is switched off', () => {
    let s = days(office('help-spend', { assist: on }), 8); for (const p of inbox(s).filter((x) => x.kind === 'appointment')) if (refused(s, { type: 'proposal.approve', id: p.id, rev: p.rev }) === 'accepted') s = approve(s, p); s = days(s, 200);
    const done = Object.values(s.proposals).filter((p) => p.approval?.actor.startsWith('staff:')); expect(done.length).toBeGreaterThan(0); for (const p of done) { expect(p.kind).toBe('routine'); expect(p.oneTime).toBeLessThanOrEqual(15_000); }
    s = must(s, { type: 'assist.set', assist: { ...on, spending: false } }); expect(s.policies.some((p) => p.mode === 'delegate')).toBe(false); const n = s.audit.filter((a) => a.action === 'approved' && a.actor.startsWith('staff:')).length; expect(days(s, 90).audit.filter((a) => a.action === 'approved' && a.actor.startsWith('staff:'))).toHaveLength(n);
  });
  it('does not put a new name forward after a refusal', () => {
    let s = days(office('help-no', { assist: on }), 1); const p = inbox(s).find((x) => x.payload.kind === 'appointment' && x.payload.roleId === 'chief-of-staff')!; s = must(s, { type: 'proposal.reject', id: p.id }); s = days(s, 40);
    expect(inbox(s).some((x) => x.payload.kind === 'appointment' && x.payload.roleId === 'chief-of-staff')).toBe(false);
  });
  it('starts the storm plan but leaves repair money to the player', () => {
    let s = office('help-storm', { assist: on }); strike(s); s = days(s, 1); expect([...s.storms[0]!.actions].sort()).toEqual(['declare', 'mutual-aid', 'public-briefing', 'shelters']); const p = Object.values(s.proposals).find((x) => x.kind === 'emergency')!; expect(p.status).toBe('pending'); expect(s.storms[0]!.funded).toBe(0);
  });
  it('steps aside when the player takes over a task', () => {
    let s = campaign('help-mine', { assist: on }); s = must(s, { type: 'race.plan', plan: [{ type: 'rest' }] }); expect(s.assist.week).toBe(false); expect(days(s, 14).race!.plan).toEqual([{ type: 'rest' }]); s = must(s, { type: 'race.ads', areaId: 'all', weekly: 100 }); expect(s.assist.ads).toBe(false); expect(days(s, 14).race!.adSpend.weekly).toBe(100);
    s = must(office('help-limits', { assist: on }), { type: 'delegation.set', category: 'grants', mode: 'personal', perItem: 0, per90Days: 0, maxRisk: 0, days: 5 }); expect(days(s, 30).policies.find((p) => p.category === 'grants')!.mode).toBe('personal');
  });
  it('replays the same way in days or in one jump, with a clean ledger', () => {
    const a = campaign('help-same', { assist: on }), jump = (s: GameState, n: number) => must(s, { type: 'time.advance', days: n, untilInterrupt: false }); expect(checksum(jump(a, 60))).toBe(checksum(days(a, 60))); expect(Object.values(reconcile(days(a, 60))).every((d) => d === 0)).toBe(true);
  });
  it('refuses incomplete settings and staff who try to change them', () => { const s = campaign(); expect(refused(s, { type: 'assist.set', assist: { week: true } as never })).toBe('invalid'); expect(refused(s, { type: 'assist.set', assist: on }, 'system')).toBe('unauthorized'); });
});
const big = { ...on, answer: true, hire: true, budget: true, repairs: true };
const settled = (s: GameState) => decidedForYou(s);
describe('standing approval for real decisions', () => {
  it('is never part of a preset', () => { for (const k of ['answer', 'hire', 'budget', 'repairs'] as const) expect(assistAll(true)[k]).toBe(false); });
  it('runs a year of city business with a full record and a clean ledger', () => {
    const s = days(office('auto-year', { assist: big }), 365), done = settled(s), kinds = new Set(done.map((p) => p.kind)); expect(kinds).toContain('appointment'); expect(kinds).toContain('decision'); expect(kinds).toContain('budget'); expect(s.projects).toEqual({});
    for (const p of done.filter((x) => x.approval!.actor === 'standing')) { expect(p.approval!.day - p.created).toBeGreaterThanOrEqual(p.kind === 'emergency' ? 1 : 3); expect(s.audit.some((a) => a.proposalId === p.id && a.action === 'approved' && a.actor === 'standing')).toBe(true); }
    expect(hires(s).length).toBeGreaterThan(3); expect(Object.values(reconcile(s)).every((d) => d === 0)).toBe(true);
  });
  it('keeps to one kind of decision when only that one is on', () => { const s = days(office('auto-one', { assist: { ...on, hire: true } }), 300); expect(settled(s).filter((p) => p.approval!.actor === 'standing').every((p) => p.kind === 'appointment')).toBe(true); expect(hires(s).length).toBeGreaterThan(0); });
  it('leaves alone what the player reserved, set aside or changed', () => {
    let s = days(office('auto-mine', { assist: { ...on, hiring: true } }), 1); const [a, b] = inbox(s).filter((p) => p.kind === 'appointment'); s = must(s, { type: 'proposal.tag', id: a!.id }); s = must(s, { type: 'proposal.defer', id: b!.id, days: 20 }); s = must(s, { type: 'assist.set', assist: big }); s = days(s, 10); expect(s.proposals[a!.id]!.approval).toBeNull(); expect(s.proposals[b!.id]!.approval).toBeNull(); expect(settled(s).length).toBeGreaterThan(0);
  });
  it('stops an approved item that has not happened yet when it is switched off', () => {
    let s = days(office('auto-stop', { assist: big }), 3); const p = settled(s).find((x) => x.kind === 'appointment' && x.status === 'scheduled')!; expect(p).toBeTruthy(); s = must(s, { type: 'assist.set', assist: off }); s = days(s, 14); expect(s.proposals[p.id]!.executionKey).toBeNull(); expect(hires(s)).toEqual([]);
  });
  it('sends repair money to the council, which still votes', () => { let s = office('auto-storm', { assist: big }); strike(s); s = days(s, 3); const p = Object.values(s.proposals).find((x) => x.kind === 'emergency')!; expect(p.approval!.actor).toBe('standing'); expect(p.external).toBeTruthy(); });
  it('cannot be claimed by staff', () => { const s = days(office('auto-staff', { assist: big }), 1), p = inbox(s)[0]!; expect(refused(s, { type: 'proposal.approve', id: p.id, rev: p.rev }, 'system')).toBe('unauthorized'); expect(refused(s, { type: 'proposal.approve', id: p.id, rev: p.rev }, 'standing' as never)).toBe('unauthorized'); });
  it('tells the player only when they want to know', () => { const s = days(office('auto-tell', { assist: big }), 5); expect(s.interrupts.some((i) => i.level === 'auto')).toBe(true); const q = days(must(office('auto-tell', { assist: big }), { type: 'alerts.set', alerts: { ...s.alerts, auto: false } }), 5); expect(q.interrupts.some((i) => i.level === 'auto')).toBe(false); expect(settled(q).length).toBeGreaterThan(0); expect(today(q).every((x) => x.auto === null)).toBe(true); });
});
describe('decisions for today', () => {
  it('lists what needs the player, links each one, and changes nothing', () => {
    const c = campaign('today'), before = checksum(c); expect(today(c)[0]).toMatchObject({ id: 'week', link: 'race' }); expect(checksum(c)).toBe(before);
    let s = office('today-office'); strike(s); s = must(s, { type: 'staff.autofill' }); const l = today(s); expect(l[0]!.link).toMatch(/^storm:/); expect(l.some((x) => x.id === 'hires')).toBe(true); expect(l.some((x) => x.link.startsWith('proposal:'))).toBe(true); expect([...l].sort((a, b) => b.score - a.score).map((x) => x.id)).toEqual(l.map((x) => x.id));
  });
  it('is quiet when help has it covered', () => expect(today(campaign('today', { assist: on })).some((x) => x.id === 'week')).toBe(false));
});
describe('restart', () => {
  it('goes back to the same first day', () => { for (const make of [() => campaign('again', { funding: 'backed', assist: on, place: town('Marfa', 'TX') }), () => office('again')]) { const s = make(); expect(checksum(createCareer(restartOptions(days(s, 50))))).toBe(checksum(s)); } });
});
describe('starting money', () => {
  it('matches what the start screen shows, in any size of town', () => {
    for (const place of [null, town('Marfa', 'TX')]) { let last = 0; for (const funding of Object.keys(FUNDING) as Funding[]) { const s = campaign('money', { funding, place }), n = startingFunds({ place }, funding, s.player.profession); expect(s.finance.balances.campaign).toBe(n); expect(n).toBeGreaterThan(last); last = n; } }
  });
  it('refuses an unknown level', () => { expect(() => campaign('x', { funding: 'millions' as never })).toThrow(); });
});
it('opens a version 3 save with all help off and rejects damaged settings', () => {
  const pack = (f: (st: Record<string, unknown>) => void) => { const o = JSON.parse(JSON.stringify(toFile(office('old')))); f(o.state); o.schema = o.state.schema; o.checksum = checksum(o.state); return JSON.stringify(o); };
  const r = fromText(pack((st) => { st.schema = 3; delete st.assist; delete st.funding; delete (st.alerts as Record<string, unknown>).auto; })); expect(r.migratedFrom).toBe(3); expect(r.state.assist).toEqual(off); expect(r.state.funding).toBe('standard'); expect(r.state.alerts.auto).toBe(true); days(r.state, 10);
  expect(() => fromText(pack((st) => { st.assist = { week: 'yes' }; }))).toThrow(); expect(() => fromText(pack((st) => { st.funding = '__x'; }))).toThrow();
});
