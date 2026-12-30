import { useEffect, useMemo, useRef, useState } from 'react';
import { GEO } from '../engine/content/geo.ts';

/** Offline vector map. Longitude and latitude are placed on a flat grid that is accurate at city scale. */
type Ring = number[][]; type Geometry = { type: string; coordinates: unknown };
const [x0, y0, x1, y1] = GEO.bbox as [number, number, number, number], K = Math.cos(((y0 + y1) / 2) * (Math.PI / 180)), SCALE = 6000;
/** Label offsets in screen pixels, so neighbors do not overlap on a phone. */
const NUDGE: Record<string, [number, number]> = { heritage: [16, 4], 'lone-elm': [-14, 2] };
export const px = (lon: number, lat: number): [number, number] => [(lon - x0) * K * SCALE, (y1 - lat) * SCALE];
const W = (x1 - x0) * K * SCALE, H = (y1 - y0) * SCALE;
const line = (c: Ring) => c.map((p, i) => { const [x, y] = px(p[0]!, p[1]!); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join('');
const shape = (g: Geometry) => (g.type === 'Polygon' ? [g.coordinates as Ring[]] : (g.coordinates as Ring[][])).map((p) => p.map((r) => line(r) + 'Z').join('')).join('');
const cache = <T,>(f: () => T) => { let v: T | undefined; return () => (v ??= f()); };
const base = cache(() => ({ city: shape(GEO.city), areas: Object.fromEntries(GEO.areas.map((a) => [a.id, shape(a.geometry)])), precincts: GEO.precincts.map((p) => ({ id: p.id, area: p.area, d: shape(p.geometry) })), water: GEO.water.map((w) => shape(w.geometry)).join(''), parks: GEO.parks.map((w) => shape(w.geometry)).join(''), highway: GEO.roads.highway.map(line).join(''), major: GEO.roads.major.map(line).join(''), rail: GEO.rail.map(line).join('') }));
export const cityPath = () => base().city; export const roadPath = () => base().major + base().highway;
export const viewBox = `0 0 ${W.toFixed(0)} ${H.toFixed(0)}`;
let streets: string | null = null;

export interface Pin { id: string; at: [number, number]; label: string; route?: [number, number][]; active?: boolean; onClick?: () => void }
interface Props { label: string; fill?: (areaId: string) => string; precinctFill?: (id: string) => string; note?: (areaId: string) => string; selected?: string | null; onSelect?: (id: string) => void; pins?: Pin[]; short?: boolean; dark?: boolean }
export function MapView({ label, fill, precinctFill, note, selected, onSelect, pins = [], short, dark }: Props) {
  const b = base(), box = useRef<HTMLDivElement>(null), [v, setV] = useState({ x: W / 2, y: H / 2, z: 1 }), [ready, setReady] = useState(!!streets), [size, setSize] = useState({ w: 360, h: 400 }), drag = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0);
  useEffect(() => { const el = box.current; if (!el || typeof ResizeObserver === 'undefined') return; const o = new ResizeObserver(() => setSize({ w: el.clientWidth || 360, h: el.clientHeight || 400 })); o.observe(el); return () => o.disconnect(); }, []);
  const detail = v.z >= 2.4; useEffect(() => { if (detail && !streets) void import('../data/olathe-streets.json').then((m) => { streets = (m.default.streets as Ring[]).map(line).join(''); setReady(true); }); }, [detail]);
  const fit = Math.min(size.w / W, size.h / H), k = fit * v.z, vw = size.w / k, vh = size.h / k, u = 1 / k;
  const clampV = (n: typeof v) => { const z = Math.min(9, Math.max(1, n.z)), f = fit * z, hw = size.w / f / 2, hh = size.h / f / 2; return { z, x: hw * 2 >= W ? W / 2 : Math.min(W - hw, Math.max(hw, n.x)), y: hh * 2 >= H ? H / 2 : Math.min(H - hh, Math.max(hh, n.y)) }; };
  const zoom = (m: number) => setV((o) => clampV({ ...o, z: o.z * m }));
  const down = (e: React.PointerEvent) => { drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (drag.current.size === 1) moved.current = 0; };
  const move = (e: React.PointerEvent) => { const p = drag.current.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; moved.current += Math.abs(dx) + Math.abs(dy); if (moved.current > 6 && !e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId); const o = [...drag.current].find(([id]) => id !== e.pointerId)?.[1];
    if (o) { const was = Math.hypot(p.x - o.x, p.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (was > 0) zoom(now / was); } else setV((s) => clampV({ ...s, x: s.x - dx * u, y: s.y - dy * u })); drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const up = (e: React.PointerEvent) => { drag.current.delete(e.pointerId); };
  const pick = (id: string) => { if (moved.current < 8) onSelect?.(id); };
  const land = dark ? '#26405f' : '#f6f0df', roadMajor = dark ? '#5b7592' : '#a99b78', labels = useMemo(() => GEO.areas.map((a) => ({ id: a.id, name: a.name, p: px(a.center[0]!, a.center[1]!) })), []);
  return <div className={`map${short ? ' short' : ''}`} ref={box}>
    <svg viewBox={`${v.x - vw / 2} ${v.y - vh / 2} ${vw} ${vh}`} role="group" aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e) => zoom(e.deltaY < 0 ? 1.18 : 0.85)}>
      <path d={b.city} fill={land} fillRule="evenodd" />
      {fill && !precinctFill && GEO.areas.map((a) => <path key={a.id} d={b.areas[a.id]} fill={fill(a.id)} fillRule="evenodd" fillOpacity=".86" />)}
      {precinctFill && b.precincts.map((p) => <path key={p.id} d={p.d} fill={precinctFill(p.id)} fillRule="evenodd" stroke={dark ? '#0f1d33' : '#fbf6ea'} strokeWidth={u} />)}
      <path d={b.parks} fill={dark ? '#1f8a70' : '#5f9a6b'} fillOpacity=".25" fillRule="evenodd" /><path d={b.water} fill={dark ? '#5b8fd6' : '#5f93b8'} fillRule="evenodd" />
      {detail && ready && <path d={streets!} fill="none" stroke={roadMajor} strokeOpacity=".7" strokeWidth={u * 0.8} />}
      <path d={b.rail} fill="none" stroke={dark ? '#90a0b3' : '#6e6656'} strokeWidth={u * 1.1} strokeDasharray={`${u * 5} ${u * 3}`} /><path d={b.major} fill="none" stroke={roadMajor} strokeWidth={u * 1.1} strokeOpacity=".75" /><path d={b.highway} fill="none" stroke={dark ? '#d9a83f' : '#7c5a10'} strokeWidth={u * 1.8} strokeOpacity=".8" />
      <path d={b.city} fill="none" stroke={dark ? '#f4eedd' : '#1b2430'} strokeWidth={u * 1.4} />
      {GEO.areas.map((a) => <path key={a.id} className="area" d={b.areas[a.id]} fill="transparent" fillRule="evenodd" stroke={selected === a.id ? '#d9a83f' : dark ? '#b9c3d1' : '#1b2430'} strokeWidth={selected === a.id ? u * 4 : u * 0.8} strokeDasharray={selected === a.id ? undefined : `${u * 4} ${u * 3}`} tabIndex={onSelect ? 0 : -1} role={onSelect ? 'button' : undefined} aria-pressed={onSelect ? selected === a.id : undefined} aria-label={`${a.name}${note ? `, ${note(a.id)}` : ''}`} onClick={() => pick(a.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(a.id); } }}><title>{`${a.name}${note ? `: ${note(a.id)}` : ''}`}</title></path>)}
      {detail && GEO.points.map((p) => { const [x, y] = px(p.at[0]!, p.at[1]!); return <g key={p.id} transform={`translate(${x} ${y}) scale(${u})`}><title>{p.name}</title>{p.kind === 'hospital' ? <path d="M-6-2h4v-4h4v4h4v4H2v4h-4V2h-4z" fill="#a32a48" stroke="#fff" /> : <path d="M0-6 7 5H-7z" fill="#2c64b4" stroke="#fff" />}{v.z > 4 && <text x="10" y="4" fontSize="11" strokeWidth="3" fill="#1b2430">{p.name}</text>}</g>; })}
      {pins.map((p) => { const [x, y] = px(...p.at); return <g key={p.id} onClick={() => { if (moved.current < 8) p.onClick?.(); }} style={{ cursor: p.onClick ? 'pointer' : undefined }}>{p.route && <path d={line(p.route)} fill="none" stroke={p.active === false ? '#55534a' : '#a32a48'} strokeWidth={u * 5} strokeLinecap="round" strokeOpacity={p.active === false ? 0.45 : 0.95} />}<g transform={`translate(${x} ${y}) scale(${u})`}><title>{p.label}</title><circle r="16" fill="transparent" /><path d="M0 0c-8-10-9-13-9-17a9 9 0 0 1 18 0c0 4-1 7-9 17z" fill={p.active === false ? '#55534a' : '#a32a48'} stroke="#fff" strokeWidth="1.5" /><circle cy="-17" r="3.2" fill="#fff" /></g></g>; })}
      {labels.map((a) => <text key={a.id} x={a.p[0]} y={a.p[1]} transform={NUDGE[a.id] ? `translate(${NUDGE[a.id]![0]! * u} ${NUDGE[a.id]![1]! * u})` : undefined} textAnchor="middle" fontSize={u * (short ? 10.5 : 12)} fontWeight="600" strokeWidth={u * 3.2} style={dark ? { stroke: 'rgb(11 22 38 / .85)' } : undefined} fill={dark ? '#f4eedd' : '#1b2430'}>{a.name.split(' ').length > 1 && size.w < 600 ? a.name.split(' ').map((w, i, l) => <tspan key={i} x={a.p[0]} dy={i ? u * 13 : -u * 6 * (l.length - 1)}>{w}</tspan>) : a.name}{note && !short && <tspan x={a.p[0]} dy={u * 15} fontWeight="500">{note(a.id)}</tspan>}</text>)}
    </svg>
    <div className="map-tools"><button type="button" aria-label="Zoom in" onClick={() => zoom(1.6)}>+</button><button type="button" aria-label="Zoom out" onClick={() => zoom(0.625)}>−</button>{v.z > 1.01 && <button type="button" aria-label="Show the whole city" onClick={() => setV({ x: W / 2, y: H / 2, z: 1 })}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg></button>}</div>
  </div>;
}
export const Attribution = () => <p className="soft small">Map data © OpenStreetMap contributors, Overture Maps Foundation. City limits, roads and water are real. Dashed areas and precincts are illustrative, not official wards.</p>;
