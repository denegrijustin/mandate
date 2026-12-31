import type { GameState, Payload, Proposal, Storm, StormAction } from './types.ts';
import { areaName, cash, placeOf } from './place.ts';
import { EngineError } from './types.ts';
import { clamp, normal, pick, roll } from './rng.ts';
import { area, interrupt, learn, money, newId, news, post, record, round, shiftOpinion, skill, staffEffect } from './core.ts';
import { submit } from './proposals.ts';
import { parts } from './calendar.ts';
import { activeCompact, averageTie } from './metro.ts';

/** Readiness follows spending and people. It moves slowly, so money spent after a warning comes too late. */
export function readinessTarget(s: GameState): number {
  const ratio = s.finance.budget.depts.emergency / (placeOf(s).depts.emergency * s.economy.costIndex), fire = s.finance.budget.depts.fire / (placeOf(s).depts.fire * s.economy.costIndex);
  return clamp(42 + (ratio - 1) * 95 + (fire - 1) * 40 + staffEffect(s, 'emergency-adviser', 'crisis') * 16 + (activeCompact(s, 'crews') ? 7 : 0), 5, 98);
}
export const monthlyReadiness = (s: GameState) => { s.readiness = clamp(s.readiness + (readinessTarget(s) - s.readiness) * 0.16, 0, 100); };

/** Seasonal hazard. Risk depends on the season only, never on how well the player is doing.
 *  In the guided scenario the first spring always brings one severe storm so the system is taught. */
