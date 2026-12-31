import { hash32 } from '../../engine/rng.ts';
import type { GameState } from '../../engine/types.ts';
import { Car, Person, SHIRT, Works, type CarKind, type Prop } from './art.tsx';
import { build, rect, type Item, type Model } from './build.tsx';
import { at, BLOCK, LOT, LOTS, ROAD, STEP, under } from './grid.ts';
import { blend, moonlit, Sprites, type Room } from './paint.ts';
import { FACTION_COLOR, type Count, type Crowd, type Scene } from './scene.ts';

/** The living map. It owns the canvas and the camera, moves the cars and people, and paints about 60 times a second.
 *  Everything that moves here is for show. The game itself only changes through commands. */
export interface Lot { areaId: string; slot: number }
export interface Placing { kind: string; lot: Lot | null; /** Where the finger is, in town units. */ at: [number, number] | null; open: { lot: Lot; best: boolean }[] }
export interface Night { counts: Count[]; colors: Record<string, string>; called: string | null }
export interface Ui { sel: { areaId: string; slot: number | null; folk?: number } | null; ghost: string | null; placing: Placing | null; insetTop: number; insetBottom: number; insetLeft: number }
type Hit = { kind: 'lot'; lot: Lot } | { kind: 'area'; areaId: string } | { kind: 'folk'; areaId: string; n: number } | { kind: 'hall' } | null;
interface Walker { d: number; area: string; ring: boolean; p: number; v: number; shirt: string; skin: number; n: number; mood: number }
interface Vehicle { p: number; v: number; kind: CarKind; c: string; len: number; hold: number }
interface Lane { along: 'i' | 'j'; fix: number; dir: 1 | -1; cars: Vehicle[] }
interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: string; r: number }
interface Float { i: number; j: number; text: string; tone: string; born: number }
const PAINT = ['#c23b4e', '#f4ead2', '#24538a', '#e8b23a', '#5b6a72', '#8fa9b8', '#2f7d6a', '#d9d9d4'], CAR: Room = [-26, -26, 52, 44], MAN: Room = [-9, -28, 24, 32], DAY = 170, HOLD = 5.5;
const rnd = (k: string) => hash32(k) / 4294967296, ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2), step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A point on the square path around a block. `side` is how far in from the edge it runs. */
const loop = (p: number, side: number): [number, number] => { const q = ((p % 4) + 4) % 4, k = Math.floor(q), f = side + (q - k) * (BLOCK - side * 2), far = BLOCK - side; return k === 0 ? [f, side] : k === 1 ? [far, f] : k === 2 ? [BLOCK - f, far] : [side, BLOCK - f]; };
function hull(p: [number, number][]): [number, number][] { const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: [number, number][]) => { const o: [number, number][] = []; for (const q of l) { while (o.length > 1) { const [a, b] = [o.at(-2)!, o.at(-1)!]; if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break; o.pop(); } o.push(q); } o.pop(); return o; }; return [...half(s), ...half(s.reverse())]; }

export class Stage {
  cam = { x: 0, y: 0, z: 1 }; w = 300; h = 300; ui: Ui = { sel: null, ghost: null, placing: null, insetTop: 0, insetBottom: 0, insetLeft: 0 };
  private g: CanvasRenderingContext2D; private sprites = new Sprites(); private scene!: Scene; private model!: Model; private lanes: Lane[] = []; private walkers: Walker[] = []; private bits: Bit[] = []; private floats: Float[] = []; private born = new Map<string, number>();
  private t = 0; private last = 0; private raf = 0; private dead = false; private dpr = 1; private slow = 0; private quality = 1; private fly: { from: { x: number; y: number; z: number }; to: { x: number; y: number; z: number }; t: number; d: number } | null = null; private push = { x: 0, y: 0 }; private night: Night | null = null; private waves: { i: number; j: number; c: string; born: number }[] = []; private wet = 0; private bolt = 0; private nextBolt = 6; private nextBurst = 0; private shade: { p: Path2D; hour: number; model: Model } | null = null; private flats: { p: Path2D; c: string; line?: number; alpha: number }[] = []; private glow = document.createElement('canvas'); private puff = document.createElement('canvas'); private murk = document.createElement('canvas'); private font: string; private painted = false; private roads = new Path2D(); private seed = '';
  private canvas: HTMLCanvasElement; private still: boolean; private onFrame: () => void;
  constructor(canvas: HTMLCanvasElement, still: boolean, onFrame: () => void) {
    this.canvas = canvas; this.still = still; this.onFrame = onFrame;
    this.g = canvas.getContext('2d')!; this.font = getComputedStyle(document.documentElement).getPropertyValue('--label') || 'sans-serif';
    for (const [c, a, b, n] of [[this.glow, 'rgba(255,214,140,.95)', 'rgba(255,190,100,0)', 64], [this.puff, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)', 128], [this.murk, 'rgba(8,24,34,1)', 'rgba(8,24,34,0)', 128]] as const) { c.width = c.height = n; const g = c.getContext('2d')!, r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, a); r.addColorStop(n === 128 ? 0.45 : 0.3, c === this.puff ? 'rgba(255,255,255,.75)' : c === this.murk ? 'rgba(8,24,34,.75)' : 'rgba(255,205,120,.4)'); r.addColorStop(1, b); g.fillStyle = r; g.fillRect(0, 0, n, n); }
  }
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); }
  /** Time of day on screen, 0 to 24. Election night is always night. Without motion it is always noon. */
  get hour() { if (this.night) return 22; if (this.still) return 13; const u = (this.t / DAY + 0.18) % 1; return u < 0.7 ? 6 + (u / 0.7) * 14 : (20 + ((u - 0.7) / 0.3) * 10) % 24; }
  get dark() { const h = this.hour, gloom = this.scene.sky === 'storm' ? 0.35 : 0; return Math.max(gloom, h < 12 ? 1 - step(5, 7, h) : step(18.4, 20.4, h)); }
  private get size() { const { cols, rows } = this.scene.grid; return { W: cols * STEP, H: rows * STEP, cols, rows }; }
  private inset = { top: 0, bottom: 0, left: 0 };
  private get mid(): [number, number] { return [(this.w + this.inset.left) / 2, (this.inset.top + this.h - this.inset.bottom) / 2]; }
  /** Menus open and close, so the middle of the free space slides instead of jumping. */
  private settle(q: number) { const u = this.ui, n = this.inset; n.top += (u.insetTop - n.top) * q; n.bottom += (u.insetBottom - n.bottom) * q; n.left += (u.insetLeft - n.left) * q; }

