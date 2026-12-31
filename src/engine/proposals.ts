import type { Actor, GameState, Payload, Proposal, ProposalStatus } from './types.ts';
import { placeOf } from './place.ts';
import { EngineError } from './types.ts';
import { assertPlayer, coveredBy, delegated, permit, standing, termsHash, type Approver } from './authority.ts';
import { interrupt, money, newId, record } from './core.ts';
import { nextCouncilDay, nextMonday, toDay } from './calendar.ts';
import { appointmentProblem, executeAppointment } from './staffing.ts';
import { executeEmergency } from './storm.ts';
import { executeProject, projectProblem } from './projects.ts';
import { budgetProblem, executeBudget } from './budget.ts';
import { decisionCost, decisionNeedsCouncil, executeDecision, onDecisionLapse } from './events.ts';
import { callRoll } from './council.ts';
import { executeRoutine, lapseRoutine } from './routine.ts';
import { executeMetro, metroProblem } from './metro.ts';
import { ROLE } from './content/roles.ts';

export const OPEN: ProposalStatus[] = ['pending', 'deferred', 'returned'];
export const isOpen = (p: Proposal) => OPEN.includes(p.status);
export const get = (s: GameState, id: string): Proposal => {
  const p = Object.hasOwn(s.proposals, id) ? s.proposals[id] : undefined;
  if (!p) throw new EngineError('not-found', 'That request no longer exists.');
  return p;
};
export function setStatus(s: GameState, p: Proposal, status: ProposalStatus, note: string) { p.status = status; p.log.push({ day: s.day, status, note }); }
export function audit(s: GameState, p: Proposal, action: string, actor: string, authority: string, note: string) {
  s.audit.push({ id: newId(s, 'aud'), day: s.day, proposalId: p.id, rev: p.rev, hash: termsHash(p), action, actor, authority, note });
}
type New = Pick<Proposal, 'title' | 'summary' | 'ownerId' | 'payload'> & Partial<Proposal>;
export function submit(s: GameState, x: New): Proposal {
  const p: Proposal = {
    id: newId(s, 'req'), rev: 1, kind: x.payload.kind, created: s.day, due: s.day + 21, status: 'pending', oneTime: 0, annual: 0, source: 'None', areaIds: [],
    recommendation: '', dissent: [], evidence: [], risks: [], ifNothing: 'The request expires and nothing happens.', urgent: false, tagged: false,
    approval: null, external: null, startDay: null, executionKey: null, causeId: null, log: [], ...x,
  };
  p.log = [{ day: s.day, status: 'staff-review', note: 'Prepared by staff' }, { day: s.day, status: 'pending', note: 'Waiting for your decision' }];
  s.proposals[p.id] = p;
  if (coveredBy(s, p)) return p;
  if (p.kind === 'decision' && !p.urgent) interrupt(s, 'notice', p.title, 'A decision is waiting for you.', `proposal:${p.id}`);
  if (p.urgent) interrupt(s, 'urgent', p.title, p.ifNothing, `proposal:${p.id}`);
  return p;
}
/** Changes material terms. Any earlier approval stops counting. */
export function revise(s: GameState, p: Proposal, payload: Payload, costs: { oneTime: number; annual: number; summary?: string; title?: string }, note: string, actor: Approver = 'player') {
  if (!['pending', 'deferred', 'returned', 'approved', 'external', 'blocked'].includes(p.status)) throw new EngineError('invalid', 'This request can no longer be changed.');
  p.payload = payload; p.oneTime = costs.oneTime; p.annual = costs.annual; p.rev++;
  if (costs.summary) p.summary = costs.summary;
  if (costs.title) p.title = costs.title;
  p.approval = null; p.external = null; p.startDay = null;
  audit(s, p, 'revised', actor, 'Terms changed', note);
  setStatus(s, p, 'pending', note);
}
/** Reasons the request could not take effect today: funds, eligibility, availability. */
export function problem(s: GameState, p: Proposal): string | null {
  const allowed = permit(s, p.payload);
  if (!allowed.allowed) return allowed.reason;
  const pay = p.payload;
  switch (pay.kind) {
    case 'appointment': return appointmentProblem(s, p, pay);
    case 'project': return projectProblem(s, p);
    case 'budget': return budgetProblem(s, pay.draft);
    case 'metro': return metroProblem(s, p, pay);
    case 'emergency': return pay.source === 'reserves' && s.finance.balances.general - pay.amount < 5_000_000 * placeOf(s).scale ? `Reserves would fall below the ${placeOf(s).olathe ? '$5 million' : money(5_000_000 * placeOf(s).scale)} floor.` : null;
    case 'routine': return s.finance.balances.office < p.oneTime ? 'The Mayor’s Office does not have enough money left.' : null;
    case 'decision': return pay.choice === null ? 'Choose an option first.' : s.finance.balances.office < decisionCost(s, pay).office ? 'The Mayor’s Office does not have enough money left.' : null;
  }
}
function assertReady(s: GameState, id: string, rev: number): Proposal {
  const p = get(s, id);
  if (p.status === 'expired' || (p.due !== null && s.day > p.due && isOpen(p))) throw new EngineError('stale', `“${p.title}” has expired.`);
  if (!isOpen(p)) throw new EngineError('stale', `“${p.title}” is no longer waiting for you. Status: ${p.status}.`);
  if (p.rev !== rev) throw new EngineError('stale', `“${p.title}” changed since you opened it. Review the new terms.`);
  const why = problem(s, p);
  if (why) throw new EngineError(/enough money|floor/i.test(why) ? 'funds' : 'unavailable', why);
  return p;
}
export function approve(s: GameState, actor: Actor, id: string, rev: number, reason = ''): Proposal {
  assertPlayer(actor, 'This');
  const p = assertReady(s, id, rev);
  commitApproval(s, p, actor, reason);
  return p;
}
/** Approves under a switch the player turned on. Refused for anything that switch does not cover. */
export function approveStanding(s: GameState, p: Proposal) {
  if (!standing(s, p)) throw new EngineError('unauthorized', 'This needs your own approval.');
  commitApproval(s, assertReady(s, p.id, p.rev), 'standing', 'Standing approval you switched on');
}
function commitApproval(s: GameState, p: Proposal, actor: Approver, reason: string) {
  const ok = permit(s, p.payload);
  if (!ok.allowed) throw new EngineError('unauthorized', ok.reason);
  p.approval = { rev: p.rev, hash: termsHash(p), actor, authority: ok.authority, scope: `${p.title}, revision ${p.rev}`, day: s.day, reason };
  audit(s, p, 'approved', actor, ok.authority, reason || 'No reason given');
  const needsCouncil = ok.external === 'council' || (p.payload.kind === 'decision' && decisionNeedsCouncil(s, p.payload));
  if (needsCouncil) {
    const day = p.kind === 'emergency' ? s.day + 2 : nextCouncilDay(s.day, p.kind === 'project' ? 16 : 4);
    p.external = { body: `${placeOf(s).name} City Council`, day, vote: null };
    setStatus(s, p, 'external', actor === 'standing' ? 'Approved for you. The council votes next.' : 'You approved it. The council votes next.');
  } else schedule(s, p);
}
/** Approves the listed items together or none of them. Unlisted items stay pending. */
export function approveBatch(s: GameState, actor: Actor, items: { id: string; rev: number }[], expected: { annual: number; oneTime: number }, confirm: boolean) {
  assertPlayer(actor, 'A batch');
  if (!confirm) throw new EngineError('invalid', 'Confirm the list before it is approved.');
  if (!items.length || new Set(items.map((i) => i.id)).size !== items.length) throw new EngineError('invalid', 'Select each request once.');
  const list = items.map((i) => assertReady(s, i.id, i.rev));
  const roles = new Set<string>();
  for (const p of list) {
    if (!batchable(p)) throw new EngineError('unauthorized', `“${p.title}” must be reviewed on its own.`);
    if (p.payload.kind === 'appointment') { if (roles.has(p.payload.roleId)) throw new EngineError('invalid', 'Two people are selected for the same position.'); roles.add(p.payload.roleId); }
  }
  const annual = list.reduce((n, p) => n + p.annual, 0), oneTime = list.reduce((n, p) => n + p.oneTime, 0);
  if (annual !== expected.annual || oneTime !== expected.oneTime) throw new EngineError('stale', 'The costs changed since you reviewed them. Check the new total.');
  if (oneTime > s.finance.balances.office && list.some((p) => p.kind === 'routine')) throw new EngineError('funds', 'Together these cost more than the Mayor’s Office has left.');
  // Commit one at a time so each appointment counts toward the payroll limit of the next.
  for (const p of list) {
    const why = problem(s, p);
    if (why) throw new EngineError('funds', `“${p.title}”: ${why} Nothing in this batch was approved.`);
    commitApproval(s, p, actor, `Batch of ${list.length}`);
  }
  return list;
}
export const batchable = (p: Proposal) => p.kind === 'routine' || (p.payload.kind === 'appointment' && ROLE[p.payload.roleId]?.appointer === 'player');

