import type { CouncilMember, GameState, Proposal, RollCall } from './types.ts';
import { placeOf } from './place.ts';
import { EngineError } from './types.ts';
import { clamp, normal } from './rng.ts';
import { area, learn, money, record, shiftOpinion, skill, staffEffect } from './core.ts';
import { DEPTS } from './content/scenario.ts';
import { rank } from './staffing.ts';
import { templateOf } from './events.ts';
import { pledge, submitPledge } from './routine.ts';
import { projectedRevenue } from './budget.ts';
import { metWith } from './field.ts';
import { MEASURE } from './content/metro.ts';

/** A member's leaning before any last-minute doubt, with the main reasons. Above zero means yes. */
export function leaning(s: GameState, m: CouncilMember, p: Proposal): { score: number; reasons: { text: string; v: number }[] } {
  const r: { text: string; v: number }[] = [];
  const add = (v: number, plus: string, minus: string) => { if (Math.abs(v) > 0.02) r.push({ text: v > 0 ? plus : minus, v }); };
  add(m.relationship * 0.45, 'Trusts you', 'Does not trust you');
  add(m.commitments[p.id] ?? 0, 'Gave you a commitment', 'Resented the pressure');
  add(staffEffect(s, 'council-liaison', 'communication') * 0.12, 'Was well briefed by your liaison', '');
  const pay = p.payload, fiscal = -m.position.tax, inWard = (id: string) => m.ward !== null && placeOf(s).wards[id] === m.ward;
  const homeMood = p.areaIds.filter(inWard).map((id) => { const a = area(s, id); return Object.values(a.approval).reduce((x, y) => x + y, 0) / 5; });
  switch (pay.kind) {
    case 'project': {
      const t = pay.terms, share = p.oneTime / Math.max(1, s.finance.balances.general);
      add(m.position.growth * 0.5, 'Wants the city to grow', 'Worries about too much growth');
      add(-Math.max(0, fiscal + 0.35) * share * 1.9, '', `Thinks ${money(p.oneTime)} from the city is too much`);
      if (t.financing === 'bonds') add(-(fiscal + 0.2) * 0.22, 'Is comfortable borrowing', 'Dislikes new debt');
      if (t.financing === 'tif') add(-m.neighborhoods * 0.18, '', 'Objects to giving up future tax revenue');
      add((t.community - 0.1) * m.neighborhoods * 2, 'Likes the community benefits', 'Wants more for the community');
      if (homeMood.length) add(0.12 + homeMood[0]! * 0.5, 'The project helps their ward', 'Their ward is unhappy with you');
      if (t.template === 'stormworks') add(0.3, 'Sees drainage as basic upkeep', '');
      break;
    }
    case 'emergency':
      add(0.55, 'Residents need help now', '');
      add(-Math.max(0, fiscal) * (pay.amount / (14_000_000 * placeOf(s).scale)), '', 'Thinks the request is too large');
      if (homeMood.length) add(0.3, 'Their ward was hit', '');
      break;
    case 'budget': {
      const cur = s.finance.budget, mill = pay.draft.mill / cur.mill - 1;
      add(0.2, 'Wants a budget passed on time', '');
      add(mill > 0 ? -(fiscal + 0.55) * mill * 7 : (fiscal + 0.1) * -mill * 5, mill > 0 ? 'Accepts the higher rate' : 'Likes the lower rate', mill > 0 ? 'Opposes the higher tax rate' : 'Fears losing services');
      for (const d of ['police', 'fire', 'streets', 'parks', 'emergency'] as const) {
        const ch = pay.draft.depts[d] / cur.depts[d] - 1.03;
        if (Math.abs(ch) > 0.02) add(ch * (d === 'police' || d === 'fire' ? 1 + m.safety * 2.5 : d === 'parks' ? 1 + m.neighborhoods : 1.4), `Likes more for ${DEPTS[d].name.toLowerCase()}`, `Objects to less for ${DEPTS[d].name.toLowerCase()}`);
      }
      const gap = Object.values(pay.draft.depts).reduce((a, b) => a + b, 0) - projectedRevenue(s, pay.draft.mill);
      add(-clamp(gap / (9_000_000 * placeOf(s).scale), -0.3, 1.6) * (0.5 + Math.max(0, fiscal)), 'Likes the balanced plan', 'Will not spend more than the city takes in');
      break;
    }
    case 'appointment': {
      const x = rank(s, pay.roleId).find((y) => y.person.id === pay.personId);
      add(((x?.score ?? 50) - 54) / 40, 'Thinks the nominee is qualified', 'Doubts the nominee’s qualifications');
      if (x?.person.conflict && x.person.conflictKnown) add(-0.45, '', 'Is troubled by a conflict of interest');
      add(0.15, 'Gives you the benefit of the doubt', '');
      break;
    }
    case 'decision': {
      const o = templateOf(pay.templateId, s)?.options.find((y) => y.id === pay.choice);
      add(0.12, 'Sees it as reasonable', '');
      if (o?.stance) { add(o.stance.tax * m.position.tax * 0.8, 'Agrees on spending', 'Disagrees on spending'); add(o.stance.growth * m.position.growth * 0.8, 'Agrees on growth', 'Disagrees on growth'); }
      break;
    }
    case 'metro': {
      const share = p.oneTime / Math.max(1, s.finance.balances.general);
      if (pay.act === 'bid') { add(0.12 + m.position.growth * 0.35, 'Wants the jobs', 'Has doubts about chasing employers'); add(-Math.max(0, fiscal + 0.4) * share * 1.6, '', `Thinks ${money(p.oneTime)} is too much`); if (pay.offer.clawback) add(0.12, 'Likes the repayment terms', ''); if (homeMood.length) add(0.12, 'It would open in their ward', ''); }
      if (pay.act === 'join') { const d = MEASURE[pay.measure]!; add(0.12, 'Sees the sense in working together', ''); add(d.stance.tax * m.position.tax * 0.7, 'Agrees on spending', 'Does not want the new cost'); add(d.stance.growth * m.position.growth * 0.6, 'Agrees on growth', 'Disagrees on growth'); if (pay.measure === 'crews') add(m.safety * 0.3, 'Puts safety first', ''); if (pay.measure === 'watershed') add(m.neighborhoods * 0.2, 'Has seen basements flood', ''); }
      if (pay.act === 'stadium') { add(m.position.growth * 0.45 + 0.06, 'Wants the team', 'Doubts the team is worth it'); add(-Math.max(0, fiscal + 0.45) * pay.terms.publicShare * 0.8, '', 'Objects to public money for a stadium'); add((pay.terms.years - 25) * 0.012, 'Likes the long lease', 'Thinks the lease is too short'); if (pay.terms.upkeep === 'public') add(-0.12, '', 'Fears the upkeep bill'); }
      break;
    }
    case 'routine': break;
  }
  return { score: r.reduce((n, x) => n + x.v, 0), reasons: r.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)) };
}

