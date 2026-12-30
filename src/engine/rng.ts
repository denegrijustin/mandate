/** Seeded random streams. Each named stream has its own counter saved in the game, so drawing
 *  from one stream never changes another. Views must use `peek`, which never touches state. */
export type RngState = { seed: string; counters: Record<string, number> };

export function hash32(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
/** Pure draw in [0,1) from a text key. Safe for forecasts and displays. */
export const peek = (seed: string, key: string): number => hash32(`${seed}|${key}`) / 4294967296;

export function roll(rng: RngState, stream: string): number {
  const n = rng.counters[stream] ?? 0;
  rng.counters[stream] = n + 1;
  return peek(rng.seed, `${stream}#${n}`);
}
const gauss = (u: number, v: number) => Math.sqrt(-2 * Math.log(1 - u)) * Math.cos(2 * Math.PI * v);
export const normal = (rng: RngState, stream: string, mean = 0, sd = 1) => mean + sd * gauss(roll(rng, stream), roll(rng, stream));
export const peekNormal = (seed: string, key: string) => gauss(peek(seed, key + '/u'), peek(seed, key + '/v'));
export const int = (rng: RngState, stream: string, lo: number, hi: number) => lo + Math.floor(roll(rng, stream) * (hi - lo + 1));
export const pick = <T,>(rng: RngState, stream: string, list: readonly T[]): T => list[Math.floor(roll(rng, stream) * list.length)]!;
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
