import { useEffect, useRef, type ReactNode } from 'react';
import { back, closeAll, getApp, open, useApp } from '../app/store.ts';

export type Look = 'hall' | 'ops' | 'desk';
export const Section = ({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) => <section><div className="sec-head"><h2>{title}</h2>{aside}</div>{children}</section>;
export function Btn({ kind = '', block, ...p }: { kind?: '' | 'primary' | 'gold' | 'danger' | 'link'; block?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) { return <button type="button" {...p} className={`btn ${kind} ${block ? 'block' : ''}`} />; }
export const Go = ({ to, title, sub, left, right }: { to: string; title: ReactNode; sub?: ReactNode; left?: ReactNode; right?: ReactNode }) => <li className="press"><button type="button" onClick={() => open(to)}>{left}<span className="grow"><span className="row-title">{title}</span>{sub && <span className="row-sub">{sub}</span>}</span>{right}</button></li>;
export const Facts = ({ items }: { items: [string, ReactNode][] }) => <dl className="facts">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
export const Meter = ({ value, color, label }: { value: number; color?: string; label: string }) => <div className="meter" role="img" aria-label={`${label}: ${Math.round(value * 100)}%`}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, ...(color ? { background: color } : {}) }} /></div>;
export function Choices<T extends string>({ legend, name, value, options, onChange, two }: { legend: string; name: string; value: T | null; options: { id: T; label: ReactNode; about?: ReactNode }[]; onChange: (v: T) => void; two?: boolean }) {
  return <fieldset><legend>{legend}</legend><div className={`choices${two ? ' two' : ''}`}>{options.map((o) => <label className="choice" key={o.id}><input type="radio" name={name} checked={value === o.id} onChange={() => onChange(o.id)} /><b>{o.label}</b>{o.about && <small>{o.about}</small>}</label>)}</div></fieldset>;
}
export const Range = ({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show: string; onChange: (n: number) => void }) => <label className="field"><span>{label}: <span className="num">{show}</span></span><input type="range" aria-label={label} aria-valuetext={show} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>;
/** Lives inside the open page, because a modal page hides everything behind it. */
export function Note() { const { toast } = useApp(); return <div aria-live="assertive" role="status">{toast && <p className={`toast${toast.bad ? ' bad' : ''}`}>{toast.text}</p>}</div>; }
/** Full-height page over the game. The browser's own dialog handles focus and Escape. */
export function Sheet({ title, children, foot, look = 'hall', wide, locked, full }: { title: string; children: ReactNode; foot?: ReactNode; /** See the three looks in tokens.css. */ look?: Look; wide?: boolean; locked?: boolean; /** Edge to edge, for a page that is mostly a picture. */ full?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), body = useRef<HTMLDivElement>(null), deep = getApp().stack.length > 1;
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal?.(); return () => d?.close?.(); }, []);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [title]);
  return <dialog ref={ref} data-look={look} className={`sheet ${wide ? 'wide' : ''} ${full ? 'full' : ''}`} aria-label={title} onCancel={(e) => { e.preventDefault(); if (!locked) back(); }}>
    <header className="sheet-head">{deep && !locked && <button type="button" onClick={back}>Back</button>}<h2>{title}</h2>{!locked && <button type="button" onClick={closeAll}>Close</button>}</header>
    <div className="sheet-body" ref={body}>{children}</div>{foot && <footer className="sheet-foot">{foot}</footer>}<Note />
  </dialog>;
}
