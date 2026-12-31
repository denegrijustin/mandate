import { useEffect, useMemo, useState } from 'react';
import { useGame } from '../app/store.ts';
import { placeOf } from '../engine/place.ts';
import { stateMap, type Region } from '../engine/statemap.ts';
import type { Flash, Piece } from './MapView.tsx';
import { usePan } from './pan.ts';

/** Outlines are stored in the same order as the regions and counties the engine knows. One small file for each state. */
interface Shapes { w: number; h: number; regions: string[]; counties: string[] }
const files = import.meta.glob<{ default: Shapes }>('../data/us/states/*.json'), loaded = new Map<string, Shapes>();
export function useShapes(state: string): Shapes | null | 'lost' {
  const [, tick] = useState(0), [lost, setLost] = useState(false);
  useEffect(() => { if (loaded.has(state)) return; let on = true; const f = files[`../data/us/states/${state}.json`]; (f ? f() : Promise.reject(new Error('missing'))).then((m) => { loaded.set(state, m.default); if (on) tick((n) => n + 1); }).catch(() => { if (on) setLost(true); }); return () => { on = false; }; }, [state]);
  return loaded.get(state) ?? (lost ? 'lost' : null);
}
interface Props { label: string; fill?: (regionId: string) => string; countyFill?: (countyId: string) => string; hot?: (countyId: string) => boolean; note?: (regionId: string) => string; selected?: string | null; onSelect?: (id: string) => void; pieces?: Piece[] | undefined; flashes?: Flash[] | undefined; alarm?: string | null; /** Regions hit by a disaster, with the crews sent to each. */ hits?: { id: string; crews: number }[] }
/** The whole state. Real counties, grouped into regions that play the part neighborhoods play in a city. */
export function StateMap(q: Props) {
  const d = useShapes(placeOf(useGame()).state);
  return d && d !== 'lost' ? <Drawn {...q} d={d} /> : <div className="map live"><p style={{ padding: '1rem', color: 'var(--map-text)' }} role="status">{d ? 'The state map could not load. Check your connection, then come back to this tab.' : 'Loading the state map…'}</p></div>;
}
/** Room around the state, so a team near the border stays in view. */
const EDGE = 34;
function Drawn({ d, label, fill, countyFill, hot, note, selected, onSelect, pieces, flashes = [], alarm, hits = [] }: Props & { d: Shapes }) {
  const m = stateMap(placeOf(useGame()).state)!, W = d.w, H = d.h, { box, v, size, u, vw, vh, zoom, reset, tapped, on } = usePan(W + EDGE * 2, H + EDGE * 2, 9), mx = v.x - EDGE, my = v.y - EDGE;
  const at = (id: string) => (m.regions.find((r) => r.id === id) ?? m.regions[0]!).at, pick = (id: string) => { if (tapped()) onSelect?.(id); };
  // Names go down in order of size. One that would cover another waits until the player zooms in.
  const names = useMemo(() => { const boxes: number[][] = [], out: Region[] = []; for (const r of [...m.regions].sort((a, b) => Number(b.id === selected) - Number(a.id === selected) || b.pop - a.pop)) { const w = Math.max(r.name.length * 6.4, 40) / 2 + 2, q = [r.at[0] - w * u, r.at[1] - 12 * u, r.at[0] + w * u, r.at[1] + (note ? 17 : 5) * u]; if (boxes.some((o) => q[0]! < o[2]! && q[2]! > o[0]! && q[1]! < o[3]! && q[3]! > o[1]!)) continue; boxes.push(q); out.push(r); } return out; }, [m, selected, u, size.w, !!note]);
  const inside = (r: Region) => { const half = (Math.max(r.name.length * 6.4, 40) / 2 + 3) * u, lo = mx - vw / 2 + half, hi = mx + vw / 2 - half; return Math.abs(r.at[0] - mx) < vw / 2 ? Math.min(hi, Math.max(lo, r.at[0])) : r.at[0]; };
  const spot = (q: Piece): [number, number] => { const [x, y] = at(q.at), here = pieces!.filter((z) => z.at === q.at && !(z.to && z.part > 0)), i = here.indexOf(q), side = i < 0 ? 0 : (i - (here.length - 1) / 2) * 25 * u; if (!q.to || !q.part || i >= 0) return [x + side, y - 27 * u]; const [tx, ty] = at(q.to); return [x + (tx - x) * q.part, y + (ty - y) * q.part - 27 * u]; };
  return <div className={`map state${pieces?.length ? ' live' : ''}`} ref={box}><svg viewBox={`${mx - vw / 2} ${my - vh / 2} ${vw} ${vh}`} role="group" aria-label={label} {...on}>
    {countyFill ? d.counties.map((c, i) => <path key={i} className={hot?.(m.counties[i]!.id) ? 'fill hot' : 'fill'} d={c} fill={countyFill(m.counties[i]!.id)} fillRule="evenodd" stroke="var(--map-land)" strokeWidth={u * 0.8}><title>{m.counties[i]!.name}</title></path>)
      : <>{m.regions.map((r, i) => <path key={r.id} className="fill" d={d.regions[i]} fill={fill?.(r.id) ?? 'var(--map-land)'} fillRule="evenodd" fillOpacity=".9" />)}<path d={d.counties.join('')} fill="none" stroke="var(--map-line)" strokeWidth={u * 0.6} strokeOpacity=".35" /></>}
    {m.regions.map((r, i) => <path key={r.id} className="area" d={d.regions[i]} fill="transparent" fillRule="evenodd" stroke={selected === r.id ? 'var(--map-pick)' : 'var(--map-line)'} strokeWidth={selected === r.id ? u * 3.6 : u * 1.4} tabIndex={onSelect ? 0 : -1} role={onSelect ? 'button' : undefined} aria-pressed={onSelect ? selected === r.id : undefined} aria-label={`${r.name} region${note ? `, ${note(r.id)}` : ''}`} onClick={() => pick(r.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(r.id); } }}><title>{`${r.name}${note ? `: ${note(r.id)}` : ''}`}</title></path>)}
    {selected && <path d={d.regions[m.regions.findIndex((r) => r.id === selected)]} fill="none" stroke="var(--map-pick)" strokeWidth={u * 3.6} pointerEvents="none" />}
    {m.regions.filter((r) => !names.includes(r)).map((r) => <circle key={r.id} cx={r.at[0]} cy={r.at[1]} r={u * 3.4} fill="var(--map-text)" stroke="var(--map-bg)" strokeWidth={u} pointerEvents="none" />)}
    {names.map((r) => <text key={r.id} x={inside(r)} y={r.at[1]} textAnchor="middle" fontSize={u * 12} fontWeight="600" strokeWidth={u * 3.2} fill="var(--map-text)" pointerEvents="none">{r.name}{note && <tspan x={inside(r)} dy={u * 14} fontWeight="500">{note(r.id)}</tspan>}</text>)}
    {flashes.filter((f) => f.areaId.startsWith('rg-')).map((f) => { const [x, y] = at(f.areaId); return <g key={f.id} transform={`translate(${x} ${y}) scale(${u})`} pointerEvents="none"><circle className="flash" r="62" fill="none" strokeWidth="7" stroke={f.tone === 'good' ? '#aadac7' : f.tone === 'bad' ? '#ff8f5a' : '#f7d58a'} /></g>; })}
    {hits.map((h) => { const [x, y] = at(h.id); return <g key={h.id} transform={`translate(${x} ${y + (note ? 32 : 18) * u}) scale(${u})`} pointerEvents="none"><circle r="12" fill="#151918" stroke="#ff8f5a" strokeWidth="2" /><path d="M2-8-5 1h4l-2 7 7-10H0z" fill="#ff8f5a" />{h.crews > 0 && <><circle cx="10" cy="9" r="7.5" fill="#f7d58a" stroke="#151918" /><text x="10" y="13" textAnchor="middle" style={{ fontSize: 11, fontWeight: 700, stroke: 'none' }} fill="#151918">{h.crews}</text></>}</g>; })}
    {pieces?.map((q) => { if (!q.to) return null; const [x, y] = at(q.at), [tx, ty] = at(q.to); return <line key={`way-${q.id}`} x1={x} y1={y - 27 * u} x2={tx} y2={ty - 27 * u} stroke={q.foe ? '#ff8f5a' : '#f7d58a'} strokeWidth={u * 2.4} strokeDasharray={`${u * 3} ${u * 6}`} strokeLinecap="round" pointerEvents="none" />; })}
    {alarm?.startsWith('rg-') && (() => { const [x, y] = at(alarm); return <g transform={`translate(${x + 34 * u} ${y - 4 * u}) scale(${u})`} className="alarm" pointerEvents="none"><g className="piece"><circle className="ring" r="13" fill="#ff8f5a" /><circle r="12" fill="#ff8f5a" stroke="#151918" strokeWidth="1.5" /><text textAnchor="middle" y="5" style={{ fontSize: 16 }} fill="#151918">!</text></g></g>; })()}
    {pieces?.map((q) => { const [x, y] = spot(q); return <g key={q.id} className="piece" style={{ transform: `translate(${x}px, ${y}px)` }} onClick={() => { if (tapped()) q.onClick?.(); }}><g transform={`scale(${u})`}><title>{q.label}</title><circle r="20" fill="transparent" />{q.idle && <circle className="ring" r="12" fill="#f7d58a" />}{q.foe ? <rect x="-10.5" y="-10.5" width="21" height="21" rx="2" transform="rotate(45)" fill="#8c2038" stroke="#fff" strokeWidth="1.6" /> : <circle r={q.picked ? 14 : 12} fill="#f7d58a" stroke={q.picked ? '#fff' : '#102e29'} strokeWidth={q.picked ? 3 : 1.6} />}<text textAnchor="middle" y="4.4" fill={q.foe ? '#fff' : '#102e29'}>{q.mark}</text></g></g>; })}
  </svg><div className="map-tools"><button type="button" aria-label="Zoom in" onClick={() => zoom(1.6)}>+</button><button type="button" aria-label="Zoom out" onClick={() => zoom(0.625)}>−</button>{v.z > 1.01 && <button type="button" aria-label="Show the whole state" onClick={reset}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg></button>}</div></div>;
}
export const StateCredit = () => <p className="soft small">Counties, their populations and how they voted for president in 2024 are real.{placeOf(useGame()).state === 'AK' ? ' Alaska counts votes by other areas, so every borough shows the statewide result.' : ''} Regions are groups of neighboring counties made for this game, each named for a large town in it. Other local numbers are estimates. County lines and populations: US Census Bureau.</p>;
/** A lead of 0.12 reads as D +12. */
export const leanText = (n: number) => { const k = Math.round(Math.abs(n) * 100); return k < 1 ? 'Even' : `${n > 0 ? 'D' : 'R'} +${k}`; };