function schedule(s: GameState, p: Proposal) {
  const pay = p.payload;
  p.startDay = pay.kind === 'appointment' ? (ROLE[pay.roleId]!.group === 'campaign' ? s.day + 1 : Math.max(nextMonday(s.day + 3), s.elected?.office === 'mayor' && s.office.id !== 'mayor' ? s.elected.start : 0)) : pay.kind === 'budget' ? toDay(pay.draft.fy, 1, 1) : s.day + 1;
  setStatus(s, p, 'scheduled', `Takes effect in ${p.startDay - s.day} day${p.startDay - s.day === 1 ? '' : 's'}`);
}
/** Final gate. Rechecks approval, terms, funds and availability, then commits exactly once. */
export function execute(s: GameState, p: Proposal) {
  if (p.executionKey) throw new EngineError('invalid', 'This was already carried out.');
  const ap = p.approval;
  if (!ap || ap.rev !== p.rev || ap.hash !== termsHash(p)) { setStatus(s, p, 'blocked', 'The terms no longer match what you approved.'); audit(s, p, 'blocked', 'system', 'Approval check', 'Approval does not match the current terms'); return; }
  const allowed = permit(s, p.payload);
  if (!allowed.allowed) { setStatus(s, p, 'blocked', allowed.reason); audit(s, p, 'blocked', 'system', 'Authority check', allowed.reason); return; }
  if ((allowed.external === 'council' || (p.payload.kind === 'decision' && decisionNeedsCouncil(s, p.payload))) && !p.external?.vote?.passed) { setStatus(s, p, 'blocked', 'The council has not approved it.'); return; }
  if (ap.actor === 'standing') { if (!standing(s, p)) { p.approval = null; p.external = null; p.startDay = null; setStatus(s, p, 'pending', 'Back to you: you switched this off or reserved it.'); audit(s, p, 'standing approval refused', 'standing', 'Standing approval check', 'No longer switched on'); return; } }
  else if (ap.actor !== 'player') { const d = delegated(s, p); if (!d.ok) { p.approval = null; setStatus(s, p, 'pending', `Back to you: ${d.reason}`); audit(s, p, 'delegation refused', ap.actor, 'Delegation check', d.reason); return; } }
  const why = problem(s, p);
  if (why) {
    setStatus(s, p, 'blocked', why); audit(s, p, 'blocked', 'system', 'Final check', why);
    interrupt(s, 'urgent', `Stopped: ${p.title}`, why, `proposal:${p.id}`); return;
  }
  p.executionKey = `${p.id}@${p.rev}`;
  setStatus(s, p, 'executing', 'Carried out');
  const pay = p.payload;
  if (pay.kind === 'appointment') executeAppointment(s, p, pay);
  else if (pay.kind === 'project') executeProject(s, p);
  else if (pay.kind === 'emergency') executeEmergency(s, p, pay);
  else if (pay.kind === 'budget') executeBudget(s, p, pay.draft);
  else if (pay.kind === 'routine') executeRoutine(s, p, pay);
  else if (pay.kind === 'metro') executeMetro(s, p, pay);
  else executeDecision(s, p, pay);
  audit(s, p, 'executed', ap.actor, ap.authority, `${money(p.oneTime)} once, ${money(p.annual)} a year`);
  // A project keeps executing until construction finishes. Everything else is done.
  if (pay.kind !== 'project') setStatus(s, p, 'completed', 'Done');
}
export function close(s: GameState, p: Proposal, status: 'rejected' | 'expired' | 'withdrawn', actor: string, note: string) {
  setStatus(s, p, status, note); audit(s, p, status, actor, 'Request closed', note);
  if (p.payload.kind === 'decision' && status !== 'withdrawn') onDecisionLapse(s, p, p.payload);
  if (p.payload.kind === 'routine') lapseRoutine(s, p, p.payload);
}
export function dailyProposals(s: GameState) {
  for (const p of Object.values(s.proposals)) {
    if (isOpen(p)) {
      if (p.due !== null && s.day > p.due) { close(s, p, 'expired', 'system', 'The deadline passed with no approval. Nothing was authorized.'); continue; }
      if (p.due === s.day + 1 && p.kind !== 'routine') interrupt(s, 'expiring', `Expires tomorrow: ${p.title}`, p.ifNothing, `proposal:${p.id}`);
      if (p.kind === 'routine' && p.status === 'pending') {
        const d = delegated(s, p);
        if (d.ok) {
          p.approval = { rev: p.rev, hash: termsHash(p), actor: d.actor, authority: `Delegated: up to ${money(d.policy.perItem)} each`, scope: p.title, day: s.day, reason: 'Within your policy' };
          audit(s, p, 'approved', d.actor, 'Delegation policy you set', `Policy ${d.policy.id}`); schedule(s, p);
        }
      }
    } else if (p.status === 'external' && p.external && s.day >= p.external.day && !p.external.vote) {
      const vote = callRoll(s, p); p.external.vote = vote;
      const ev = record(s, { kind: 'vote', title: `Council ${vote.passed ? 'approves' : 'rejects'}: ${p.title}`, detail: `The vote was ${vote.yes} to ${vote.no}. Four yes votes were needed.`, causes: [p.causeId], areaIds: p.areaIds, importance: 2 });
      audit(s, p, vote.passed ? 'council approved' : 'council rejected', 'council', 'Charter: four yes votes', `${vote.yes} to ${vote.no}`);
      interrupt(s, 'result', `${vote.passed ? 'Passed' : 'Failed'} ${vote.yes}–${vote.no}: ${p.title}`, vote.passed ? 'The council agreed. Work can begin.' : 'The council said no. You can revise it and try again.', `proposal:${p.id}`);
      p.causeId = ev.id;
      if (vote.passed) schedule(s, p); else setStatus(s, p, 'rejected', `The council voted ${vote.yes} to ${vote.no}.`);
    } else if (p.status === 'scheduled' && p.startDay !== null && s.day >= p.startDay) execute(s, p);
    else if (p.status === 'completed' && p.log.at(-1)!.day <= s.day - 30) { setStatus(s, p, 'audited', 'Records reviewed'); }
  }
  // Keep the audit trail but drop old closed requests so long careers stay small.
  const old = Object.values(s.proposals).filter((p) => ['audited', 'rejected', 'expired', 'withdrawn'].includes(p.status) && p.log.at(-1)!.day < s.day - 720);
  for (const p of old) delete s.proposals[p.id];
  if (s.audit.length > 2500) s.audit.splice(0, 500);
}
