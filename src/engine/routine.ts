import type { CouncilMember, GameState, Payload, Proposal, RoutineCategory } from './types.ts';
import { areaName, payCash, placeOf } from './place.ts';
import { money, post, record, round, shiftOpinion, holder } from './core.ts';
import { clamp, int, pick, roll } from './rng.ts';
import { submit } from './proposals.ts';
import { isQuiet } from './pace.ts';
import { brokenPledge } from './council.ts';
import { DELEGATE_ROLE } from './authority.ts';
import { EngineError } from './types.ts';
type Routine = Extract<Payload, { kind: 'routine' }>;

const ITEMS: Record<RoutineCategory, { vendor: string; title: string; why: string; lo: number; hi: number }[]> = {
  grants: [
    { vendor: 'Little Library Builders', title: 'Little libraries', why: 'Six book boxes on school walking routes.', lo: 3_000, hi: 8_000 },
    { vendor: 'Creekside Volunteers', title: 'Creek cleanup supplies', why: 'Bags, waders and hauling for a weekend cleanup.', lo: 2_000, hi: 9_000 },
    { vendor: 'Block Party Fund', title: 'Neighborhood block parties', why: 'Permits and barricades for summer events.', lo: 4_000, hi: 12_000 },
    { vendor: 'Rides for Seniors', title: 'Rides for older residents', why: 'Three months of rides to medical visits.', lo: 8_000, hi: 22_000 },
  ],
  studies: [
    { vendor: 'Flint Hills Survey Group', title: 'Traffic count study', why: 'Fresh counts at five busy crossings.', lo: 9_000, hi: 28_000 },
    { vendor: 'Tallgrass Engineering', title: 'Drainage inspection', why: 'Camera inspection of older storm drains.', lo: 12_000, hi: 30_000 },
    { vendor: 'Prairie Housing Lab', title: 'Rent and vacancy survey', why: 'Better housing numbers for the next budget.', lo: 7_000, hi: 18_000 },
  ],
  events: [
    { vendor: 'Old Settlers Stagehands', title: 'Festival stage and sound', why: 'Equipment for a downtown weekend.', lo: 5_000, hi: 16_000 },
    { vendor: 'Common Ground Printing', title: 'Town hall mailer', why: 'Invites residents to an open session with you.', lo: 4_000, hi: 11_000 },
  ],
};
/** In a quiet stretch these come together, once a season. */
export function weeklyRoutine(s: GameState) { if (s.office.id === 'mayor' && !isQuiet(s) && roll(s.rng, 'routine') <= 0.4) request(s); }
export function seasonRoutine(s: GameState) { if (s.office.id === 'mayor') for (let i = 0; i < 3; i++) request(s); }
function request(s: GameState) {
  if (Object.values(s.proposals).filter((p) => p.kind === 'routine' && p.status === 'pending').length >= 4) return;
  const category = pick(s.rng, 'routine', ['grants', 'studies', 'events'] as const), it = pick(s.rng, 'routine', ITEMS[category]);
  const amount = payCash(s, round(int(s.rng, 'routine', it.lo, it.hi), 100)), areaId = pick(s.rng, 'routine', s.areas).id, risk = int(s.rng, 'routine', 5, 45);
  const policy = s.policies.find((x) => x.category === category), staff = holder(s, DELEGATE_ROLE[category]);
  submit(s, {
    title: `${it.title}, ${areaName(s, areaId)}`, summary: it.why, ownerId: 'staff', oneTime: amount, source: 'Mayor’s Office budget', areaIds: [areaId], due: s.day + 28,
    payload: { kind: 'routine', category, vendor: it.vendor, amount, risk, areaId, pledgeTo: null },
    recommendation: policy?.mode === 'personal' ? 'You asked to handle this category yourself, so staff made no recommendation.' : `${staff ? staff.name : 'Acting staff'} suggests ${risk > 32 ? 'a closer look before approving' : 'approving'}.`,
    evidence: [`Vendor: ${it.vendor}. Risk score ${risk} of 100.`], risks: [risk > 32 ? 'The vendor is new to city work.' : 'Low risk.'], ifNothing: 'The request lapses. Neighbors may be a little disappointed.',
  });
}
export const pledge = (s: GameState) => payCash(s, 40_000);
export function submitPledge(s: GameState, m: CouncilMember) {
  if (s.finance.balances.office < pledge(s)) throw new EngineError('funds', 'The Mayor’s Office does not have ' + money(pledge(s)) + ' to pledge.');
  const a = s.areas.find((x) => placeOf(s).wards[x.id] === m.ward) ?? s.areas[0]!;
  submit(s, {
    title: `Promised grant, ${areaName(s, a.id)}`, summary: `You offered ${m.name} a neighborhood grant.`, ownerId: 'player', oneTime: pledge(s), source: 'Mayor’s Office budget', areaIds: [a.id], due: s.day + 60,
    payload: { kind: 'routine', category: 'grants', vendor: `${areaName(s, a.id)} Neighborhood Fund`, amount: pledge(s), risk: 10, areaId: a.id, pledgeTo: m.id },
    recommendation: 'You gave your word.', ifNothing: `${m.name} will remember a broken promise.`, risks: ['Letting it lapse costs you trust.'],
  });
}
export function executeRoutine(s: GameState, p: Proposal, pay: Routine) {
  post(s, 'office', -p.oneTime, p.title, p.id);
  const ev = record(s, { kind: 'spending', title: `Funded: ${p.title}`, detail: `Paid to ${pay.vendor}.`, areaIds: p.areaIds, money: -p.oneTime });
  if (pay.risk > 32 && roll(s.rng, 'routine') < 0.18) { record(s, { kind: 'spending', title: `${pay.vendor} delivered late and incomplete`, causes: [ev.id], areaIds: p.areaIds }); shiftOpinion(s, pay.areaId, -0.02, `Poor work on ${p.title.toLowerCase()}`, ev.id); return; }
  shiftOpinion(s, pay.areaId, 0.012 + p.oneTime / (1_500_000 * placeOf(s).pay), p.title, ev.id);
  if (pay.areaId && pay.category === 'studies') { const a = s.areas.find((x) => x.id === pay.areaId)!; if (pay.vendor === 'Tallgrass Engineering') a.stormwater = clamp(a.stormwater + 1.5, 0, 100); }
}
export function lapseRoutine(s: GameState, p: Proposal, pay: Routine) { if (pay.pledgeTo && p.status !== 'withdrawn') brokenPledge(s, pay.pledgeTo); }