  /** A page can open before it has a size, so the first real size also sets the camera. */
  resize(w: number, h: number) { const blank = this.w < 8 || this.h < 8; if (!this.painted) this.settle(1); this.w = Math.max(1, w); this.h = Math.max(1, h); this.dpr = Math.min(2, devicePixelRatio || 1) * this.quality; this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr); if (blank && this.scene && this.w >= 8 && this.h >= 8) this.home(); this.wake(); }
  setScene(s: GameState, sc: Scene, mine: string, theirs: string) {
    const first = !this.scene, before = new Set(this.scene?.districts.flatMap((d) => d.works.map((w) => w.id))); this.scene = sc; this.seed = s.seed; this.model = build(s, sc, mine, theirs);
    if (!first) for (const d of sc.districts) for (const w of d.works) if (!before.has(w.id)) { this.born.set(w.id, this.t); const [a, b] = LOTS[w.slot]!; this.dust(d.i + a + 1.4, d.j + b + 1.4); }
    this.flats = this.model.flats.map((f) => ({ p: new Path2D(f.d), c: f.c, alpha: f.alpha ?? 1, ...(f.line ? { line: f.line } : {}) })); this.shade = null; const { W, H, cols, rows } = this.size;
    if (first) { let d = ''; for (let c = 0; c <= cols; c++) d += rect(c * STEP - ROAD, -ROAD, ROAD, H + ROAD); for (let r = 0; r <= rows; r++) d += rect(-ROAD, r * STEP - ROAD, W + ROAD, ROAD); this.roads = new Path2D(d); this.home(); }
    this.traffic(); this.people(); this.wake();
  }
  setUi(u: Partial<Ui>) { this.ui = { ...this.ui, ...u }; this.wake(); }
  setNight(n: Night | null) {
    const old = this.night; this.night = n; if (n) for (const c of n.counts) { const d = this.scene.districts.find((x) => x.id === c.areaId); if (d && old && c.precincts.some((p) => p.just)) this.waves.push({ i: d.i + 5, j: d.j + 5, c: c.leader ? n.colors[c.leader]! : '#ffffff', born: this.t }); }
    if (n?.called && !old?.called) this.nextBurst = this.t; this.wake();
  }
  say(areaId: string, text: string, tone: 'good' | 'bad' | 'plain') { const d = this.scene.districts.find((x) => x.id === areaId); if (!d || this.still) return; if (this.floats.length > 4) this.floats.shift(); this.floats.push({ i: d.i + 5, j: d.j + 5, text: text.length > 46 ? `${text.slice(0, 44)}…` : text, tone: tone === 'good' ? '#1f6b4a' : tone === 'bad' ? '#8d2438' : '#24403a', born: this.t }); }

  // Camera
  private fit() { const { W, H } = this.size, tw = (W + H + 1) * 11, th = (W + H) * 5.5 + 50, w = this.w - this.ui.insetLeft, h = this.h - this.ui.insetTop - this.ui.insetBottom; return Math.min(w / tw, h / th); }
  home(quick = true) { const { W, H } = this.size, z = Math.max(this.fit() * 1.02, Math.min(1.05, this.fit() * 2)), to = { x: at(W / 2, H / 2)[0], y: (W + H) * 2.75 - ROAD * 5, z }; if (quick) this.cam = to; else this.go(to); }
  private go(to: { x: number; y: number; z: number }) { this.push = { x: 0, y: 0 }; if (this.still) { this.cam = this.hold(to); this.wake(); } else this.fly = { from: { ...this.cam }, to: this.hold(to), t: 0, d: 0.75 }; }
  flyTo(i: number, j: number, z?: number) { const [x, y] = at(i, j); this.go({ x, y, z: z ?? this.cam.z }); }
  look(areaId: string, slot: number | null) { const d = this.scene.districts.find((x) => x.id === areaId); if (!d) return; const [a, b] = slot === null ? [3.6, 3.6] : LOTS[slot]!; this.flyTo(d.i + a + 1.4, d.j + b + 1.4, Math.max(this.cam.z, slot === null ? 1.3 : 1.7)); }
  private hold(c: { x: number; y: number; z: number }) { const { W, H } = this.size, z = Math.min(4.5, Math.max(this.fit() * 0.8, c.z)); return { z, x: Math.min(W * 11, Math.max(-H * 11, c.x)), y: Math.min((W + H) * 5.5, Math.max(0, c.y)) }; }
  drag(dx: number, dy: number) { this.fly = null; this.cam = this.hold({ ...this.cam, x: this.cam.x - dx / this.cam.z, y: this.cam.y - dy / this.cam.z }); this.push = { x: 0, y: 0 }; this.wake(); }
  fling(vx: number, vy: number) { if (!this.still) this.push = { x: vx, y: vy }; }
  zoom(m: number, sx?: number, sy?: number) { this.fly = null; const [mx, my] = this.mid, px = sx ?? mx, py = sy ?? my, before = this.world(px, py), next = this.hold({ ...this.cam, z: this.cam.z * m }); this.cam.z = next.z; this.cam = this.hold({ z: next.z, x: before[0] - (px - mx) / next.z, y: before[1] - (py - my) / next.z }); this.wake(); }
  zoomTo(m: number) { this.go({ ...this.cam, z: this.cam.z * m }); }
  world(sx: number, sy: number): [number, number] { const [mx, my] = this.mid; return [(sx - mx) / this.cam.z + this.cam.x, (sy - my) / this.cam.z + this.cam.y]; }
  /** Where a town point is on screen, in CSS pixels. */
  screen(i: number, j: number, up = 0): [number, number] { const [x, y] = at(i, j, up), [mx, my] = this.mid; return [(x - this.cam.x) * this.cam.z + mx, (y - this.cam.y) * this.cam.z + my]; }

  hit(sx: number, sy: number): Hit {
    const [x, y] = this.world(sx, sy), [i, j] = under(x, y), sc = this.scene; let near: Hit = null, best = 13;
    for (const w of this.walkers) if (w.n < 5) { const [a, b] = this.spot(w), [px, py] = at(a, b), d = Math.hypot(px - x, py - 6 - y) * Math.min(1.4, this.cam.z); if (d < best) { best = d; near = { kind: 'folk', areaId: w.area, n: w.n }; } } if (near) return near;
    for (const d of [...sc.districts].sort((a, b) => b.i + b.j - a.i - a.j)) for (const w of [...d.works].sort((a, b) => b.slot - a.slot)) { const [a, b] = LOTS[w.slot]!, [px, py] = at(d.i + a + LOT / 2, d.j + b + LOT / 2); if (Math.abs(x - px) < 24 && y < py + 13 && y > py - 26) return { kind: 'lot', lot: { areaId: d.id, slot: w.slot } }; }
    const [hx, hy] = at(sc.grid.hall[0] + 5, sc.grid.hall[1] + 3.5); if (Math.abs(x - hx) < 34 && y < hy + 12 && y > hy - 60) return { kind: 'hall' };
    const lot = this.lotAt(i, j, 0.2); if (lot) return { kind: 'lot', lot }; const d = sc.districts.find((o) => i >= o.i - 0.8 && i < o.i + BLOCK + 0.9 && j >= o.j - 0.8 && j < o.j + BLOCK + 0.9); if (d) return { kind: 'area', areaId: d.id };
    const [a, b] = sc.grid.hall; return i >= a && i < a + BLOCK && j >= b && j < b + BLOCK ? { kind: 'hall' } : null;
  }
  lotAt(i: number, j: number, slack: number): Lot | null { for (const d of this.scene.districts) for (const [slot, [a, b]] of LOTS.entries()) if (i >= d.i + a - slack && i <= d.i + a + LOT + slack && j >= d.j + b - slack && j <= d.j + b + LOT + slack) return { areaId: d.id, slot }; return null; }
  /** The free lot nearest to the finger, so a drop does not have to be exact. */
  nearest(sx: number, sy: number, open: Lot[]): Lot | null { const [i, j] = under(...this.world(sx, sy)); let top: Lot | null = null, far = 5; for (const l of open) { const d = this.scene.districts.find((x) => x.id === l.areaId)!, [a, b] = LOTS[l.slot]!, n = Math.hypot(d.i + a + 1.4 - i, d.j + b + 1.4 - j); if (n < far) { far = n; top = l; } } return top; }

  // Things that move
  private traffic() {
    const { W, H, cols, rows } = this.size, sc = this.scene; if (!this.lanes.length) { for (let c = 0; c <= cols; c++) for (const dir of [1, -1] as const) this.lanes.push({ along: 'j', fix: c * STEP - ROAD * (dir === 1 ? 0.72 : 0.28), dir, cars: [] }); for (let r = 0; r <= rows; r++) for (const dir of [1, -1] as const) this.lanes.push({ along: 'i', fix: r * STEP - ROAD * (dir === 1 ? 0.28 : 0.72), dir, cars: [] }); }
    // Busy parts of town get the cars. Lanes keep the ones they have, so nothing blinks out in view.
    const weight = this.lanes.map((l) => { const near = sc.districts.filter((d) => { const e = l.along === 'j' ? d.i : d.j; return l.fix > e - ROAD - 0.1 && l.fix < e + STEP + 0.1; }); return 0.35 + (near.length ? near.reduce((n, d) => n + d.bad.traffic, 0) / near.length : 0.2); }), all = weight.reduce((a, b) => a + b, 0);
    this.lanes.forEach((l, k) => { const want = Math.round((sc.cars * weight[k]!) / all), len = (l.along === 'i' ? W : H) + 50, R = (x: string) => rnd(`${this.seed}/${k}/${x}`);
      while (l.cars.length < want) { const n = l.cars.length, q = R(`k${n}`), kind: CarKind = q < 0.12 ? 'truck' : q > 0.96 ? 'police' : 'car'; l.cars.push({ p: this.painted ? -25 : ((n + 0.2 + R(`p${n}`) * 0.6) / want) * len - 25, v: 2, kind, c: kind === 'truck' ? ['#d9d4c6', '#7f98a6', '#b8794f'][n % 3]! : kind === 'police' ? '#2d3a44' : PAINT[Math.floor(R(`c${n}`) * PAINT.length)]!, len: kind === 'truck' ? 1.5 : 1, hold: 0 }); } while (l.cars.length > want) l.cars.pop(); });
    let bus = sc.buses; for (let k = 1; k < this.lanes.length && bus > 0; k += 3) { const c = this.lanes[k]!.cars.find((x) => x.kind === 'car'); if (c) { Object.assign(c, { kind: 'bus', c: '#1f8a70', len: 1.8 }); bus--; } } const hb = sc.grid.hall[1];
    // Hard Hat Hall protests by driving trucks past city hall, slowly.
    for (const l of this.lanes) for (const c of l.cars) if (c.hold === 9) { c.kind = 'car'; c.hold = 0; c.len = 1; } if (sc.trucks) for (const l of this.lanes) if (l.along === 'i' && Math.abs(l.fix - (hb + STEP - ROAD / 2)) < 1) for (const c of l.cars) { c.kind = 'truck'; c.c = FACTION_COLOR.trades; c.len = 1.6; c.hold = 9; }
    if (sc.sky === 'storm' || sc.districts.some((d) => d.damage > 0.2)) for (const [k, l] of this.lanes.entries()) if (k % 4 === 0 && l.cars[0]) Object.assign(l.cars[0], { kind: 'crew', c: '#e8772e', len: 1.5 });
  }
  private people() {
    const old = new Map(this.walkers.map((w) => [`${w.area}/${w.n}`, w])); this.walkers = [];
    for (const [k, d] of this.scene.districts.entries()) { const n = 9 + Math.round(Math.max(0, 0.5 - d.bad.parks) * 6) + d.works.length * 2; for (let q = 0; q < n; q++) { const R = (x: string) => rnd(`look/${this.seed}/${d.id}/${q}/${x}`), was = old.get(`${d.id}/${q}`); this.walkers.push({ d: k, area: d.id, n: q, ring: q % 2 === 0, p: was?.p ?? R('p') * 4, v: (R('v') < 0.5 ? -1 : 1) * (0.035 + R('w') * 0.035), shirt: SHIRT[Math.floor(R('s') * 5)]!, skin: Math.floor(R('k') * 5), mood: d.glad + (R('m') - 0.5) * 0.8 }); } }
  }
  private spot(w: Walker): [number, number] { const d = this.scene.districts[w.d]!, [x, y] = loop(w.p, w.ring ? 1.86 : 0.17); return [d.i + x, d.j + y]; }
  private move(dt: number) {
    const { W, H, cols, rows } = this.size, slowDay = this.scene.sky === 'rain' || this.scene.sky === 'snow' ? 0.75 : this.scene.sky === 'storm' ? 0.55 : 1, phase = this.t % (HOLD * 2 + 2);
    for (const l of this.lanes) {
      const len = (l.along === 'i' ? W : H) + 50, cross = l.along === 'i' ? cols : rows, green = l.along === 'i' ? phase < HOLD : phase > HOLD + 1 && phase < HOLD * 2 + 1, cars = l.cars; cars.sort((x, y) => y.p - x.p);
      cars.forEach((c, n) => {
        const ahead = n ? cars[n - 1]! : cars.at(-1)!, gap = (n ? ahead.p : ahead.p + len) - c.p - (ahead.len + c.len) / 2; let room = cars.length > 1 ? gap : 99;
        if (!green) for (let k = 0; k <= cross; k++) { const line = (l.dir === 1 ? k * STEP - ROAD : -k * STEP + 0) - 0.45 - c.len / 2, d = line - this.track(l, c.p); if (d > -0.05 && d < 5) room = Math.min(room, d + 0.35); }
        const top = (c.hold === 9 ? 0.9 : c.kind === 'bus' ? 2.1 : 2.8) * slowDay, want = 0.55 + c.v * 0.55 + Math.max(0, (c.v * (c.v - (n ? ahead.v : c.v))) / 3), acc = 1.8 * (1 - (c.v / top) ** 4 - (want / Math.max(0.12, room)) ** 2); c.v = Math.max(0, Math.min(top, c.v + Math.max(-7, acc) * dt)); c.p += c.v * dt; if (c.p > len - 25) c.p -= len; });
    }
    for (const w of this.walkers) w.p += w.v * dt * (this.scene.sky === 'clear' || this.scene.sky === 'cloud' ? 1 : 1.5);
    for (const b of this.bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.g * dt; } this.bits = this.bits.filter((b) => b.life > 0); this.floats = this.floats.filter((f) => this.t - f.born < 4.2); this.waves = this.waves.filter((f) => this.t - f.born < 2.4);
    const raining = this.scene.sky === 'rain' || this.scene.sky === 'storm'; this.wet += ((raining ? 1 : 0) - this.wet) * Math.min(1, dt / (raining ? 6 : 30));
    if (this.scene.sky === 'storm' && this.t > this.nextBolt) { this.bolt = this.t; this.nextBolt = this.t + 7 + Math.random() * 9; }
    if (this.t > this.nextBurst && (this.night?.called || this.scene.districts.some((d) => d.fresh))) { this.nextBurst = this.t + (this.night ? 0.8 : 5); this.party(); }
  }
  /** Lanes run away from 0 in their own direction, so the light lines are measured the same way. */
  private track(l: Lane, p: number) { return l.dir === 1 ? p : p - (l.along === 'i' ? this.size.W : this.size.H); }
  private along(l: Lane, p: number): [number, number] { const q = l.dir === 1 ? p : (l.along === 'i' ? this.size.W : this.size.H) - p; return l.along === 'i' ? [q, l.fix] : [l.fix, q]; }
  private dust(i: number, j: number) { if (this.still) return; const [x, y] = at(i, j); for (let k = 0; k < 26; k++) { const a = Math.random() * 6.3; this.bits.push({ x, y: y + 6, vx: Math.cos(a) * 34, vy: Math.sin(a) * 15 - 6, g: 6, life: 0.7 + Math.random() * 0.5, max: 1.2, c: ['#d8c39a', '#c3a878', '#efe2c4'][k % 3]!, r: 2 + Math.random() * 2.4 }); } }
  private party() {
    if (this.still) return; const n = this.night, [hi, hj] = this.scene.grid.hall, d = this.scene.districts.filter((x) => x.fresh), pick = d[Math.floor(Math.random() * d.length)];
    if (n?.called) { const c = n.colors[n.called.split(',')[0]!] ?? '#f7d58a', [x, y] = at(hi + Math.random() * 10, hj + Math.random() * 6, 11 + Math.random() * 9); for (let k = 0; k < 46; k++) { const a = (k / 46) * 6.28, v = 34 + (k % 3) * 13; this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 16, life: 1.5, max: 1.5, c: k % 3 ? c : '#fff4cf', r: 1.7 }); } }
    else if (pick) { const w = pick.works.find((b) => b.open && b.level === 1 && this.scene.day - b.opens < 20)!, [a, b] = LOTS[w.slot]!, [x, y] = at(pick.i + a + 1.4, pick.j + b + 1.4, 3); for (let k = 0; k < 40; k++) this.bits.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: -22 - Math.random() * 34, g: 46, life: 2, max: 2, c: ['#f7d35e', '#e86f8a', '#5fb0dd', '#7ccf95'][k % 4]!, r: 1.3 }); }
  }

  // Painting
  wake() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.frame); }
  private frame = (now: number) => {
    this.raf = 0; if (this.dead || !this.scene || this.w < 8 || this.h < 8) return; const real = Math.min(0.25, (now - this.last) / 1000 || 0), dt = Math.min(0.05, real); this.last = now;
    this.settle(this.still || !this.painted ? 1 : Math.min(1, dt * 7)); if (!this.still) { this.t += dt; this.move(dt); if (this.fly) { this.fly.t += dt; const f = this.fly, e = ease(Math.min(1, f.t / f.d)); this.cam = { x: f.from.x + (f.to.x - f.from.x) * e, y: f.from.y + (f.to.y - f.from.y) * e, z: f.from.z * (f.to.z / f.from.z) ** e }; if (f.t >= f.d) this.fly = null; } else if (Math.abs(this.push.x) + Math.abs(this.push.y) > 4) { this.cam = this.hold({ ...this.cam, x: this.cam.x - (this.push.x * dt) / this.cam.z, y: this.cam.y - (this.push.y * dt) / this.cam.z }); const f = Math.exp(-dt * 4.5); this.push = { x: this.push.x * f, y: this.push.y * f }; }
      // A phone that cannot keep up gets a softer picture instead of a jerky one.
      if (this.painted && real < 0.2) { this.slow = this.slow * 0.96 + real * 0.04; if (this.slow > 0.03 && this.quality > 0.5) { this.quality -= 0.2; this.slow = 0.016; this.resize(this.w, this.h); } } }
    else { this.t = 4; this.wet = this.scene.sky === 'rain' || this.scene.sky === 'storm' ? 1 : 0; }
    this.paint(); this.painted = true; this.onFrame(); if (!this.still) this.wake();
  };
  private paint() {
    const g = this.g, { cam, dpr, t, scene: sc, model: m } = this, n = this.dark, hour = this.hour, [mx, my] = this.mid, k = cam.z * dpr, dusk = Math.max(0, 1 - Math.abs(hour - 18.9) / 1.7, 1 - Math.abs(hour - 6.3) / 1.2), [x0, y0] = this.world(-60, -60), [x1, y1] = this.world(this.w + 60, this.h + 90), seen = (x: number, y: number, up = 90) => x > x0 - 40 && x < x1 + 40 && y > y0 - 20 && y < y1 + up;
    this.sprites.begin(Math.min(9, 2 ** (Math.ceil(Math.log2(k) * 2) / 2))); const col = (c: string) => (n < 0.02 ? c : blend(c, moonlit(c), Math.round(n * 24) / 24)), world = () => g.setTransform(k, 0, 0, k, (mx - cam.x * cam.z) * dpr, (my - cam.y * cam.z) * dpr);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = col('#7fae72'); g.fillRect(0, 0, this.canvas.width, this.canvas.height); world();
    for (const f of this.flats) { g.globalAlpha = f.alpha; if (f.line) { g.strokeStyle = col(f.c); g.lineWidth = f.line; g.stroke(f.p); } else { g.fillStyle = col(f.c); g.fill(f.p); } } g.globalAlpha = 1;
    // Rain darkens the streets, then stands where the drains are poor.
    if (this.wet > 0.03) { g.globalAlpha = this.wet * 0.22; g.fillStyle = '#16323f'; g.fill(this.roads); for (const p of m.pools) { const [x, y] = at(p.i, p.j), r = p.r * (0.4 + this.wet * (sc.sky === 'storm' ? 1.5 : 0.9)); if (!seen(x, y)) continue; g.globalAlpha = 0.75 * this.wet; g.fillStyle = col('#7fb6cf'); g.beginPath(); g.ellipse(x, y, r * 13, r * 6.5, 0, 0, 7); g.fill(); g.globalAlpha = 0.5 * this.wet; g.strokeStyle = '#dff1f8'; g.lineWidth = 0.7; const q = (t * 0.9 + p.i) % 1; g.beginPath(); g.ellipse(x, y, r * 11 * q, r * 5.5 * q, 0, 0, 7); g.stroke(); } if (sc.sky === 'storm') for (const d of sc.districts) if (d.bad.drains > 0.35) { g.globalAlpha = 0.42 * d.bad.drains * this.wet; g.fillStyle = col('#5d9fbf'); g.fill(new Path2D(rect(d.i - 0.4, d.j - 0.4, BLOCK + 0.8, BLOCK + 0.8))); } g.globalAlpha = 1; }
    if (this.night) this.tally(g);
    // The sun moves, so shadows swing round and stretch toward evening.
    if (this.shade?.model !== m || Math.abs(this.shade.hour - hour) > 0.12) { const u = (hour - 13) / 7, di = 0.55 + u * 0.75, dj = 0.35 - u * 0.5, p = new Path2D(); for (const b of m.slabs) { const v = Math.min(5, b.h) * 0.62, q = hull([[b.i, b.j], [b.i + b.w, b.j], [b.i + b.w, b.j + b.d], [b.i, b.j + b.d], [b.i + di * v, b.j + dj * v], [b.i + b.w + di * v, b.j + dj * v], [b.i + b.w + di * v, b.j + b.d + dj * v], [b.i + di * v, b.j + b.d + dj * v]]); q.forEach(([i, j], z) => { const [x, y] = at(i, j); if (z) p.lineTo(x, y); else p.moveTo(x, y); }); p.closePath(); } this.shade = { p, hour, model: m }; }
    g.globalAlpha = (sc.sky === 'clear' ? 0.24 : 0.12) * (1 - n * 0.7); g.fillStyle = '#0b1f2a'; g.fill(this.shade.p); g.globalAlpha = 1; this.pads(g, col);

    const things: { z: number; f: () => void }[] = []; for (const it of m.items) { const [x, y] = at(it.i, it.j); if (seen(x, y)) things.push({ z: it.z, f: () => this.item(it, x, y, n) }); }
    for (const l of this.lanes) { const v = l.along === 'i' ? 1 : 0; for (const c of l.cars) { const [i, j] = this.along(l, c.p), [x, y] = at(i, j); if (seen(x, y)) things.push({ z: i + j + 0.3, f: () => { const bump = c.v > 0.8 && this.rough(i, j) ? Math.abs(Math.sin(t * 9 + c.len + l.fix)) * 0.9 : 0; this.sprites.draw(g, `car/${c.kind}/${c.c}/${v}`, () => <Car kind={c.kind} c={c.c} along={l.along} />, CAR, x, y - bump, n, t, '#ffe9a8'); if (c.v < 0.35 && (n > 0.2 || this.cam.z > 1.3)) { const [bx, by] = at(l.along === 'i' ? i - (l.dir * c.len) / 2 : i, l.along === 'j' ? j - (l.dir * c.len) / 2 : j, 0.3); g.fillStyle = '#ff4a3d'; g.fillRect(bx - 1.6, by - 0.8, 3.2, 1.4); } } }); } }
    const out = (1 - n * (sc.lateNight ? 0.25 : 0.7)) * (sc.sky === 'storm' ? 0.25 : 1), umbrella = sc.sky === 'rain'; this.walkers.forEach((w) => { if (w.n >= 5 && rnd(`${w.area}${w.n}`) > out) return; const [i, j] = this.spot(w), [x, y] = at(i, j); if (seen(x, y)) things.push({ z: i + j, f: () => { this.man(g, w.shirt, w.skin, umbrella ? 'umbrella' : null, x, y, n, Math.floor(t * 5 + w.p * 9) % 2, 0.78); const cry = Math.floor((t + w.n * 7.3 + w.d * 3.1) / 5); if (rnd(`${cry}/${w.area}/${w.n}`) < 0.09) this.feel(g, x, y - 15, (t + w.n * 7.3 + w.d * 3.1) % 5, w.mood); } }); });
    for (const c of sc.crowds) this.crowd(c, things, n, seen); if (this.night?.called) this.winners(things, n);
    things.sort((a, b) => a.z - b.z); for (const o of things) o.f(); this.ghost(g);

    if (n > 0.05) this.lights(g, n, seen); for (const b of this.bits) { g.globalAlpha = Math.min(1, (b.life / b.max) * 1.6); g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r * (this.night ? 1 : 0.6 + 0.4 * (b.life / b.max)), 0, 7); g.fill(); } g.globalAlpha = 1;
    this.sky(g, n, dusk, world); this.labels(g);
  }
  private item(it: Item, x: number, y: number, n: number) {
    const g = this.g, b = it.id === undefined ? undefined : this.born.get(it.id); let lift = 0; if (b !== undefined && this.t - b < 0.7) { const q = (this.t - b) / 0.7; lift = q < 0.55 ? 60 * (1 - (q / 0.55) ** 2) : 7 * Math.sin(((q - 0.55) / 0.45) * Math.PI); }
    let glow: string | null = it.lit ? '#ffd98a' : null; if (this.night && it.home) { const c = this.night.counts.find((q) => q.areaId === it.home!.areaId), p = c?.precincts[it.home.n % c.precincts.length]; glow = p?.leader ? this.night.colors[p.leader]! : c ? '#46506a' : null; if (p?.leader && !p.full) glow = blend(glow!, '#46506a', 0.45); }
    this.sprites.draw(g, it.key, it.make, it.room, x, y - lift, n, this.t + (it.i % 3), glow, it.roof, it.scale);
  }
  private man(g: CanvasRenderingContext2D, shirt: string, skin: number, prop: Prop, x: number, y: number, n: number, stepping: number, scale: number) { this.sprites.draw(g, `man/${shirt}/${skin}/${prop}/${stepping}`, () => <Person shirt={shirt} skin={skin} prop={prop} step={stepping} />, MAN, x, y, n, this.t, '#ffc857', false, scale); }
  /** A small heart or a small storm over somebody's head. */
  private feel(g: CanvasRenderingContext2D, x: number, y: number, age: number, mood: number) { if (age > 2.6 || Math.abs(mood) < 0.08) return; g.save(); g.translate(x, y - age * 2.4); g.globalAlpha = Math.min(1, age * 4, (2.6 - age) * 2); g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(0, -4, 6, 5.2, 0, 0, 7); g.fill(); if (mood > 0) { g.fillStyle = '#d9405a'; g.fill(marks().heart); } else { g.strokeStyle = '#8d2438'; g.lineWidth = 1.2; g.stroke(marks().cross); } g.restore(); }
  private rough(i: number, j: number) { return this.scene.districts.some((d) => d.bad.roads > 0.45 && i > d.i - 0.2 && i < d.i + STEP && j > d.j - 0.2 && j < d.j + STEP); }
  private crowd(c: Crowd, things: { z: number; f: () => void }[], n: number, seen: (x: number, y: number) => boolean) {
    const t = this.t, sc = this.scene, color = c.who ? FACTION_COLOR[c.who] : c.kind === 'theirs' ? this.colors.theirs : this.colors.mine, prop = (k: number): Prop => { if (c.kind === 'glad') return k % 3 ? 'balloon' : 'flag'; if (c.kind === 'ribbon') return k % 3 ? null : 'balloon'; if (c.kind !== 'angry') return k % 2 ? 'flag' : null; const own: Prop = c.who === 'porch' ? 'stroller' : c.who === 'heritage' ? 'candle' : c.who === 'greens' ? 'bucket' : c.who === 'wallet' ? 'paper' : null; return k % 2 ? 'sign' : own; };
    const d = c.at === 'hall' ? null : sc.districts.find((x) => x.id === c.at); if (c.at !== 'hall' && !d) return; const angry = sc.crowds.filter((x) => x.at === 'hall').indexOf(c), [hi, hj] = sc.grid.hall, home: [number, number] = [[2.2, 7.6], [8, 7.6], [5, 9.35]][angry] as [number, number] ?? [5, 9.35], rib = d?.works.find((b) => `ribbon-${b.id}` === c.id);
    for (let k = 0; k < c.n; k++) {
      let i: number, j: number; const jig = (rnd(`${c.id}/${k}`) - 0.5) * 0.3; if (d && c.kind === 'angry') { const [a, b] = loop(t * 0.022 + k * 0.045 - (k % 2) * 0.01, k % 2 ? -0.35 : -0.7); i = d.i + a; j = d.j + b; } else if (d && rib) { const [a, b] = LOTS[rib.slot]!; i = d.i + a + (k % 6) * 0.5 + jig; j = d.j + b + LOT + 0.15 + Math.floor(k / 6) * 0.3; } else if (d) { const front = c.kind === 'rally'; i = d.i + (front ? 2.4 + (k % 9) * 0.65 + jig : 8.2 + Math.floor(k / 4) * 0.3); j = d.j + (front ? 8.15 + Math.floor(k / 9) * 0.35 : 3 + (k % 4) * 0.5 + jig); } else { const r = 0.44 * Math.sqrt(k + 0.4), a = k * 2.4; i = hi + home[0] + Math.cos(a) * r * 1.05; j = hj + home[1] + Math.sin(a) * r * (angry === 2 ? 0.35 : 0.8); }
      const [x, y] = at(i, j); if (!seen(x, y)) continue; const hop = this.still ? 0 : Math.max(0, Math.sin(t * (c.kind === 'angry' ? 5 : 3.4) + k * 1.7)) * (c.kind === 'theirs' ? 0.8 : 2); things.push({ z: i + j, f: () => this.man(this.g, color, k % 5, prop(k), x, y - hop, n, d && c.kind === 'angry' ? Math.floor(t * 5 + k) % 2 : 0, 0.86) });
    }
  }
  /** The winner's people fill the square once the race is called. */
  private winners(things: { z: number; f: () => void }[], n: number) { const id = this.night!.called!.split(',')[0]!, c = this.night!.colors[id] ?? '#f7d58a', [hi, hj] = this.scene.grid.hall; for (let k = 0; k < 54; k++) { const i = hi + 0.9 + (k % 12) * 0.72 + rnd(`w${k}`) * 0.3, j = hj + 6 + Math.floor(k / 12) * 0.8 + rnd(`v${k}`) * 0.3; if (Math.hypot(i - hi - 5, j - hj - 7.5) < 1.3) continue; const [x, y] = at(i, j), hop = this.still ? 0 : Math.max(0, Math.sin(this.t * 6 + k * 1.3)) * 3.4; things.push({ z: i + j, f: () => this.man(this.g, c, k % 5, k % 3 ? 'flag' : 'balloon', x, y - hop, n * 0.6, 0, 0.9) }); } }
  colors = { mine: '#24538a', theirs: '#b5730c' };
  private pads(g: CanvasRenderingContext2D, col: (c: string) => string) {
    const { sel, placing: p } = this.ui, pulse = this.still ? 0.7 : 0.55 + 0.35 * Math.sin(this.t * 4.5), spot = (l: Lot) => { const d = this.scene.districts.find((x) => x.id === l.areaId)!, [a, b] = LOTS[l.slot]!; return rect(d.i + a, d.j + b, LOT, LOT); }, ring = (d: string, c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w / Math.min(1.6, this.cam.z); g.lineJoin = 'round'; g.stroke(new Path2D(d)); };
    if (p) for (const o of p.open) { const d = spot(o.lot); g.globalAlpha = pulse; g.fillStyle = o.best ? '#f7d35e' : '#8ff0b4'; g.fill(new Path2D(d)); g.globalAlpha = 1; ring(d, o.best ? '#fff3bf' : '#e6ffee', o.best ? 3 : 2); }
    else for (const d of this.scene.districts) for (const [slot, [a, b]] of LOTS.entries()) if (!d.works.some((w) => w.slot === slot)) { const [x, y] = at(d.i + a + 1.4, d.j + b + 1.4); g.strokeStyle = col('#fff9ec'); g.globalAlpha = 0.75; g.lineWidth = 1.7; g.beginPath(); g.moveTo(x - 4.4, y); g.lineTo(x + 4.4, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); g.stroke(); g.globalAlpha = 1; }
    if (sel) { const d = this.scene.districts.find((x) => x.id === sel.areaId); if (d) ring(rect(d.i, d.j, BLOCK, BLOCK), 'rgba(247,213,138,.95)', 3); if (sel.slot !== null) ring(spot({ areaId: sel.areaId, slot: sel.slot }), '#ffffff', 3); }
  }
  private ghost(g: CanvasRenderingContext2D) {
    const { sel, ghost, placing: p } = this.ui, kind = p?.kind ?? ghost, lot = p ? p.lot : sel && sel.slot !== null ? { areaId: sel.areaId, slot: sel.slot } : null; if (!kind) return; let i: number, j: number; if (lot) { const d = this.scene.districts.find((x) => x.id === lot.areaId)!; [i, j] = LOTS[lot.slot]!; i += d.i; j += d.j; if (d.works.some((w) => w.slot === lot.slot)) return; } else if (p?.at) { i = p.at[0] - 1.4; j = p.at[1] - 1.4; } else return;
    const [x, y] = at(i, j), up = this.still ? 0 : 2 + Math.sin(this.t * 4) * 1.6; g.globalAlpha = lot ? 0.82 : 0.6; this.sprites.draw(g, `works/${kind}/1`, () => <Works kind={kind} i={0} j={0} n={1} />, [-36, -58, 72, 94], x, y - up, 0, this.t, null); g.globalAlpha = 1;
  }
  private lights(g: CanvasRenderingContext2D, n: number, seen: (x: number, y: number) => boolean) {
    g.globalCompositeOperation = 'lighter'; const spot = (x: number, y: number, r: number, a: number) => { g.globalAlpha = a * n; g.drawImage(this.glow, x - r, y - r / 2, r * 2, r); };
    for (const l of this.model.lamps) { const [x, y] = at(l.i, l.j); if (seen(x, y)) { if (l.ok && !this.scene.districts.find((d) => d.id === l.areaId)?.dark) spot(x + 4, y, 34, 0.5); } }
    for (const l of this.lanes) for (const c of l.cars) { const f = l.dir * (c.len / 2 + 0.9), [i, j] = this.along(l, c.p), [x, y] = at(l.along === 'i' ? i + f : i, l.along === 'j' ? j + f : j, 0.1); if (seen(x, y)) spot(x, y, 13, 0.6); }
    const [a, b] = this.scene.grid.hall, [hx, hy] = at(a + 5, b + 6); spot(hx, hy, 90, 0.42); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  /** Election night: the ground takes the color of whoever leads there, stronger as more is counted, and each new count sends out a ring. */
  private tally(g: CanvasRenderingContext2D) {
    for (const c of this.night!.counts) { const d = this.scene.districts.find((x) => x.id === c.areaId); if (!d || !c.leader) continue; g.globalAlpha = 0.28 + 0.4 * (c.done / Math.max(1, c.total)); g.fillStyle = this.night!.colors[c.leader]!; g.fill(new Path2D(rect(d.i, d.j, BLOCK, BLOCK))); }
    for (const w of this.waves) { const q = (this.t - w.born) / 2.4, [x, y] = at(w.i, w.j); g.globalAlpha = (1 - q) * 0.9; g.strokeStyle = w.c; g.lineWidth = 9 * (1 - q) + 1; g.beginPath(); g.ellipse(x, y, 30 + q * 260, 15 + q * 130, 0, 0, 7); g.stroke(); } g.globalAlpha = 1;
  }
  private sky(g: CanvasRenderingContext2D, n: number, dusk: number, world: () => void) {
    const sc = this.scene, t = this.t, many = sc.sky === 'clear' ? 4 : 9, { W, H } = this.size, wide = (W + H) * 11 + 900;
    // Clouds ride above the town and slide faster than the ground when you move, which is what gives the scene its height.
    if (!this.night) for (let k = 0; k < many; k++) { const v = 7 + rnd(`cv${k}`) * 5, x = ((rnd(`cx${k}`) * wide + t * v) % wide) - wide / 2, y = rnd(`cy${k}`) * ((W + H) * 5.5 + 300) - 150, r = 95 + rnd(`cr${k}`) * 90; g.globalAlpha = (sc.sky === 'clear' ? 0.16 : 0.2) * (1 - n); this.blob(g, x, y, r, true); const lift = 1.35, cx = this.cam.x + (x - this.cam.x) * lift, cy = this.cam.y + (y - 150 - this.cam.y) * lift; g.globalAlpha = Math.max(0, Math.min(0.55, 1.25 - this.cam.z * 0.62)) * (1 - n * 0.75) * (sc.sky === 'clear' ? 0.8 : 1); if (g.globalAlpha > 0.02) this.blob(g, cx, cy, r * 1.1, false); }
    if (!this.still && sc.sky !== 'storm' && n < 0.5) { g.globalAlpha = 0.75; g.strokeStyle = '#26322f'; g.lineWidth = 1.1; for (let k = 0; k < 7; k++) { const x = ((t * 26) % wide) - wide / 2 - Math.abs(k - 3) * 13, y = 120 + (k - 3) * 9 + Math.sin(t * 0.3) * 60, f = Math.sin(t * 9 + k) * 2.4; g.beginPath(); g.moveTo(x - 4.5, y - f); g.quadraticCurveTo(x - 1.5, y - 1, x, y); g.quadraticCurveTo(x + 1.5, y - 1, x + 4.5, y - f); g.stroke(); } } world(); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.globalAlpha = 1;
    if (dusk > 0.02 && !this.night) { g.globalAlpha = dusk * 0.24; g.fillStyle = '#ff9350'; g.fillRect(0, 0, this.w, this.h); } if (sc.sky !== 'clear' && !this.night) { g.globalAlpha = sc.sky === 'storm' ? 0.3 : 0.13; g.fillStyle = '#5b7080'; g.fillRect(0, 0, this.w, this.h); }
    const haze = g.createLinearGradient(0, 0, 0, this.h * 0.5); haze.addColorStop(0, n > 0.5 ? 'rgba(14,24,48,.75)' : 'rgba(205,228,236,.5)'); haze.addColorStop(1, 'rgba(205,228,236,0)'); g.globalAlpha = 1; g.fillStyle = haze; g.fillRect(0, 0, this.w, this.h * 0.5);
    if (sc.sky === 'rain' || sc.sky === 'storm') { const hard = sc.sky === 'storm' ? 2 : 1, many = Math.min(260, (this.w * this.h) / 4200) * hard, lean = hard * 26; g.strokeStyle = '#dcecf4'; g.globalAlpha = 0.42; g.lineWidth = 1.1; g.beginPath(); for (let k = 0; k < many; k++) { const v = 620 + (k % 5) * 90, y = ((rnd(`ry${k}`) * this.h * 1.2 + t * v) % (this.h * 1.2)) - this.h * 0.1, x = (rnd(`rx${k}`) * (this.w + 200) - (y / this.h) * lean * 3) % (this.w + 60); g.moveTo(x, y); g.lineTo(x - lean * 0.22, y + 15 + (k % 4) * 4); } g.stroke(); }
    if (sc.sky === 'snow') { g.fillStyle = '#ffffff'; g.globalAlpha = 0.85; g.beginPath(); for (let k = 0; k < Math.min(200, (this.w * this.h) / 4600); k++) { const y = (rnd(`sy${k}`) * this.h + t * (34 + (k % 5) * 12)) % this.h, x = (((rnd(`sx${k}`) * this.w + Math.sin(t * 0.8 + k) * 18 - t * 9) % this.w) + this.w) % this.w, r = 1 + (k % 3) * 0.7; g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.fill(); }
    // One soft flash, never closer than seven seconds apart.
    if (this.bolt && t - this.bolt < 0.5) { g.globalAlpha = 0.26 * (1 - (t - this.bolt) / 0.5); g.fillStyle = '#eef4ff'; g.fillRect(0, 0, this.w, this.h); } g.globalAlpha = 1;
  }
  private blob(g: CanvasRenderingContext2D, x: number, y: number, r: number, shadow: boolean) { for (const [a, b, c] of [[0, 0, 1], [-0.55, 0.1, 0.7], [0.6, 0.08, 0.75], [0.15, -0.2, 0.7]] as const) { const w = r * c; g.drawImage(shadow ? this.murk : this.puff, x + a * r - w, y + b * r - w * 0.5, w * 2, w); } }
  private labels(g: CanvasRenderingContext2D) {
    g.textAlign = 'center'; g.textBaseline = 'middle'; const pill = (x: number, y: number, text: string, bg: string, fg: string, dot?: string) => { const w = g.measureText(text).width + (dot ? 26 : 14); g.fillStyle = bg; g.beginPath(); g.roundRect(x - w / 2, y - 11, w, 22, 3); g.fill(); if (dot) { g.fillStyle = dot; g.beginPath(); g.arc(x - w / 2 + 10, y, 4, 0, 7); g.fill(); } g.fillStyle = fg; g.fillText(text, x + (dot ? 6 : 0), y + 1); };
    g.font = `700 14px ${this.font}`; for (const d of this.scene.districts) { const [x, y] = this.screen(d.i + BLOCK, d.j + BLOCK), on = this.ui.sel?.areaId === d.id, c = this.night?.counts.find((q) => q.areaId === d.id); if (x < -80 || x > this.w + 80 || y < -20 || y > this.h + 20) continue; if (this.night) { if (c) pill(x, y - 3, c.leader ? `${d.name} ${Math.round(c.share * 100)}%` : d.name, 'rgba(8,14,26,.88)', '#fff9ec', c.leader ? this.night.colors[c.leader] : '#6b7590'); continue; } pill(x, y - 3, d.name, on ? '#f7d58a' : 'rgba(11,33,29,.88)', on ? '#102e29' : '#fff9ec'); }
    { const [x, y] = this.screen(this.scene.grid.hall[0] + BLOCK, this.scene.grid.hall[1] + BLOCK); pill(x, y - 3, 'City hall', 'rgba(72,28,40,.9)', '#fff9ec'); }
    g.font = `700 15px ${this.font}`; for (const f of this.floats) { const a = this.t - f.born, [x, y] = this.screen(f.i, f.j, 4); g.globalAlpha = Math.min(1, a * 4, (4.2 - a) * 1.6); const w = g.measureText(f.text).width; pill(Math.min(this.w - w / 2 - 14, Math.max(w / 2 + 14, x)), y - a * 13, f.text, '#fffaf0', f.tone); } g.globalAlpha = 1;
  }
}
// Made on first use, so this file also loads where there is no canvas, such as the handoff builder.
let made: { heart: Path2D; cross: Path2D } | null = null; const marks = () => (made ??= { heart: new Path2D('M0-1.4C-4-4-3.4-7-1.6-7-.6-7 0-6.2 0-5.6 0-6.2.6-7 1.6-7 3.4-7 4-4 0-1.4z'), cross: new Path2D('M-3-7.4 0-5M3-7.4 0-5M-2.8-1.8q2.8-2.4 5.6 0') });
