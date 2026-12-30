import { describe, expect, it } from 'vitest';
import { campaign, days, office, refused } from '../helpers.ts';
import { attempt, electionNight, must, playDays } from '../../src/engine/bot.ts';
import { answer, briefing, inbox, QUESTIONS } from '../../src/engine/briefing.ts';
import { castVotes, counted, projection } from '../../src/engine/election.ts';
import { openings, registered, standing } from '../../src/engine/campaign.ts';
import { estimatedApproval } from '../../src/engine/opinion.ts';
import { reconcile, totalPop } from '../../src/engine/core.ts';
import { strike } from '../../src/engine/storm.ts';
import { checksum } from '../../src/engine/save.ts';
import { beforeVote, partialSlate } from '../../tools/make-demo-saves.ts';
import type { GameState } from '../../src/engine/types.ts';
const clean = (s: GameState) => Object.values(reconcile(s)).every((d) => d === 0);
const toNight = (s: GameState) => { while (!s.night) s = must(s, { type: 'time.advance', days: 30, untilInterrupt: false }); return s; };

describe('determinism', () => {
  it('replays the same seed and commands exactly', () => { expect(checksum(playDays(campaign('same'), 400))).toBe(checksum(playDays(campaign('same'), 400))); expect(checksum(playDays(campaign('same'), 100))).not.toBe(checksum(playDays(campaign('other'), 100))); });
  it('gives the same result one day at a time, in weeks, or in one jump', () => { const go = (n: number) => { let s = office('speed'); for (let d = 0; d < 180; d += n) s = must(s, { type: 'time.advance', days: n, untilInterrupt: false }); return checksum(s); }; expect(go(1)).toBe(go(30)); expect(go(1)).toBe(go(180)); });
  it('is not changed by reading briefings, estimates or projections', () => {
    const a = office('look'); let b = office('look'); for (let i = 0; i < 90; i++) { briefing(b); QUESTIONS.forEach((q) => answer(b, q)); estimatedApproval(b); b = days(b, 1); } expect(checksum(b)).toBe(checksum(days(a, 90)));
    const n = toNight(campaign('look')), before = checksum(n); for (let i = 0; i < 20; i++) projection(n, n.night!); expect(checksum(n)).toBe(before);
  });
  it('does not let a poll change how people vote', () => { let a = campaign('poll'), b = campaign('poll'); b = must(b, { type: 'race.poll', sample: 300 }); a.finance.balances.campaign = b.finance.balances.campaign; expect(castVotes(a, a.race!).map((p) => p.votes)).toEqual(castVotes(b, b.race!).map((p) => p.votes)); });
});
describe('elections', () => {
  it('adds up from precincts to areas to the city, and decides by votes citywide', () => {
    let s = toNight(playDays(campaign('count'), 40)); const n = s.night!, all = counted(n, n.end); for (const p of n.precincts) { expect(Object.values(p.votes).reduce((a, b) => a + b, 0)).toBe(p.ballots); for (const [k, v] of Object.entries(p.advance)) expect(v).toBeLessThanOrEqual(p.votes[k]!); }
    s = electionNight(s); const e = s.elections.at(-1)!; expect(e.totals.reduce((x, t) => x + t.votes, 0)).toBe(e.ballots); expect(all.ballots).toBe(e.ballots); for (const t of e.totals) expect(Object.values(e.byArea).reduce((x, a) => x + a[t.id]!, 0)).toBe(t.votes); expect(e.ballots).toBeLessThanOrEqual(e.registered); expect(e.registered).toBeCloseTo(registered(totalPop(s)), -3); expect(e.winnerIds).toEqual([...e.totals].sort((a, b) => b.votes - a.votes).slice(0, e.kind === 'primary' ? 2 : 1).map((t) => t.id));
  });
  it('does not hand the city to whoever carries more neighborhoods', () => {
    let split = 0; for (let i = 0; i < 40 && !split; i++) { const s = playDays(campaign(`carry${i}`), 200, { run: false }); const e = s.elections.find((x) => x.kind === 'general'); if (!e) continue; const led: Record<string, number> = {}; for (const a of Object.values(e.byArea)) { const w = Object.entries(a).sort((x, y) => y[1] - x[1])[0]![0]; led[w] = (led[w] ?? 0) + 1; } if ((led[e.winnerIds[0]!] ?? 0) <= 4) split++; } expect(split).toBeGreaterThan(0);
  });
  it('breaks an exact tie by lot and records it', () => {
    let s = toNight(campaign('tie')); const n = s.night!, [a, b] = n.candidateIds as [string, string]; for (const p of n.precincts) { const per = Math.floor(p.ballots / n.candidateIds.length); for (const c of n.candidateIds) { p.votes[c] = per; p.advance[c] = 0; } p.ballots = per * n.candidateIds.length; } void a; void b;
    s = electionNight(s); const e = s.elections.at(-1)!; expect(e.recount).toMatch(/lot|tie/i); expect(e.winnerIds.length).toBe(e.kind === 'primary' ? 2 : 1);
  });
  it('gives projections that are right about as often as they claim', () => {
    const bins = { hi: [0, 0], mid: [0, 0] }; for (let i = 0; i < 60; i++) { let s = toNight(playDays(campaign(`cal${i}`), 30)); s = must(s, { type: 'night.advance', minutes: 40 }); const p = projection(s, s.night!), done = electionNight(s).elections.at(-1)!; for (const [id, c] of Object.entries(p.chance)) { const b = c > 0.95 ? bins.hi : c > 0.5 && c < 0.9 ? bins.mid : null; if (b) { b[1]!++; if (done.winnerIds.includes(id)) b[0]!++; } } }
    expect(bins.hi[0]! / bins.hi[1]!).toBeGreaterThan(0.88); if (bins.mid[1]! > 8) { expect(bins.mid[0]! / bins.mid[1]!).toBeGreaterThan(0.35); expect(bins.mid[0]! / bins.mid[1]!).toBeLessThan(0.98); }
  });
  it('can be won and lost, and both lead somewhere', () => {
    let won: GameState | null = null, lost: GameState | null = null; for (let i = 0; i < 40 && !(won && lost); i++) { const s = playDays(campaign(`wl${i}`), 250, { run: false }); if (s.office.id === 'mayor') won ??= s; else lost ??= s; } expect(won).toBeTruthy(); expect(lost).toBeTruthy(); expect(won!.office.until).toBeGreaterThan(won!.day); expect(won!.promises.length).toBeGreaterThan(0); expect(won!.race).toBeNull();
    let l = must(lost!, { type: 'career.pursue', pursuit: 'nonprofit' }); const cash = l.finance.balances.personal; l = days(l, 60); expect(l.finance.balances.personal).toBeGreaterThan(cash); const again = playDays(l, 365 * 4 + 60); expect(again.elections.filter((e) => e.playerRan).length).toBeGreaterThan(lost!.elections.filter((e) => e.playerRan).length);
  });
  it('lets a mayor move to the statehouse and hands the city to a successor', () => {
    let done = false; for (let i = 0; i < 16 && !done; i++) { const s = playDays(office(`house${i}`, { profession: 'business', difficulty: 'civic' }), 365 * 3 + 60, { office: 'kansas-house', projects: false }); if (s.office.id !== 'kansas-house') continue; done = true; expect(s.mayorName).not.toBe(s.player.name); expect(refused(s, { type: 'project.open', terms: { template: 'mixed-use', site: 'downtown', scope: 400, cityShare: 0.2, financing: 'tif', community: 0.1 } })).toBe('unauthorized'); expect(Object.values(s.proposals).filter((p) => p.kind === 'appointment' && ['pending', 'scheduled'].includes(p.status))).toEqual([]); } expect(done).toBe(true);
  });
  it('makes support measurable without revealing it as certain', () => { const s = campaign('poll'); const t = must(s, { type: 'race.poll', sample: 900 }), p = t.race!.polls.at(-1)!, real = standing(t, t.race!); expect(p.margin).toBeGreaterThan(0.02); for (const id of Object.keys(p.shares)) expect(Math.abs(p.shares[id]! - real[id]!)).toBeLessThan(p.margin * 3); });
});
describe('storms and money', () => {
  it('does less damage when the city prepared', () => { let ready = 0, thin = 0; for (let i = 0; i < 30; i++) { const a = office(`st${i}`), b = office(`st${i}`); a.readiness = 85; b.readiness = 15; a.areas.forEach((x) => { x.stormwater = 85; }); b.areas.forEach((x) => { x.stormwater = 25; }); ready += strike(a).damage; thin += strike(b).damage; } expect(ready).toBeLessThan(thin * 0.8); });
  it('repairs faster with approved money', () => { const go = (yes: boolean) => { let s = office('fix'); strike(s); const p = inbox(s).find((x) => x.kind === 'emergency')!; if (yes) { s.council.forEach((m) => { m.relationship = 1; }); s = must(s, { type: 'proposal.approve', id: p.id, rev: p.rev }); } s = days(s, 45); return s.storms[0]!.areas.reduce((n, a) => n + a.repaired, 0); }; expect(go(true)).toBeGreaterThan(go(false)); });
  it('keeps every account equal to its ledger over a full term with projects, storms and budgets', () => { const s = playDays(office('books'), 365 * 3, { check: (x) => { if (!clean(x)) throw new Error(`Ledger is off on ${x.day}`); } }); expect(s.finance.years.length).toBeGreaterThanOrEqual(2); expect(s.finance.budget.fy).toBeGreaterThan(2028); expect(Object.values(s.finance.balances).every(Number.isSafeInteger)).toBe(true); });
  it('files a budget each July and adopts only what was approved', () => { let s = days(office('bud'), 175); const p = inbox(s).find((x) => x.kind === 'budget')!; expect(p).toBeTruthy(); const fy = s.finance.budget.fy, t = days(s, 200); expect(t.proposals[p.id]!.executionKey).toBeNull(); expect(t.proposals[p.id]!.status).toBe('expired'); expect(t.finance.budget.fy === fy || t.finance.adopted === null).toBe(true); });
  it('keeps area populations whole and shares normal', () => { const s = playDays(office('pop'), 700); for (const a of s.areas) { expect(Number.isInteger(a.pop)).toBe(true); expect(a.pop).toBeGreaterThan(0); expect(Object.values(a.cohorts).reduce((x, y) => x + y, 0)).toBeCloseTo(1, 6); } });
});
describe('demonstration saves', () => {
  it('lets the vote go either way depending on what you do', () => {
    const s = beforeVote(), p = Object.values(s.proposals).find((x) => x.kind === 'project')!; expect(p.status).toBe('external'); const end = (x: GameState) => days(x, 2).proposals[p.id]!.external!.vote!; expect(end(s).passed).toBe(false); let t = s; for (const m of s.council) t = attempt(t, { type: 'council.meet', memberId: m.id, proposalId: p.id, approach: 'persuade' }); expect(end(t).yes).toBeGreaterThan(end(s).yes);
  });
  it('has a partly approved slate that seats only the approved people', () => { const s = partialSlate(), st = Object.values(s.proposals).map((p) => p.status); expect(new Set(st)).toEqual(new Set(['scheduled', 'rejected', 'pending'])); const t = days(s, 14); expect(Object.values(t.seats).filter((x) => x.personId).map((x) => x.roleId).sort()).toEqual(['budget-adviser', 'chief-of-staff']); });
});
describe('rejecting nonsense', () => {
  it('refuses malformed values', () => { const s = campaign(); for (const c of [{ type: 'time.advance', days: 0, untilInterrupt: false }, { type: 'time.advance', days: 1.5, untilInterrupt: false }, { type: 'time.advance', days: NaN, untilInterrupt: false }, { type: 'race.ads', areaId: 'all', weekly: -5 }, { type: 'race.ads', areaId: 'nowhere', weekly: 5 }, { type: 'race.poll', sample: 1e9 }, { type: 'race.plan', plan: Array(9).fill({ type: 'rest' }) }, { type: 'race.plan', plan: [{ type: 'doors', areaId: 'nowhere' }] }, { type: 'race.file', office: 'mayor' }, { type: 'nonsense' }] as never[]) expect(refused(s, c), JSON.stringify(c)).not.toBe('accepted'); });
  it('offers only real openings', () => { const o = openings(office()); expect(o.length).toBeGreaterThan(0); for (const x of o) expect(x.general).toBeGreaterThan(x.files); });
});
