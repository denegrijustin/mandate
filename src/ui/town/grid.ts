import { placeOf } from '../../engine/place.ts';
import type { GameState } from '../../engine/types.ts';

/** The town grid. A unit is about half a house. i runs east and south on screen, j runs west and south, h is up. */
export const TX = 11, TY = 5.5, UP = 9, BLOCK = 10, ROAD = 1.7, STEP = BLOCK + ROAD, LOT = 2.8;
export type P3 = [number, number, number];
export const at = (i: number, j: number, h = 0): [number, number] => [(i - j) * TX, (i + j) * TY - h * UP];
/** The ground point under a drawn point. */
export const under = (x: number, y: number): [number, number] => [(x / TX + y / TY) / 2, (y / TY - x / TX) / 2];
export const LOTS: [number, number][] = [[2, 2], [5.3, 2], [2, 5.3], [5.3, 5.3]];
export interface Layout { cols: number; rows: number; spot: Record<string, [number, number]>; /** The block that holds city hall. */ hall: [number, number]; /** Blocks left over, kept as parks with a lake. */ spare: [number, number][] }
/** Where each part of town sits. North is at the top right and west at the top left. City hall takes the middle. */
export function layout(s: GameState): Layout {
  const list = placeOf(s).areas, n = list.length + 1, cols = n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), hc = 1, hr = Math.floor((rows - 1) / 2) + (rows === 2 && cols === 2 ? 1 : 0), cells: [number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (c !== hc || r !== hr) cells.push([c, r]);
  const down = [...list].sort((a, b) => b.center[1] - a.center[1]), spot: Layout['spot'] = {}; let k = 0;
  for (let r = 0; r < rows; r++) { const free = cells.filter((x) => x[1] === r), take = down.slice(k, k + free.length).sort((a, b) => a.center[0] - b.center[0]); k += take.length; take.forEach((a, x) => { spot[a.id] = [free[x]![0] * STEP, r * STEP]; }); }
  const used = new Set(Object.values(spot).map(String)); return { cols, rows, spot, hall: [hc * STEP, hr * STEP], spare: cells.map(([c, r]): [number, number] => [c * STEP, r * STEP]).filter((x) => !used.has(String(x))) };
}
