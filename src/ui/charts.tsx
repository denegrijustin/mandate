import { useState } from 'react';
import { pct } from '../engine/core.ts';
import { fmtDate } from '../engine/calendar.ts';

/** One series over time, with a hover or touch readout and a table for screen readers. */
export function Line({ points, label, format = (v) => pct(v), min, max, base }: { points: { day: number; value: number }[]; label: string; format?: (v: number) => string; min?: number; max?: number; base?: { value: number; label: string } }) {
  const [at, setAt] = useState<number | null>(null); if (points.length < 2) return <p className="soft small">The chart starts once there are two readings.</p>;
  const step = Math.max(1, Math.floor(points.length / 160)), pts = points.filter((_, i) => i % step === 0 || i === points.length - 1), W = 340, H = 130, L = 34, R = 8, T = 8, B = 18, vs = pts.map((p) => p.value), lo = min ?? Math.min(...vs), hi = max ?? Math.max(...vs), pad = (hi - lo || 0.01) * 0.12, y0 = min ?? lo - pad, y1 = max ?? hi + pad;
  const x = (i: number) => L + (i / (pts.length - 1)) * (W - L - R), y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B), sel = at === null ? null : pts[at]!;
  const move = (e: React.PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(pts.length - 1, Math.round((((e.clientX - r.left) / r.width) * W - L) / (W - L - R) * (pts.length - 1))))); };
  const last = pts.at(-1)!;
  return <figure className="chart" style={{ margin: 0 }}><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}. From ${format(pts[0]!.value)} on ${fmtDate(pts[0]!.day)} to ${format(last.value)} on ${fmtDate(last.day)}.`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
    {[0, 0.5, 1].map((t) => { const v = y0 + (y1 - y0) * t; return <g key={t}><line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 4} y={y(v) + 4} textAnchor="end">{format(v)}</text></g>; })}
    {base && <><line x1={L} x2={W - R} y1={y(base.value)} y2={y(base.value)} stroke="var(--paper-strong)" strokeDasharray="4 3" /><text x={W - R} y={y(base.value) - 4} textAnchor="end">{base.label}</text></>}
    <text x={L} y={H - 4}>{fmtDate(pts[0]!.day)}</text><text x={W - R} y={H - 4} textAnchor="end">{fmtDate(last.day)}</text>
    <polyline fill="none" stroke="var(--series-1)" strokeWidth="2" strokeLinejoin="round" points={pts.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
    {sel ? <><line x1={x(at!)} x2={x(at!)} y1={T} y2={H - B} stroke="var(--ink-soft)" /><circle cx={x(at!)} cy={y(sel.value)} r="4.5" fill="var(--series-1)" stroke="var(--ivory)" strokeWidth="2" /></> : <circle cx={x(pts.length - 1)} cy={y(last.value)} r="4" fill="var(--series-1)" stroke="var(--ivory)" strokeWidth="2" />}
  </svg>{sel && <div className="tip" style={{ left: `${Math.min(80, Math.max(20, (x(at!) / W) * 100))}%`, top: `${(y(sel.value) / H) * 100}%` }}>{format(sel.value)} · {fmtDate(sel.day)}</div>}</figure>;
}
export const GROUPS = [['strongApp', 'Strongly approve'], ['weakApp', 'Somewhat approve'], ['undecided', 'Undecided'], ['weakDis', 'Somewhat disapprove'], ['strongDis', 'Strongly disapprove']] as const;
export function ApprovalBar({ g, legend }: { g: Record<(typeof GROUPS)[number][0], number>; legend?: boolean }) {
  return <div><div className="groups" role="img" aria-label={GROUPS.map(([k, n]) => `${n} ${pct(g[k])}`).join(', ')}>{GROUPS.map(([k, n]) => <i key={k} title={`${n}: ${pct(g[k])}`} style={{ flex: g[k], background: `var(--app-${k})` }} />)}</div>
    {legend && <div className="legend" style={{ marginTop: '.5rem' }}>{GROUPS.map(([k, n]) => <span key={k}><i style={{ background: `var(--app-${k})` }} />{n} <b className="num">{pct(g[k])}</b></span>)}</div>}</div>;
}
export const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)'];
export function Bars({ rows, full }: { full?: number; rows: { label: string; value: number; show: string; color?: string; note?: string }[] }) { const max = full ?? Math.max(...rows.map((r) => r.value), 0.0001); return <ul>{rows.map((r) => <li key={r.label} style={{ padding: '.4rem 0' }} title={`${r.label}: ${r.show}`}><div style={{ display: 'flex', gap: '.5rem' }}><span className="grow">{r.color && <i className="swatch" style={{ display: 'inline-block', background: r.color, marginRight: '.4rem', verticalAlign: '-.1rem' }} />}{r.label}</span><b className="num">{r.show}</b></div><div style={{ height: '.6rem', width: `${(r.value / max) * 100}%`, minWidth: '2px', background: r.color ?? 'var(--series-1)', borderRadius: '0 4px 4px 0', marginTop: '.2rem' }} />{r.note && <small className="soft">{r.note}</small>}</li>)}</ul>; }
