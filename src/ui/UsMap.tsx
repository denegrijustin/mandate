import { useEffect, useMemo, useRef, useState } from 'react';
import { townAt, US_H, US_W, type Town, type UsData } from '../app/places.ts';

/** The national map. A tap anywhere picks a town. The search box beside it makes the same choice without the map. */
export function UsMap({ data, town, onPick }: { data: UsData; town: Town | null; onPick: (t: Town) => void }) {
  const svg = useRef<SVGSVGElement>(null), [v, setV] = useState({ x: US_W / 2, y: US_H / 2, z: 1 }), [w, setW] = useState(360), at = useRef(v), drag = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0), own = useRef(false);
  useEffect(() => { const el = svg.current; if (!el || typeof ResizeObserver === 'undefined') return; const o = new ResizeObserver(() => setW(el.clientWidth || 360)); o.observe(el); return () => o.disconnect(); }, []);
  const u = US_W / v.z / w, vw = US_W / v.z, vh = US_H / v.z;
  const go = (f: (o: typeof v) => typeof v) => { const n = f(at.current), z = Math.min(60, Math.max(1, n.z)), hw = US_W / z / 2, hh = US_H / z / 2; at.current = { z, x: Math.min(US_W - hw, Math.max(hw, n.x)), y: Math.min(US_H - hh, Math.max(hh, n.y)) }; setV(at.current); };
  const zoom = (m: number) => go((o) => ({ ...o, z: o.z * m }));
  // A town picked from the list comes into view. A town picked by tapping zooms in, so the next tap can be more exact.
  useEffect(() => { if (!town) return; const tapped = own.current; own.current = false; go((o) => ({ x: town.x, y: town.y, z: Math.max(o.z, tapped ? Math.min(o.z * 3, 14) : 7) })); }, [town]);
  const down = (e: React.PointerEvent) => { drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (drag.current.size === 1) moved.current = 0; };
  const move = (e: React.PointerEvent) => { const p = drag.current.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; moved.current += Math.abs(dx) + Math.abs(dy); if (moved.current > 6 && !e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
    const o = [...drag.current].find(([id]) => id !== e.pointerId)?.[1]; if (o) { const was = Math.hypot(p.x - o.x, p.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (was > 0) zoom(now / was); } else go((s) => { const k = US_W / s.z / w; return { ...s, x: s.x - dx * k, y: s.y - dy * k }; }); drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const up = (e: React.PointerEvent) => { drag.current.delete(e.pointerId); };
  const tap = (e: React.MouseEvent) => { if (moved.current >= 8 || !svg.current) return; const r = svg.current.getBoundingClientRect(), x = v.x - vw / 2 + ((e.clientX - r.left) / r.width) * vw, y = v.y - vh / 2 + ((e.clientY - r.top) / r.height) * vh; own.current = true; onPick(townAt(data.towns, x, y, 14 * u)); };
  const dots = useMemo(() => { const out: Town[] = []; for (const t of data.towns) if (Math.abs(t.x - v.x) < vw / 2 && Math.abs(t.y - v.y) < vh / 2 && out.push(t) >= (v.z < 2 ? 40 : 90)) break; return out; }, [data, v]);
  // Labels are placed largest town first, and one that would cover another is left out.
  const names = useMemo(() => { const box: [number, number, number, number][] = [], out: Town[] = []; if (v.z < 2.2) return out; for (const t of town ? [town, ...dots.filter((d) => d !== town)] : dots) { const b: [number, number, number, number] = [t.x - 4 * u, t.y - 9 * u, t.x + (14 + t.name.length * 6.6) * u, t.y + 9 * u]; if (b[2] > v.x + vw / 2 || box.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue; box.push(b); out.push(t); } return out; }, [dots, town, v]);
  return <div className={`map us-map${v.z > 1 ? ' zoomed' : ''}`}>
    <svg ref={svg} viewBox={`${v.x - vw / 2} ${v.y - vh / 2} ${vw} ${vh}`} role="img" aria-label={`Map of the United States.${town ? ` ${town.name}, ${town.state} is chosen.` : ''} The town search below makes the same choice.`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={tap} onWheel={(e) => zoom(e.deltaY < 0 ? 1.25 : 0.8)}>
      <rect x="-500" y="-500" width="2000" height="2000" fill="transparent" />
      {data.states.map((s) => <path key={s.id} d={s.d} fill={town?.state === s.id ? 'var(--seq-2)' : 'var(--seq-1)'} stroke="var(--navy-line)" strokeWidth={u * 0.9} strokeLinejoin="round" />)}
      {v.z >= 4 && <path d={data.counties} fill="none" stroke="var(--navy-line)" strokeOpacity=".35" strokeWidth={u * 0.6} />}
      {v.z >= 1.5 && v.z < 4.5 && data.states.map((s) => <text key={s.id} x={s.at[0]} y={s.at[1]} textAnchor="middle" fontSize={u * 12} fontWeight="600" fill="var(--navy-600)" strokeWidth={u * 3}>{s.id}</text>)}
      {dots.map((t) => <circle key={t.i} cx={t.x} cy={t.y} r={u * (t.pop > 300_000 ? 3.6 : t.pop > 50_000 ? 2.8 : 2)} fill="var(--navy-700)" />)}
      {names.filter((t) => t !== town).map((t) => <text key={t.i} x={t.x + 6 * u} y={t.y + 4 * u} fontSize={u * 11.5} fill="var(--ink)" strokeWidth={u * 3}>{t.name}</text>)}
      {town && <g transform={`translate(${town.x} ${town.y}) scale(${u})`}><path d="M0 0c-8-10-9-13-9-17a9 9 0 0 1 18 0c0 4-1 7-9 17z" fill="var(--burgundy)" stroke="#fff" strokeWidth="1.5" /><circle cy="-17" r="3.2" fill="#fff" />{v.z >= 2.2 && <text x="12" y="-12" fontSize="13" fontWeight="700" fill="var(--ink)" strokeWidth="3.5">{town.name}</text>}</g>}
    </svg>
    <div className="map-tools"><button type="button" aria-label="Zoom in" onClick={() => zoom(1.8)}>+</button><button type="button" aria-label="Zoom out" onClick={() => zoom(0.55)}>−</button>{v.z > 1.01 && <button type="button" aria-label="Show the whole country" onClick={() => go(() => ({ x: US_W / 2, y: US_H / 2, z: 1 }))}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg></button>}</div>
  </div>;
}
