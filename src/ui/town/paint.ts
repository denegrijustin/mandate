import { Children, isValidElement, type ReactNode } from 'react';

/** Paints the shapes in art.tsx on a canvas. Each shape is read once into a flat list of paths, then kept as a small
 *  picture for day and one for night, so hundreds of them can move at once on a phone. */
export type Mat = [number, number, number, number, number, number];
export interface Op { d: string; m: Mat; fill: string | null; stroke: string | null; w: number; o: number; round: boolean; lit: boolean; top: boolean; anim: { cls: string; delay: number; pre: Mat } | null; path?: Path2D }
const ID: Mat = [1, 0, 0, 1, 0, 0];
export const mul = (a: Mat, b: Mat): Mat => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
export function matrix(t: string | undefined): Mat {
  let m = ID; for (const [, f, a] of (t ?? '').matchAll(/(\w+)\(([^)]*)\)/g)) { const n = a!.trim().split(/[\s,]+/).map(Number); if (f === 'translate') m = mul(m, [1, 0, 0, 1, n[0]!, n[1] ?? 0]); if (f === 'scale') m = mul(m, [n[0]!, 0, 0, n[1] ?? n[0]!, 0, 0]); if (f === 'rotate') { const r = (n[0]! * Math.PI) / 180; m = mul(m, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]); } } return m;
}
const MOVES = new Set(['spin', 'crane', 'puff', 'duck', 'blink', 'spout', 'flag']), num = (x: unknown, d = 0) => (x === undefined ? d : Number(x));
const round = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0z`;
interface Ctx { m: Mat; fill: string; stroke: string | null; w: number; o: number; round: boolean; anim: Op['anim'] }
/** Reads a drawing into paths. It understands only what art.tsx uses: shapes, groups and simple components. */
export function read(node: ReactNode): Op[] {
  const out: Op[] = [];
  const walk = (n: ReactNode, c: Ctx) => {
    if (Array.isArray(n)) { n.forEach((x) => walk(x, c)); return; } if (!isValidElement(n)) return; const { type } = n, p = n.props as Record<string, unknown> & { children?: ReactNode };
    if (typeof type === 'function') { walk((type as (p: unknown) => ReactNode)(p), c); return; }
    if (typeof type !== 'string') { Children.forEach(p.children, (x) => walk(x, c)); return; }
    const cls = String(p.className ?? '').split(' ').find((x) => MOVES.has(x)); let m = mul(c.m, matrix(p.transform as string | undefined)), anim = c.anim;
    if (cls && !anim) { anim = { cls: String(p.className), delay: parseFloat(String((p.style as { animationDelay?: string } | undefined)?.animationDelay ?? '0')) || 0, pre: m }; m = ID; }
    const now: Ctx = { m, anim, fill: (p.fill as string | undefined) ?? c.fill, stroke: (p.stroke as string | undefined) ?? c.stroke, w: num(p.strokeWidth, c.w), o: c.o * num(p.opacity, 1), round: p.strokeLinecap === 'round' || c.round };
    if (type === 'g') { Children.forEach(p.children, (x) => walk(x, now)); return; }
    const d = type === 'path' ? String(p.d) : type === 'polygon' ? `M${String(p.points).split(' ').join('L')}z` : type === 'circle' ? round(num(p.cx), num(p.cy), num(p.r), num(p.r)) : type === 'ellipse' ? round(num(p.cx), num(p.cy), num(p.rx), num(p.ry)) : type === 'rect' ? `M${num(p.x)} ${num(p.y)}h${num(p.width)}v${num(p.height)}h${-num(p.width)}z` : ''; if (!d) return;
    out.push({ d, m: now.m, anim, fill: now.fill === 'none' || now.fill === 'transparent' ? null : now.fill, stroke: now.stroke === 'none' ? null : now.stroke, w: now.w, o: now.o, round: now.round, lit: !!p['data-lit'], top: !!p['data-top'] });
  };
  walk(node, { m: ID, fill: '#000000', stroke: null, w: 1, o: 1, round: false, anim: null }); return out;
}

const hex = (c: string): [number, number, number] => { const h = c.length === 4 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1, 7); return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)) as [number, number, number]; };
export const blend = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`; };
const dark = new Map<string, string>();
/** The same color by moonlight. */
export function moonlit(c: string): string { let n = dark.get(c); if (!n) { const [r, g, b] = hex(c); n = `#${[r * 0.3 + 6, g * 0.36 + 10, b * 0.56 + 24].map((v) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`; dark.set(c, n); } return n; }

