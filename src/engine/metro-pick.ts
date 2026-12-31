import type { MetroTown } from './types.ts';
/** Chooses the real neighbors that make up a town's metro. Shared by the game and the data tool. */
export interface PickTown { name: string; state: string; county: string; pop: number; x: number; y: number }
/** The cities the brief names for the guided Olathe career. */
const KC = ['Overland Park/KS', 'Lenexa/KS', 'Shawnee/KS', 'Leawood/KS', 'Gardner/KS', 'Spring Hill/KS', 'De Soto/KS', 'Kansas City/KS', 'Kansas City/MO', 'Independence/MO', 'Lee\'s Summit/MO'];
/** Map units are about 4.8 km. Larger and closer towns come first. A remote town gets its nearest neighbors, however far. */
export function pickMetro<T extends PickTown>(towns: T[], me: T): T[] {
  if (me.name === 'Olathe' && me.state === 'KS') return KC.map((k) => towns.find((t) => `${t.name}/${t.state}` === k)!).filter(Boolean);
  const all = towns.filter((t) => t !== me && t.pop >= 500).map((t) => ({ t, d: Math.hypot(t.x - me.x, t.y - me.y) })), close = all.filter((x) => x.d < 14);
  const list = close.length >= 5 ? close.sort((a, b) => b.t.pop ** 0.7 / (b.d + 2) - a.t.pop ** 0.7 / (a.d + 2)).slice(0, 10) : all.sort((a, b) => a.d - b.d).slice(0, 5); return list.map((x) => x.t);
}
export function toTown(t: PickTown, shape: readonly [number, number, ...string[]], twins: PickTown[]): MetroTown {
  const [lon, lat, ...rings] = shape, name = t.name.replace(/'/g, '’'), dup = twins.some((o) => (o.name !== t.name || o.state !== t.state || o.county !== t.county) && o.name === t.name);
  return { id: `${t.state}/${t.name}/${t.county}`, name, label: dup ? `${name}, ${t.state}` : name, state: t.state, county: t.county, pop: t.pop, lon, lat, shape: rings };
}
/** Writes a line the way decodeRing reads it: deltas at four decimals, longitude first. */
export function encodeLine(pts: [number, number][]): string {
  let out = '', px = 0, py = 0; const put = (n: number) => { let v = n < 0 ? ~(n << 1) : n << 1; while (v >= 32) { out += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } out += String.fromCharCode(v + 63); };
  for (const [a, b] of pts) { const x = Math.round(a * 1e4), y = Math.round(b * 1e4); put(x - px); put(y - py); px = x; py = y; } return out;
}
/** Parts of the state borders that cross the metro, with a margin. */
export function clipLines(lines: [number, number][][], towns: Pick<MetroTown, 'lon' | 'lat'>[], pad = 0.35): [number, number][][] {
  const x0 = Math.min(...towns.map((t) => t.lon)) - pad, x1 = Math.max(...towns.map((t) => t.lon)) + pad, y0 = Math.min(...towns.map((t) => t.lat)) - pad, y1 = Math.max(...towns.map((t) => t.lat)) + pad, out: [number, number][][] = [];
  const hit = (a: [number, number], b: [number, number]) => Math.max(a[0], b[0]) >= x0 && Math.min(a[0], b[0]) <= x1 && Math.max(a[1], b[1]) >= y0 && Math.min(a[1], b[1]) <= y1;
  for (const l of lines) { let run: [number, number][] = []; for (let i = 1; i < l.length; i++) { if (hit(l[i - 1]!, l[i]!)) { if (!run.length) run.push(l[i - 1]!); run.push(l[i]!); } else if (run.length) { out.push(run); run = []; } } if (run.length) out.push(run); } return out;
}
