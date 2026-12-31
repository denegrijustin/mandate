import { useEffect, useRef, useState } from 'react';
import { list, latest, load, put, remove, storageMessage, type SlotMeta } from '../../app/storage.ts';
import { getApp, say, start } from '../../app/store.ts';
import { fromText } from '../../engine/save.ts';
import { Btn } from '../kit.tsx';
import { loadUs, US_H, US_W, type UsData } from '../../app/places.ts';
import { DailyCard } from './Daily.tsx';
import { Create } from './Create.tsx';
import { Road } from '../../assets/registry.tsx';

export function SaveList({ onLoaded }: { onLoaded?: () => void }) {
  const [saves, setSaves] = useState<SlotMeta[] | null>(null), [confirm, setConfirm] = useState<string | null>(null), refresh = () => list().then(setSaves).catch(() => setSaves([])); useEffect(() => { void refresh(); }, []);
  if (!saves) return <p>Loading saves…</p>; if (!saves.length) return <p className="soft">No saved careers on this device yet.</p>;
  return <ul className="rows">{saves.map((m) => <li key={m.key}><span className="grow"><span className="row-title">{m.name}, {m.date}</span><span className="row-sub">{m.kind === 'auto' ? 'Autosave' : m.label || 'Saved career'} · {m.office === 'mayor' ? 'Mayor' : m.office === 'resident' ? 'Not in office' : 'In office'}</span></span>
    <Btn onClick={() => load(m.key).then((g) => { start(g); onLoaded?.(); }).catch((e: Error) => say(e.message, true))}>Load</Btn>{confirm === m.key ? <Btn kind="danger" onClick={() => void remove(m.key).then(refresh)}>Delete now</Btn> : <Btn kind="link" aria-label={`Delete save ${m.name}, ${m.date}`} onClick={() => setConfirm(m.key)}>Delete</Btn>}</li>)}</ul>;
}
export function ImportButton() {
  const ref = useRef<HTMLInputElement>(null), [paste, setPaste] = useState<string | null>(null);
  const read = async (f: { text: () => Promise<string> } | undefined) => { if (!f) return; try { const text = await f.text(), r = fromText(text); try { await put(`manual-${Date.now()}`, 'manual', r.label || 'Imported career', r.state); } catch (e) { say(storageMessage(e), true); } start(r.state); } catch (e) { say((e as Error).message, true); } finally { if (ref.current) ref.current.value = ''; } };
  return <><Btn onClick={() => ref.current?.click()}>Import a save file</Btn><input ref={ref} type="file" accept="application/json,.json" className="sr" tabIndex={-1} aria-label="Choose a save file" onChange={(e) => void read(e.target.files?.[0])} />{paste === null ? <Btn onClick={() => setPaste('')}>Paste save text</Btn> : <div style={{ flexBasis: '100%' }}><label className="field"><span>Save text</span><textarea rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} /></label><Btn kind="primary" disabled={!paste.trim()} style={{ marginTop: '.5rem' }} onClick={() => void read({ text: async () => paste.trim() })}>Load this save</Btn></div>}</>;
}
const DEMOS = [['white-house', 'A crisis in the White House', 'Your first year as president. Trouble abroad, a bill in Congress and a chair in the Oval Office that squeaks.'], ['president', 'The last three weeks', 'You are your party’s nominee for president. Money in the bank, a debate next week and eight states nobody can call.'], ['congress', 'A week in Congress', 'Your first term in the U.S. House. A witness is waiting, a vote is coming, and there is money to bring home.'], ['town', 'A town you built', 'Five years as mayor. Cranes are up, a few corners are yours, and somebody is waiting for an answer.'], ['before-the-vote', 'The night before a vote', 'A downtown district goes to the council tomorrow. You have meetings left. The votes are not there yet.'], ['half-hired', 'A half-finished team', 'Two people approved, one rejected, the rest waiting for you.'], ['metro', 'The stadium talks', 'A football team wants a new home, an employer is choosing a city and the region’s mayors are about to vote.']] as const;
/** Ready-made situations. They ship with the game and work offline. */
export function Demos() {
  const go = async (id: string) => { try { const r = await fetch(`./demos/${id}.json`); if (!r.ok) throw new Error('That demonstration is not available.'); start(fromText(await r.text()).state); } catch (e) { say((e as Error).message, true); } };
  return <ul className="rows">{DEMOS.map(([id, n, t]) => <li key={id}><span className="grow"><span className="row-title">{n}</span><span className="row-sub">{t}</span></span><Btn aria-label={`Play ${n}`} onClick={() => void go(id)}>Play</Btn></li>)}</ul>;
}
export function Title() {
  const [view, setView] = useState<'home' | 'new' | 'guided' | 'load'>(getApp().fresh ? 'new' : 'home'), [us, setUs] = useState<UsData | null>(null), [last, setLast] = useState<SlotMeta | null>(null);
  useEffect(() => { list().then((l) => setLast(l.find((x) => x.kind === 'auto' || x.kind === 'manual') ?? null)).catch(() => {}); }, []);
  useEffect(() => { loadUs().then(setUs).catch(() => { /* Decoration only. The start screen reports a real problem. */ }); }, []);
  if (view === 'new' || view === 'guided') return <Create guided={view === 'guided'} onBack={() => setView('home')} />;
  if (view === 'load') return <main className="page"><h1>Saved careers</h1><SaveList /><div><h2>Try a situation</h2><Demos /></div><div className="actions"><Btn onClick={() => setView('home')}>Back</Btn><ImportButton /></div></main>;
  return <main className="title"><div className="title-map" aria-hidden="true">{us && <svg viewBox={`0 0 ${US_W} ${US_H}`} preserveAspectRatio="xMidYMid meet">{us.states.map((s) => <path key={s.id} d={s.d} fill="none" stroke="var(--paper-line)" strokeWidth="1.2" />)}</svg>}</div>
    <div><h1>Mandate</h1><p style={{ fontFamily: 'var(--serif)', fontSize: '1.3rem', marginTop: '.75rem' }}>Pick any town in the United States. Almost nobody there knows your name. The mayor’s seat is open.</p></div>
    <Road /><DailyCard us={us} />
    <div className="stack">{last && <Btn kind="gold" block onClick={() => latest().then((r) => { if (!r) { say('No readable save was found.', true); return; } start(r.state); if (r.skipped) say(`${r.skipped} damaged save${r.skipped > 1 ? 's were' : ' was'} skipped.`); }).catch((e: Error) => say(e.message, true))}>Continue: {last.name}, {last.date}</Btn>}
      <Btn kind={last ? '' : 'gold'} block onClick={() => setView('new')}>Start a new career</Btn><Btn block onClick={() => setView('guided')}>Start in Olathe, the most detailed city</Btn><Btn block onClick={() => setView('load')}>Load or import</Btn><p className="small" style={{ color: 'var(--ink-soft)' }}>Your careers stay on this device. The people and events are fictional. Issues can come from one news search.</p></div></main>;
}
