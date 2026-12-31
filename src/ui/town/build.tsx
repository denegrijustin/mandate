import type { ReactNode } from 'react';
import { peek } from '../../engine/rng.ts';
import { progress } from '../../engine/town.ts';
import type { GameState } from '../../engine/types.ts';
import { CityHall, Debris, Fountain, House, Lamp, Site, Tent, Tower, TownTree, Works, YardSign, type TreeKind, type Wear } from './art.tsx';
import { at, BLOCK, LOT, LOTS, ROAD, STEP, type P3 } from './grid.ts';
import { blend, type Room } from './paint.ts';
import type { District, Scene } from './scene.ts';

/** Everything in town that stands still, placed once and kept until the game changes. */
export interface Item { i: number; j: number; /** Drawing order, back to front. */ z: number; key: string; make: () => ReactNode; room: Room; roof: boolean; /** 0 dark after sunset, 1 always lit. */ lit: boolean; home?: { areaId: string; n: number }; id?: string; scale?: number }
export interface Slab { i: number; j: number; w: number; d: number; h: number }
export interface Model { items: Item[]; slabs: Slab[]; /** Flat shapes by color, drawn in order. */ flats: Flat[]; lamps: { i: number; j: number; ok: boolean; areaId: string }[]; pools: { i: number; j: number; r: number; d: number }[]; signs: number }
export interface Flat { c: string; d: string; line?: number; alpha?: number }

const poly = (p: P3[]) => `M${p.map(([i, j, h]) => at(i, j, h).map((n) => n.toFixed(1)).join(' ')).join('L')}z`;
export const rect = (i: number, j: number, w: number, d: number) => poly([[i, j, 0], [i + w, j, 0], [i + w, j + d, 0], [i, j + d, 0]]);
const oval = (i: number, j: number, r: number) => { const [x, y] = at(i, j), rx = r * 13, ry = r * 6.5; return `M${(x - rx).toFixed(1)} ${y.toFixed(1)}a${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(rx * 2).toFixed(1)} 0a${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(-rx * 2).toFixed(1)} 0z`; };
const SPOTS: [number, number][] = [[0.42, 0.42], [2.3, 0.42], [4.3, 0.42], [6.3, 0.42], [8.4, 0.42], [0.42, 2.3], [8.45, 2.3], [0.42, 4.3], [8.45, 4.3], [0.42, 6.3], [8.45, 6.3], [0.42, 8.4], [2.3, 8.45], [4.3, 8.45], [6.3, 8.45], [8.45, 8.45]];
const ROOMS = { house: [-15, -26, 30, 42] as Room, tree: [-10, -22, 20, 26] as Room, works: [-36, -58, 72, 94] as Room, hall: [-44, -76, 114, 140] as Room, small: [-16, -30, 32, 36] as Room, tower: (h: number): Room => [-15, -h * 9 - 20, 30, h * 9 + 36] };
/** Trees follow the calendar, and neglected parks lose theirs. */
function treeKind(sc: Scene, r: number, bad: number): TreeKind { if (r < bad * 0.62) return 'dead'; return sc.season === 'winter' ? (sc.snowy ? 'snow' : 'bare') : sc.season === 'autumn' ? (r > 0.35 ? 'gold' : 'green') : sc.season === 'spring' && r > 0.62 ? 'bloom' : 'green'; }
export const grass = (sc: Scene, bad: number) => { let c = blend('#86c074', '#b9a468', Math.min(1, bad * 1.05)); if (sc.season === 'autumn') c = blend(c, '#b7a65a', 0.3); if (sc.season === 'spring') c = blend(c, '#94d07c', 0.3); if (sc.season === 'winter') c = blend(c, sc.snowy ? '#eef4f6' : '#a8a27c', sc.snowy ? 0.8 : 0.5); return c; };

