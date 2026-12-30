import { open, send, useGame } from '../../app/store.ts';
import { fmtDate } from '../../engine/calendar.ts';
import { decidedForYou, today, type TodayItem } from '../../engine/today.ts';
import { templateOf } from '../../engine/events.ts';
import type { GameState, Proposal } from '../../engine/types.ts';
import { Btn, Go, Section, Sheet } from '../kit.tsx';
import '../../today.css';

const when = (s: GameState, x: TodayItem) => x.auto !== null ? <span className="tag">Game decides {fmtDate(x.auto).split(',')[0]}</span> : x.due !== null && x.due - s.day <= 14 ? <span className={`tag ${x.due - s.day <= 3 ? 'bad' : 'warn'}`}>{x.due <= s.day ? 'Today' : x.due === s.day + 1 ? 'Tomorrow' : `${x.due - s.day} days`}</span> : undefined;
const List = ({ s, items }: { s: GameState; items: TodayItem[] }) => <ul className="rows">{items.map((x) => <Go key={x.id} to={x.link} title={x.title} sub={x.why} right={when(s, x)} />)}</ul>;
/** The top of the Office: at most three decisions, each opening its own full page. */
export function TodayPanel() {
  const s = useGame(), all = today(s); if (s.retired) return null;
  return <Section title="Today’s decisions" aside={all.length > 3 || decidedForYou(s).length ? <Btn kind="link" onClick={() => open('today')}>{all.length > 3 ? `See all ${all.length}` : 'See what was decided'}</Btn> : undefined}>{all.length ? <List s={s} items={all.slice(0, 3)} /> : <p className="soft">Nothing needs you today. Press play to move on.</p>}</Section>;
}
/** One line under the clock on the other screens. */
export function TodayBar() { const s = useGame(), all = today(s); return all.length ? <button type="button" className="today-bar" onClick={() => open(all.length === 1 ? all[0]!.link : 'today')}><b>{all.length} to decide</b><span>{all[0]!.title}</span></button> : null; }
const chose = (s: GameState, p: Proposal) => { const x = p.payload; return x.kind === 'decision' ? templateOf(x.templateId, s)?.options.find((o) => o.id === x.choice)?.label ?? 'Decided' : p.kind === 'appointment' ? 'Hired or sent for consent' : 'Approved'; };
export function TodaySheet() {
  const s = useGame(), all = today(s), done = decidedForYou(s).slice(0, 12);
  return <Sheet title="Today’s decisions" foot={<Btn block onClick={() => open('assist')}>Choose what to automate</Btn>}><p className="soft">{fmtDate(s.day)}. Most pressing first.</p>{all.length ? <List s={s} items={all} /> : <p>Nothing needs you today.</p>}
    <label className="choice"><input type="checkbox" checked={s.alerts.auto} onChange={(e) => send({ type: 'alerts.set', alerts: { ...s.alerts, auto: e.target.checked } }, true)} /><b>{s.alerts.auto ? '✓ ' : ''}Show me decisions the game makes for me</b><small>Lists them here before they happen, then pauses and tells you what was chosen. Turn it off to play without stops.</small></label>
    <Section title="Decided for you">{done.length ? <ul className="rows">{done.map((p) => <Go key={p.id} to={`proposal:${p.id}`} title={p.title} sub={`${chose(s, p)}. ${fmtDate(p.approval!.day)}`} />)}</ul> : <p className="soft">Nothing yet. You have made every decision yourself.</p>}</Section></Sheet>;
}
