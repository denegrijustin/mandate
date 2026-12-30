import type { Actor, GameState, HirePriority, Payload, Person, Proposal, TraitId } from './types.ts';
import { placeOf, salaryStep } from './place.ts';
import { EngineError } from './types.ts';
import { ROLE, rolesFor } from './content/roles.ts';
import { estimate, interrupt, learn, money, news, post, record, round } from './core.ts';
import { clamp, peek, roll } from './rng.ts';
import { buildPool, salaryRange } from './people.ts';
import { assertPlayer, permit, staffingOffice } from './authority.ts';
import { audit, close, isOpen, revise, submit } from './proposals.ts';
type Appointment = Extract<Payload, { kind: 'appointment' }>;

export const payroll = (s: GameState, group: 'campaign' | 'mayor') =>
  Object.values(s.seats).filter((x) => x.personId && ROLE[x.roleId]!.group === group).reduce((n, x) => n + x.salary, 0);
/** Salaries already approved but not started. They count against the limit so approvals cannot stack past it. */
const committed = (s: GameState, group: string, except?: string) => Object.values(s.proposals)
  .filter((p) => p.id !== except && p.payload.kind === 'appointment' && ['approved', 'external', 'scheduled'].includes(p.status) && ROLE[p.payload.roleId]!.group === group).reduce((n, p) => n + p.annual, 0);
export const PAYROLL_CAP = 760_000;
export const payrollCap = (s: GameState) => placeOf(s).payrollCap;

export function openSeats(s: GameState) {
  for (const r of rolesFor(staffingOffice(s), !!s.race)) if (!s.seats[r.id]) s.seats[r.id] = { roleId: r.id, personId: null, salary: 0, since: null, interim: false, pool: buildPool(s, r.id), priority: 'balance', rejected: [] };
}
export const available = (s: GameState, roleId: string): Person[] => {
  const seat = s.seats[roleId];
  return seat ? seat.pool.filter((id) => !seat.rejected.includes(id)).map((id) => s.people[id]!).filter((p) => p && p.status === 'available') : [];
};
export const PRIORITY_TEXT: Record<HirePriority, string> = { balance: 'a balance of strengths', competence: 'skill at the job', integrity: 'integrity', loyalty: 'loyalty', experience: 'experience', cost: 'lower cost' };
/** Ranks candidates from what the office can know. True ability is never used here. */
export function rank(s: GameState, roleId: string): { person: Person; score: number; why: string }[] {
  const role = ROLE[roleId]!, pr = s.seats[roleId]?.priority ?? 'balance', [lo, hi] = salaryRange(s, roleId);
  return available(s, roleId).map((person) => {
    const w: Partial<Record<TraitId, number>> = { ...role.weights };
    if (pr !== 'balance' && pr !== 'cost') w[pr] = (w[pr] ?? 0) + 6;
    const ks = Object.entries(w) as [TraitId, number][];
    let score = ks.reduce((n, [k, v]) => n + estimate(s, person, k).value * v, 0) / ks.reduce((n, [, v]) => n + v, 0);
    if (hi > lo) score -= ((person.ask - lo) / (hi - lo)) * (pr === 'cost' ? 45 : 7);
    if (person.conflict && person.conflictKnown) score -= 12;
    score += person.relationship * 8;
    const best = ks.map(([k]) => ({ k, v: estimate(s, person, k).value })).sort((a, b) => b.v - a.v)[0]!;
    return { person, score, why: `Strongest on ${best.k} (about ${best.v}) at ${person.ask ? money(person.ask) : 'no salary'}.` };
  }).sort((a, b) => b.score - a.score || (a.person.id < b.person.id ? -1 : 1));
}
const openFor = (s: GameState, roleId: string) => Object.values(s.proposals).find((p) => p.payload.kind === 'appointment' && p.payload.roleId === roleId && (isOpen(p) || ['approved', 'external', 'scheduled', 'blocked'].includes(p.status)));

