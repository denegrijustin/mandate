import { describe, expect, it } from 'vitest';
import { approve, campaign, days, hires, office, refused, seat } from '../helpers.ts';
import { attempt, must, playDays, pushProject } from '../../src/engine/bot.ts';
import { inbox } from '../../src/engine/briefing.ts';
import { fromText, toFile } from '../../src/engine/save.ts';
import { execute, submit } from '../../src/engine/proposals.ts';
import { rolesFor } from '../../src/engine/content/roles.ts';
import { PAYROLL_CAP, payroll } from '../../src/engine/staffing.ts';
import { strike } from '../../src/engine/storm.ts';
import type { GameState, Payload } from '../../src/engine/types.ts';
const reload = (s: GameState) => fromText(JSON.stringify(toFile(s))).state;
const fill = (s: GameState) => must(s, { type: 'staff.autofill' });
const routine = (s: GameState, amount: number, vendor = 'Mill Creek Print', risk = 5, extra: object = {}) => { const pay: Payload = { kind: 'routine', category: 'events', vendor, amount, risk, areaId: null, pledgeTo: null, ...extra }; return submit(s, { title: `Mailer ${amount}`, summary: '', ownerId: 'staff', payload: pay, oneTime: amount, source: 'Mayor’s Office budget' }); };
const withComms = () => { let s = fill(office('deleg')); s = approve(s, seat(s, 'communications')); s = days(s, 14); expect(hires(s)).toEqual(['communications']); s.proposals = {}; return s; };
const policy = (s: GameState, o = {}) => must(s, { type: 'delegation.set', category: 'events', mode: 'delegate', perItem: 10_000, per90Days: 20_000, maxRisk: 30, days: 90, ...o });

