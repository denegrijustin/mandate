import { settleDecision } from './backers.ts';
import type { BudgetDraft, DeptId, GameState, Proposal } from './types.ts';
import { placeOf } from './place.ts';
import { interrupt, money, news, post, record, round, shiftOpinion, totalPop } from './core.ts';
import { clamp, normal } from './rng.ts';
import { DEPTS } from './content/scenario.ts';
import { parts, toDay } from './calendar.ts';
import { payroll } from './staffing.ts';
import { audit, isOpen, setStatus, submit } from './proposals.ts';
import { ROLE } from './content/roles.ts';
import { operatingCost } from './projects.ts';

export const deptIds = Object.keys(DEPTS) as DeptId[];
export const spending = (d: BudgetDraft) => deptIds.reduce((n, k) => n + d.depts[k], 0);
/** Yearly general fund revenue at a given property tax rate, using today's economy. */
export function projectedRevenue(s: GameState, mill: number): number {
  const b = s.finance.revenueBase, growth = totalPop(s) / placeOf(s).popStart;
  return Math.round(b.property * (mill / 23.17) * s.economy.valueIndex * (0.5 + 0.5 * growth) + b.sales * s.economy.salesIndex * (0.4 + 0.6 * growth) + b.other * (0.5 + 0.5 * s.economy.costIndex) * growth);
}
export function debtService(s: GameState) { return s.finance.debts.reduce((n, d) => n + Math.min(d.annualPayment, Math.round(d.principal * (1 + d.rate))), 0); }
export function budgetProblem(s: GameState, d: BudgetDraft): string | null {
  if (!Number.isFinite(d.mill) || d.mill < 15 || d.mill > 32) return 'The tax rate must stay between 15 and 32 mills.';
  for (const k of deptIds) if (!Number.isInteger(d.depts[k]) || d.depts[k] < s.finance.budget.depts[k] * 0.8 || d.depts[k] > s.finance.budget.depts[k] * 1.3) return `${DEPTS[k].name} must stay within 20% below and 30% above this year.`;
  if (d.depts.transfers < s.finance.budget.depts.transfers) return 'Transfers pay for existing obligations and cannot be cut.';
  const gap = spending(d) + debtService(s) - projectedRevenue(s, d.mill);
  if (s.finance.balances.general - Math.max(0, gap) < spending(d) * 0.1) return 'Reserves would fall below 10% of spending.';
  if (d.fy < parts(s.day).y || (d.fy === parts(s.day).y && parts(s.day).m > 1)) return 'That budget year has already begun.';
  return null;
}
/** The city manager drafts the budget. The mayor may revise it before it goes to the council. */
export function managerDraft(s: GameState): BudgetDraft {
  const cur = s.finance.budget, st = placeOf(s).scale < 0.12 ? 100 : 1000, rise = 1 + clamp(s.economy.inflation, 0.01, 0.05) + 0.006;
  const depts = Object.fromEntries(deptIds.map((k) => [k, round(cur.depts[k] * (k === 'transfers' ? 1.015 : rise), st)])) as Record<DeptId, number>;
  depts.transfers = Math.max(depts.transfers, cur.depts.transfers);
  const d = { fy: parts(s.day).y + 1, mill: cur.mill, depts };
  const over = spending(d) + debtService(s) - projectedRevenue(s, d.mill);
  const flex: DeptId[] = ['police', 'fire', 'streets', 'parks', 'planning', 'general', 'emergency'];
  // Spare revenue is shared out only while reserves are healthy.
  if (over < 0 && s.finance.balances.general > spending(d) * 0.28) { const sum = flex.reduce((n, k) => n + depts[k], 0); for (const k of flex) depts[k] = Math.min(round(cur.depts[k] * 1.12, st), round(depts[k] - (over * 0.95 * depts[k]) / sum, st)); }
  if (over > 0) { const sum = flex.reduce((n, k) => n + depts[k], 0); for (const k of flex) depts[k] = Math.max(round(cur.depts[k] * 0.93, st), round(depts[k] - (over * depts[k]) / sum, st)); }
  return d;
}
const managerDraftFor = (s: GameState, fy: number): BudgetDraft => ({ ...managerDraft(s), fy });
export function openBudget(s: GameState) {
  const draft = managerDraft(s), rev = projectedRevenue(s, draft.mill), sp = spending(draft);
  submit(s, {
    title: `${draft.fy} city budget`, summary: `${s.managerName}, the city manager, proposes ${money(sp)} in spending at ${draft.mill.toFixed(2)} mills.`, ownerId: 'manager', payload: { kind: 'budget', draft }, oneTime: 0, annual: sp - spending(s.finance.budget),
    source: 'General fund', due: toDay(parts(s.day).y, 9, 20), urgent: true,
    recommendation: `The city manager recommends this plan. Revenue is projected at ${money(rev)}.`,
    dissent: ['The public works director says streets need 4% more a year just to stay even.', 'The police chief says response times will slip without new officers.', 'The finance director wants reserves kept above 25% of spending.'],
    evidence: [`Reserves today: ${money(s.finance.balances.general)}.`, `One mill raises about ${money(projectedRevenue(s, draft.mill + 1) - rev)}.`],
    risks: ['Sales tax makes up over 40% of revenue and falls quickly in a recession.'], ifNothing: 'If no budget passes, this year’s budget repeats while costs keep rising.',
  });
}
export function executeBudget(s: GameState, p: Proposal, d: BudgetDraft) {
  const old = s.finance.budget; s.finance.adopted = { fy: d.fy, draft: d }; applyBudget(s, d);
  const ev = record(s, { kind: 'budget', title: `The ${d.fy} budget takes effect`, detail: `${money(spending(d))} at ${d.mill.toFixed(2)} mills.`, causes: [p.causeId], importance: 2, money: -spending(d) });
  const mill = d.mill / old.mill - 1;
  if (Math.abs(mill) > 0.001) shiftOpinion(s, null, -mill * 1.5, mill > 0 ? 'Higher property tax rate' : 'Lower property tax rate', ev.id, { retirees: 1.8, professionals: 1.2, families: 1, trades: 1, renters: 0.2 });
  settleDecision(s, 'budget', mill > 0.001 ? 'raise' : 'hold', ev.id);
  const parks = d.depts.parks / old.depts.parks - 1.03; if (Math.abs(parks) > 0.02) shiftOpinion(s, null, parks * 0.5, parks > 0 ? 'More for parks and libraries' : 'Parks and library cuts', ev.id, { families: 1.5, renters: 1.1, retirees: 0.8, trades: 0.6, professionals: 0.8 });
  news(s, 'ledger', `${placeOf(s).name}’s ${d.fy} budget takes effect`, `The plan spends ${money(spending(d))}. The property tax rate is ${d.mill.toFixed(2)} mills${mill > 0.001 ? ', up from last year' : mill < -0.001 ? ', down from last year' : ', unchanged'}.`, ev.id);
}
function applyBudget(s: GameState, d: BudgetDraft) { s.finance.budget = structuredClone(d); }

