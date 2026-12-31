import { useState } from 'react';
import { back, open, send, useGame } from '../../app/store.ts';
import { play } from '../../app/sound.ts';
import { ageOf, CALLS, feeling, fill, openScene, ROLES, sceneView, whyNotCall } from '../../engine/cast.ts';
import { HABIT, ROLE_NAME } from '../../engine/content/cast.ts';
import { OPENING } from '../../engine/content/opening.ts';
import { fmtDate } from '../../engine/calendar.ts';
import { placeOf } from '../../engine/place.ts';
import type { CastRole } from '../../engine/types.ts';
import { Portrait, Scene } from '../../assets/registry.tsx';
import { Btn, Go, Section, Sheet } from '../kit.tsx';

const odds = (n: number) => (n >= 0.75 ? 'Good odds' : n >= 0.5 ? 'Fair odds' : 'Long odds');
/** Someone at the door, with something to say. */
export function Knock() { const s = useGame(), x = s.story ? openScene(s) : null, v = x && sceneView(s, x); return x && v ? <button type="button" className="knock" onClick={() => open(`scene:${x.id}`)}><Portrait n={v.person.portrait} name={v.person.name} age={ageOf(s, v.person)} /><span><b>{v.title}</b><small>{v.person.name} is waiting for you</small></span></button> : null; }
/** The three people who stay with you, and the last thing each of them said. */
export function CastPanel() {
  const s = useGame(), st = s.story; if (!st) return null;
  return <Section title="People who matter" aside={<Btn kind="link" onClick={() => open('cast')}>See all</Btn>}>
    <Knock />
    <ul className="cast-row">{ROLES.map((r) => { const m = st.cast[r], said = st.lines.find((l) => l.who === r); return <li key={r}><button type="button" onClick={() => open(`person:${r}`)}><Portrait n={m.portrait} name={m.name} age={ageOf(s, m)} /><span><b>{m.name}</b><small>{said && s.day - said.day < 120 ? said.text : feeling(m)}</small></span></button></li>; })}</ul></Section>;
}
export function CastSheet() {
  const s = useGame(), st = s.story; return <Sheet title="People who matter">{st ? <><p>They have been here since the start. They remember what you do, and it changes how they treat you.</p><ul className="rows">{ROLES.map((r) => { const m = st.cast[r]; return <Go key={r} to={`person:${r}`} left={<Portrait n={m.portrait} name={m.name} age={ageOf(s, m)} />} title={m.name} sub={`${fill(s, ROLE_NAME[r])}. ${feeling(m)}`} />; })}</ul></> : <p className="soft">This career has no cast.</p>}</Sheet>;
}
export function PersonSheet({ who }: { who: CastRole }) {
  const s = useGame(), st = s.story, m = st?.cast[who]; if (!st || !m) return <Sheet title="People who matter"><p>There is nobody here by that name.</p></Sheet>;
  const no = whyNotCall(s, who), said = st.lines.filter((l) => l.who === who), mem = st.memories.filter((x) => x.who === who).reverse();
  return <Sheet title={m.name}><div className="person"><Portrait n={m.portrait} name={m.name} big age={ageOf(s, m)} /><div><p className="soft">{ROLE_NAME[who]}</p><p><b>{m.job}</b>, {ageOf(s, m)}</p><p>{feeling(m)}.</p></div></div>{!m.before && <p className="soft">{HABIT[who]}</p>}{m.before && <p className="soft">Took over from {m.before} on {fmtDate(m.since)}.</p>}
    {who === 'reporter' && st.opening && <blockquote className="quote"><p>{fill(s, OPENING.quotes[st.opening.quote].line)}</p><footer>You, in a parking lot. Notebook one.</footer></blockquote>}
    <Section title={CALLS[who].label}><p className="soft">{CALLS[who].about} Takes one meeting.</p><Btn kind="primary" disabled={!!no} onClick={() => send({ type: 'cast.call', who })}>{CALLS[who].label}</Btn>{no && <p className="soft small">{no}</p>}</Section>
    {!!said.length && <Section title="Lately"><ul className="said">{said.slice(0, 3).map((l) => <li key={l.id}><p>{l.text}</p><small className="soft">{fmtDate(l.day)}</small></li>)}</ul></Section>}
    <Section title="What they remember">{mem.length ? <ul className="mem">{mem.map((x) => <li key={x.id} data-tone={x.tone}><p>{x.text}</p><small className="soft">{fmtDate(x.day)}{m.before && x.day < m.since ? `, ${m.before}` : ''}</small></li>)}</ul> : <p className="soft">Nothing yet. Give it time.</p>}</Section></Sheet>;
}
const SPOT: Partial<Record<string, string>> = { 'a-recital': 'debate', 'r-storm': 'storm', 'r-petition': 'council', 'r-shake': 'debate', 'r-clerk': 'council', 'c-eleven': 'council', 'r-call': 'night', 'r-hall': 'statehouse', 'p-profile': 'canvass', 'a-folder': 'mayor', 'r-lunch': 'home' };
/** One scene: who is there, what they say, and what you do about it. The answer stays on screen until you leave. */
export function SceneSheet({ id }: { id: string }) {
  const s = useGame(), x = s.story?.scenes.find((y) => y.id === id), [first] = useState(() => (x?.status === 'open' ? sceneView(s, x).text : '')); if (!x) return <Sheet title="That moment has passed"><p>Time moved on.</p></Sheet>;
  const v = sceneView(s, x), done = x.status !== 'open', text = v.text || first, spot = SPOT[x.template];
  return <Sheet title={v.title} foot={done ? <Btn kind="primary" block onClick={back}>Carry on</Btn> : undefined}>{spot && !done && <Scene id={spot} at={{ state: placeOf(s).state, town: placeOf(s).name }} />}
    <div className="person"><Portrait n={v.person.portrait} name={v.person.name} age={ageOf(s, v.person)} /><div><b>{v.person.name}</b><p className="soft small">{v.person.job}</p></div></div>
    {text && <p className="scene-text">{text}</p>}
    {done ? <>{x.choice && <p className="soft">You chose: {v.options.find((o) => o.id === x.choice)?.label}</p>}<p className="scene-text result" role="status">{x.result}</p><p className="small soft">{x.choice ? `${v.person.name} will remember this.` : 'You let this one go by.'}</p></>
      : <><div className="picks paper">{v.options.map((o) => <button type="button" key={o.id} onClick={() => { if (send({ type: 'cast.answer', id: x.id, choice: o.id }, true)) play('order'); }}><span><b>{o.label}</b><small>{o.detail}{o.test ? ` ${odds(o.chance)}.` : ''}</small></span></button>)}</div><p className="small soft">You have until {fmtDate(x.expires)} to answer.</p></>}</Sheet>;
}