describe('hiring', () => {
  it('autofill proposes someone for every role and hires nobody, through 60 days and reloads', () => {
    let s = fill(office()); expect(inbox(s)).toHaveLength(rolesFor('mayor', false).length); s = reload(s);
    for (let w = 0; w < 9; w++) { s = reload(days(s, 7)); expect(hires(s)).toEqual([]); s = attempt(s, { type: 'staff.autofill' }); }
    expect(s.finance.ledger.some((l) => /salar|payroll/i.test(l.label))).toBe(false);
  });
  it('approves some, rejects one, leaves one pending, survives a reload, and seats only the approved', () => {
    let s = fill(office()); s = approve(s, seat(s, 'chief-of-staff')); s = approve(s, seat(s, 'budget-adviser'));
    const no = seat(s, 'planning-adviser'), wait = seat(s, 'communications'); s = must(s, { type: 'proposal.reject', id: no.id }); s = reload(s); expect(hires(s)).toEqual([]);
    s = days(s, 14); expect(hires(s)).toEqual(['budget-adviser', 'chief-of-staff']); expect(s.proposals[wait.id]!.status).toBe('pending'); expect(s.proposals[no.id]!.status).toBe('rejected');
    s = days(s, 10); expect(hires(s)).toEqual(['budget-adviser', 'chief-of-staff']); expect(inbox(s).some((p) => p.payload.kind === 'appointment' && p.payload.roleId === 'planning-adviser')).toBe(false);
  });
  it('does not bring a rejected person back or swap in someone else', () => {
    let s = fill(office()); const p = seat(s, 'budget-adviser'), who = p.payload.kind === 'appointment' ? p.payload.personId : ''; s = must(s, { type: 'proposal.reject', id: p.id });
    expect(refused(s, { type: 'staff.select', roleId: 'budget-adviser', personId: who })).toBe('unavailable'); s = days(s, 20); expect(s.seats['budget-adviser']!.personId).toBeNull(); expect(seat(s, 'budget-adviser')).toBeUndefined();
  });
  it('expires, defers and returns without ever approving', () => {
    let s = fill(office()); const a = seat(s, 'chief-of-staff'), b = seat(s, 'budget-adviser'), c = seat(s, 'communications');
    s = must(s, { type: 'proposal.defer', id: a.id, days: 14 }); s = must(s, { type: 'proposal.return', id: b.id }); s = days(s, 70);
    expect(hires(s)).toEqual([]); for (const p of [a, b, c]) { expect(s.proposals[p.id]!.status).toBe('expired'); expect(s.proposals[p.id]!.approval).toBeNull(); } expect(refused(s, { type: 'proposal.approve', id: c.id, rev: c.rev })).toBe('stale');
  });
  it('voids an approval when the salary changes, and a stale screen cannot approve', () => {
    let s = fill(office()); const p = seat(s, 'chief-of-staff'), pay = p.payload as Extract<Payload, { kind: 'appointment' }>;
    s = must(s, { type: 'proposal.modify', id: p.id, payload: { ...pay, salary: pay.salary + 5000 } }); expect(refused(s, { type: 'proposal.approve', id: p.id, rev: p.rev })).toBe('stale'); s = approve(s, s.proposals[p.id]!); s = days(s, 14); expect(s.seats['chief-of-staff']!.salary).toBe(pay.salary + 5000);
  });
  it('handles a low offer by refusal or withdrawal and never by a hire', () => {
    let left = 0; for (let i = 0; i < 12; i++) { let s = fill(office(`low${i}`)); const p = seat(s, 'chief-of-staff'), pay = p.payload as Extract<Payload, { kind: 'appointment' }>; s = attempt(s, { type: 'proposal.modify', id: p.id, payload: { ...pay, salary: 20_000 } }); const q = s.proposals[p.id]!; if (q.status === 'withdrawn') left++; expect(q.approval).toBeNull(); s = days(s, 14); expect(hires(s)).toEqual([]); } expect(left).toBeGreaterThan(0);
  });
  it('stops an approved hire who became unavailable, with no replacement and no pay', () => {
    let s = fill(office()); s = approve(s, seat(s, 'chief-of-staff')); const p = Object.values(s.proposals).find((x) => x.status === 'scheduled')!; s.people[(p.payload as { personId: string }).personId]!.status = 'elsewhere'; s = days(s, 14); expect(s.proposals[p.id]!.status).toBe('blocked'); expect(hires(s)).toEqual([]);
  });
  it('sends council roles to a vote, and a failed vote seats nobody', () => {
    let yes = 0, no = 0; for (let i = 0; i < 25; i++) { let s = fill(office(`conf${i}`)); s.council.forEach((m, k) => { if (i % 2 && k < 5) m.relationship = -1; }); const p = seat(s, 'internal-auditor') ?? inbox(s).find((x) => /auditor/i.test(x.title))!; s = approve(s, p); expect(s.proposals[p.id]!.status).toBe('external'); s = days(s, 45); const q = s.proposals[p.id]!, filled = hires(s).length === 1; expect(filled).toBe(q.external!.vote!.passed); if (filled) yes++; else no++; } expect(yes).toBeGreaterThan(0); expect(no).toBeGreaterThan(0);
  });
  it('refuses city manager and independent roles', () => {
    const s = fill(office()), someone = Object.keys(s.people)[0]!; for (const r of ['police-chief', 'fire-chief', 'finance-director', 'nonsense', '__proto__']) expect(refused(s, { type: 'staff.select', roleId: r, personId: someone })).not.toBe('accepted'); expect(refused(s, { type: 'staff.dismiss', roleId: 'police-chief' })).toBe('unauthorized');
  });
  it('holds approved salaries against the payroll limit', () => {
    let s = office('cap'); s = fill(s); for (const p of inbox(s)) { const pay = p.payload; if (pay.kind !== 'appointment') continue; s = attempt(s, { type: 'proposal.modify', id: p.id, payload: { ...pay, salary: 250_000 } }); s = attempt(s, { type: 'proposal.approve', id: p.id, rev: s.proposals[p.id]!.rev }); } s = days(s, 21); expect(payroll(s, 'mayor')).toBeLessThanOrEqual(PAYROLL_CAP); expect(hires(s).length).toBeGreaterThan(0);
  });
  it('needs a race to hire campaign staff and an office to hire a mayor’s team', () => { const s = fill(campaign()); expect(inbox(s).every((p) => rolesFor('resident', true).some((r) => p.payload.kind === 'appointment' && r.id === p.payload.roleId))).toBe(true); expect(refused(s, { type: 'staff.select', roleId: 'chief-of-staff', personId: 'x' })).toBe('unauthorized'); });
});
describe('batch approval', () => {
  const pick = (s: GameState, roles: string[]) => roles.map((r) => seat(s, r)), args = (ps: ReturnType<typeof pick>) => ({ items: ps.map((p) => ({ id: p.id, rev: p.rev })), expectedAnnual: ps.reduce((n, p) => n + p.annual, 0), expectedOneTime: ps.reduce((n, p) => n + p.oneTime, 0), confirm: true });
  it('approves the chosen items only', () => { let s = fill(office()); const two = pick(s, ['chief-of-staff', 'communications']), left = inbox(s).length - 2; s = must(s, { type: 'batch.approve', ...args(two) }); expect(inbox(s)).toHaveLength(left); s = days(s, 14); expect(hires(s)).toEqual(['chief-of-staff', 'communications']); });
  it('needs confirmation, the right totals, fresh revisions and unique items', () => {
    const s = fill(office()), a = args(pick(s, ['chief-of-staff', 'communications'])); expect(refused(s, { type: 'batch.approve', ...a, confirm: false })).toBe('invalid'); expect(refused(s, { type: 'batch.approve', ...a, expectedAnnual: 1 })).toBe('stale'); expect(refused(s, { type: 'batch.approve', ...a, items: [...a.items, a.items[0]!] })).toBe('invalid');
    const pay = seat(s, 'communications').payload as Extract<Payload, { kind: 'appointment' }>, t = must(s, { type: 'proposal.modify', id: a.items[1]!.id, payload: { ...pay, salary: pay.salary + 1000 } }); expect(refused(t, { type: 'batch.approve', ...a })).toBe('stale'); expect(Object.values(t.proposals).every((p) => !p.approval)).toBe(true);
  });
  it('keeps sensitive items out', () => { const s = fill(office()), p = inbox(s).find((x) => /auditor/i.test(x.title))!; expect(refused(s, { type: 'batch.approve', ...args([p]) })).toBe('unauthorized'); });
});
describe('authority', () => {
  it('refuses every command from staff or the system', () => {
    let s = fill(office()); const p = seat(s, 'chief-of-staff'); for (const actor of ['system', 'staff:x', 'staff:player', '' as 'system', 'Player' as 'system'] as const) { expect(refused(s, { type: 'proposal.approve', id: p.id, rev: p.rev }, actor)).toBe('unauthorized'); expect(refused(s, { type: 'batch.approve', items: [{ id: p.id, rev: 1 }], expectedAnnual: p.annual, expectedOneTime: 0, confirm: true }, actor)).toBe('unauthorized'); expect(refused(s, { type: 'delegation.set', category: 'events', mode: 'delegate', perItem: 1, per90Days: 1, maxRisk: 1, days: 1 }, actor)).toBe('unauthorized'); }
  });
  it('blocks a proposal whose terms were altered after approval', () => {
    let s = fill(office()); s = approve(s, seat(s, 'chief-of-staff')); const p = Object.values(s.proposals).find((x) => x.status === 'scheduled')!; (p.payload as { salary: number }).salary = 399_000; p.annual = 399_000; s = days(s, 14); expect(s.proposals[p.id]!.status).toBe('blocked'); expect(hires(s)).toEqual([]);
  });
  it('blocks a request forced to scheduled with no approval, and never executes twice', () => {
    let s = fill(office()); const p = seat(s, 'chief-of-staff'); p.status = 'scheduled'; p.startDay = s.day; s = days(s, 2); expect(s.proposals[p.id]!.status).toBe('blocked');
    let t = fill(office()); t = approve(t, seat(t, 'chief-of-staff')); t = days(t, 14); const done = Object.values(t.proposals).find((x) => x.executionKey)!; expect(() => execute(t, done)).toThrow(/already/); expect(refused(t, { type: 'proposal.approve', id: done.id, rev: done.rev })).toBe('stale');
  });
  it('does not let someone out of office use the mayor’s powers', () => { const s = campaign(); expect(refused(s, { type: 'project.open', terms: { template: 'mixed-use', site: 'downtown', scope: 400, cityShare: 0.2, financing: 'tif', community: 0.1 } })).toBe('unauthorized'); expect(refused(s, { type: 'delegation.set', category: 'events', mode: 'delegate', perItem: 1, per90Days: 1, maxRisk: 1, days: 1 })).toBe('unauthorized'); });
  it('leaves the original state untouched when a command fails', () => { const s = fill(office()), before = JSON.stringify(s); refused(s, { type: 'proposal.approve', id: 'nope', rev: 1 }); refused(s, { type: 'proposal.approve', id: 'constructor', rev: 1 }); expect(JSON.stringify(s)).toBe(before); });
  it('charges nothing for an emergency request nobody approves', () => {
    const s0 = office('storm'); strike(s0); const p = inbox(s0).find((x) => x.kind === 'emergency')!; expect(p.urgent).toBe(true); const s = days(s0, 40); expect(s.proposals[p.id]!.status).toBe('expired'); expect(s.storms[0]!.funded).toBe(0); expect(s.proposals[p.id]!.executionKey).toBeNull();
    let t = office('storm'); strike(t); t = approve(t, inbox(t).find((x) => x.kind === 'emergency')!); expect(t.storms[0]!.funded).toBe(0); t = days(t, 5); const q = t.proposals[p.id]!; expect(t.storms[0]!.funded > 0).toBe(q.external!.vote!.passed);
  });
});
describe('delegation', () => {
  it('is off by default', () => { let s = withComms(); routine(s, 4000); s = days(s, 5); expect(Object.values(s.proposals)[0]!.approval).toBeNull(); });
  it('executes inside the limits and records who used which authority', () => { let s = policy(withComms()); const p = routine(s, 4000), cash = s.finance.balances.office; s = days(s, 3); const q = s.proposals[p.id]!; expect(q.approval!.actor).toMatch(/^staff:/); expect(q.status).toBe('completed'); expect(cash - s.finance.balances.office).toBeGreaterThanOrEqual(4000); expect(s.audit.some((a) => a.proposalId === p.id && a.action === 'executed')).toBe(true); });
  it('stops contract splitting, big items, risk, pledges, recurring costs and reserved items', () => {
    const base = policy(withComms()), tryIt = (f: (s: GameState) => void) => { let s = structuredClone(base); f(s); s = days(s, 4); return Object.values(s.proposals).filter((p) => p.kind === 'routine' && p.approval).length; };
    expect(tryIt((s) => { for (let i = 0; i < 5; i++) routine(s, 4000); })).toBeLessThanOrEqual(5);
    let s = structuredClone(base); for (let i = 0; i < 5; i++) routine(s, 4000); s = days(s, 6); const paid = Object.values(s.proposals).filter((p) => p.executionKey).reduce((n, p) => n + p.oneTime, 0); expect(paid).toBeLessThanOrEqual(10_000);
    expect(tryIt((x) => routine(x, 10_001))).toBe(0); expect(tryIt((x) => routine(x, 500, 'V', 31))).toBe(0); expect(tryIt((x) => routine(x, 500, 'V', 1, { pledgeTo: 'm' }))).toBe(0); expect(tryIt((x) => { routine(x, 500).annual = 100; })).toBe(0); expect(tryIt((x) => { routine(x, 500).tagged = true; })).toBe(0);
    let m = structuredClone(base); for (let i = 0; i < 6; i++) routine(m, 6000, `Vendor ${i}`); m = days(m, 6); expect(Object.values(m.proposals).filter((p) => p.executionKey).reduce((n, p) => n + p.oneTime, 0)).toBeLessThanOrEqual(20_000);
  });
  it('ends when revoked, when it expires, or when the staff member leaves, even for scheduled items', () => {
    let s = policy(withComms()); const p = routine(s, 3000); s = days(s, 1); expect(s.proposals[p.id]!.status).toBe('scheduled'); s = must(s, { type: 'delegation.set', category: 'events', mode: 'recommend', perItem: 0, per90Days: 0, maxRisk: 0, days: 1 }); s = days(s, 3); expect(s.proposals[p.id]!.executionKey).toBeNull(); expect(s.proposals[p.id]!.status).toBe('pending');
    let t = policy(withComms(), { days: 1 }); t = days(t, 3); const q = routine(t, 3000); t = days(t, 3); expect(t.proposals[q.id]!.approval).toBeNull();
    let u = policy(withComms()); u = must(u, { type: 'staff.dismiss', roleId: 'communications' }); const r = routine(u, 3000); u = days(u, 3); expect(u.proposals[r.id]!.approval).toBeNull();
  });
  it('cannot cover hiring, budgets, projects or emergencies', () => { const s = office(); for (const c of ['appointment', 'budget', 'project', 'emergency', 'decision']) expect(refused(s, { type: 'delegation.set', category: c as 'events', mode: 'delegate', perItem: 1, per90Days: 1, maxRisk: 1, days: 1 })).toBe('unauthorized'); expect(refused(s, { type: 'delegation.set', category: 'events', mode: 'delegate', perItem: 1e9, per90Days: 1, maxRisk: 1, days: 1 })).toBe('invalid'); });
});
describe('projects and votes', () => {
  it('spends nothing before both your approval and four council votes', () => {
    let s = pushProject(office('proj'), 'stormworks', 'mill-creek'); const p = inbox(s).find((x) => x.kind === 'project')!; expect(p).toBeTruthy(); const pr = Object.values(s.projects)[0]!; s = days(s, 10); expect(s.projects[pr.id]!.citySpent).toBe(0); s = approve(s, s.proposals[p.id]!); expect(s.projects[pr.id]!.citySpent).toBe(0); s = playDays(s, 60, { projects: false, run: false }); const q = s.proposals[p.id]!; if (q.external!.vote!.passed) expect(['design', 'construction']).toContain(s.projects[pr.id]!.stage); else expect(s.projects[pr.id]!.citySpent).toBe(0); expect(q.external!.vote!.yes + q.external!.vote!.no).toBe(7); expect(q.external!.vote!.passed).toBe(q.external!.vote!.yes >= 4);
  });
  it('sends changed terms back for a new approval while the council waits', () => {
    let s = pushProject(office('proj'), 'stormworks', 'mill-creek'); const p = inbox(s).find((x) => x.kind === 'project')!, id = Object.keys(s.projects)[0]!; s = approve(s, p); const t = s.projects[id]!.terms; s = attempt(s, { type: 'project.offer', projectId: id, terms: { ...t, community: t.community + 0.04 } }); const q = s.proposals[p.id]!; expect(q.approval === null || ['withdrawn', 'pending'].includes(q.status)).toBe(true); s = days(s, 30); expect(s.projects[id]!.citySpent).toBe(0);
  });
});
