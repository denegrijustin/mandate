import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { GEO } from '../engine/content/geo.ts';
import { placeOf, type Place } from '../engine/place.ts';
import { useGame } from '../app/store.ts';

/** Offline vector map. Longitude and latitude are placed on a flat grid that is accurate at city scale. */
type Ring = number[][]; type Geometry = { type: string; coordinates: unknown };
/** Label offsets in screen pixels, so neighbors do not overlap on a phone. */
const NUDGE: Record<string, [number, number]> = { heritage: [16, 4], 'lone-elm': [-14, 2] };
interface Base { W: number; H: number; px: (lon: number, lat: number) => [number, number]; line: (c: Ring) => string; city: string; areas: Record<string, string>; precincts: { id: string; area: string; d: string }[]; water: string; parks: string; highway: string; major: string; rail: string }
const bases = new WeakMap<Place, Base>();
/** Every town has its limits, areas and precincts. Only Olathe also ships with roads, water and parks. */
function base(at: Place): Base {
  const was = bases.get(at); if (was) return was;
  const [x0, y0, x1, y1] = at.bbox, K = Math.cos(((y0 + y1) / 2) * (Math.PI / 180)), SCALE = at.olathe ? 6000 : 1000 / Math.max((x1 - x0) * K, y1 - y0);
  const px = (lon: number, lat: number): [number, number] => [(lon - x0) * K * SCALE, (y1 - lat) * SCALE], line = (c: Ring) => c.map((p, i) => { const [x, y] = px(p[0]!, p[1]!); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join('');
  const rings = (r: Ring[]) => r.map((x) => line(x) + 'Z').join(''), shape = (g: Geometry) => rings(g.type === 'Polygon' ? (g.coordinates as Ring[]) : (g.coordinates as Ring[][]).flat()), o = at.olathe;
  const b: Base = { W: (x1 - x0) * K * SCALE, H: (y1 - y0) * SCALE, px, line, city: rings(at.city), areas: Object.fromEntries(at.areas.map((a) => [a.id, rings(a.rings)])), precincts: at.precincts.map((p) => ({ id: p.id, area: p.area, d: rings(p.rings) })), water: o ? GEO.water.map((w) => shape(w.geometry)).join('') : '', parks: o ? GEO.parks.map((w) => shape(w.geometry)).join('') : '', highway: o ? GEO.roads.highway.map(line).join('') : '', major: o ? GEO.roads.major.map(line).join('') : '', rail: o ? GEO.rail.map(line).join('') : '' };
  bases.set(at, b); return b;
}
let streets: string | null = null;

export interface Pin { id: string; at: [number, number]; label: string; route?: [number, number][]; active?: boolean; /** Share built. Draws a building that grows instead of a pin. */ rise?: number; onClick?: () => void }
/** A team on the live map, `part` of the way from one area to another. */
export interface Piece { id: string; at: string; to: string | null; part: number; mark: string; label: string; foe?: boolean; picked?: boolean; idle?: boolean; onClick?: () => void }
export interface Flash { id: string; areaId: string; tone: 'good' | 'bad' | 'plain' }
interface Props { label: string; fill?: (areaId: string) => string; precinctFill?: (id: string) => string; note?: (areaId: string) => string; selected?: string | null; onSelect?: (id: string) => void; pins?: Pin[]; short?: boolean; pieces?: Piece[]; flashes?: Flash[]; /** An area with something happening. */ alarm?: string | null; hot?: (precinctId: string) => boolean }
export function MapView({ label, fill, precinctFill, note, selected, onSelect, pins = [], short, pieces, flashes = [], alarm, hot }: Props) {
  const at = placeOf(useGame()), b = base(at), { W, H, px, line } = b, box = useRef<HTMLDivElement>(null), [v, setV] = useState({ x: W / 2, y: H / 2, z: 1 }), [ready, setReady] = useState(!!streets), [size, setSize] = useState({ w: 360, h: 400 }), clip = `limits-${useId().replace(/\W/g, '')}`, drag = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0);
  useEffect(() => { const el = box.current; if (!el || typeof ResizeObserver === 'undefined') return; const o = new ResizeObserver(() => setSize({ w: el.clientWidth || 360, h: el.clientHeight || 400 })); o.observe(el); return () => o.disconnect(); }, []);
  const detail = at.olathe && v.z >= 2.4; useEffect(() => { if (detail && !streets) void import('../data/olathe-streets.json').then((m) => { streets = (m.default.streets as Ring[]).map(line).join(''); setReady(true); }); }, [detail]);
  const fit = Math.min(size.w / W, size.h / H), k = fit * v.z, vw = size.w / k, vh = size.h / k, u = 1 / k;
  const clampV = (n: typeof v) => { const z = Math.min(9, Math.max(1, n.z)), f = fit * z, hw = size.w / f / 2, hh = size.h / f / 2; return { z, x: hw * 2 >= W ? W / 2 : Math.min(W - hw, Math.max(hw, n.x)), y: hh * 2 >= H ? H / 2 : Math.min(H - hh, Math.max(hh, n.y)) }; };
  const zoom = (m: number) => setV((o) => clampV({ ...o, z: o.z * m }));
  const down = (e: React.PointerEvent) => { drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (drag.current.size === 1) moved.current = 0; };
  const move = (e: React.PointerEvent) => { const p = drag.current.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; moved.current += Math.abs(dx) + Math.abs(dy); if (moved.current > 6 && !e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId); const o = [...drag.current].find(([id]) => id !== e.pointerId)?.[1];
    if (o) { const was = Math.hypot(p.x - o.x, p.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (was > 0) zoom(now / was); } else setV((s) => clampV({ ...s, x: s.x - dx * u, y: s.y - dy * u })); drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const up = (e: React.PointerEvent) => { drag.current.delete(e.pointerId); };
  const pick = (id: string) => { if (moved.current < 8) onSelect?.(id); };
  const labels = useMemo(() => at.areas.map((a) => ({ id: a.id, name: a.name, p: px(a.center[0], a.center[1]) })), [at]);
  const center = (id: string) => labels.find((l) => l.id === id)?.p ?? labels[0]!.p, stand = (id: string) => pieces!.filter((q) => q.at === id && !(q.to && q.part > 0));
  // Pieces in the same area stand side by side, just above its name.
  const spot = (q: Piece): [number, number] => { const [x, y] = center(q.at), here = stand(q.at), i = here.indexOf(q), side = i < 0 ? 0 : (i - (here.length - 1) / 2) * 25 * u; if (!q.to || !q.part || i >= 0) return [x + side, y - 27 * u]; const [tx, ty] = center(q.to); return [x + (tx - x) * q.part, y + (ty - y) * q.part - 27 * u]; };
  return <div className={`map${short ? ' short' : ''}${pieces?.length ? ' live' : ''}`} ref={box}>
    <svg viewBox={`${v.x - vw / 2} ${v.y - vh / 2} ${vw} ${vh}`} role="group" aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e) => zoom(e.deltaY < 0 ? 1.18 : 0.85)}>
      <path d={b.city} fill="var(--map-land)" fillRule="evenodd" />
      {fill && !precinctFill && at.areas.map((a) => <path key={a.id} className="fill" d={b.areas[a.id]} fill={fill(a.id)} fillRule="evenodd" fillOpacity=".86" />)}
      {precinctFill && b.precincts.map((p) => <path key={p.id} className={hot?.(p.id) ? 'fill hot' : 'fill'} d={p.d} fill={precinctFill(p.id)} fillRule="evenodd" stroke="var(--map-land)" strokeWidth={u} />)}
      <path d={b.parks} fill="var(--map-park)" fillOpacity=".25" fillRule="evenodd" /><path d={b.water} fill="var(--map-water)" fillRule="evenodd" />
      {detail && ready && <path d={streets!} fill="none" stroke="var(--map-road)" strokeOpacity=".7" strokeWidth={u * 0.8} />}
      <path d={b.rail} fill="none" stroke="var(--map-rail)" strokeWidth={u * 1.1} strokeDasharray={`${u * 5} ${u * 3}`} /><path d={b.major} fill="none" stroke="var(--map-road)" strokeWidth={u * 1.1} strokeOpacity=".75" /><path d={b.highway} fill="none" stroke="var(--map-highway)" strokeWidth={u * 1.8} strokeOpacity=".8" />
      <path d={b.city} fill="none" stroke="var(--map-line)" strokeWidth={u * 1.4} />
      {!at.olathe && <clipPath id={clip}><path d={b.city} clipRule="evenodd" /></clipPath>}
      <g clipPath={at.olathe ? undefined : `url(#${clip})`}>{at.areas.map((a) => <path key={a.id} className="area" d={b.areas[a.id]} fill="transparent" fillRule="evenodd" stroke={selected === a.id ? 'var(--map-pick)' : 'var(--map-line)'} strokeWidth={selected === a.id ? u * (at.olathe ? 4 : 6) : u * 0.8} strokeDasharray={selected === a.id ? undefined : `${u * 4} ${u * 3}`} tabIndex={onSelect ? 0 : -1} role={onSelect ? 'button' : undefined} aria-pressed={onSelect ? selected === a.id : undefined} aria-label={`${a.name}${note ? `, ${note(a.id)}` : ''}`} onClick={() => pick(a.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(a.id); } }}><title>{`${a.name}${note ? `: ${note(a.id)}` : ''}`}</title></path>)}</g>
      {detail && GEO.points.map((p) => { const [x, y] = px(p.at[0]!, p.at[1]!); return <g key={p.id} transform={`translate(${x} ${y}) scale(${u})`}><title>{p.name}</title>{p.kind === 'hospital' ? <path d="M-6-2h4v-4h4v4h4v4H2v4h-4V2h-4z" fill="#a32a48" stroke="#fff" /> : <path d="M0-6 7 5H-7z" fill="#2c64b4" stroke="#fff" />}{v.z > 4 && <text x="10" y="4" fontSize="11" strokeWidth="3" fill="var(--map-text)">{p.name}</text>}</g>; })}
      {pins.map((p) => { const [x, y] = px(...p.at); return <g key={p.id} onClick={() => { if (moved.current < 8) p.onClick?.(); }} style={{ cursor: p.onClick ? 'pointer' : undefined }}>{p.route && <path d={line(p.route)} fill="none" stroke={p.active === false ? '#55534a' : '#a32a48'} strokeWidth={u * 5} strokeLinecap="round" strokeOpacity={p.active === false ? 0.45 : 0.95} />}<g transform={`translate(${x} ${y}) scale(${u})`}><title>{p.label}</title><circle r="16" fill="transparent" />{p.rise !== undefined ? <g stroke="#fff" strokeWidth="1.2" fill="#a32a48"><path d="M-12 0h24" stroke="#fff" strokeWidth="2.5" /><rect className="fill" x="-9" y={-6 - 12 * p.rise} width="8" height={6 + 12 * p.rise} /><rect x="1" y={-4 - 20 * p.rise} width="8" height={4 + 20 * p.rise} />{p.rise < 1 && <path d="M-1 0v-28h13" fill="none" stroke="#f7d58a" strokeWidth="2" />}</g> : <><path d="M0 0c-8-10-9-13-9-17a9 9 0 0 1 18 0c0 4-1 7-9 17z" fill={p.active === false ? '#55534a' : '#a32a48'} stroke="#fff" strokeWidth="1.5" /><circle cy="-17" r="3.2" fill="#fff" /></>}</g></g>; })}
      {labels.map((a) => <text key={a.id} x={a.p[0]} y={a.p[1]} transform={at.olathe && NUDGE[a.id] ? `translate(${NUDGE[a.id]![0]! * u} ${NUDGE[a.id]![1]! * u})` : undefined} textAnchor="middle" fontSize={u * (short ? 10.5 : 12)} fontWeight="600" strokeWidth={u * 3.2} fill="var(--map-text)">{a.name.split(' ').length > 1 && size.w < 600 ? a.name.split(' ').map((w, i, l) => <tspan key={i} x={a.p[0]} dy={i ? u * 13 : -u * 6 * (l.length - 1)}>{w}</tspan>) : a.name}{note && !short && <tspan x={a.p[0]} dy={u * 15} fontWeight="500">{note(a.id)}</tspan>}</text>)}
      {flashes.map((f) => { const [x, y] = center(f.areaId); return <g key={f.id} transform={`translate(${x} ${y}) scale(${u})`} pointerEvents="none"><circle className="flash" r="62" fill="none" strokeWidth="7" stroke={f.tone === 'good' ? '#aadac7' : f.tone === 'bad' ? '#ff8f5a' : '#f7d58a'} /></g>; })}
      {pieces?.map((q) => { if (!q.to) return null; const [x, y] = center(q.at), [tx, ty] = center(q.to); return <line key={`way-${q.id}`} x1={x} y1={y - 27 * u} x2={tx} y2={ty - 27 * u} stroke={q.foe ? '#ff8f5a' : '#f7d58a'} strokeWidth={u * 2.4} strokeDasharray={`${u * 3} ${u * 6}`} strokeLinecap="round" pointerEvents="none" />; })}
      {alarm && (() => { const [x, y] = center(alarm); return <g transform={`translate(${x + 34 * u} ${y - 4 * u}) scale(${u})`} className="alarm" pointerEvents="none"><g className="piece"><circle className="ring" r="13" fill="#ff8f5a" /><circle r="12" fill="#ff8f5a" stroke="#151918" strokeWidth="1.5" /><text textAnchor="middle" y="5" style={{ fontSize: 16 }} fill="#151918">!</text></g></g>; })()}
      {pieces?.map((q) => { const [x, y] = spot(q); return <g key={q.id} className="piece" style={{ transform: `translate(${x}px, ${y}px)` }} onClick={() => { if (moved.current < 8) q.onClick?.(); }}><g transform={`scale(${u})`}><title>{q.label}</title><circle r="20" fill="transparent" />{q.idle && <circle className="ring" r="12" fill="#f7d58a" />}{q.foe ? <rect x="-10.5" y="-10.5" width="21" height="21" rx="2" transform="rotate(45)" fill="#8c2038" stroke="#fff" strokeWidth="1.6" /> : <circle r={q.picked ? 14 : 12} fill="#f7d58a" stroke={q.picked ? '#fff' : '#102e29'} strokeWidth={q.picked ? 3 : 1.6} />}<text textAnchor="middle" y="4.4" fill={q.foe ? '#fff' : '#102e29'}>{q.mark}</text></g></g>; })}
    </svg>
    <div className="map-tools"><button type="button" aria-label="Zoom in" onClick={() => zoom(1.6)}>+</button><button type="button" aria-label="Zoom out" onClick={() => zoom(0.625)}>−</button>{v.z > 1.01 && <button type="button" aria-label="Show the whole city" onClick={() => setV({ x: W / 2, y: H / 2, z: 1 })}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg></button>}</div>
  </div>;
}
export function Attribution() {
  const at = placeOf(useGame());
  return <p className="soft small">Map data © OpenStreetMap contributors, Overture Maps Foundation. {at.olathe ? 'City limits, roads and water are real.' : at.outlineReal ? 'The town limits are real, drawn in simplified form.' : 'No official outline was available for this town, so its shape is a simple stand-in.'} Dashed areas and precincts are illustrative, not official wards.</p>;
}
