import { useState } from 'react';
import { command, open, send, useGame } from '../../app/store.ts';
import { CLOUT_CAP, daysLeft, goalKind, goalView, SWEEP } from '../../engine/goals.ts';
import { POWERS, powerBlock, readyPowers, SOURCES, targets, unlocked, type Source } from '../../engine/powers.ts';
import { money } from '../../engine/core.ts';
import { fmtDate } from '../../engine/calendar.ts';
import type { GameState, Goal } from '../../engine/types.ts';
import { Btn, Meter, Section, Sheet } from '../kit.tsx';
import '../../goals.css';

const Row = ({ s, g, full }: { s: GameState; g: Goal; full?: boolean }) => {
  const v = goalView(s, g), met = v.status === 'met';
  return <li className={`goal${met ? ' met' : ''}`}><button type="button" onClick={() => open(v.link)}><span className="goal-top"><b className="grow">{met ? '✓ ' : ''}{v.title}</b><span className={`tag ${met ? 'good' : ''}`}>{met ? 'Met' : `${v.clout} clout`}</span></span>{!met && <><Meter value={v.progress} label={v.title} />{(full || v.text) && <small>{full ? `${v.how} ${v.text ? `${v.text}.` : ''}` : v.text}</small>}</>}</button>
    {full && !met && !s.goals.swapped && <Btn kind="link" aria-label={`Trade this goal: ${v.title}`} onClick={() => send({ type: 'goal.swap', id: g.id })}>Trade for another</Btn>}</li>;
};
/** This month's goals and the clout they have earned. */
export function GoalsPanel() {
  const s = useGame(), g = s.goals; if (!goalKind(s)) return null; const ready = readyPowers(s).length, d = daysLeft(s);
  return <Section title="This month’s goals" aside={<Btn kind="link" onClick={() => open('goals')}>{g.items.length ? `${d} day${d === 1 ? '' : 's'} left` : 'How it works'}</Btn>}>
    {g.items.length ? <ul className="goals">{g.items.map((x) => <Row key={x.id} s={s} g={x} />)}</ul> : <p className="soft">{g.kind === 'race' ? 'The vote is close. New goals come right after it.' : 'New goals arrive on the first of the month.'}</p>}
    <Btn block onClick={() => open('powers')} style={{ marginTop: '.6rem' }}>Abilities: {s.powers.clout} clout{ready ? `, ${ready} ready` : ''}</Btn></Section>;
}
export function GoalsSheet() {
  const s = useGame(), g = s.goals;
  return <Sheet title="This month’s goals" foot={<Btn block onClick={() => open('powers')}>See your abilities</Btn>}><p>Meet goals to earn clout, then spend it on abilities. Missing a goal costs nothing. Meet all of them for {SWEEP} extra. You can hold up to {CLOUT_CAP} clout.</p>
    {g.items.length ? <><p className="soft">New goals on {fmtDate(g.until)}. {g.swapped ? 'You have traded one this month.' : 'You can trade one goal a month.'}</p><ul className="goals">{g.items.map((x) => <Row key={x.id} s={s} g={x} full />)}</ul></> : <p className="soft">No goals right now. They come back during a campaign or in office.</p>}
    <p className="soft small">Goals met in this career: {g.met}. Clean sweeps: {g.sweeps}.</p></Sheet>;
}
export function PowersSheet({ at }: { at?: string }) {
  const s = useGame(), [aim, setAim] = useState<Record<string, string>>({});
  return <Sheet title="Abilities"><div className="clout" role="status"><b>{s.powers.clout}</b><span>clout to spend. Earn more by meeting monthly goals.</span></div>
    {(Object.keys(SOURCES) as Source[]).filter((src) => POWERS.some((p) => p.from === src)).map((src) => { const list = POWERS.filter((p) => p.from === src), have = unlocked(s, list[0]!); return <Section key={src} title={SOURCES[src]} aside={have ? undefined : <span className="tag">Locked</span>}><ul className="powers">{list.map((p) => {
      const no = powerBlock(s, p), l = have ? targets(s, p) : [], pick = aim[p.id] ?? (p.target === 'area' && at && l.some((t) => t.id === at) ? at : l[0]?.id ?? ''), cost = p.cost?.(s);
      return <li key={p.id} className={no ? 'off' : ''}><div className="goal-top"><h3 className="grow">{p.name}</h3><span className="tag">{p.clout} clout{cost ? `, ${money(cost)}` : ''}</span></div><p>{p.about}</p>
        {no ? <p className="soft small">{no}</p> : <div className="use">{p.target !== 'none' && <label className="field grow"><span>{p.target === 'service' ? 'Which service' : p.target === 'area' ? 'Where' : p.target === 'member' ? 'Who' : 'Which vote'}</span><select value={pick} aria-label={`${p.name}: ${p.target === 'service' ? 'which service' : p.target === 'area' ? 'where' : p.target === 'member' ? 'who' : 'which vote'}`} onChange={(e) => setAim({ ...aim, [p.id]: e.target.value })}>{l.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}<Btn kind="primary" aria-label={`Use ${p.name}`} onClick={() => command({ type: 'power.use', id: p.id, target: p.target === 'none' ? null : pick })}>Use it</Btn></div>}</li>; })}</ul></Section>; })}</Sheet>;
}
