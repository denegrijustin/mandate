import { useEffect, useRef } from 'react';
import { open, send, useGame } from '../../app/store.ts';
import { play } from '../../app/sound.ts';
import { fmtDate } from '../../engine/calendar.ts';
import { ageOf } from '../../engine/cast.ts';
import { money } from '../../engine/core.ts';
import { desk } from '../../engine/governor.ts';
import { areaName } from '../../engine/place.ts';
import { progress } from '../../engine/town.ts';
import { askText, cheers, favors, freeSites, SITES, whyNotMore, whyNotWork, workCost, workNames, workName, workPaired, worksIn, worksLeft, worksRun, worksYearly, workTip, workUpkeep } from '../../engine/works.ts';
import { BLOC } from '../../engine/content/capitol.ts';
import { SERVICES } from '../../engine/content/governor.ts';
import { STATE_WORK, STATE_WORKS, type StateMark, type StateWork } from '../../engine/content/works.ts';
import type { Command, GameState } from '../../engine/types.ts';
import { Portrait } from '../../assets/registry.tsx';
import { Btn, Facts, Meter, Section, Sheet } from '../kit.tsx';
import type { Site } from '../StateMap.tsx';
import { WorksIcon } from '../TownView.tsx';

export interface StateSpot { areaId: string; slot: number | null }
const WORDS: Record<StateMark, string> = { roads: 'Roads', parks: 'Public places', safety: 'Safety', stormwater: 'Storm readiness', affordability: 'Homes', congestion: 'Traffic', jobs: 'Jobs' };
const act = (c: Command) => { const ok = send(c); play(ok ? 'good' : 'bad'); return ok; };
const does = (s: GameState, w: StateWork, areaId: string) => [...(Object.entries(w.does) as [StateMark, number][]).map(([k, n]) => (k === 'jobs' ? `+${Math.round((n * s.gov!.regions.find((r) => r.id === areaId)!.pop) / 100_000).toLocaleString('en-US')} jobs` : `${WORDS[k]} ${n > 0 ? '+' : '−'}${Math.abs(n)}`)), ...(w.mark ? [`${w.mark[0] === 'ready' ? 'Disaster readiness' : SERVICES[w.mark[0]].name} across the state +${w.mark[1]}`] : [])].join(', ');
const Likes = ({ s, w }: { s: GameState; w: StateWork }) => { const { up, down } = cheers(s.gov!, w), say = (l: typeof up) => l.map((b) => BLOC[b.id]!.name).join(', '); return <p className="likes">{!!up.length && <span className="up">▲ {say(up)}</span>}{!!down.length && <span className="down">▼ {say(down)}</span>}</p>; };

