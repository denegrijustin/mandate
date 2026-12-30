import type { Debt, GameState, Project, ProjectTerms, Proposal } from './types.ts';
import { areaName, placeOf } from './place.ts';
import { EngineError } from './types.ts';
import { clamp, normal, roll } from './rng.ts';
import { area, interrupt, learn, money, newId, news, post, record, round, shiftOpinion, skill, staffEffect } from './core.ts';
import { audit, isOpen, revise, setStatus, submit, close } from './proposals.ts';

export function checkTerms(s: GameState, t: ProjectTerms) {
  const d = placeOf(s).project[t.template], site = d?.sites.find((x) => x.id === t.site);
  if (!d || !site) throw new EngineError('invalid', 'Pick a project and a site.');
  const [lo, hi] = d.scopeRange;
  if (![t.scope, t.cityShare, t.community].every(Number.isFinite) || t.scope < lo || t.scope > hi) throw new EngineError('invalid', `Size must be between ${lo} and ${hi} ${d.unit}.`);
  if (t.cityShare < d.minCityShare - 1e-9 || t.cityShare > d.maxCityShare + 1e-9) throw new EngineError('invalid', 'The city share is outside the allowed range.');
  if (t.community < 0 || t.community > 0.4) throw new EngineError('invalid', 'Community benefits must be between 0% and 40%.');
  if (!d.financing.includes(t.financing)) throw new EngineError('invalid', 'That financing does not fit this project.');
  return { d, site };
}
export const operatingCost = (s: GameState, t: ProjectTerms) => { const d = placeOf(s).project[t.template]!; return Math.round(d.annualPerUnit * t.scope * (d.kind === 'transit' ? 0.55 + t.community * 0.5 : 1)); };
export interface Quote { low: number; expected: number; high: number; city: number; annualDebt: number; annualOperating: number; months: number; jobs: number; homes: number; riders: number; interestTotal: number }
/** Cost and outcome forecast. The range is wider without good advisers. */
export function quote(s: GameState, t: ProjectTerms): Quote {
  const { d, site } = checkTerms(s, t);
  const expected = round((d.baseCost + d.perUnit * t.scope) * site.costFactor * s.economy.costIndex * (1 + t.community * (d.kind === 'development' ? 0.12 : 0.06)), placeOf(s).step);
  const spread = 0.26 - staffEffect(s, 'budget-adviser') * 0.12 - staffEffect(s, 'planning-adviser') * 0.05;
  const city = round(expected * t.cityShare, placeOf(s).step), rate = s.economy.interest + 0.004;
  const annualDebt = t.financing === 'bonds' ? Math.round((city * rate) / (1 - (1 + rate) ** -20)) : 0;
  const eff = site.benefit;
  return {
    low: round(expected * (1 - spread * 0.4), placeOf(s).step), expected, high: round(expected * (1 + spread * 1.4), placeOf(s).step), city, annualDebt, annualOperating: operatingCost(s, t), interestTotal: Math.max(0, annualDebt * 20 - city),
    months: Math.round(d.months * (0.8 + 0.4 * ((t.scope - d.scopeRange[0]) / (d.scopeRange[1] - d.scopeRange[0])))),
    jobs: Math.round(d.jobsPerUnit * t.scope * eff), homes: Math.round(d.homesPerUnit * t.scope), riders: Math.round(d.ridersPerUnit * t.scope * eff * (1 + t.community * 0.3) / 10) * 10,
  };
}
/** How the partner feels about an offer. Zero or more means they accept. */
export function partnerView(s: GameState, t: ProjectTerms): number {
  const { d, site } = checkTerms(s, t);
  if (d.kind === 'development') return (t.cityShare - 0.2) * 3.2 - (t.community - 0.1) * 1.9 + (site.benefit - 1) * 0.9 + ((t.scope - d.defaultScope) / d.scopeRange[1]) * (900 / 2600) + (s.economy.growth - 0.022) * 6 + (skill(s, 'negotiation') - 0.45) * 0.35;
  const fair = d.kind === 'transit' ? 0.55 : 0.68;
  return (t.cityShare - fair) * 2.4 + (site.benefit - 1) * 0.7 + (t.community - 0.1) * 0.6 - (t.scope / d.scopeRange[1] - 0.55) * 0.5 + (skill(s, 'negotiation') - 0.45) * 0.35;
}
export function openProject(s: GameState, terms: ProjectTerms): Project {
  if (s.office.id !== 'mayor') throw new EngineError('unauthorized', 'Only the mayor can open these talks for the city.');
  const { d, site } = checkTerms(s, terms);
  if (Object.values(s.projects).some((p) => ['negotiation', 'council'].includes(p.stage) && p.terms.template === terms.template)) throw new EngineError('invalid', `You already have talks open on a ${d.name.toLowerCase()}.`);
  if (Object.values(s.projects).some((p) => p.stage !== 'failed' && p.terms.template === terms.template && p.terms.site === terms.site)) throw new EngineError('invalid', 'That site already has this project.');
  const id = newId(s, 'proj'), q = quote(s, terms);
  const p: Project = {
    id, name: `${d.name}: ${site.name}`, terms: { ...terms }, stage: 'negotiation', rounds: 0, patience: 4, partner: d.partner, lastReply: '', counter: null, agreed: false, proposalId: null,
    budget: q.expected, cityBudget: q.city, spent: 0, citySpent: 0, progress: 0, months: q.months, forecast: { cost: q.expected, months: q.months, jobs: q.jobs, homes: q.homes, riders: q.riders },
    started: null, opened: null, overrun: 0, debtId: null, areaIds: site.areaIds, actual: null, log: [],
  };
  s.projects[id] = p; offer(s, id, terms); return p;
}
const getProject = (s: GameState, id: string) => { const p = Object.hasOwn(s.projects, id) ? s.projects[id] : undefined; if (!p) throw new EngineError('not-found', 'That project does not exist.'); return p; };
export function offer(s: GameState, id: string, terms: ProjectTerms): string {
  const p = getProject(s, id), { d, site } = checkTerms(s, terms);
  if (s.office.id !== 'mayor') throw new EngineError('unauthorized', 'Only the mayor can negotiate for the city.');
  if (p.stage !== 'negotiation' && p.stage !== 'council') throw new EngineError('invalid', 'These terms are already final.');
  if (terms.template !== p.terms.template) throw new EngineError('invalid', 'Start a new proposal to change the project type.');
  if (Object.values(s.projects).some((x) => x.id !== id && x.stage !== 'failed' && x.terms.template === terms.template && x.terms.site === terms.site)) throw new EngineError('invalid', 'That site already has this project.');
  const q = quote(s, terms), view = partnerView(s, terms);
  p.terms = { ...terms }; p.name = `${d.name}: ${site.name}`; p.areaIds = site.areaIds; p.rounds++; p.budget = q.expected; p.cityBudget = q.city; p.months = q.months;
  p.forecast = { cost: q.expected, months: q.months, jobs: q.jobs, homes: q.homes, riders: q.riders }; p.counter = null; p.agreed = false;
  const old = p.proposalId ? s.proposals[p.proposalId] : null;
  if (old && (isOpen(old) || old.status === 'external')) { p.stage = 'negotiation'; }
  learn(s, 'negotiation', 0.8);
  if (view >= 0) { p.agreed = true; p.lastReply = `${p.partner} accepts these terms.`; }
  else {
    p.patience--;
    if (p.patience <= 0) { p.stage = 'failed'; p.lastReply = `${p.partner} walked away from the talks.`; if (old && (isOpen(old) || old.status === 'external')) close(s, old, 'withdrawn', p.partner, 'The partner walked away.'); record(s, { kind: 'project', title: `Talks collapse: ${p.name}`, detail: p.lastReply, areaIds: p.areaIds, importance: 2 }); return p.lastReply; }
    // They meet you partway: raise the city share just enough, then trim community benefits.
    const c = { ...terms };
    for (let i = 0; i < 60 && partnerView(s, c) < 0.02; i++) { if (c.cityShare + 0.01 <= d.maxCityShare && i % 3 !== 2) c.cityShare = Math.round((c.cityShare + 0.01) * 100) / 100; else if (d.kind === 'development' && c.community >= 0.02) c.community = Math.round((c.community - 0.02) * 100) / 100; else if (c.cityShare + 0.01 <= d.maxCityShare) c.cityShare = Math.round((c.cityShare + 0.01) * 100) / 100; }
    p.counter = partnerView(s, c) >= 0 ? c : null;
    p.lastReply = p.counter ? `${p.partner} wants the city to pay ${Math.round(c.cityShare * 100)}%${c.community !== terms.community ? ` and community benefits of ${Math.round(c.community * 100)}%` : ''}.` : `${p.partner} says this site cannot work. Try another location or size.`;
  }
  p.log.push({ day: s.day, text: p.lastReply });
  if (old && ['pending', 'deferred', 'returned', 'external', 'blocked'].includes(old.status)) { p.stage = 'council'; revise(s, old, { kind: 'project', terms: { ...terms } }, { ...costs(q), summary: describe(s, p, q), title: p.name }, 'Project terms changed. Earlier approval no longer applies.'); if (!p.agreed) setStatus(s, old, 'returned', 'Waiting for the partner to agree'); }
  return p.lastReply;
}
const costs = (q: Quote) => ({ oneTime: q.city, annual: q.annualDebt + q.annualOperating });
const describe = (s: GameState, p: Project, q: Quote) => { const d = placeOf(s).project[p.terms.template]!; return `${p.terms.scope} ${d.unit}. ${money(q.expected)} in total, ${money(q.city)} from the city.`; };
export function submitProject(s: GameState, id: string): string {
  const p = getProject(s, id), { d, site } = checkTerms(s, p.terms);
  if (s.office.id !== 'mayor') throw new EngineError('unauthorized', 'Only the mayor can put this on the agenda.');
  if (p.stage !== 'negotiation') throw new EngineError('invalid', 'This project is already in your inbox.');
  if (!p.agreed) throw new EngineError('invalid', `${p.partner} has not agreed to these terms.`);
  const q = quote(s, p.terms), low = p.areaIds.map((a) => areaName(s, a)).join(', ');
  const pr = submit(s, {
    title: p.name, summary: describe(s, p, q), ownerId: 'planning', payload: { kind: 'project', terms: { ...p.terms } }, ...costs(q), areaIds: p.areaIds, due: s.day + 60,
    source: p.terms.financing === 'bonds' ? 'City bonds, 20 years' : p.terms.financing === 'tif' ? 'Future property tax from the site' : 'General fund reserves',
    recommendation: `The planning director supports it. ${site.note}`,
    dissent: [p.terms.financing === 'bonds' ? `The finance director warns that interest adds about ${money(q.interestTotal)} over 20 years.` : p.terms.financing === 'tif' ? 'The finance director warns that the general fund gives up growth from this site for years.' : 'The finance director warns that reserves also protect the city in a storm or recession.', d.kind === 'transit' ? 'The public works director worries about lane closures during construction.' : 'The public works director wants nearby streets repaired first.'],
    evidence: [`Cost range: ${money(q.low)} to ${money(q.high)}.`, `Forecast: ${[q.jobs && `${q.jobs} jobs`, q.homes && `${q.homes} homes`, q.riders && `${q.riders.toLocaleString('en-US')} weekday riders`].filter(Boolean).join(', ')}.`, `Affects ${low}.`],
    risks: ['Costs can rise once digging starts. The city pays its share of any overrun.', site.friction > 0.4 ? 'Neighbors are likely to organize against it.' : 'Some neighbors will object to construction.'], ifNothing: `${p.partner} will take its money elsewhere.`,
  });
  p.proposalId = pr.id; p.stage = 'council'; pr.causeId = record(s, { kind: 'project', title: `Terms agreed: ${p.name}`, detail: describe(s, p, q), areaIds: p.areaIds }).id;
  return 'The proposal is in your inbox. Approve it there to send it to the council.';
}
export const projectOf = (s: GameState, p: Proposal) => Object.values(s.projects).find((x) => x.proposalId === p.id);
export function projectProblem(s: GameState, p: Proposal): string | null {
  const pr = projectOf(s, p);
  if (!pr) return 'The project behind this request no longer exists.';
  if (pr.stage !== 'council') return 'This project is no longer up for approval.';
  if (!pr.agreed) return `${pr.partner} has not agreed to these terms.`;
  if (pr.terms.financing === 'cash' && s.finance.balances.general - p.oneTime < 12_000_000 * placeOf(s).scale) return `Not enough money: reserves would fall below ${placeOf(s).olathe ? '$12 million' : money(12_000_000 * placeOf(s).scale)}.`;
  const debt = s.finance.debts.reduce((n, d) => n + d.principal, 0);
  if (pr.terms.financing === 'bonds' && debt + p.oneTime > 260_000_000 * placeOf(s).scale) return `The city would pass its ${placeOf(s).olathe ? '$260 million' : money(260_000_000 * placeOf(s).scale)} borrowing limit in this game.`;
  return null;
}
export function drop(s: GameState, id: string): string {
  const p = getProject(s, id);
  if (!['negotiation', 'council'].includes(p.stage)) throw new EngineError('invalid', 'Construction is already committed.');
  const pr = p.proposalId ? s.proposals[p.proposalId] : null;
  if (pr && (isOpen(pr) || pr.status === 'external')) close(s, pr, 'withdrawn', 'player', 'You ended the project.');
  else if (pr && ['approved', 'scheduled'].includes(pr.status)) throw new EngineError('invalid', 'The council has already approved it.');
  p.stage = 'failed'; p.lastReply = 'You ended the talks.'; return `Talks with ${p.partner} are over.`;
}
export function executeProject(s: GameState, p: Proposal) {
  const pr = projectOf(s, p)!, d = placeOf(s).project[pr.terms.template]!;
  pr.stage = 'design'; pr.started = s.day; pr.budget = pr.forecast.cost; pr.cityBudget = p.oneTime;
  if (pr.terms.financing === 'bonds') issue(s, pr, p.oneTime, p.id);
  else if (pr.terms.financing === 'cash') { post(s, 'general', -p.oneTime, `Set aside for ${pr.name}`, p.id); post(s, 'capital', p.oneTime, pr.name, p.id); }
  const ev = record(s, { kind: 'project', title: `Work begins: ${pr.name}`, detail: `${money(pr.budget)} budget. Opening expected in about ${pr.months} months.`, causes: [p.causeId], areaIds: pr.areaIds, money: -p.oneTime, importance: 3 });
  p.causeId = ev.id; news(s, 'watch', `${d.name} moves ahead in ${placeOf(s).name}`, `The city and ${pr.partner} will build ${pr.terms.scope} ${d.unit}. The city’s share is ${money(p.oneTime)}.`, ev.id, pr.areaIds);
}
function issue(s: GameState, pr: Project, amount: number, cause: string) {
  const rate = s.economy.interest + 0.004;
  const debt: Debt = { id: newId(s, 'debt'), label: pr.name, principal: amount, original: amount, rate, annualPayment: Math.round((amount * rate) / (1 - (1 + rate) ** -20)), issued: s.day, causeId: cause };
  s.finance.debts.push(debt); pr.debtId = debt.id; post(s, 'capital', amount, `Bond proceeds: ${pr.name}`, cause);
}
export function monthlyProjects(s: GameState) {
  for (const p of Object.values(s.projects)) {
    if (p.stage === 'design') { p.progress += 0.02 + staffEffect(s, 'planning-adviser') * 0.01 + staffEffect(s, 'planning-commissioner') * 0.006; if (p.progress >= 0.08) { p.stage = 'construction'; p.log.push({ day: s.day, text: 'Construction started.' }); for (const a of p.areaIds) { shiftOpinion(s, a, -0.04, `Construction begins on ${p.name}`, s.proposals[p.proposalId ?? '']?.causeId ?? null); area(s, a).congestion = clamp(area(s, a).congestion + 6, 0, 100); } } continue; }
    if (p.stage !== 'construction') continue;
    const cause = s.proposals[p.proposalId ?? '']?.causeId ?? null, step = (0.92 / Math.max(6, p.months - 4)) * clamp(normal(s.rng, 'projects', 1, 0.18), 0.3, 1.5);
    p.progress = Math.min(1, p.progress + step);
    if (roll(s.rng, 'projects') < 0.075 - staffEffect(s, 'budget-adviser') * 0.035) {
      const rise = 0.015 + roll(s.rng, 'projects') * 0.045; p.overrun += rise; const extra = round(p.budget * rise, placeOf(s).step / 10), city = p.terms.financing === 'tif' ? 0 : Math.round(extra * p.terms.cityShare);
      p.budget += extra; const why = roll(s.rng, 'projects') < 0.5 ? 'Crews found old pipes that were not on any map.' : 'Material prices jumped before the order was placed.';
      if (city) { post(s, 'general', -city, `Cost overrun: ${p.name}`, cause); post(s, 'capital', city, `Cost overrun: ${p.name}`, cause); p.cityBudget += city; }
      p.log.push({ day: s.day, text: `Cost rose ${money(extra)}. ${why}` });
      const ev = record(s, { kind: 'project', title: `Cost overrun: ${p.name}`, detail: `${why} The budget rose ${money(extra)}${city ? ` and the city owes ${money(city)} of it` : ''}.`, causes: [cause], areaIds: p.areaIds, money: -city, importance: 2 });
      for (const a of p.areaIds) shiftOpinion(s, a, -0.02, `Overrun on ${p.name}`, ev.id); if (p.overrun > 0.12) news(s, 'ledger', `Costs climb on ${placeOf(s).project[p.terms.template]!.name.toLowerCase()}`, why, ev.id, p.areaIds);
    }
    p.spent = Math.round(p.budget * p.progress);
    if (p.terms.financing !== 'tif') { const due = Math.round(p.cityBudget * p.progress) - p.citySpent; if (due > 0) { post(s, 'capital', -due, `Building ${p.name}`, cause); p.citySpent += due; } }
    if (p.progress >= 1) finish(s, p, cause);
  }
}
function finish(s: GameState, p: Project, cause: string | null) {
  const { d, site } = checkTerms(s, p.terms), lift = clamp(normal(s.rng, 'projects', 1, 0.16) + (s.economy.growth - 0.022) * 4, 0.45, 1.5);
  p.stage = 'open'; p.opened = s.day; p.actual = { jobs: Math.round(p.forecast.jobs * lift), homes: p.forecast.homes, riders: Math.round(p.forecast.riders * lift) };
  const ev = record(s, { kind: 'project', title: `Now open: ${p.name}`, detail: `Final cost ${money(p.budget)}, ${p.overrun > 0.005 ? `${Math.round(p.overrun * 100)}% over the first budget` : 'on budget'}.`, causes: [cause], areaIds: p.areaIds, importance: 3 });
  const n = p.areaIds.length, joined = p.areaIds.map((a) => areaName(s, a)).join(', ');
  for (const id of p.areaIds) {
    const a = area(s, id); a.congestion = clamp(a.congestion - 6, 0, 100); a.jobs += Math.round(p.actual.jobs / n);
    if (d.kind === 'development') { a.housing += Math.round(p.actual.homes / n); a.affordability = clamp(a.affordability + (p.terms.scope / d.scopeRange[1]) * (2 + p.terms.community * 14), 0, 100); a.congestion = clamp(a.congestion + (p.terms.scope / d.scopeRange[1]) * (900 / 110), 0, 100); shiftOpinion(s, id, 0.05 * lift - site.friction * 0.06 + p.terms.community * 0.12, `${p.name} opens`, ev.id, { renters: 2, trades: 1.4, professionals: 1.1, families: 0.7, retirees: 0.2 }); s.pendingEffects.push({ day: s.day + 200, type: 'news', areaId: id, amount: 0, label: `New residents fill schools near ${areaName(s, id)}`, causeId: ev.id }); }
    if (d.kind === 'transit') { a.congestion = clamp(a.congestion - 3 * lift * site.benefit, 0, 100); shiftOpinion(s, id, 0.07 * lift, `${p.name} opens`, ev.id, { renters: 1.8, trades: 1.2, retirees: 0.8, families: 0.7, professionals: 0.6 }); }
    if (d.kind === 'drainage') { a.stormwater = clamp(a.stormwater + (p.terms.scope / d.scopeRange[1]) * 34 * site.benefit * (1 + p.terms.community * 0.3), 0, 100); shiftOpinion(s, id, 0.04, `${p.name} finished`, ev.id); }
  }
  // Unused money goes back to the general fund.
  const left = p.terms.financing === 'tif' ? 0 : p.cityBudget - p.citySpent; if (left > 0) { post(s, 'capital', -left, `Unspent: ${p.name}`, ev.id); post(s, 'general', left, `Unspent: ${p.name}`, ev.id); }
  const pr = s.proposals[p.proposalId ?? '']; if (pr) { setStatus(s, pr, 'completed', 'Construction finished'); audit(s, pr, 'completed', 'system', 'Project closeout', `Final cost ${money(p.budget)}`); }
  news(s, 'prairie', `${d.name} opens in ${placeOf(s).name}`, `${joined} now has ${p.terms.scope} new ${d.unit}. Early results are ${lift > 1.05 ? 'better than' : lift < 0.9 ? 'weaker than' : 'close to'} the forecast.`, ev.id, p.areaIds);
  interrupt(s, 'notice', `Now open: ${p.name}`, ev.detail, `project:${p.id}`);
}
