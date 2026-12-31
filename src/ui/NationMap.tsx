import { useEffect, useMemo, useState } from 'react';
import { loadUs, US_H, US_W, type UsData } from '../app/places.ts';
import { AT, CODES, ELECTORS } from '../engine/content/run.ts';
import { codeOf, isUs, stateName } from '../engine/nation.ts';
import type { Flash, Piece } from './MapView.tsx';
import { usePan } from './pan.ts';

let ready: UsData['states'] | null = null;
function useStates(): UsData['states'] | null | 'lost' {
  const [, tick] = useState(0), [lost, setLost] = useState(false);
  useEffect(() => { if (ready) return; let on = true; loadUs().then((d) => { ready = d.states; if (on) tick((n) => n + 1); }).catch(() => { if (on) setLost(true); }); return () => { on = false; }; }, []);
  return ready ?? (lost ? 'lost' : null);
}
interface Props { label: string; /** By two-letter code. */ fill: (code: string) => string; /** How solid the color is. Results that are in are solid. */ solid?: (code: string) => number; note: (code: string) => string; selected: string | null; onSelect: (code: string) => void; pieces?: Piece[] | undefined; flashes?: Flash[] | undefined; alarm?: string | null; hot?: (code: string) => boolean; /** States marked with a dot, such as the ones where you have an office. */ dots?: string[] }
/** The country, one shape for each state. A list beside it always offers the same choices, because the smallest states are hard to tap. */
export function NationMap(q: Props) {
  const d = useStates();
  return d && d !== 'lost' ? <Drawn {...q} d={d} /> : <div className="map live nation"><p style={{ padding: '1rem', color: 'var(--map-text)' }} role="status">{d ? 'The national map could not load. The list of states below still works.' : 'Loading the national map…'}</p></div>;
}
const EDGE = 14;
function Drawn({ d, label, fill, solid, note, selected, onSelect, pieces = [], flashes = [], alarm, hot, dots = [] }: Props & { d: UsData['states'] }) {
  const { box, v, u, vw, vh, zoom, reset, tapped, on } = usePan(US_W + EDGE * 2, US_H + EDGE * 2, 9), mx = v.x - EDGE, my = v.y - EDGE, by = new Map(d.map((x) => [x.id, x]));
  const at = (id: string) => AT[codeOf(id)] ?? AT.KS!, pick = (code: string) => { if (tapped()) onSelect(code); };
  // Names go down by electoral votes. One that would cover another waits until the player zooms in.
  const names = useMemo(() => { const boxes: number[][] = [], out: string[] = []; for (const c of [...CODES].sort((a, b) => Number(b === selected) - Number(a === selected) || ELECTORS[b]! - ELECTORS[a]!)) { const [x, y] = AT[c]!, w = (v.z > 1.7 ? 19 : 10) * u, q = [x - w, y - 10 * u, x + w, y + (v.z > 1.7 ? 14 : 3) * u]; if (boxes.some((o) => q[0]! < o[2]! && q[2]! > o[0]! && q[1]! < o[3]! && q[3]! > o[1]!)) continue; boxes.push(q); out.push(c); } return out; }, [selected, u, v.z]);
  const spot = (q: Piece): [number, number] => { const [x, y] = at(q.at), here = pieces.filter((z) => z.at === q.at && !(z.to && z.part > 0)), i = here.indexOf(q), side = i < 0 ? 0 : (i - (here.length - 1) / 2) * 23 * u; if (!q.to || !q.part || i >= 0) return [x + side, y - 17 * u]; const [tx, ty] = at(q.to); return [x + (tx - x) * q.part, y + (ty - y) * q.part - 17 * u]; };
  return <div className={`map live nation${pieces.length ? '' : ' plain'}`} ref={box}><svg viewBox={`${mx - vw / 2} ${my - vh / 2} ${vw} ${vh}`} role="group" aria-label={label} {...on}>
    {CODES.map((c) => <path key={c} className={hot?.(c) ? 'area fill hot' : 'area fill'} d={by.get(c)?.d} fill={fill(c)} fillOpacity={solid?.(c) ?? 0.92} fillRule="evenodd" stroke="var(--map-line)" strokeWidth={u * 0.9} strokeLinejoin="round" tabIndex={0} role="button" aria-pressed={selected === c} aria-label={`${stateName(c)}, ${note(c)}`} onClick={() => pick(c)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(c); } }}><title>{`${stateName(c)}: ${note(c)}`}</title></path>)}
    {['DC', 'RI', 'DE'].map((c) => <circle key={c} cx={AT[c]![0]} cy={AT[c]![1]} r={11 * u} fill="transparent" onClick={() => pick(c)}><title>{stateName(c)}</title></circle>)}
    {selected && <path d={by.get(selected)?.d} fill="none" stroke="var(--map-pick)" strokeWidth={u * 3.4} pointerEvents="none" />}
    {names.map((c) => { const [x, y] = AT[c]!; return <text key={c} x={x} y={y} textAnchor="middle" fontSize={u * 11} fontWeight="700" strokeWidth={u * 2.6} fill="var(--map-text)" pointerEvents="none">{c}{v.z > 1.7 && <tspan x={x} dy={u * 12} fontWeight="500" fontSize={u * 10}>{note(c)}</tspan>}</text>; })}
    {dots.map((c) => { const [x, y] = AT[c]!; return <rect key={c} x={x - 3.4 * u} y={y + 3.5 * u} width={u * 6.8} height={u * 5} fill="#f7d58a" stroke="#102e29" strokeWidth={u} pointerEvents="none" />; })}
    {flashes.filter((f) => isUs(f.areaId)).map((f) => { const [x, y] = at(f.areaId); return <g key={f.id} transform={`translate(${x} ${y}) scale(${u})`} pointerEvents="none"><circle className="flash" r="46" fill="none" strokeWidth="6" stroke={f.tone === 'good' ? '#aadac7' : f.tone === 'bad' ? '#ff8f5a' : '#f7d58a'} /></g>; })}
    {pieces.map((q) => { if (!q.to) return null; const [x, y] = at(q.at), [tx, ty] = at(q.to); return <line key={`way-${q.id}`} x1={x} y1={y - 17 * u} x2={tx} y2={ty - 17 * u} stroke={q.foe ? '#ff8f5a' : '#f7d58a'} strokeWidth={u * 2.4} strokeDasharray={`${u * 3} ${u * 6}`} strokeLinecap="round" pointerEvents="none" />; })}
    {alarm && isUs(alarm) && (() => { const [x, y] = at(alarm); return <g transform={`translate(${x + 22 * u} ${y + 6 * u}) scale(${u})`} className="alarm" pointerEvents="none"><g className="piece"><circle className="ring" r="13" fill="#ff8f5a" /><circle r="12" fill="#ff8f5a" stroke="#151918" strokeWidth="1.5" /><text textAnchor="middle" y="5" style={{ fontSize: 16 }} fill="#151918">!</text></g></g>; })()}
    {pieces.map((q) => { const [x, y] = spot(q); return <g key={q.id} className="piece" style={{ transform: `translate(${x}px, ${y}px)` }} onClick={() => { if (tapped()) q.onClick?.(); }}><g transform={`scale(${u * 0.88})`}><title>{q.label}</title><circle r="20" fill="transparent" />{q.idle && <circle className="ring" r="12" fill="#f7d58a" />}{q.foe ? <rect x="-10.5" y="-10.5" width="21" height="21" rx="2" transform="rotate(45)" fill="#8c2038" stroke="#fff" strokeWidth="1.6" /> : <circle r={q.picked ? 14 : 12} fill="#f7d58a" stroke={q.picked ? '#fff' : '#102e29'} strokeWidth={q.picked ? 3 : 1.6} />}<text textAnchor="middle" y="4.4" fill={q.foe ? '#fff' : '#102e29'}>{q.mark}</text></g></g>; })}
  </svg><div className="map-tools"><button type="button" aria-label="Zoom in" onClick={() => zoom(1.8)}>+</button><button type="button" aria-label="Zoom out" onClick={() => zoom(0.55)}>−</button>{v.z > 1.01 && <button type="button" aria-label="Show the whole country" onClick={reset}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg></button>}</div></div>;
}
/** The same choice without the map. */
export const StatePick = ({ value, onChange }: { value: string; onChange: (code: string) => void }) => <label className="field"><span>State</span><select aria-label="Pick a state" value={value} onChange={(e) => onChange(e.target.value)}>{[...CODES].sort((a, b) => (stateName(a) < stateName(b) ? -1 : 1)).map((c) => <option key={c} value={c}>{stateName(c)}</option>)}</select></label>;
export const NationCredit = () => <p className="soft small">Populations, electoral votes and the 2024 results are real. Candidates, polls and everything that happens next are made up. State lines: US Census Bureau.</p>;