export function dailyHazard(s: GameState) {
  const { m, d } = parts(s.day), st = placeOf(s).storm, season = st.months.includes(m);
  if (!season || s.office.id !== 'mayor') return;
  if (s.storms.some((x) => s.day - x.day < 240)) return;
  const guaranteed = !s.storms.length && s.day - s.office.since > 60;
  const chance = guaranteed ? (m === st.sure && d >= 12 ? 1 : 0.03) : 0.0032;
  if (roll(s.rng, 'weather') < chance) strike(s, guaranteed);
}
export function strike(s: GameState, teaching = false): Storm {
  const pl = placeOf(s), severity = clamp(normal(s.rng, 'weather', teaching ? 0.62 : 0.55, 0.15), 0.3, 0.98), start = pick(s.rng, 'weather', pl.areas), path = [start.id, ...start.adjacent.slice(0, severity > 0.65 ? 3 : 2)];
  const st: Storm = { id: newId(s, 'storm'), day: s.day, kind: severity > 0.7 ? pl.storm.big : pl.storm.small, severity, areas: [], injuries: 0, responseHours: 0, readiness: Math.round(s.readiness), stage: 'response', actions: [], damage: 0, avoided: 0, funded: 0, proposalId: null, report: [] };
  const ready = s.readiness / 100;
  st.areas = path.map((id, i) => {
    const a = area(s, id), hit = severity * (1 - i * 0.18) * clamp(normal(s.rng, 'weather', 1, 0.15), 0.6, 1.4), raw = a.pop * 640 * hit, weak = 1.25 - (a.stormwater / 100) * 0.85, damage = round(raw * weak * (1 - ready * 0.35), pl.step);
    st.avoided += Math.max(0, round(raw * 1.25 - damage, pl.step)); a.roads = clamp(a.roads - hit * 9 * weak, 0, 100); a.stormwater = clamp(a.stormwater - hit * 6, 0, 100);
    return { id, damage, repaired: 0, homes: Math.round((damage / 21_000) * 0.4), outage: Math.round(a.households * hit * (0.75 - ready * 0.4)) };
  });
  st.damage = st.areas.reduce((n, x) => n + x.damage, 0); st.responseHours = Math.round((15 - ready * 10 + severity * 4) * 10) / 10;
  st.injuries = Math.round((severity * 34 * (1.25 - ready)) * clamp(normal(s.rng, 'weather', 1, 0.25), 0.4, 1.7)); s.storms.push(st);
  const names = path.map((x) => areaName(s, x)).join(', ');
  const ev = record(s, { kind: 'storm', title: `${st.kind} hits ${pl.name}`, detail: `Damage in ${names}. Public repair and cleanup costs are estimated at ${money(st.damage)}.`, areaIds: path, importance: 3 });
  st.report.push(`Readiness was ${st.readiness} of 100 when the storm hit.`);
  const amount = round(clamp(st.damage * 0.32, cash(s, 400_000), 14_000_000 * Math.max(1, pl.scale)), pl.olathe ? 50_000 : pl.step);
  const p = submit(s, {
    title: 'Emergency storm repair funding', summary: `The city manager asks for ${money(amount)} for debris, drains and street repair.`, ownerId: 'manager', payload: { kind: 'emergency', stormId: st.id, amount, source: 'reserves' }, oneTime: amount, source: 'General fund reserves', areaIds: path, due: s.day + 14, urgent: true, causeId: ev.id,
    recommendation: 'The emergency manager recommends approving it now. Early repairs cost less.', dissent: ['The finance director suggests a smaller amount until county and state help is known.'],
    evidence: [`${st.areas.reduce((n, a) => n + a.outage, 0).toLocaleString('en-US')} homes lost power.`, `Reserves today: ${money(s.finance.balances.general)}.`], risks: ['State repayment is possible but not certain.'],
    ifNothing: 'Crews keep clearing main roads with regular budgets. Neighborhood repairs take months longer.',
  });
  st.proposalId = p.id; interrupt(s, 'emergency', st.kind, `${names} took the worst of it. ${st.injuries} people are hurt.`, `storm:${st.id}`);
  news(s, 'prairie', `Storm tears through ${pl.name}`, `${names} saw the worst damage. Officials count ${st.injuries} injuries. Crews reached the hardest-hit blocks in about ${st.responseHours} hours.`, ev.id, path);
  shiftOpinion(s, null, clamp((s.readiness - 45) / 900, -0.05, 0.05), s.readiness >= 45 ? 'Residents saw a prepared city' : 'Residents felt the city was not ready', ev.id);
  return st;
}
export const STORM_ACTIONS: Record<StormAction, { name: string; about: string; cost: number }> = {
  declare: { name: 'Declare a local emergency', about: 'Lets the city ask for state help and speeds up purchasing.', cost: 0 },
  shelters: { name: 'Open shelters', about: 'Beds and meals in two schools. A cost to the general fund.', cost: 90_000 },
  'mutual-aid': { name: 'Ask neighbors for crews', about: 'Nearby cities may send help. You will owe them.', cost: 0 },
  'public-briefing': { name: 'Speak to residents', about: 'Clear updates build trust. Your speaking skill matters.', cost: 0 },
};
export function act(s: GameState, id: string, action: StormAction): string {
  const st = s.storms.find((x) => x.id === id), def = Object.hasOwn(STORM_ACTIONS, action) ? STORM_ACTIONS[action] : undefined;
  if (!st || !def) throw new EngineError('not-found', 'That emergency is over.');
  if (s.office.id !== 'mayor') throw new EngineError('unauthorized', 'Only the mayor can do this.');
  if (st.stage !== 'response') throw new EngineError('invalid', 'The response phase has ended.');
  if (st.actions.includes(action)) throw new EngineError('limit', 'You already did this.');
  const ev = s.history.find((e) => e.kind === 'storm' && e.day === st.day)?.id ?? null, hit = st.areas.map((a) => a.id); st.actions.push(action); learn(s, 'crisis', 2);
  if (action === 'declare') { st.responseHours = Math.max(2, st.responseHours - 1.5); return note(st, 'You declared a local emergency. A request for state help is on its way.'); }
  if (action === 'shelters') { post(s, 'general', -cash(s, def.cost), 'Emergency shelters', ev); s.finance.ytd.expense += cash(s, def.cost); for (const a of hit) shiftOpinion(s, a, 0.04, 'Shelters opened after the storm', ev); return note(st, 'Shelters are open at two schools.'); }
  if (action === 'mutual-aid') { const pact = !!activeCompact(s, 'crews'), good = roll(s.rng, 'weather') < 0.55 + skill(s, 'negotiation') * 0.4 + averageTie(s) * 0.6 || pact; if (good) for (const a of st.areas) a.repaired += pact ? 0.14 : 0.08; return note(st, pact ? 'The shared crews rolled in before you finished asking.' : good ? 'Neighboring cities sent twelve crews.' : 'Neighbors are dealing with their own damage and sent only two crews.'); }
  const k = skill(s, 'speaking') * 0.6 + skill(s, 'crisis') * 0.4 + staffEffect(s, 'communications', 'communication') * 0.2; shiftOpinion(s, null, (k - 0.35) * 0.09, 'Your storm briefing', ev); learn(s, 'speaking', 1.5);
  return note(st, k > 0.45 ? 'Residents say your updates were calm and useful.' : 'The briefing ran long and left questions open.');
}
const note = (st: Storm, t: string) => { st.report.push(t); return t; };
export function executeEmergency(s: GameState, p: Proposal, pay: Extract<Payload, { kind: 'emergency' }>) {
  const st = s.storms.find((x) => x.id === pay.stormId); if (!st) return;
  if (pay.source === 'bonds') { const rate = s.economy.interest + 0.006; s.finance.debts.push({ id: newId(s, 'debt'), label: 'Storm recovery notes', principal: pay.amount, original: pay.amount, rate, annualPayment: Math.round((pay.amount * rate) / (1 - (1 + rate) ** -7)), issued: s.day, causeId: p.id }); post(s, 'general', pay.amount, 'Storm recovery notes', p.id); }
  post(s, 'general', -pay.amount, 'Emergency storm repairs', p.id); s.finance.ytd.expense += pay.amount; st.funded += pay.amount;
  record(s, { kind: 'storm', title: 'Storm repair money approved', detail: `${money(pay.amount)} for debris, drains and streets.`, causes: [p.causeId], areaIds: p.areaIds, money: -pay.amount, importance: 2 });
}
/** Repairs move every day. Regular crews do a little, and approved money does much more. */
export function dailyRecovery(s: GameState) {
  for (const st of s.storms) {
    if (st.stage === 'closed') continue;
    const age = s.day - st.day; if (st.stage === 'response' && age >= 10) st.stage = 'recovery';
    const rate = 0.0022 + 0.016 * clamp(st.funded / (st.damage * 0.32 || 1), 0, 1.4) + (st.actions.includes('declare') ? 0.0012 : 0);
    for (const a of st.areas) { const was = a.repaired; a.repaired = Math.min(1, a.repaired + rate); const ar = area(s, a.id); ar.roads = clamp(ar.roads + (a.repaired - was) * st.severity * 7, 0, 100); ar.stormwater = clamp(ar.stormwater + (a.repaired - was) * st.severity * 5, 0, 100); a.outage = age > 9 ? 0 : Math.round(a.outage * 0.62); }
    const cause = s.history.find((e) => e.kind === 'storm' && e.day === st.day)?.id ?? null;
    if (age > 45 && age % 30 === 0) for (const a of st.areas) if (a.repaired < 0.6) shiftOpinion(s, a.id, -0.035, 'Storm repairs are dragging on', cause);
    if (age === 75 && st.actions.includes('declare')) { const grant = round(st.damage * (0.1 + roll(s.rng, 'weather') * 0.12), placeOf(s).step); post(s, 'general', grant, 'State disaster repayment (one time)', cause); st.report.push(`The state repaid ${money(grant)}.`); record(s, { kind: 'storm', title: 'State disaster repayment arrives', detail: `${money(grant)}, one time.`, causes: [cause], money: grant, importance: 2 }); }
    if (st.areas.every((a) => a.repaired >= 1)) {
      st.stage = 'closed'; st.report.push(`Repairs took ${age} days. Better drains and planning avoided about ${money(st.avoided)} in damage.`);
      const ev = record(s, { kind: 'storm', title: 'Storm recovery is complete', detail: st.report.at(-1)!, causes: [cause], areaIds: st.areas.map((a) => a.id), importance: 2 });
      if (age < 100) for (const a of st.areas) shiftOpinion(s, a.id, 0.05, 'Storm repairs finished quickly', ev.id);
      interrupt(s, 'notice', 'Storm recovery is complete', `It took ${age} days. Read the after-action review.`, `storm:${st.id}`);
    }
  }
  if (s.storms.length > 30) s.storms.splice(0, s.storms.length - 30);
}
