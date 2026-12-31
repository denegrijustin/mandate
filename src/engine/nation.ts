import type { AreaState } from './types.ts';
import { AT, CODES, partOf } from './content/run.ts';
import { STATES } from './content/states.ts';
import { stateMap } from './statemap.ts';

/** The country as 51 areas. Population and the 2024 vote are real, added up from counties. The District of Columbia is entered by hand. */
export const US = 'us-';
export const usId = (code: string) => US + code;
export const codeOf = (id: string) => id.slice(3);
export const isUs = (id: string) => id.startsWith(US);
export const NATION_IDS = CODES.map(usId);
const DC = { pop: 689_545, lean: 0.839 };
export const leanOf = (code: string) => (code === 'DC' ? DC.lean : stateMap(code)!.lean);
let made: AreaState[] | null = null;
/** Shared and never changed. */
export function freshNation(): AreaState[] {
  return (made ??= CODES.map((c) => { const pop = c === 'DC' ? DC.pop : stateMap(c)!.pop, even = 0.2; return { id: usId(c), pop, households: Math.round(pop / 2.55), housing: Math.round((pop / 2.55) * 1.08), jobs: Math.round(pop * 0.47), roads: 60, stormwater: 55, parks: 58, congestion: 45, affordability: 52, safety: 68, turnout: 1, cohorts: { families: even, renters: even, trades: even, professionals: even, retirees: even }, lean: { tax: leanOf(c) / 2, growth: 0 }, approval: { families: 0, renters: 0, trades: 0, professionals: 0, retirees: 0 } }; }));
}
let mean: number | null = null;
/** How the whole country leaned in 2024. */
export const nationLean = () => (mean ??= freshNation().reduce((n, a) => n + a.pop * leanOf(codeOf(a.id)), 0) / freshNation().reduce((n, a) => n + a.pop, 0));
export const stateName = (code: string) => STATES[code]!.name;
const FAR = 330;
/** One day to a nearby state, two across the country. */
export function flight(from: string, to: string): number { const a = AT[codeOf(from)], b = AT[codeOf(to)]; if (!a || !b || from === to) return from === to ? 0 : 1; return [from, to].some((x) => x === 'us-AK' || x === 'us-HI') || Math.hypot(a[0] - b[0], a[1] - b[1]) > FAR ? 2 : 1; }
export const samePart = (a: string, b: string) => partOf(a) === partOf(b);