export function appointmentProblem(s: GameState, p: Proposal, pay: Appointment): string | null {
  const role = ROLE[pay.roleId]!, seat = s.seats[pay.roleId], person = s.people[pay.personId];
  if (!seat || !person) return 'That candidate is no longer in the search.';
  if (seat.personId) return `${role.title} is already filled.`;
  if (person.status !== 'available') return `${person.name} is no longer available.`;
  if (!Number.isInteger(pay.salary) || pay.salary < person.floor) return `${person.name} will not accept ${money(pay.salary)}.`;
  if (role.group === 'mayor' && payroll(s, 'mayor') + committed(s, 'mayor', p.id) + pay.salary > payrollCap(s)) return `This would pass the ${money(payrollCap(s))} Mayor’s Office payroll limit.`;
  if (role.group === 'campaign') {
    const month = (payroll(s, 'campaign') + committed(s, 'campaign', p.id) + pay.salary) / 12;
    if (s.finance.balances.campaign < month) return 'Not enough money: the campaign cannot cover one month of pay.';
  }
  return null;
}
function propose(s: GameState, roleId: string, person: Person, salary: number, by: 'you' | 'staff', interim = false): Proposal {
  const role = ROLE[roleId]!, list = rank(s, roleId), alt = list.find((x) => x.person.id !== person.id);
  const pay: Appointment = { kind: 'appointment', roleId, personId: person.id, salary, interim };
  const ok = permit(s, pay);
  if (!ok.allowed) throw new EngineError('unauthorized', ok.reason);
  return submit(s, {
    title: `${interim ? 'Interim ' : ''}${role.title}: ${person.name}`, summary: `${person.bio} ${person.name} ${person.objective}.`, ownerId: by === 'you' ? 'player' : 'staff', payload: pay,
    annual: salary, source: role.group === 'campaign' ? 'Campaign account' : role.group === 'council' ? 'General fund' : salary ? 'Mayor’s Office budget' : 'Unpaid', due: s.day + 30,
    recommendation: by === 'you' ? 'You chose this person yourself.' : `Ranked first for ${PRIORITY_TEXT[s.seats[roleId]!.priority]}. ${list.find((x) => x.person.id === person.id)?.why ?? ''}`,
    dissent: alt ? [`${alt.person.name} is the closest alternative. ${alt.why}`] : ['There is no other candidate in this search.'],
    evidence: [`Confidence in these ratings is ${Math.round(person.confidence * 100)}%. An interview would raise it.`],
    risks: [person.conflictKnown && person.conflict ? person.conflict : person.confidence < 0.7 ? 'No full background check yet. A conflict could surface later.' : 'No known conflicts.'],
    ifNothing: `The position stays vacant. ${role.effect ? `You go without: ${role.effect.toLowerCase()}.` : ''}`,
  });
}
/** Prepares recommendations only. It never appoints anyone. */
export function autofill(s: GameState, roleIds?: string[]): { made: number; none: string[] } {
  openSeats(s);
  const none: string[] = []; let made = 0;
  for (const role of rolesFor(staffingOffice(s), !!s.race)) {
    if (roleIds && !roleIds.includes(role.id)) continue;
    if (s.seats[role.id]!.personId || openFor(s, role.id)) continue;
    const top = rank(s, role.id)[0];
    if (!top) { none.push(role.title); continue; }
    propose(s, role.id, top.person, top.person.ask, 'staff'); made++;
  }
  return { made, none };
}
export function select(s: GameState, actor: Actor, roleId: string, personId: string, salary?: number, interim = false): Proposal {
  assertPlayer(actor, 'Choosing a candidate');
  const role = ROLE[roleId];
  if (!role) throw new EngineError('not-found', 'That position does not exist.');
  if (role.appointer === 'manager') throw new EngineError('unauthorized', `${role.title} is hired by the city manager, not by you.`);
  openSeats(s);
  if (!s.seats[roleId]) throw new EngineError('unauthorized', 'Your office cannot fill that position.');
  const person = available(s, roleId).find((p) => p.id === personId);
  if (!person) throw new EngineError('unavailable', 'That person is not available for this position.');
  const old = openFor(s, roleId);
  if (old && !isOpen(old)) throw new EngineError('invalid', 'An appointment for this position is already moving forward.');
  if (old) close(s, old, 'withdrawn', 'player', `You chose ${person.name} instead.`);
  return propose(s, roleId, person, salary ?? person.ask, 'you', interim);
}
export function interview(s: GameState, personId: string): string {
  const p = s.people[personId];
  if (!p || p.status !== 'available') throw new EngineError('unavailable', 'That person is not available to interview.');
  if (s.player.attention < 1) throw new EngineError('limit', 'You have no meetings left this week. They reset on Monday.');
  if (p.confidence >= 0.95) throw new EngineError('invalid', 'You already know this candidate well.');
  s.player.attention--;
  p.confidence = Math.min(0.97, p.confidence + 0.3 + peek(s.seed, `iv/${p.id}`) * 0.1); p.relationship = clamp(p.relationship + 0.08, -1, 1);
  let extra = '';
  if (p.conflict && !p.conflictKnown) { p.conflictKnown = true; extra = ` The background check found something: ${p.conflict}`; }
  learn(s, 'administration', 0.3);
  return `You interviewed ${p.name}. Ratings are now ${Math.round(p.confidence * 100)}% certain.${extra}`;
}
/** Changing pay makes a new revision, so an earlier approval no longer counts. */
export function renegotiate(s: GameState, p: Proposal, pay: Appointment, next: Payload) {
  if (next.kind !== 'appointment' || next.roleId !== pay.roleId || next.personId !== pay.personId) throw new EngineError('invalid', 'To pick someone else, choose them from the search.');
  const person = s.people[pay.personId]!, salary = round(next.salary, 500);
  if (!Number.isFinite(salary) || salary < 0 || salary > 400_000) throw new EngineError('invalid', 'Enter a realistic salary.');
  if (salary < person.floor) {
    person.relationship -= 0.12; person.floor = round(person.floor * 1.01, 500);
    if (roll(s.rng, 'people') < 0.3) { person.status = 'withdrawn'; close(s, p, 'withdrawn', person.id, `${person.name} withdrew after the offer.`); return `${person.name} was insulted by the offer and withdrew. The position is still open.`; }
    return `${person.name} turned down ${money(salary)} but is still interested.`;
  }
  revise(s, p, { ...pay, salary }, { oneTime: 0, annual: salary }, `Salary changed to ${money(salary)}`);
  return `${person.name} would accept ${money(salary)}. Approve the new terms to continue.`;
}
export function executeAppointment(s: GameState, p: Proposal, pay: Appointment) {
  const seat = s.seats[pay.roleId]!, person = s.people[pay.personId]!, role = ROLE[pay.roleId]!;
  Object.assign(seat, { personId: person.id, salary: pay.salary, since: s.day, interim: pay.interim });
  person.status = 'employed'; person.confidence = Math.min(0.97, person.confidence + 0.1);
  person.morale = clamp(60 + (pay.salary >= person.ask ? 15 : 0) + person.relationship * 15, 20, 95);
  person.employment.push({ roleId: role.id, from: s.day, to: null });
  const ev = record(s, { kind: 'staff', title: `${person.name} becomes ${role.title.toLowerCase()}`, detail: `Approved by you on revision ${p.rev}.`, causes: [p.causeId], money: -pay.salary });
  if (role.group !== 'campaign') news(s, 'ledger', `Mayor adds ${person.name} as ${role.title.toLowerCase()}`, `${person.bio}`, ev.id);
}
export function vacate(s: GameState, roleId: string, why: string, reason: 'dismissed' | 'resigned' | 'ended') {
  const seat = s.seats[roleId], person = seat?.personId ? s.people[seat.personId] : null;
  if (!seat || !person) return;
  const job = person.employment.at(-1); if (job) job.to = s.day;
  person.status = reason === 'ended' ? 'available' : 'elsewhere';
  if (reason === 'dismissed') { person.relationship = clamp(person.relationship - 0.7, -1, 1); person.traits.loyalty = Math.max(5, person.traits.loyalty - 30); }
  Object.assign(seat, { personId: null, salary: 0, since: null, interim: false, pool: reason === 'ended' ? seat.pool : buildPool(s, roleId), rejected: [] });
  record(s, { kind: 'staff', title: `${person.name} leaves as ${ROLE[roleId]!.title.toLowerCase()}`, detail: why, importance: 2 });
}
export function dismiss(s: GameState, actor: Actor, roleId: string): string {
  assertPlayer(actor, 'A dismissal');
  const role = ROLE[roleId], seat = s.seats[roleId];
  if (!role || role.appointer === 'manager') throw new EngineError('unauthorized', 'The city manager decides that, not you.');
  if (!seat?.personId) throw new EngineError('invalid', 'That position is already vacant.');
  if (role.appointer !== 'player') throw new EngineError('unauthorized', role.appointer === 'council' ? 'Only the full council can remove the internal auditor.' : 'Planning commissioners serve a fixed term.');
  const person = s.people[seat.personId]!, severance = Math.round(seat.salary / 12);
  post(s, role.group === 'campaign' ? 'campaign' : 'office', -severance, `Severance for ${person.name}`);
  vacate(s, roleId, 'You ended the appointment and paid one month of severance.', 'dismissed');
  for (const x of Object.values(s.seats)) if (x.personId) s.people[x.personId]!.morale -= 6;
  return `${person.name} has left. One month of severance (${money(severance)}) was paid.`;
}
export function raise(s: GameState, actor: Actor, roleId: string, salary: number): string {
  assertPlayer(actor, 'A raise');
  const seat = s.seats[roleId], role = ROLE[roleId];
  if (!seat?.personId || !role || role.appointer !== 'player') throw new EngineError('unauthorized', 'You do not set that salary.');
  const next = round(salary, salaryStep(s));
  if (!(next > seat.salary) || next > 400_000) throw new EngineError('invalid', 'A raise must be higher than the current salary.');
  if (role.group === 'mayor' && payroll(s, 'mayor') + committed(s, 'mayor') - seat.salary + next > payrollCap(s)) throw new EngineError('funds', 'That would pass the payroll limit.');
  const person = s.people[seat.personId]!, up = next / Math.max(1, seat.salary) - 1;
  seat.salary = next; person.morale = clamp(person.morale + 8 + up * 120, 0, 98); person.relationship = clamp(person.relationship + 0.1, -1, 1);
  return `${person.name} now earns ${money(next)}.`;
}
export function reopen(s: GameState, roleId: string): string {
  const seat = s.seats[roleId], role = ROLE[roleId];
  if (!seat || !role || seat.personId) throw new EngineError('invalid', 'You can only search again for a vacant position.');
  const until = s.cooldowns[`search/${roleId}`] ?? 0;
  if (s.day < until) throw new EngineError('limit', `A new search can start in ${until - s.day} days.`);
  const p = openFor(s, roleId);
  if (p && !isOpen(p)) throw new EngineError('invalid', 'An appointment for this position is already moving forward.');
  if (p) close(s, p, 'withdrawn', 'player', 'You reopened the search.');
  seat.pool = buildPool(s, roleId); seat.rejected = []; s.cooldowns[`search/${roleId}`] = s.day + 21;
  return `The search for ${role.title.toLowerCase()} is open again. ${seat.pool.length} people applied.`;
}
/** Trusted people from the campaign may ask to follow you into office. They still need your approval. */
export function rememberInnerCircle(s: GameState) { s.innerCircle = Object.values(s.seats).filter((x) => x.personId && ROLE[x.roleId]!.group === 'campaign').map((x) => ({ personId: x.personId!, from: x.roleId })); }
export function inviteInnerCircle(s: GameState) {
  const map: Record<string, string> = { 'campaign-manager': 'chief-of-staff', 'field-director': 'council-liaison', 'campaign-comms': 'communications', pollster: 'budget-adviser' };
  for (const { personId, from } of s.innerCircle) {
    const p = s.people[personId], to = map[from], target = to ? s.seats[to] : undefined;
    if (!p || !to || !target || target.personId || p.status !== 'available' || p.morale < 45) continue;
    const [lo, hi] = salaryRange(s, to), step = salaryStep(s);
    p.ask = round(lo + (hi - lo) * 0.45, step); p.floor = round(p.ask * 0.88, step); p.relationship = clamp(p.relationship + 0.3, -1, 1); p.confidence = Math.max(p.confidence, 0.85); p.traits.loyalty = Math.min(97, p.traits.loyalty + 12);
    target.pool.push(p.id);
  }
  s.innerCircle = [];
}
export function endCampaignStaff(s: GameState) { for (const r of Object.values(ROLE)) if (r.group === 'campaign') { vacate(s, r.id, 'The campaign ended.', 'ended'); delete s.seats[r.id]; } dropOrphans(s); }
export function endOfficeStaff(s: GameState) { for (const r of Object.values(ROLE)) if (r.group === 'mayor' || r.group === 'council') { vacate(s, r.id, 'You left the office.', 'ended'); delete s.seats[r.id]; } dropOrphans(s); }
function dropOrphans(s: GameState) { for (const p of Object.values(s.proposals)) if (p.payload.kind === 'appointment' && !s.seats[p.payload.roleId] && (isOpen(p) || ['approved', 'external', 'scheduled', 'blocked'].includes(p.status))) close(s, p, 'withdrawn', 'system', 'The position ended.'); }