export function build(s: GameState, sc: Scene, mine: string, theirs: string): Model {
  const m: Model = { items: [], slabs: [], flats: [], lamps: [], pools: [], signs: 0 }, { cols, rows, hall, spare } = sc.grid, W = cols * STEP, H = rows * STEP, R = (k: string) => peek(s.seed, `look/${k}`), snow = sc.snowy;
  const bag = new Map<string, Flat>(), flat = (c: string, d: string, o: Omit<Flat, 'c' | 'd'> = {}) => { const k = `${c}/${o.line ?? ''}/${o.alpha ?? ''}`, x = bag.get(k); if (x) x.d += d; else { const f = { c, d, ...o }; bag.set(k, f); m.flats.push(f); } }, layer = () => bag.clear();
  const put = (x: Omit<Item, 'z' | 'roof' | 'lit'> & Partial<Pick<Item, 'z' | 'roof' | 'lit'>>, slab?: [number, number, number]) => { m.items.push({ z: x.i + x.j, roof: snow, lit: true, ...x }); if (slab) m.slabs.push({ i: x.i, j: x.j, w: slab[0], d: slab[1], h: slab[2] }); };
  const tree = (key: string, i: number, j: number, bad: number, scale = 1) => { const r = R(`${key}/t`), kind = treeKind(sc, r, bad), tall = R(`${key}/p`) < 0.3 && kind !== 'gold' && kind !== 'bloom'; put({ i, j, key: `tree/${kind}${tall ? 't' : ''}`, make: () => <TownTree kind={kind} tall={tall} />, room: ROOMS.tree, roof: false, scale: scale * (0.85 + R(`${key}/s`) * 0.4) }); m.slabs.push({ i: i - 0.22, j: j - 0.22, w: 0.44, d: 0.44, h: kind === 'bare' || kind === 'dead' ? 0.5 : 1.1 }); };

  // Farm country runs to the edge of the screen, so the town sits in a place and not on a plate.
  const rings = 6, base = grass(sc, 0.3); flat(blend(base, '#5f8f5a', snow ? 0.05 : 0.3), rect(-90, -90, W + 180, H + 180)); layer();
  for (let a = -rings; a < cols + rings; a++) for (let b = -rings; b < rows + rings; b++) { if (a >= 0 && a < cols && b >= 0 && b < rows) continue; const k = `land/${a}/${b}`, r = R(k), i = a * STEP, j = b * STEP, gap = 0.5; if (Math.hypot((a - cols / 2) / 1.2, b - rows / 2) > rings + 1.6) continue;
    const CROPS = snow ? ['#e6edee', '#dfe8ea', '#d8e2e4', '#ebf1f2'] : sc.season === 'autumn' ? ['#c9a052', '#b58b45', '#9f9a58', '#a87f4a'] : sc.season === 'winter' ? ['#a59c76', '#988d6b', '#aea57f', '#8f8a68'] : ['#8fbf6d', '#c7bb62', '#79ad66', '#a9c574'];
    if (r < 0.62) { const half = R(`${k}/h`) < 0.5, c1 = CROPS[Math.floor(R(`${k}/a`) * 4)]!, c2 = CROPS[Math.floor(R(`${k}/b`) * 4)]!; flat(c1, half ? rect(i + gap, j + gap, BLOCK / 2 - 0.3, BLOCK - 0.6) : rect(i + gap, j + gap, BLOCK - 0.6, BLOCK / 2 - 0.3)); flat(c2, half ? rect(i + BLOCK / 2 + gap, j + gap, BLOCK / 2 - 0.4, BLOCK - 0.6) : rect(i + gap, j + BLOCK / 2 + gap, BLOCK - 0.6, BLOCK / 2 - 0.4)); }
    else if (r < 0.84) { const n = Math.abs(a - cols / 2) + Math.abs(b - rows / 2) < 6 ? 14 : 8; for (let q = 0; q < n; q++) tree(`${k}/${q}`, i + 1 + R(`${k}/${q}x`) * 8, j + 1 + R(`${k}/${q}y`) * 8, 0.05, 1.25); }
    else if (r < 0.92) { flat('#5a9fc4', oval(i + 5, j + 5, 2.6)); flat('#8cc4dc', oval(i + 4.4, j + 4.5, 1.1)); }
    else { put({ i: i + 4, j: j + 4, key: `barn`, make: () => <><House c={2} r={0} wear="fine" /></>, room: ROOMS.house, scale: 1.7 }, [2, 1.9, 1.6]); put({ i: i + 6.6, j: j + 5, key: 'home/1/2/fine', make: () => <House c={1} r={2} wear="fine" />, room: ROOMS.house }, [1.15, 1.1, 1]); } }
  layer(); for (let c = 0; c <= cols; c++) flat('#737a74', rect(c * STEP - ROAD, -90, ROAD, H + 180)); for (let r = 0; r <= rows; r++) flat('#737a74', rect(-90, r * STEP - ROAD, W + 180, ROAD));
  layer(); flat('#5d655f', rect(-ROAD, -ROAD, W + ROAD, H + ROAD));
  if (snow) for (let c = 0; c <= cols; c++) flat('#eef4f6', rect(c * STEP - ROAD, -ROAD, 0.14, H + ROAD) + rect(c * STEP - 0.14, -ROAD, 0.14, H + ROAD), { alpha: 0.8 });

  const blocks: { i: number; j: number; bad: number; key: string }[] = [...sc.districts.map((d) => ({ i: d.i, j: d.j, bad: d.bad.roads, key: d.id })), { i: hall[0], j: hall[1], bad: 0.1, key: 'hall' }, ...spare.map(([i, j]) => ({ i, j, bad: 0.2, key: `spare/${i}` }))];
  // Paint wears off, then cracks open, then holes. Each block marks the streets on its own edges.
  for (const b of blocks) { const lines = [[b.i + BLOCK + ROAD / 2, b.j, 0], [b.i, b.j + BLOCK + ROAD / 2, 1], ...(b.i === 0 ? [[-ROAD / 2, b.j, 0]] : []), ...(b.j === 0 ? [[b.i, -ROAD / 2, 1]] : [])] as [number, number, number][]; layer();
    for (const [x, y, along] of lines) for (let q = 0; q < 6; q++) { const o = 0.5 + q * 1.7, gone = R(`${b.key}/line/${x}/${q}`) < b.bad * 0.9; if (!gone) flat('#f2e3b0', along ? rect(x + o, y - 0.05, 0.8, 0.1) : rect(x - 0.05, y + o, 0.1, 0.8), { alpha: b.bad < 0.3 ? 0.95 : 0.55 }); }
    if (b.bad < 0.45) for (const [x, y, along] of lines) for (let q = 0; q < 5; q++) flat('#f4f1e6', along ? rect(x - 0.42, y - 0.68 + q * 0.29, 0.3, 0.16) : rect(x - 0.68 + q * 0.29, y - 0.42, 0.16, 0.3), { alpha: 0.75 });
    const marks = Math.round(b.bad * b.bad * 34); for (let q = 0; q < marks; q++) { const [x, y, along] = lines[q % lines.length]!, k = `${b.key}/hole/${q}`, o = R(`${k}o`) * 9.6, off = (R(`${k}f`) - 0.5) * 1.3, i = along ? x + o : x + off, j = along ? y + off : y + o, big = R(`${k}s`); if (big < 0.45 && b.bad > 0.4) { flat('#8b8f86', oval(i, j, 0.3 + big * 0.35)); flat('#2c302d', oval(i, j, 0.2 + big * 0.33)); } else if (big < 0.7) flat('#4c534e', along ? rect(i, j - 0.2, 0.9, 0.42) : rect(i - 0.2, j, 0.42, 0.9)); else { const [px, py] = at(i, j), z = big * 9; flat('#3a403c', `M${px - z} ${py - 2}l${z * 0.5} 3l${z * 0.35} -4l${z * 0.6} 4l${z * 0.4} -2`, { line: 1.1 }); } } }

  for (const d of sc.districts) district(d);
  // City hall and its square.
  { const [i, j] = hall; layer(); flat(snow ? '#e9eff1' : '#cfc6ae', rect(i, j, BLOCK, BLOCK)); flat(snow ? '#dfe6e8' : '#ddd5bf', rect(i + 0.35, j + 0.35, BLOCK - 0.7, BLOCK - 0.7)); const g = grass(sc, 0.05); flat(g, rect(i + 0.6, j + 0.6, 1.2, 4.6) + rect(i + 8.2, j + 0.6, 1.2, 4.6)); for (let q = 1; q < 8; q++) flat('#c3baa2', rect(i + 0.35, j + 5.6 + q * 0.5, 9.3, 0.04)); put({ i: i + 2.3, j: j + 1.4, z: i + j + 6.4, key: 'hall', make: () => <CityHall />, room: ROOMS.hall, id: 'hall' }, [5.4, 3.2, 2.9]); put({ i: i + 5, j: j + 7.5, key: 'fountain', make: () => <Fountain />, room: [-18, -26, 36, 40], roof: false }); for (const [a, b] of [[1.2, 1], [1.2, 2.6], [1.2, 4.4], [8.8, 1], [8.8, 2.6], [8.8, 4.4]]) tree(`hall/${a}/${b}`, i + a!, j + b!, 0, 1.05); lampsAt('hall', i, j, 0); }
  for (const [i, j] of spare) { layer(); flat(grass(sc, 0.1), rect(i, j, BLOCK, BLOCK)); flat('#d8c795', oval(i + 5, j + 5, 4)); flat(snow ? '#b9dbe8' : '#4f97c0', oval(i + 5, j + 5, 3.75)); flat('#a9d6ea', oval(i + 4, j + 4.2, 1.5), { alpha: 0.6 }); put({ i: i + 5, j: j + 5, key: 'boat', make: () => <path className="duck" d="M-6 4h16l-3 5H-3zM2 3v-15l9 13z" fill="#fff9ec" />, room: [-20, -20, 40, 40], roof: false }); for (const [a, b] of [[0.9, 0.9], [2.6, 0.7], [0.7, 3], [8.9, 1.1], [1, 8.9], [9, 8.7], [7.2, 9.2], [9.2, 6.6]]) tree(`spare/${i}/${a}/${b}`, i + a!, j + b!, 0); }

  function lampsAt(id: string, i: number, j: number, bad: number) { for (const [n, [a, b]] of ([[0.1, 5], [9.9, 0.4], [9.9, 5], [0.4, 9.9], [5, 9.9]] as [number, number][]).entries()) { const ok = R(`${id}/lamp/${n}`) >= bad * 0.8; m.lamps.push({ i: i + a, j: j + b, ok, areaId: id }); put({ i: i + a, j: j + b, key: `lamp/${ok}`, make: () => <Lamp broken={!ok} />, room: [-6, -22, 16, 26], roof: false }); } }
  function district(d: District) {
    const { i, j, bad } = d, r = (k: string) => R(`${d.id}/${k}`), g = grass(sc, bad.parks); layer(); flat(snow ? '#e4eaeb' : blend('#cfc8b6', '#a9a291', bad.roads), rect(i, j, BLOCK, BLOCK)); flat(g, rect(i + 0.3, j + 0.3, BLOCK - 0.6, BLOCK - 0.6)); layer();
    for (let q = 0; q < 9; q++) flat(blend(g, bad.parks > 0.4 ? '#9b8257' : '#ffffff', bad.parks > 0.4 ? 0.2 + bad.parks * 0.35 : 0.13), oval(i + 0.8 + r(`p${q}x`) * 8.4, j + 0.8 + r(`p${q}y`) * 8.4, 0.35 + r(`p${q}r`) * 0.6)); layer();
    flat(snow ? '#d9e0e1' : blend('#d9cda9', '#b5a688', Math.max(bad.parks, bad.roads) * 0.8), rect(i + 1.72, j + 1.72, 6.66, 6.66));
    if (bad.parks > 0.35) for (let q = 0; q < bad.parks * 16; q++) flat(['#f4f1e6', '#c96f4f', '#7fa8c9'][q % 3]!, rect(i + 0.5 + r(`l${q}x`) * 9, j + 0.5 + r(`l${q}y`) * 9, 0.16, 0.12)); else if (sc.season !== 'winter') for (let q = 0; q < 14; q++) flat(['#e86f8a', '#f7d35e', '#ffffff'][q % 3]!, oval(i + (q % 2 ? 0.45 : 9.55) + (r(`f${q}x`) - 0.5) * 0.2, j + 0.6 + r(`f${q}y`) * 8.8, 0.07));
    if (bad.drains > 0.3) for (let q = 0; q < Math.round(bad.drains * 9); q++) { const side = q % 2, o = r(`w${q}o`) * 9.4; m.pools.push({ i: side ? i + o : i + BLOCK + 0.3 + r(`w${q}f`) * 1, j: side ? j + BLOCK + 0.3 + r(`w${q}f`) * 1 : j + o, r: 0.35 + bad.drains * r(`w${q}r`) * 1.2, d: bad.drains }); }
    lampsAt(d.id, i, j, Math.max(0, bad.safety - 0.25) * 1.2);
    const order = SPOTS.map((p, n) => ({ p, n, w: r(`o${n}`) })).sort((a, b) => a.w - b.w), homes = new Set(order.slice(0, d.homes).map((x) => x.n)); let sign = 0;
    SPOTS.forEach(([a, b], n) => {
      const x = i + a, y = j + b; if (!homes.has(n)) { tree(`${d.id}/a${n}`, x + 0.4, y + 0.4, bad.parks, 1.05); tree(`${d.id}/b${n}`, x + 0.95, y + 0.8, bad.parks, 0.8); return; }
      const c = Math.floor(r(`c${n}`) * 6), q = r(`s${n}`), hurt = r(`d${n}`) < d.damage * 0.75, wear: Wear = q < bad.safety * 0.3 ? 'shut' : q < bad.safety * 0.3 + bad.homes * 0.35 + bad.roads * 0.1 ? 'worn' : 'fine', high = d.hub && r(`h${n}`) < 0.75 * Math.min(1, d.tall + 0.35), lit = wear !== 'shut' && !d.dark && r(`w${n}`) < (sc.lateNight ? 0.92 : 0.7), home = { areaId: d.id, n };
      if (high) { const h = Math.round((1.8 + r(`z${n}`) * 2.6 * d.tall + d.tall * 1.1) * 2) / 2; put({ i: x, j: y, z: x + y + 1.1, key: `tower/${c}/${h}`, make: () => <Tower c={c} h={h} />, room: ROOMS.tower(h), lit, home }, [1.2, 1.15, h]); return; }
      const rf = Math.floor(r(`r${n}`) * 5); put({ i: x, j: y, z: x + y + 1.1, key: `home/${c}/${rf}/${wear}${hurt ? '/tarp' : ''}`, make: () => <House c={c} r={rf} wear={wear} tarp={hurt} />, room: ROOMS.house, lit, home }, [1.15, 1.1, 1.15]);
      // Yard signs answer to who has the street, house by house.
      if (d.signs !== null && wear !== 'shut') { const v = r(`v${n}`), p = 0.5 + d.signs * 0.9, who = v < p * 0.62 ? mine : v > 1 - (1 - p) * 0.62 ? theirs : null; if (who) { sign++; put({ i: x + 0.3, j: y + 1.28, z: x + y + 1.7, key: `sign/${who}`, make: () => <YardSign c={who} />, room: [-6, -10, 12, 12], roof: false }); } }
    }); m.signs += sign;
    for (let q = 0; q < Math.round(d.damage * 7); q++) put({ i: i + 0.8 + r(`x${q}`) * 8.4, j: j + (q % 2 ? 9.75 : 1.6 + r(`y${q}`) * 0.2), key: 'debris', make: () => <Debris />, room: [-12, -8, 24, 14], roof: false });
    LOTS.forEach(([a, b], k) => {
      const x = i + a, y = j + b, w = d.works.find((o) => o.slot === k); if (!w) { layer(); flat(snow ? '#cfd6d6' : '#c3a878', rect(x, y, LOT, LOT)); if (bad.homes > 0.4 && r(`tent${k}`) < bad.homes * 0.8) for (let q = 0; q < 2; q++) put({ i: x + 0.4 + q * 1.15, j: y + 0.5 + r(`tent${k}${q}`) * 1.1, key: `tent/${q}`, make: () => <Tent c={q ? '#d98a4f' : '#5d8fb8'} />, room: [-12, -9, 24, 22] }, [0.9, 0.8, 0.4]); return; }
      const up = w.open ? w.level : w.level - 1, part = Math.round(progress(s, w) * 8) / 8; put(up ? { i: x, j: y, z: x + y + 2.8, key: `works/${w.kind}/${up}${w.open ? '' : '/up'}`, make: () => <><Works kind={w.kind} i={0} j={0} n={up} />{!w.open && <g transform="translate(0 2)"><path d="M0 0v-46" stroke="#ffb627" strokeWidth="2.4" /><g className="crane"><path d="M-8-44h34" stroke="#ffb627" strokeWidth="2.4" /></g></g>}</>, room: ROOMS.works, id: w.id } : { i: x, j: y, z: x + y + 2.8, key: `site/${part}`, make: () => <Site i={0} j={0} part={part} />, room: ROOMS.works, id: w.id }, up ? [LOT * 0.8, LOT * 0.7, ['park', 'crossing', 'pond', 'solar', 'levee'].includes(w.kind) ? 0.2 : 1.6] : [1.6, 1.6, 0.4 + part * 2]);
    });
  }
  m.items.sort((a, b) => a.z - b.z); return m;
}
