import { readFileSync } from 'node:fs';
import type { PlaceSeed } from '../src/engine/place.ts';
const ix = JSON.parse(readFileSync('src/data/us/index.json', 'utf8')) as { places: [string, string, string, number, number, number][] };
export const TOWNS = ix.places;
export const shapes = (st: string) => JSON.parse(readFileSync(`src/data/us/shapes/${st}.json`, 'utf8')) as Record<string, [number, number, ...string[]]>;
export function town(name: string, st: string, county?: string): PlaceSeed {
  const p = TOWNS.find((x) => x[0] === name && x[1] === st && (!county || x[2] === county))!, [lon, lat, ...shape] = shapes(st)[`${p[0]}|${p[2]}`]!;
  const near = TOWNS.filter((q) => q !== p).map((q) => [q[0], Math.hypot(q[4] - p[4], q[5] - p[5])] as const).sort((a, b) => a[1] - b[1]).slice(0, 6).map((q) => q[0]); return { id: `${st}/${name}/${p[2]}`, name, state: st, county: p[2], pop: p[3], lon, lat, shape, near };
}
