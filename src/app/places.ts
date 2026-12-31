import { decodeRing, type PlaceSeed } from '../engine/place.ts';
import { clipLines, encodeLine, pickMetro, toTown } from '../engine/metro-pick.ts';
import type { MetroTown } from '../engine/types.ts';
/** The list of towns and the national map load only when a new career starts. The offline cache keeps both. */
export interface Town { i: number; name: string; state: string; county: string; pop: number; x: number; y: number; key: string }
export interface UsData { towns: Town[]; states: { id: string; d: string; box: [number, number, number, number]; at: [number, number] }[]; counties: string }
export const US_W = 975, US_H = 610;
let data: Promise<UsData> | null = null;
export const fold = (x: string) => x.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'.]/g, '').replace(/\bst\b/g, 'saint').replace(/[^a-z0-9]+/g, ' ').trim();
export function loadUs(): Promise<UsData> {
  return (data ??= Promise.all([import('../data/us/index.json'), import('../data/us/map.json')]).then(([a, b]) => ({ towns: (a.default.places as [string, string, string, number, number, number][]).map(([name, state, county, pop, x, y], i) => ({ i, name, state, county, pop, x, y, key: fold(name) })), states: b.default.states as unknown as UsData['states'], counties: b.default.counties })).catch((e) => { data = null; throw e; }));
}
/** The best known town near a tap. Zoomed out, a tap covers many towns, so the largest one nearby wins. */
export function townAt(towns: Town[], x: number, y: number, reach: number): Town {
  let near = towns[0]!, d = Infinity, big: Town | null = null; for (const t of towns) { const e = Math.hypot(t.x - x, t.y - y); if (e < d) { d = e; near = t; } if (e <= reach && (!big || t.pop > big.pop)) big = t; } return big ?? near;
}
export const around = (towns: Town[], t: Town, n: number) => towns.filter((o) => o !== t).map((o) => ({ o, d: Math.hypot(o.x - t.x, o.y - t.y) })).sort((a, b) => a.d - b.d).slice(0, n).map((z) => z.o);
export function find(towns: Town[], text: string, state: string, n = 12): Town[] {
  const q = fold(text), l = towns.filter((t) => (!state || t.state === state) && (!q || t.key.includes(q))), rank = (t: Town) => (t.key === q ? 0 : t.key.startsWith(q) ? 1 : 2); return q ? l.sort((a, b) => rank(a) - rank(b) || b.pop - a.pop).slice(0, n) : l.slice(0, n);
}
const SHAPES = import.meta.glob<{ default: Record<string, [number, number, ...string[]]> }>('../data/us/shapes/*.json');
/** Everything the engine needs to build this town. Neighbors are real nearby places. */
export async function seedOf(towns: Town[], t: Town): Promise<PlaceSeed> {
  const file = await SHAPES[`../data/us/shapes/${t.state}.json`]!(), [lon, lat, ...shape] = file.default[`${t.name}|${t.county}`]!;
  return { id: `${t.state}/${t.name}/${t.county}`, name: t.name, state: t.state, county: t.county, pop: t.pop, lon, lat, shape, near: around(towns, t, 6).map((o) => o.name) };
}
/** The real cities around a town, with their outlines and any state line between them. */
export async function metroOf(towns: Town[], me: Town): Promise<{ towns: MetroTown[]; lines: string[] }> {
  const list = pickMetro(towns, me), files = new Map(await Promise.all([...new Set(list.map((t) => t.state))].map(async (st) => [st, (await SHAPES[`../data/us/shapes/${st}.json`]!()).default] as const)));
  const near = list.map((t) => toTown(t, files.get(t.state)![`${t.name}|${t.county}`]!, [me, ...list])), borders = (await import('../data/us/borders.json')).default.lines.map((l) => decodeRing(l) as [number, number][]);
  return { towns: near, lines: clipLines(borders, near).map(encodeLine) };
}
export async function metroById(id: string) { const { towns } = await loadUs(), me = towns.find((t) => `${t.state}/${t.name}/${t.county}` === id); return me ? metroOf(towns, me) : null; }
export const isGuided = (t: Town) => t.name === 'Olathe' && t.state === 'KS';
