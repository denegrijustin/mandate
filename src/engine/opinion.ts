import type { AreaState, CohortId, GameState, IssueId, PromiseRecord } from './types.ts';
import { COHORTS, DEPTS, ISSUES, MILL_2026 } from './content/scenario.ts';
import { clamp, normal, peekNormal } from './rng.ts';
import { area, DIFF, record, shiftOpinion, skill, staffEffect, totalPop, turf } from './core.ts';
import { desk, livedState } from './governor.ts';
import { livedUs, usDesk } from './congress.ts';
import { livedPres, pres } from './president.ts';

const erf = (x: number) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
export const cdf = (x: number) => (1 + erf(x / Math.SQRT2)) / 2;
/** Splits average feeling into five groups that always add to 100%. */
export function groups(mean: number) {
  const sd = 0.52, at = (x: number) => cdf((x - mean) / sd);
  return { strongDis: at(-0.5), weakDis: at(-0.07) - at(-0.5), undecided: at(0.07) - at(-0.07), weakApp: at(0.5) - at(0.07), strongApp: 1 - at(0.5) };
}
export const areaApproval = (a: AreaState) => (Object.keys(a.approval) as CohortId[]).reduce((n, k) => n + a.approval[k] * a.cohorts[k], 0);
export const overallApproval = (s: GameState) => { const l = turf(s); return l.reduce((n, a) => n + areaApproval(a) * a.pop, 0) / l.reduce((n, a) => n + a.pop, 0); };
/** Share who approve, as the office would estimate it this week. Looking never changes anything. */
export function estimatedApproval(s: GameState, areaId?: string) {
  const week = Math.floor(s.day / 7), err = 0.035 * DIFF[s.difficulty].error * (areaId ? 1.7 : 1), a = areaId ? area(s, areaId) : null;
  const mean = a ? areaApproval(a) : overallApproval(s), g = groups(clamp(mean + peekNormal(s.seed, `ap/${week}/${areaId ?? 'all'}`) * err, -1, 1));
  return { ...g, approve: g.strongApp + g.weakApp, disapprove: g.strongDis + g.weakDis, margin: err * 1.5 };
}
/** What residents would think from daily life alone, before any news about you. */
function lived(s: GameState, a: AreaState, k: CohortId): number {
  if (pres(s)) return livedPres(s, a, k); if (desk(s)) return livedState(s, a, k); if (usDesk(s)) return livedUs(s, a, k);
  const w = COHORTS[k].issues, q: Record<IssueId, number> = {
    roads: (a.roads - 62) / 45, housing: (a.affordability - 48) / 45, safety: (a.safety - 72) / 40, taxes: -(s.finance.budget.mill / MILL_2026 - 1) * 3, growth: (s.economy.growth - 0.022) * 14 - (s.economy.unemployment - 0.036) * 8, parks: (a.parks - 66) / 45, storm: (a.stormwater - 57) / 60, transit: -(a.congestion - 52) / 45,
  };
  return clamp(0.05 + (Object.entries(w) as [IssueId, number][]).reduce((n, [i, v]) => n + q[i] * v, 0) * 0.55, -0.7, 0.7);
}
export function weeklyOpinion(s: GameState) {
  if (s.office.id !== 'resident') for (const a of turf(s)) for (const k of Object.keys(a.approval) as CohortId[]) a.approval[k] = clamp(a.approval[k] + (lived(s, a, k) - a.approval[k]) * 0.014 + normal(s.rng, 'opinion', 0, 0.004), -1, 1);
  s.approvalHistory.push({ day: s.day, value: overallApproval(s) }); if (s.approvalHistory.length > 1100) s.approvalHistory = s.approvalHistory.filter((_, i) => i % 2 === 0 || i > 800);
}
export function monthlyAreas(s: GameState) {
  const f = s.finance.budget.depts, c = s.economy.costIndex, rel = (k: 'streets' | 'police' | 'parks' | 'emergency' | 'planning') => f[k] / (DEPTS[k].base * c * (totalPop(s) / 148_900));
  for (const a of s.areas) {
    a.roads = clamp(a.roads - 0.34 + 0.32 * rel('streets') + (62 - a.roads) * 0.003, 0, 100); a.parks = clamp(a.parks - 0.16 + 0.155 * rel('parks') + (66 - a.parks) * 0.002, 0, 100);
    a.safety = clamp(a.safety - 0.36 + 0.36 * rel('police') - (s.economy.unemployment - 0.036) * 3 + (73 - a.safety) * 0.006, 0, 100); a.stormwater = clamp(a.stormwater - 0.12 + 0.09 * rel('emergency'), 0, 100);
    const pull = 1 + (a.affordability - 48) / 90 + (s.economy.growth - 0.022) * 12 + (a.jobs / Math.max(1, a.pop) - 0.55) * 0.2, grow = Math.max(-0.0008, (0.0075 / 12) * pull);
    a.pop = Math.round(a.pop * (1 + grow)); a.households = Math.round(a.pop / 2.75); a.housing += Math.round(a.housing * (0.0065 / 12) * clamp(1.1 - (s.economy.interest - 0.045) * 6, 0.4, 1.5));
    const slack = a.housing / Math.max(1, a.households) - 1.035; a.affordability = clamp(a.affordability + slack * 3.2 - 0.02 + (48 - a.affordability) * 0.006, 5, 95);
    a.congestion = clamp(a.congestion + grow * 30 + (52 - a.congestion) * 0.012 * 0.6, 5, 98); a.jobs = Math.round(a.jobs * (1 + (s.economy.growth * 0.45) / 12));
  }
}
const avg = (s: GameState, f: (a: AreaState) => number) => { const l = turf(s); return l.reduce((n, a) => n + f(a) * a.pop, 0) / l.reduce((n, a) => n + a.pop, 0); };
/** The number a promise is measured against. */
export function measure(s: GameState, i: IssueId): number {
  const w = pres(s); if (w) switch (i) { case 'roads': case 'transit': return avg(s, (a) => a.roads); case 'housing': return w.marks.schools; case 'safety': return w.marks.justice; case 'parks': return w.marks.science; case 'taxes': return -w.tax; case 'growth': return s.economy.confidence; case 'storm': return avg(s, (a) => a.stormwater) + w.marks.justice / 4; }
  switch (i) {
    case 'roads': return avg(s, (a) => a.roads); case 'housing': return avg(s, (a) => a.affordability); case 'safety': return avg(s, (a) => a.safety); case 'parks': return avg(s, (a) => a.parks); case 'transit': return -avg(s, (a) => a.congestion);
    case 'taxes': return desk(s) ? -s.gov!.tax : usDesk(s) ? -s.congress!.taxed : -s.finance.budget.mill; case 'growth': return turf(s).reduce((n, a) => n + a.jobs, 0) / (desk(s) || usDesk(s) ? turf(s).reduce((n, a) => n + a.pop, 0) / 149 : 1000); case 'storm': return usDesk(s) ? avg(s, (a) => a.stormwater) : ((desk(s)?.ready ?? s.readiness) + avg(s, (a) => a.stormwater)) / 2;
  }
}
const STATE_PLEDGE: Record<IssueId, string> = { roads: 'Improve roads across the state', housing: 'Make housing more affordable', safety: 'Make every region safer', taxes: 'Hold the line on state taxes', growth: 'Add jobs across the state', parks: 'Improve schools and parks', storm: 'Prepare the state for disasters', transit: 'Cut traffic delays' };
const US_PLEDGE: Record<IssueId, string> = { roads: 'Bring home better roads', housing: 'Make life at home more affordable', safety: 'Make home safer', taxes: 'Vote against big tax increases', growth: 'Bring jobs home', parks: 'Improve parks and open land at home', storm: 'Protect home from floods and storms', transit: 'Cut traffic at home' };
const PRES_PLEDGE: Record<IssueId, string> = { roads: 'Rebuild the country’s roads and bridges', housing: 'Make family life more affordable', safety: 'Make the country safer', taxes: 'No tax increase', growth: 'Leave the economy stronger', parks: 'Lead the world in science and clean energy', storm: 'Get the country ready for disasters', transit: 'Get the country moving' };
const PRES_GOAL: Record<IssueId, number> = { roads: 1.5, housing: 4, safety: 4, parks: 4, transit: 1, taxes: 0, growth: 2, storm: 1.5 };
export const PROMISE_GOAL: Record<IssueId, number> = { roads: 1.5, housing: 1, safety: 0.5, parks: 1, transit: 1, taxes: 0, growth: 3.5, storm: 5 };
export function makePromises(s: GameState, issues: IssueId[], due: number) { for (const i of issues) if (!s.promises.some((p) => p.issue === i && p.status === 'open')) s.promises.push({ id: `promise-${s.nextId++}`, issue: i, text: pres(s) ? PRES_PLEDGE[i] : desk(s) ? STATE_PLEDGE[i] : usDesk(s) ? US_PLEDGE[i] : ISSUES[i].pledge, made: s.day, due, start: measure(s, i), status: 'open', to: 'Voters' }); }
export const promiseProgress = (s: GameState, p: PromiseRecord) => { const goal = pres(s) ? PRES_GOAL[p.issue] : PROMISE_GOAL[p.issue] * (usDesk(s) ? 0.5 : 1), now = measure(s, p.issue) - p.start; return goal === 0 ? (now >= -0.001 ? 1 : 0) : clamp(now / goal, -1, 1); };
export function settlePromises(s: GameState) {
  for (const p of s.promises) if (p.status === 'open' && p.due !== null && s.day >= p.due) {
    p.status = promiseProgress(s, p) >= 0.999 ? 'kept' : 'broken'; const kept = p.status === 'kept', ev = record(s, { kind: 'promise', title: `Promise ${p.status}: ${p.text.toLowerCase()}`, importance: 2 });
    shiftOpinion(s, null, kept ? 0.05 : -0.04 * (1.2 - skill(s, 'speaking') * 0.4 - staffEffect(s, 'communications', 'communication') * 0.2), `Promise ${p.status}: ${p.text.toLowerCase()}`, ev.id);
  }
}
