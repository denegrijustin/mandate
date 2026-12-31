import type { AreaState, CohortId } from './types.ts';
import raw from '../data/us/counties.json' with { type: 'json' };
import { clamp, peek } from './rng.ts';

/** The statewide map. Counties, their population and how they voted are real. The six to nine regions are the game's own
 *  grouping of neighboring counties, each named for a large town in it. Local conditions inside a region are estimates. */
export interface County { id: string; name: string; pop: number; lean: number; region: string }
export interface Region { id: string; name: string; at: [number, number]; near: string[]; pop: number; lean: number; counties: County[] }
export interface StateMap { regions: Region[]; counties: County[]; names: Record<string, string>; pop: number; lean: number }
type Raw = { states: Record<string, { r: [string, number, number, number[]][]; c: [string, number, number, number][] }> };
const DATA = (raw as unknown as Raw).states, made = new Map<string, StateMap>();
/** Region names carry a prefix in saves, so they never clash with a neighborhood. */
const slug = (x: string) => `rg-${x.normalize('NFD').replace(/[^A-Za-z0-9 ]/g, '').toLowerCase().trim().replaceAll(' ', '-')}`;
/** Null for the District of Columbia, which has no governor. */
export function stateMap(state: string): StateMap | null {
  const was = made.get(state); if (was) return was; const d = Object.hasOwn(DATA, state) ? DATA[state]! : null; if (!d) return null;
  const ids = d.r.map((r) => slug(r[0])), counties = d.c.map(([name, pop, lean, i], n): County => ({ id: `ct-${n}`, name, pop, lean, region: ids[i]! })), mean = (l: County[]) => l.reduce((n, c) => n + c.pop * c.lean, 0) / l.reduce((n, c) => n + c.pop, 0);
  const regions = d.r.map(([name, x, y, near], i): Region => { const mine = counties.filter((c) => c.region === ids[i]); return { id: ids[i]!, name, at: [x, y], near: near.map((z) => ids[z]!), pop: mine.reduce((n, c) => n + c.pop, 0), lean: mean(mine), counties: mine }; });
  const out: StateMap = { regions, counties, names: Object.fromEntries(regions.map((r) => [r.id, r.name])), pop: counties.reduce((n, c) => n + c.pop, 0), lean: mean(counties) }; made.set(state, out); return out;
}
/** Governor's races follow the presidential vote only in part. */
export const PULL = 0.48;
const base = new Map<string, AreaState[]>();
/** Starting conditions, shared and never changed. Copy them before you do. A region with one very large county reads as a big city, one of many small counties as countryside. */
export function freshRegions(state: string): AreaState[] {
  const was = base.get(state); if (was) return was; const m = stateMap(state); if (!m) return [];
  const out = m.regions.map((r) => {
    const top = Math.max(...r.counties.map((c) => c.pop)), city = clamp((Math.log10(top) - 4.3) / 1.9), j = (k: string) => (peek(`${state}/${r.id}`, k) - 0.5) * 12, mix: Record<CohortId, number> = { families: 0.27, renters: 0.1 + city * 0.14, trades: 0.3 - city * 0.09, professionals: 0.11 + city * 0.12, retirees: 0.22 - city * 0.08 }, sum = Object.values(mix).reduce((a, b) => a + b, 0);
    return { id: r.id, pop: r.pop, households: Math.round(r.pop / 2.6), housing: Math.round((r.pop / 2.6) * 1.05), jobs: Math.round(r.pop * (0.42 + city * 0.12)), roads: 59 + j('roads'), stormwater: 55 + j('water'), parks: 58 + j('parks'), congestion: 36 + city * 30 + j('traffic'), affordability: 60 - city * 22 + j('homes'), safety: 71 - city * 8 + j('safe'), turnout: 1,
      cohorts: Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, v / sum])) as AreaState['cohorts'], lean: { tax: clamp(r.lean * PULL, -0.6, 0.6), growth: 0 }, approval: { families: 0, renters: 0, trades: 0, professionals: 0, retirees: 0 } };
  }); base.set(state, out); return out;
}
/** The region your own town sits in. */
export function homeRegion(state: string, county: string): string {
  const m = stateMap(state)!, plain = (x: string) => x.toLowerCase().replace(/^st\.? /, 'saint ').replace(/ (county|parish|borough|city)$/, '').replace(/[^a-z]/g, ''); return (m.counties.find((c) => plain(c.name) === plain(county))?.region) ?? m.regions[0]!.id;
}
