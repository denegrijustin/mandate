import type { Actor, AssistId, DelegationPolicy, GameState, Payload, Proposal } from './types.ts';
import { EngineError } from './types.ts';
import { hash32 } from './rng.ts';
import { ROLE, rolesFor } from './content/roles.ts';
import { holder, money } from './core.ts';

/** Fingerprint of the material terms. An approval is only good for the exact terms that were approved. */
export const termsHash = (p: Proposal) => hash32(JSON.stringify([p.rev, p.payload, p.oneTime, p.annual, p.source]));

export type Permit = { allowed: true; authority: string; external: 'none' | 'council' } | { allowed: false; reason: string };
const no = (reason: string): Permit => ({ allowed: false, reason });

/** A mayor-elect may line up a team before the term starts. Nobody starts work until it does. */
export const staffingOffice = (s: GameState) => (s.elected?.office === 'mayor' ? 'mayor' : s.office.id);

/** Legal power of the player's current office over a proposed action. Denies by default. */
export function permit(s: GameState, payload: Payload): Permit {
  const mayor = s.office.id === 'mayor';
  switch (payload.kind) {
    case 'appointment': {
      const role = ROLE[payload.roleId];
      if (!role) return no('That position does not exist.');
      if (role.appointer === 'manager') return no(`${role.title} is hired by the city manager. Under the charter, council members and the mayor may not direct city hiring.`);
      if (!rolesFor(staffingOffice(s), !!s.race).some((r) => r.id === role.id)) return no(role.group === 'campaign' ? 'You need an active campaign to hire campaign staff.' : `Only the mayor can fill this position. You are: ${s.office.id}.`);
      if (role.group === 'campaign') return { allowed: true, authority: 'Candidate, own campaign', external: 'none' };
      if (role.appointer === 'player') return { allowed: true, authority: 'Mayor’s Office pilot program (provisional)', external: 'none' };
      return { allowed: true, authority: role.appointer === 'council' ? 'Mayor may put a name forward. The council appoints.' : 'Mayor nominates with council consent (UDO 18.80.020)', external: 'council' };
    }
    case 'project': case 'budget': case 'emergency': case 'metro':
      return mayor ? { allowed: true, authority: 'Mayor places the item on the council agenda', external: 'council' } : no('Only the mayor can put this on the council agenda.');
    case 'routine':
      return mayor ? { allowed: true, authority: 'Mayor’s Office budget (provisional)', external: 'none' } : no('Only the mayor controls the Mayor’s Office budget.');
    case 'decision':
      return s.office.id === 'resident' ? no('You do not hold an office with this decision.') : { allowed: true, authority: 'Powers of your office', external: 'none' };
  }
}
/** Only the player may approve. Staff and system actors are refused here, whatever the UI does. */
export function assertPlayer(actor: Actor, what: string) {
  if (actor !== 'player') throw new EngineError('unauthorized', `${what} needs your own approval. ${actor === 'system' ? 'The game' : 'Staff'} cannot do it for you.`);
}
/** Who a request was approved by. `standing` means a switch the player turned on for that kind of decision. */
export type Approver = Actor | 'standing';
const STANDING: Partial<Record<Proposal['kind'], AssistId>> = { decision: 'answer', appointment: 'hire', budget: 'budget', emergency: 'repairs' };
/** Whether the player switched on standing approval for this kind of request. Projects have none, and reserved items never qualify. */
/** A promise made for money, or the story about one, is personal. The game never answers it for you. */
export const personal = (p: Proposal) => p.payload.kind === 'decision' && /^(deal|story):/.test(p.payload.templateId);
export const standing = (s: GameState, p: Proposal) => { const k = STANDING[p.kind]; return !!k && !personal(p) && s.assist[k] && !p.tagged && !s.retired; };
/** True while the game may still settle it. Anything the player chose, changed or set aside stays with the player. */
export const coveredBy = (s: GameState, p: Proposal) => standing(s, p) && p.status === 'pending' && p.rev === 1 && p.ownerId !== 'player';
/** The player gets a few days to step in first, or one day for storm repairs. */
export const autoDay = (s: GameState, p: Proposal): number | null => (coveredBy(s, p) ? Math.max(s.day + 1, p.created + (p.kind === 'emergency' ? 1 : 3)) : null);
export const DELEGATE_ROLE: Record<DelegationPolicy['category'], string> = { grants: 'council-liaison', studies: 'planning-adviser', events: 'communications' };

/** Whether staff may execute one routine item. The most restrictive rule wins and anything unclear is denied. */
export function delegated(s: GameState, p: Proposal): { ok: true; policy: DelegationPolicy; actor: Actor } | { ok: false; reason: string } {
  if (p.payload.kind !== 'routine') return { ok: false, reason: 'Only routine Mayor’s Office spending can be delegated.' };
  const pay = p.payload, policy = s.policies.find((x) => x.category === pay.category);
  if (!policy || policy.mode !== 'delegate') return { ok: false, reason: 'You have not delegated this.' };
  if (policy.createdBy !== 'player') return { ok: false, reason: 'The policy was not created by you.' };
  if (s.day > policy.expires) return { ok: false, reason: 'Your delegation has expired.' };
  const staff = holder(s, DELEGATE_ROLE[pay.category]);
  if (!staff) return { ok: false, reason: `${ROLE[DELEGATE_ROLE[pay.category]]!.title} is vacant.` };
  if (p.tagged) return { ok: false, reason: 'You reserved this one for yourself.' };
  if (pay.pledgeTo) return { ok: false, reason: 'It keeps a personal promise you made.' };
  if (pay.risk > policy.maxRisk) return { ok: false, reason: 'The risk is above your limit.' };
  if (p.annual > 0) return { ok: false, reason: 'It carries a recurring cost.' };
  const recent = Object.values(s.proposals).filter((q) => q.id !== p.id && q.executionKey && q.payload.kind === 'routine' && q.log.some((l) => l.status === 'completed' && l.day > s.day - 90));
  const sum = (xs: Proposal[]) => xs.reduce((n, q) => n + q.oneTime, 0);
  const sameVendor = sum(recent.filter((q) => q.payload.kind === 'routine' && q.payload.vendor === pay.vendor));
  if (p.oneTime + sameVendor > policy.perItem) return { ok: false, reason: sameVendor ? `With recent payments to ${pay.vendor} it totals ${money(p.oneTime + sameVendor)}, above your ${money(policy.perItem)} limit.` : `It costs more than your ${money(policy.perItem)} limit.` };
  const spent = sum(recent.filter((q) => q.payload.kind === 'routine' && q.payload.category === pay.category && q.approval?.actor.startsWith('staff:')));
  if (spent + p.oneTime > policy.per90Days) return { ok: false, reason: `It would pass your ${money(policy.per90Days)} limit for 90 days.` };
  return { ok: true, policy, actor: `staff:${staff.id}` };
}
