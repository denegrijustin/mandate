import type { GameState, Person, TraitId } from './types.ts';
import { campCash, payCash, placeOf, salaryStep } from './place.ts';
import { ROLE } from './content/roles.ts';
import { CONFLICTS, FIRST, LAST, OBJECTIVES } from './content/names.ts';
import { clamp, int, normal, pick, roll } from './rng.ts';
import { newId, round } from './core.ts';

export function personName(s: GameState): string {
  const used = new Set([...Object.values(s.people).map((p) => p.name), ...s.council.map((c) => c.name), s.mayorName, s.managerName, s.clerkName, s.player.name, ...s.metro.cities.map((c) => c.mayor), ...(s.race?.candidates.map((c) => c.name) ?? []), ...(s.story ? Object.values(s.story.cast).map((c) => c.name) : [])]);
  const last = new Set([...used].map((n) => n.split(' ').at(-1)));
  for (let i = 0; i < 60; i++) { const n = `${pick(s.rng, 'names', FIRST)} ${pick(s.rng, 'names', LAST)}`; if (!used.has(n) && (i > 25 || !last.has(n.split(' ').at(-1)))) return n; }
  return `${pick(s.rng, 'names', FIRST)} ${pick(s.rng, 'names', LAST)}-${pick(s.rng, 'names', LAST)}`;
}
/** Pay follows the size of the town. In small places these are part-time jobs. */
export const salaryRange = (s: GameState, roleId: string): [number, number] => { const r = ROLE[roleId]!, [lo, hi] = r.salary; return r.group === 'campaign' ? [campCash(s, lo), campCash(s, hi)] : [payCash(s, lo), payCash(s, hi)]; };
export function makePerson(s: GameState, roleId: string, quality = 0): Person {
  const role = ROLE[roleId]!, st = 'people';
  const t = (m = 60) => Math.round(clamp(normal(s.rng, st, m + quality, 15), 12, 97));
  const traits: Record<TraitId, number> = { competence: t(62), integrity: t(66), loyalty: t(55), leadership: t(56), communication: t(58), experience: t(54), crisis: t(54) };
  const w = Object.entries(role.weights) as [TraitId, number][];
  const fit = w.reduce((n, [k, v]) => n + traits[k] * v, 0) / w.reduce((n, [, v]) => n + v, 0) / 100;
  const [lo, hi] = salaryRange(s, roleId), step = salaryStep(s);
  const ask = hi ? round(lo + (hi - lo) * clamp(fit * 1.15 - 0.25 + normal(s.rng, st, 0, 0.16), 0, 1.15), step) : 0;
  const age = int(s.rng, st, 27, 63), years = Math.max(2, Math.round((traits.experience / 100) * Math.min(30, age - 24)));
  const employer = pick(s.rng, st, placeOf(s).employers);
  const p: Person = {
    id: newId(s, 'p'), name: personName(s), age, portrait: int(s.rng, st, 0, 11), field: role.field, employer,
    bio: `${years} years in ${role.field.toLowerCase()}. Most recently at ${employer}.`, objective: pick(s.rng, st, OBJECTIVES),
    traits, ambition: Math.round(clamp(normal(s.rng, st, 50, 22), 5, 98)), confidence: 0.35 + roll(s.rng, st) * 0.2, ask, floor: round(ask * (0.86 + roll(s.rng, st) * 0.1), step),
    conflict: roll(s.rng, st) < 0.22 ? pick(s.rng, st, CONFLICTS) : null, conflictKnown: roll(s.rng, st) < 0.4,
    relationship: 0, morale: 70, status: 'available', employment: [],
  };
  s.people[p.id] = p;
  return p;
}
/** Fills a role's candidate pool. Scarce fields may yield fewer than three people, and the game says so. */
export function buildPool(s: GameState, roleId: string): string[] {
  const role = ROLE[roleId]!;
  const n = role.scarce ? int(s.rng, 'people', 2, 3) : int(s.rng, 'people', 4, 6);
  return Array.from({ length: n }, () => makePerson(s, roleId).id);
}