/** Posts one twelfth of the year. Loan interest and principal are separated in the debt record. */
export function monthlyFinance(s: GameState) {
  const f = s.finance, rev = Math.round(projectedRevenue(s, f.budget.mill) / 12), exp = Math.round(spending(f.budget) / 12);
  post(s, 'general', rev, 'Taxes and fees'); post(s, 'general', -exp, 'City operations'); f.ytd.revenue += rev; f.ytd.expense += exp;
  for (const p of Object.values(s.projects)) if (p.stage === 'open') { const c = Math.round(operatingCost(s, p.terms) / 12); if (c) { post(s, 'general', -c, `Running ${p.name}`, p.proposalId); f.ytd.expense += c; } }
  for (const d of f.debts) {
    const interest = Math.round((d.principal * d.rate) / 12), pay = Math.min(Math.round(d.annualPayment / 12), d.principal + interest);
    post(s, 'general', -pay, `Debt payment: ${d.label}`, d.causeId); d.principal -= pay - interest; f.ytd.debtService += pay;
  }
  f.debts = f.debts.filter((d) => d.principal > 0);
  if (s.office.id === 'mayor') { const pay = Math.round(payroll(s, 'mayor') / 12); post(s, 'office', -pay, 'Mayor’s Office salaries'); }
  if (s.race) { const pay = Math.round(payroll(s, 'campaign') / 12); if (s.finance.balances.campaign >= pay) post(s, 'campaign', -pay, 'Campaign salaries'); else { for (const x of Object.values(s.seats)) if (x.personId && ROLE[x.roleId]!.group === 'campaign') s.people[x.personId]!.morale -= 25; interrupt(s, 'urgent', 'The campaign missed payroll', 'Staff were not paid. Raise money or they will leave.', 'race'); } }
  const floor = spending(f.budget) * 0.1;
  if (f.balances.general < floor) interrupt(s, 'urgent', 'City reserves are dangerously low', `Only ${money(f.balances.general)} is left. The next budget must close the gap.`, 'budget');
}
export function yearEnd(s: GameState) {
  const f = s.finance, fy = parts(s.day).y - 1;
  f.years.push({ fy, ...f.ytd, endReserves: f.balances.general }); f.ytd = { revenue: 0, expense: 0, debtService: 0 };
  const passed = Object.values(s.proposals).some((p) => p.payload.kind === 'budget' && p.payload.draft.fy === fy + 1 && ['scheduled', 'completed'].includes(p.status));
  if (s.office.id !== 'mayor') f.budget = managerDraftFor(s, fy + 1);
  else if (!passed) {
    // No adopted plan: last year's budget repeats. Nothing new was authorized.
    f.budget = { ...structuredClone(f.budget), fy: fy + 1 };
    const ev = record(s, { kind: 'budget', title: 'No new budget was adopted', detail: 'Last year’s budget repeats.', importance: 2 }); shiftOpinion(s, null, -0.05, 'City hall failed to pass a budget', ev.id);
    for (const p of Object.values(s.proposals)) if (p.kind === 'budget' && (isOpen(p) || p.status === 'external')) { setStatus(s, p, 'expired', 'The budget year began without it.'); audit(s, p, 'expired', 'system', 'Deadline', 'Nothing authorized'); }
  }
  if (s.office.id === 'mayor') allotOffice(s);
  rollUp(s);
}
/** Moves the yearly Mayor's Office money. Whatever was left returns to the general fund first. */
export function allotOffice(s: GameState) {
  const left = s.finance.balances.office; if (left) { post(s, 'office', -left, 'Unspent money returned'); post(s, 'general', left, 'Unspent Mayor’s Office money'); }
  post(s, 'general', -placeOf(s).office, 'Mayor’s Office yearly budget'); post(s, 'office', placeOf(s).office, 'Yearly budget');
}
/** Folds ledger entries older than three years into opening balances. Totals do not change. */
function rollUp(s: GameState) {
  const cut = s.day - 1100, keep = [];
  for (const e of s.finance.ledger) if (e.day < cut) s.finance.opening[e.account] += e.amount; else keep.push(e);
  s.finance.ledger = keep;
}
export function monthlyEconomy(s: GameState) {
  const e = s.economy, r = (sd: number) => normal(s.rng, 'economy', 0, sd);
  // Growth drifts toward 2.2% a year. Shocks fade over roughly a year.
  e.growth = clamp(e.growth + (0.022 - e.growth) * 0.08 + r(0.0042), -0.07, 0.07);
  e.inflation = clamp(e.inflation + (0.024 - e.inflation) * 0.07 + (e.growth - 0.022) * 0.02 + r(0.0016), -0.005, 0.09);
  e.interest = clamp(e.interest + (0.017 + e.inflation * 0.95 - e.interest) * 0.06 + r(0.0011), 0.01, 0.11);
  e.unemployment = clamp(e.unemployment + (0.036 - (e.growth - 0.022) * 0.9 - e.unemployment) * 0.12 + r(0.0008), 0.02, 0.13);
  e.salesIndex *= 1 + (e.growth * 0.42 + e.inflation * 0.55) / 12 + r(0.002);
  e.valueIndex *= 1 + (0.003 + e.growth * 0.35 + e.inflation * 0.6) / 12;
  e.costIndex *= 1 + e.inflation / 12;
  e.confidence = clamp(55 + (e.growth - 0.022) * 900 - (e.unemployment - 0.036) * 500 - Math.max(0, e.inflation - 0.03) * 500, 5, 95);
  e.history.push({ day: s.day, growth: e.growth, unemployment: e.unemployment, inflation: e.inflation }); if (e.history.length > 480) e.history.shift();
  const was = e.history.at(-2);
  if (was && was.growth >= 0 && e.growth < 0) { const ev = record(s, { kind: 'economy', title: 'The regional economy is shrinking', detail: 'Expect weaker sales tax and slower hiring.', importance: 3 }); news(s, 'watch', placeOf(s).olathe ? 'Kansas City region slips into decline' : `${placeOf(s).stateName} economy slips into decline`, 'Economists expect weaker retail sales and slower hiring. Cities that rely on sales tax may feel it first.', ev.id); interrupt(s, 'notice', 'The economy is shrinking', 'Sales tax will fall. Consider what the next budget can afford.', 'economy'); }
}