export function weeklyStaff(s: GameState) {
  for (const seat of Object.values(s.seats)) {
    if (seat.personId) {
      const p = s.people[seat.personId]!, vac = Object.values(s.seats).filter((x) => !x.personId).length;
      p.morale = clamp(p.morale + (p.relationship * 1.2) - 0.35 - vac * 0.05 + (roll(s.rng, 'people') - 0.45) * 2.2, 0, 98); p.confidence = Math.min(0.97, p.confidence + 0.01);
      if (p.morale < 22 && roll(s.rng, 'people') < 0.18) {
        const title = ROLE[seat.roleId]!.title; vacate(s, seat.roleId, 'Low morale and long hours. They resigned.', 'resigned');
        interrupt(s, 'urgent', `${p.name} resigned`, `${title} is now vacant. Nobody is appointed until you approve someone.`, 'team');
      } else if (p.conflict && !p.conflictKnown && roll(s.rng, 'people') < 0.004) {
        p.conflictKnown = true; const ev = record(s, { kind: 'staff', title: `Reporters find a conflict involving ${p.name}`, detail: p.conflict, importance: 2 });
        news(s, 'ledger', `Questions over city hall aide ${p.name}`, p.conflict, ev.id); interrupt(s, 'notice', `Conflict found: ${p.name}`, p.conflict, 'team');
      }
    } else for (const id of [...seat.pool]) {
      const p = s.people[id]; if (!p || p.status !== 'available' || roll(s.rng, 'people') > 0.022) continue;
      p.status = 'elsewhere';
      const prop = Object.values(s.proposals).find((q) => q.payload.kind === 'appointment' && q.payload.personId === id && (isOpen(q) || ['approved', 'external', 'scheduled'].includes(q.status)));
      if (prop) { close(s, prop, 'withdrawn', id, `${p.name} took another job.`); interrupt(s, 'urgent', `${p.name} withdrew`, `The ${ROLE[seat.roleId]!.title.toLowerCase()} position is still open. No one was put in their place.`, 'team'); }
    }
  }
  // Forget people who no longer matter, so long careers stay small.
  const keep = new Set(Object.values(s.seats).flatMap((x) => [...x.pool, x.personId ?? '']).concat(Object.values(s.proposals).map((p) => (p.payload.kind === 'appointment' ? p.payload.personId : '')), s.race?.candidates.map((c) => c.formerAideId ?? '') ?? []));
  for (const p of Object.values(s.people)) if (!keep.has(p.id) && !p.employment.length) delete s.people[p.id];
}
export function rejectAppointment(s: GameState, p: Proposal, pay: Appointment) { const seat = s.seats[pay.roleId]; if (seat && !seat.rejected.includes(pay.personId)) seat.rejected.push(pay.personId); audit(s, p, 'candidate rejected', 'player', 'Your decision', 'Not replaced automatically'); }