export interface Tone { night: boolean; /** Color of lit windows after dark, or null when nobody is home. */ glow: string | null; snow: boolean }
const shade = (c: string, o: Op, t: Tone) => { let x = c; if (t.snow && o.top) x = blend(x, '#f4f8fa', 0.78); if (!t.night) return x; return o.lit ? t.glow ?? '#1b2536' : moonlit(x); };
export function paintOps(g: CanvasRenderingContext2D, ops: Op[], tone: Tone) {
  for (const o of ops) { g.save(); g.transform(...o.m); g.globalAlpha *= o.o; o.path ??= new Path2D(o.d); if (o.fill) { g.fillStyle = shade(o.fill, o, tone); g.fill(o.path); } if (o.stroke) { g.strokeStyle = shade(o.stroke, o, tone); g.lineWidth = o.w; g.lineCap = o.round ? 'round' : 'butt'; g.lineJoin = 'round'; g.stroke(o.path); } g.restore(); }
}
/** The parts that move: blades, cranes, smoke, water. The names match the classes in town.css. */
export function paintMoving(g: CanvasRenderingContext2D, ops: Op[], t: number, tone: Tone) {
  for (const o of ops) {
    const a = o.anim!, s = t - a.delay, wave = (period: number) => 0.5 - Math.cos((s / period) * Math.PI) / 2; g.save(); g.transform(...a.pre); const k = a.cls;
    if (k.includes('spin')) g.rotate((s * Math.PI * 2) / (k.includes('slow') ? 22 : 6)); else if (k.includes('crane')) g.scale(1 - 0.75 * wave(5), 1); else if (k.includes('puff')) { const p = (s / 3.4) % 1; g.translate(p * 5, -16 * p); g.globalAlpha *= 0.9 * (1 - p); } else if (k.includes('duck')) g.translate(-11 * wave(7), 2 * wave(7)); else if (k.includes('blink')) g.globalAlpha *= (s / 1.4) % 1 < 0.5 ? 1 : 0.25; else if (k.includes('spout')) g.scale(1, 0.85 + 0.15 * Math.sin(s * 7)); else if (k.includes('flag')) g.transform(1, 0.1 * Math.sin(s * 4), 0, 1, 0, 0);
    paintOps(g, [{ ...o, lit: o.lit || k.includes('blink') }], k.includes('blink') ? { ...tone, glow: o.fill } : tone); g.restore();
  }
}
/** The space a picture needs around its own 0, 0. */
export type Room = [x: number, y: number, w: number, h: number];
interface Shot { still: Op[]; moving: Op[]; pic: Record<string, { c: HTMLCanvasElement; k: number }> }
/** Keeps the finished pictures. A picture is redrawn when the view zooms in, a few at a time so nothing stutters. */
export class Sprites {
  shots = new Map<string, Shot>(); spent = 0; k = 1;
  budget = 5;
  begin(k: number) { this.k = k; this.spent = 0; }
  draw(g: CanvasRenderingContext2D, key: string, make: () => ReactNode, room: Room, x: number, y: number, night: number, t: number, glow: string | null, snow = false, scale = 1) {
    let s = this.shots.get(key); if (!s) { const ops = read(make()); s = { still: ops.filter((o) => !o.anim), moving: ops.filter((o) => o.anim), pic: {} }; this.shots.set(key, s); }
    const put = (tone: Tone) => { const id = `${tone.night ? `n${tone.glow ?? ''}` : 'd'}${snow ? 's' : ''}`; let p = s.pic[id]; if (!p || (p.k !== this.k && this.spent < this.budget)) { const from = performance.now(); p = this.shoot(s.still, room, tone); s.pic[id] = p; this.spent += performance.now() - from; } g.drawImage(p.c, x + room[0] * scale, y + room[1] * scale, room[2] * scale, room[3] * scale); };
    if (night < 0.98) put({ night: false, glow: null, snow }); if (night > 0.02) { const a = g.globalAlpha; g.globalAlpha = a * Math.min(1, night); put({ night: true, glow, snow }); g.globalAlpha = a; }
    if (s.moving.length) { g.save(); g.translate(x, y); g.scale(scale, scale); paintMoving(g, s.moving, t, { night: night > 0.5, glow, snow }); g.restore(); }
  }
  private shoot(ops: Op[], [x, y, w, h]: Room, tone: Tone) { const c = document.createElement('canvas'), k = this.k; c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k)); const g = c.getContext('2d')!; g.setTransform(c.width / w, 0, 0, c.height / h, (-x * c.width) / w, (-y * c.height) / h); paintOps(g, ops, tone); return { c, k }; }
}