/** Finished works, sites with crews, and empty sites in the region you picked. */
export function sitesOn(s: GameState, sel: string, slot: number | null, ghost: string | null): Site[] {
  const g = s.gov!, built = g.works.built.map((b): Site => ({ areaId: b.areaId, slot: b.slot, look: STATE_WORK[b.kind]!.look, part: b.open ? null : progress(s, b), ribbon: b.open && !b.named, picked: b.areaId === sel && b.slot === slot, label: `${workName(b)}, ${areaName(s, b.areaId)} region${b.open ? '' : ', being built'}` }));
  return [...built, ...freeSites(g, sel).map((n): Site => ({ areaId: sel, slot: n, look: n === slot && ghost ? STATE_WORK[ghost]!.look : null, part: null, ghost: true, picked: n === slot, label: `Empty site ${n + 1}, ${areaName(s, sel)} region` }))];
}
export function StateAdviser({ onShow }: { onShow?: (x: StateSpot, kind: string) => void }) {
  const s = useGame(), x = workTip(s), aide = s.story?.cast.aide; if (!x) return null;
  return <div className="adviser">{aide && <Portrait n={aide.portrait} name={aide.name} age={ageOf(s, aide)} />}<p className="grow"><b>{aide?.name ?? 'Your aide'}</b> {x.text}</p>{x.link ? <Btn kind="gold" onClick={() => open(x.link!)}>Open</Btn> : onShow ? <Btn kind="gold" onClick={() => onShow({ areaId: x.areaId!, slot: freeSites(s.gov!, x.areaId!)[0] ?? null }, x.kind!)}>Show me</Btn> : null}</div>;
}
/** The site you touched last, and what could stand on it. */
export function StateSiteTray({ sel, pick, ghost, setGhost }: { sel: StateSpot; pick: (x: StateSpot) => void; ghost: string | null; setGhost: (k: string | null) => void }) {
  const s = useGame(), g = s.gov!, tray = useRef<HTMLElement>(null), name = areaName(s, sel.areaId), b = sel.slot === null ? undefined : worksIn(g, sel.areaId).find((x) => x.slot === sel.slot), free = freeSites(g, sel.areaId), w = ghost ? STATE_WORK[ghost]! : null, no = w ? whyNotWork(s, w.id, sel.areaId) : null;
  useEffect(() => { if (sel.slot !== null) tray.current?.scrollIntoView({ block: 'nearest' }); }, [sel.areaId, sel.slot]);
  if (b) { const d = STATE_WORK[b.kind]!; return <section ref={tray} className="tray sites" aria-label="This site"><div className="lot-head"><WorksIcon kind={d.look} label={d.name} /><div className="grow"><h2>{workName(b)}</h2><p className="soft">{name} region. {b.open ? d.about : `Opens in ${Math.max(1, b.opens - s.day)} days.`}</p></div></div>{!b.open && <Meter value={progress(s, b)} label="Built" />}<div className="orders"><button type="button" className="order" onClick={() => open(`state-work:${b.id}`)}>{b.open && !b.named ? 'Cut the ribbon' : 'Look closer'}</button></div></section>; }
  if (sel.slot === null) return <section ref={tray} className="tray sites" aria-label="Sites here"><p><b>{name} region.</b> {free.length ? `${free.length} of ${SITES} building sites are empty.` : 'Both building sites are taken.'}</p>{!!free.length && <div className="orders"><button type="button" className="order" onClick={() => pick({ areaId: sel.areaId, slot: free[0]! })}>Build here</button></div>}</section>;
  const run = w ? workUpkeep(s, w) : 0;
  return <section ref={tray} className="tray sites" aria-label="Build here"><p><b>Empty site in the {name} region.</b> What goes here?</p>
    {w && <div className="lot-head"><WorksIcon kind={w.look} label={w.name} /><div className="grow"><h2>{w.name}</h2><p>{w.about}</p><p className="soft">{does(s, w, sel.areaId)}. {run < 0 ? 'Earns' : 'Costs'} {money(Math.abs(run))} a year. {w.days} days to build. {workPaired(g, w.id, sel.areaId) ? w.pairNote : `40% better beside a ${STATE_WORK[w.pair]!.name.toLowerCase()} that is already open.`}</p><Likes s={s} w={w} />{favors(s, sel.areaId) && <p className="soft">This is your home region, and some regions still have nothing. The rest of the state will mind.</p>}</div></div>}
    {w && <div className="orders"><button type="button" className="order" disabled={!!no} onClick={() => { if (act({ type: 'gov.build', kind: w.id, areaId: sel.areaId, slot: sel.slot! })) { setGhost(null); document.querySelector('.map.state')?.scrollIntoView({ block: 'center' }); } }}>Build for {money(workCost(s, w))}</button></div>}{no && <p className="soft">{no}</p>}
    <div className="menu" role="group" aria-label="Things to build">{STATE_WORKS.map((x) => <button type="button" key={x.id} aria-pressed={ghost === x.id} data-shut={!!whyNotWork(s, x.id, sel.areaId) || undefined} onClick={() => setGhost(x.id)}><WorksIcon kind={x.look} label={x.name} /><b>{x.name}</b><small>{money(workCost(s, x))}</small></button>)}</div></section>;
}
export function StateAskPanel({ onShow }: { onShow: (x: StateSpot, kind: string) => void }) {
  const s = useGame(), a = desk(s)?.works.ask; if (!a) return null;
  return <section className="ask"><h2>A region wants a word</h2><p>{askText(s, a)}</p><p className="soft small">They will wait {a.due - s.day} more days. Building it lifts you there and earns 1 clout. Letting it pass costs you there.</p><div className="actions"><Btn kind="primary" onClick={() => onShow({ areaId: a.areaId, slot: freeSites(s.gov!, a.areaId)[0] ?? null }, a.kind)}>Show me the site</Btn></div></section>;
}
export function StateFund() {
  const s = useGame(), why = whyNotMore(s), n = s.gov!.works.built, run = worksRun(s), left = worksLeft(s), most = Math.max(left, worksYearly(s));
  return <Section title="State works money"><p className="big-money">{money(left)}</p><p className="soft">Lawmakers let you place this much each year. It resets in January. Running costs come out of the state budget.</p><Meter value={left / most} label="Left this year" /><Btn onClick={() => act({ type: 'gov.more' })} disabled={!!why} style={{ marginTop: '.6rem' }}>Call in favors for more</Btn><p className="soft small">{why ?? 'Costs 3 clout. Adds two fifths of a year’s money.'}</p><Facts items={[['Open', n.filter((b) => b.open).length], ['Being built', n.filter((b) => !b.open).length], [run < 0 ? 'Earns' : 'Running costs', `${money(Math.abs(run))} a year`]]} /></Section>;
}
export function StateWorkSheet({ id }: { id: string }) {
  const s = useGame(), g = desk(s), b = s.gov?.works.built.find((x) => x.id === id); if (!b) return <Sheet title="An empty site"><p>Nothing stands here now.</p></Sheet>; const w = STATE_WORK[b.kind]!, run = workUpkeep(s, w);
  return <Sheet title={workName(b)}><div className="lot-head"><WorksIcon kind={w.look} label={w.name} /><div className="grow"><p>{w.about}</p><p className="soft">{areaName(s, b.areaId)} region. {b.open ? `Open since ${fmtDate(b.opens)}.` : `Opens on ${fmtDate(b.opens)}.`}</p></div></div>
    {g && b.open && !b.named && <Section title="Cut the ribbon"><p>{w.opens}</p><p>What should the sign say?</p><ul className="ribbons">{workNames(s, b).map((c) => <li key={c.id}><button type="button" onClick={() => act({ type: 'gov.ribbon', id: b.id, name: c.id })}><b>{c.label}</b><small>{c.about}</small></button></li>)}</ul></Section>}
    <Facts items={[['Cost', money(b.cost)], [run < 0 ? 'Earns' : 'Running cost', `${money(Math.abs(run))} a year`], ['Does', does(s, w, b.areaId)]]} /><p className="note">{workPaired(s.gov!, b.kind, b.areaId) ? w.pairNote : `Goes well with a ${STATE_WORK[w.pair]!.name.toLowerCase()}.`}</p></Sheet>;
}
