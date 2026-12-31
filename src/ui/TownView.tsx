import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode, type Ref } from 'react';
import { BUILDING } from '../engine/content/town.ts';
import { foes } from '../engine/field.ts';
import { areaName, placeOf } from '../engine/place.ts';
import { buildingName, SLOTS } from '../engine/town.ts';
import type { GameState } from '../engine/types.ts';
import { useApp, useGame } from '../app/store.ts';
import { Site, Works } from './town/art.tsx';
import { layout, LOTS } from './town/grid.ts';
import { sceneOf } from './town/scene.ts';
import { Stage, type Lot, type Night, type Placing } from './town/stage.tsx';

export interface Spot { areaId: string; slot: number | null; folk?: number }
/** Something that floats over a place in town and stays there while the map moves. */
export interface MapPin { keep?: boolean; id: string; at: [i: number, j: number, up: number]; node: ReactNode }
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
/** Your color and the color of your main rival, the same ones the race charts use. */
export function sideColors(s: GameState) { const c = [css('--series-1') || '#24538a', css('--series-2') || '#b5730c', css('--series-3') || '#a32a48', css('--series-4') || '#1f8a70'], ids = s.race?.candidates.map((x) => x.id) ?? [], f = foes(s)[0]; return { mine: c[0]!, theirs: f ? c[Math.max(1, ids.indexOf(f.id)) % 4]! : c[1]! }; }
/** The whole screen of living town. The canvas is a picture, so every lot is also a real button for keyboards and screen readers. */
export function TownView({ sel, onSelect, onHall, ghost = null, placing = null, pins = [], night = null, insets, stage: out, children }: { sel: Spot | null; onSelect?: (s: Spot) => void; onHall?: () => void; ghost?: string | null; placing?: Placing | null; pins?: MapPin[]; night?: Night | null; insets: { top: number; bottom: number; left: number }; stage?: Ref<Stage | null>; children?: ReactNode }) {
  const s = useGame(), { prefs } = useApp(), box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), pinBox = useRef<HTMLDivElement>(null), pinAt = useRef(pins), topAt = useRef(0); pinAt.current = pins; topAt.current = insets.top;
  const still = prefs.motion || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches), scene = useMemo(() => sceneOf(s), [s.day, s.town, s.areas, s.field, s.storms, s.office.id, s.race]), sides = useMemo(() => sideColors(s), [s.race, s.field]);
  useLayoutEffect(() => {
    const el = box.current!, st = new Stage(canvas.current!, still, () => { for (const p of pinAt.current) { const n = pinBox.current?.querySelector<HTMLElement>(`[data-pin="${CSS.escape(p.id)}"]`); if (!n) continue; const q = st.screen(...p.at), y = p.keep ? Math.max(q[1], topAt.current + 64) : q[1], half = p.keep || (q[0] > 0 && q[0] < st.w) ? ((n.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0) / 2 + 8 : 0, x = half ? Math.max(half, Math.min(st.w - half, q[0])) : q[0]; n.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; } });
    stage.current = st; st.setUi({ insetTop: insets.top, insetBottom: insets.bottom, insetLeft: insets.left }); st.resize(el.clientWidth, el.clientHeight); st.colors = sides; st.setScene(s, scene, sides.mine, sides.theirs); const o = new ResizeObserver(() => st.resize(el.clientWidth, el.clientHeight)); o.observe(el);
    return () => { o.disconnect(); st.destroy(); stage.current = null; };
  }, [still]);
  useImperativeHandle(out, () => stage.current!, [still]);
  const first = useRef(true); useEffect(() => { if (first.current) { first.current = false; return; } const st = stage.current; if (st) { st.colors = sides; st.setScene(s, scene, sides.mine, sides.theirs); } }, [scene, sides]);
  useEffect(() => { stage.current?.setUi({ sel, ghost, placing, insetTop: insets.top, insetBottom: insets.bottom, insetLeft: insets.left }); }, [sel, ghost, placing, insets.top, insets.bottom, insets.left, still]);
  useEffect(() => { stage.current?.setNight(night); }, [night, still]); useEffect(() => { stage.current?.wake(); }, [pins]);

  // One finger drags, two pinch, a wheel zooms, and a press that never moved is a tap.
  const held = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0), flick = useRef({ x: 0, y: 0, t: 0 }), xy = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent) => { if (held.current.size === 0) moved.current = 0; held.current.set(e.pointerId, xy(e)); flick.current = { x: 0, y: 0, t: e.timeStamp }; stage.current?.fling(0, 0); e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => {
    const was = held.current.get(e.pointerId), st = stage.current; if (!was || !st) return; const now = xy(e), dx = now.x - was.x, dy = now.y - was.y; moved.current += Math.abs(dx) + Math.abs(dy); held.current.set(e.pointerId, now); if (moved.current < 7) return;
    const other = [...held.current].find(([id]) => id !== e.pointerId)?.[1]; if (other) { const a = Math.hypot(was.x - other.x, was.y - other.y), b = Math.hypot(now.x - other.x, now.y - other.y); if (a > 8) st.zoom(b / a, (now.x + other.x) / 2, (now.y + other.y) / 2); st.drag(dx / 2, dy / 2); return; }
    st.drag(dx, dy); const dt = Math.max(1, e.timeStamp - flick.current.t); flick.current = { x: flick.current.x * 0.6 + (dx / dt) * 400, y: flick.current.y * 0.6 + (dy / dt) * 400, t: e.timeStamp };
  };
  const up = (e: React.PointerEvent) => {
    const p = held.current.get(e.pointerId), st = stage.current; held.current.delete(e.pointerId); if (!p || !st || e.type === 'pointercancel') return; if (moved.current >= 7) { if (!held.current.size && e.timeStamp - flick.current.t < 60) st.fling(flick.current.x, flick.current.y); return; }
    if (held.current.size) return; const h = st.hit(p.x, p.y); if (!h) return; if (h.kind === 'hall') onHall?.(); else onSelect?.(h.kind === 'lot' ? h.lot : h.kind === 'folk' ? { areaId: h.areaId, slot: null, folk: h.n } : { areaId: h.areaId, slot: null });
  };
  useEffect(() => { const el = box.current!, f = (e: WheelEvent) => { if ((e.target as HTMLElement).closest('.map-over')) return; e.preventDefault(); const p = xy(e); stage.current?.zoom(Math.exp(-Math.max(-80, Math.min(80, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0035)), p.x, p.y); }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f); }, []);
  const built = s.town?.built ?? [];
  return <div className="townmap" ref={box}><canvas ref={canvas} role="img" aria-label={`${placeOf(s).name} from above`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
    {onSelect && <div className="lots sr" role="group" aria-label="Lots in town">{onHall && <button type="button" className="spot" onClick={onHall}>Outside city hall</button>}{scene.districts.map((d) => <button type="button" key={d.id} className="spot" onClick={() => onSelect({ areaId: d.id, slot: null })}>{`Look around ${areaName(s, d.id)}`}</button>)}{scene.districts.flatMap((d) => Array.from({ length: SLOTS }, (_, k) => { const b = built.find((x) => x.areaId === d.id && x.slot === k), on = sel?.areaId === d.id && sel.slot === k; return <button type="button" key={`${d.id}/${k}`} className="lot" aria-pressed={on} aria-label={b ? `${buildingName(b)}, ${areaName(s, d.id)}${b.open ? '' : ', being built'}` : `Empty lot ${k + 1}, ${areaName(s, d.id)}`} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) stage.current?.look(d.id, k); }} onClick={() => onSelect({ areaId: d.id, slot: k })} />; }))}</div>}
    <div className="pins" ref={pinBox}>{pins.map((p) => <div key={p.id} data-pin={p.id} className="pin">{p.node}</div>)}</div>{children}</div>;
}
/** The middle of one lot, for a pin. */
export function lotPoint(s: GameState, l: Lot, up = 3): [number, number, number] { const d = layout(s).spot[l.areaId]!, [a, b] = LOTS[l.slot]!; return [d[0] + a + 1.4, d[1] + b + 1.4, up]; }
/** One building or building site standing at a point, for maps that are not the town. Its middle sits at 0, 0. */
export const WorksAt = ({ look, part }: { look: string; part: number | null }) => <g transform="translate(0 -15)">{part === null ? <Works kind={look} i={0} j={0} n={1} /> : <Site i={0} j={0} part={part} />}</g>;
/** A small picture of one building, for the list and its own page. */
export const WorksIcon = ({ kind, n = 1, label }: { kind: string; n?: number; label?: string }) => <svg className="works-icon" viewBox="-36 -34 72 68" role="img" aria-label={label ?? BUILDING[kind]!.name}><Works kind={kind} i={0} j={0} n={n} /></svg>;
