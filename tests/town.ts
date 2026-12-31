import { readFileSync } from 'node:fs';
import { decodeRing, type PlaceSeed } from '../src/engine/place.ts';
import { clipLines, encodeLine, pickMetro, toTown } from '../src/engine/metro-pick.ts';
const ix = JSON.parse(readFileSync('src/data/us/index.json', 'utf8')) as { places: [string, string, string, number, number, number][] };
export const TOWNS = ix.places;
export const shapes = (st: string) => JSON.parse(readFileSync(`src/data/us/shapes/${st}.json`, 'utf8')) as Record<string, [number, number, ...string[]]>;
export function town(name: string, st: string, county?: string): PlaceSeed {
  const p = TOWNS.find((x) => x[0] === name && x[1] === st && (!county || x[2] === county))!, [lon, lat, ...shape] = shapes(st)[`${p[0]}|${p[2]}`]!;
  const near = TOWNS.filter((q) => q !== p).map((q) => [q[0], Math.hypot(q[4] - p[4], q[5] - p[5])] as const).sort((a, b) => a[1] - b[1]).slice(0, 6).map((q) => q[0]); return { id: `${st}/${name}/${p[2]}`, name, state: st, county: p[2], pop: p[3], lon, lat, shape, near };
}
/** The same neighbors the game page finds for a new career. */
export function metro(name: string, st: string, county?: string) {
  const all = TOWNS.map(([n, state, c, pop, x, y]) => ({ name: n, state, county: c, pop, x, y })), me = all.find((t) => t.name === name && t.state === st && (!county || t.county === county))!, list = pickMetro(all, me);
  const near = list.map((t) => toTown(t, shapes(t.state)[`${t.name}|${t.county}`]!, [me, ...list])), lines = (JSON.parse(readFileSync('src/data/us/borders.json', 'utf8')) as { lines: string[] }).lines.map((l) => decodeRing(l) as [number, number][]); return { towns: near, lines: clipLines(lines, near).map(encodeLine) };
}