export function callRoll(s: GameState, p: Proposal): RollCall {
  const raw = s.council.map((m) => {
    const l = leaning(s, m, p), final = l.score + normal(s.rng, 'council', 0, 0.16), aye = final > 0;
    return { memberId: m.id, aye, margin: Math.abs(final), reason: l.reasons.find((x) => x.v > 0 === aye)?.text ?? (aye ? 'Found no strong reason to object' : 'Was not convinced') };
  });
  // The mayor is a voting member. Your approval of the item is your yes vote.
  const yes = raw.filter((v) => v.aye).length + 1, no = raw.length + 1 - yes, passed = yes >= 4;
  const close = Math.abs(yes - 3.5) < 1.6;
  const votes = raw.map(({ margin, ...v }) => ({ ...v, pivotal: close && v.aye === passed && margin < 0.3 }));
  for (const m of s.council) { const v = votes.find((x) => x.memberId === m.id)!; m.relationship = clamp(m.relationship + (v.aye ? 0.015 : -0.01), -1, 1); delete m.commitments[p.id]; }
  return { yes, no, needed: 4, passed, votes };
}
export const LEAN = (score: number) => (score > 0.32 ? 'Likely yes' : score > 0.08 ? 'Leaning yes' : score > -0.08 ? 'Undecided' : score > -0.32 ? 'Leaning no' : 'Likely no');

export function meet(s: GameState, memberId: string, p: Proposal | null, approach: 'listen' | 'persuade' | 'pledge'): string {
  const m = s.council.find((x) => x.id === memberId);
  if (!m) throw new EngineError('not-found', 'That council member is not serving.');
  if (s.office.id !== 'mayor') throw new EngineError('unauthorized', 'Only the mayor schedules these meetings.');
  if (s.player.attention < 1) throw new EngineError('limit', 'You have no meetings left this week. They reset on Monday.');
  if (approach !== 'listen') {
    if (!p || !['pending', 'deferred', 'external'].includes(p.status) || (p.external && p.external.vote)) throw new EngineError('invalid', 'Pick a request that is still waiting for a vote.');
    if ((m.commitments[p.id] ?? 0) !== 0) throw new EngineError('limit', `${m.name} has already given an answer on this.`);
  }
  metWith(s, m.id);
  if (approach === 'listen') { s.player.attention--; m.relationship = clamp(m.relationship + 0.09, -1, 1); return `You listened to ${m.name}. The relationship is a little warmer.`; }
  if (approach === 'persuade') {
    s.player.attention--;
    const power = 0.02 + skill(s, 'negotiation') * 0.38 + m.relationship * 0.2 + normal(s.rng, 'council', 0, 0.1);
    m.commitments[p!.id] = clamp(power, -0.15, 0.5); learn(s, 'negotiation', 1);
    return power > 0.18 ? `${m.name} came away more open to it.` : power > 0.02 ? `${m.name} heard you out but made no promise.` : `${m.name} did not like being pushed.`;
  }
  submitPledge(s, m); s.player.attention--; m.commitments[p!.id] = 0.42;
  return `${m.name} will support it in return for a neighborhood grant in their area. The ${money(pledge(s))} request is in your inbox and still needs your approval.`;
}
export function brokenPledge(s: GameState, memberId: string) {
  const m = s.council.find((x) => x.id === memberId); if (!m) return;
  m.relationship = clamp(m.relationship - 0.4, -1, 1); s.player.skills.trust = Math.max(0, s.player.skills.trust - 3);
  const ev = record(s, { kind: 'politics', title: `You broke a promise to ${m.name}`, detail: 'The neighborhood grant you offered was never approved.', importance: 2 });
  shiftOpinion(s, null, -0.01, 'A broken promise to a council member', ev.id);
}
