import { useState } from 'react';
import { command, open, send, setPrefs, useApp, useGame } from '../app/store.ts';
import { areaName } from '../engine/place.ts';
import { fmtDate } from '../engine/calendar.ts';
import { money, pct } from '../engine/core.ts';
import { active, DEAL, dealOdds, foes, label, momentView, openMoment, orderCost, ORDERS, racing, scouting, statewide, travelDays } from '../engine/field.ts';
import type { GameState, Moment, OrderType, Unit } from '../engine/types.ts';
import { Portrait } from '../assets/registry.tsx';
import { Btn, Section } from './kit.tsx';
import type { Piece } from './MapView.tsx';
import { cityName, tripOf } from '../engine/metro.ts';
import { NATION_US } from '../engine/content/world.ts';
import '../live.css';

const letter = (u: Unit) => (u.kind === 'you' ? '★' : u.kind === 'aide' ? 'S' : u.id === 'crew-2' ? 'B' : 'A'), first = (n: string) => n.split(' ').map((w) => w[0]).join('').slice(0, 2);
/** How far along a trip is, so a piece stands where it would be today. */
const along = (day: number, left: number | null, arrives: number | null) => (left === null || arrives === null ? 0 : Math.min(1, Math.max(0, (day - left) / (arrives - left))));
/** Rivals set out on Monday and arrive the next. Without a scout you see where they are, not where they are going. */
export function pieces(s: GameState, picked: string | null, pick: (id: string) => void): Piece[] {
  if (!active(s)) return []; const see = scouting(s);
  return [...foes(s).map((f): Piece => ({ id: f.id, at: f.at, to: see ? f.next : null, part: 0, mark: first(f.name), label: `${f.name}, rival, in ${areaName(s, f.at)}${see && f.next ? `, heading for ${areaName(s, f.next)}` : ''}`, foe: true })),
    ...s.field.units.filter((u) => u.order !== 'away').map((u): Piece => ({ id: u.id, at: u.at, to: u.to, part: along(s.day, u.left, u.arrives), mark: letter(u), label: `${u.name}, ${doing(s, u)}`, picked: picked === u.id, idle: !u.order && u.kind !== 'you', onClick: () => pick(u.id) }))];
}
export function doing(s: GameState, u: Unit): string {
  if (!u.order) return u.kind === 'you' ? (racing(s) ? 'Following your weekly plan' : 'Free') : 'Waiting for orders';
  if (u.order === 'away') { const t = tripOf(s, u.id), w = u.kind === 'you' ? s.pres?.world.trip : null; if (w) return `In ${NATION_US[w.to]!.the}, home in ${Math.max(1, w.back - s.day)}`; return t ? `In ${cityName(s, t.cityId)}, back in ${Math.max(1, t.until - s.day)}` : 'Out of town'; }
  const where = areaName(s, u.to ?? u.at); if (u.to) return `To ${where}, ${u.arrives! - s.day} day${u.arrives! - s.day === 1 ? '' : 's'}`; if (u.order === 'answer') return `In ${where}`;
  return u.order === 'hold' ? `Holding ${where}` : `${u.order === 'scout' ? 'Scouting' : u.order === 'rally' ? 'On stage' : 'Working'}, ${where}`;
}
export const SoundToggle = () => { const { prefs } = useApp(); return <Btn kind="link" aria-pressed={prefs.sound} onClick={() => setPrefs({ sound: !prefs.sound })} style={{ color: 'inherit' }}>{prefs.sound ? 'Sound on' : 'Sound off'}</Btn>; };
const likely = (p: number) => (p >= 0.999 ? 'Sure thing' : p >= 0.75 ? 'Good odds' : p >= 0.55 ? 'Better than even' : p >= 0.42 ? 'Even odds' : 'Long shot');

/** The moment that will not wait, with its choices. Both maps show it. */
export function MomentCard({ m, onHide }: { m: Moment; onHide: () => void }) {
  const s = useGame();
    const v = momentView(s, m), left = m.expires - s.day; return <section className="tray moment" aria-label="A moment that will not wait"><div style={{ display: 'flex', gap: '.7rem', alignItems: 'start' }}><h2 className="grow">{v.title}</h2><span className="clock-left num">{left <= 0 ? 'Last day' : `${left} day${left === 1 ? '' : 's'} left`}</span></div><p>{v.text}</p>
      <div className="orders">{v.options.map((o) => <button type="button" className="order" key={o.id} disabled={!!o.blocked} onClick={() => command({ type: 'moment.answer', id: m.id, choice: o.id })}>{o.label}<small>{o.blocked ?? [o.detail, o.go ? 'You go yourself.' : '', o.price ? `${money(o.price)}.` : '', `${likely(o.chance)}.`].filter(Boolean).join(' ')}</small></button>)}</div>
      <p className="soft" style={{ display: 'flex', alignItems: 'center' }}><span className="grow">The clock runs slowly while this is open.</span><Btn kind="link" style={{ color: 'inherit' }} onClick={onHide}>Hide</Btn></p></section>;
}
/** The strip under the map. It gives orders, or shows the moment that will not wait. */
export function Tray({ area, picked, setPicked }: { area: string; picked: string; setPicked: (id: string) => void }) {
  const s = useGame(), m = openMoment(s), [later, setLater] = useState<string | null>(null);
  if (!active(s)) return null;
  if (m && later !== m.id) return <MomentCard m={m} onHide={() => setLater(m.id)} />;
  const u = s.field.units.find((x) => x.id === picked) ?? s.field.units[0]; if (!u) return null;
  const d = travelDays(s, u.at, area), list = (Object.keys(ORDERS) as OrderType[]).filter((o) => o !== 'rally' || u.kind === 'you'), answering = u.order === 'answer', away = u.order === 'away';
  return <section className="tray" aria-label="Your teams"><div className="chips">{s.field.units.map((x) => <button type="button" key={x.id} className={`chip${!x.order && x.kind !== 'you' ? ' idle' : ''}`} aria-pressed={x.id === u.id} onClick={() => setPicked(x.id)}>{letter(x)} {x.name}<small>{doing(s, x)}</small></button>)}</div>
    <p style={{ marginTop: '.45rem', display: 'flex', alignItems: 'center', gap: '.5rem' }}><span className="grow">{answering ? 'You are on your way. People are expecting you.' : away ? `${u.kind === 'you' ? 'You are' : `${u.name} are`} out of town, so your home ground is open.` : <>{u.kind === 'you' ? 'Go to' : 'Send to'} <b>{areaName(s, area)}</b>{d ? `, ${d} day${d > 1 ? 's' : ''} away` : ', already there'}.{s.field.log.length ? '' : ' Tap the map to pick somewhere else.'}</>}</span>{m && <Btn kind="gold" onClick={() => setLater(null)}>Answer now</Btn>}</p>
    <div className="orders">{list.map((o) => { const c = orderCost(s, o), k = [c ? money(c) : '', u.kind === 'you' && ORDERS[o].energy ? `${ORDERS[o].energy} energy` : '', ORDERS[o].days ? `${ORDERS[o].days} day${ORDERS[o].days > 1 ? 's' : ''}` : 'Until moved'].filter(Boolean).join(', '); return <button type="button" className="order" key={o} disabled={answering || away} title={racing(s) ? ORDERS[o].about : ORDERS[o].aboutOffice} onClick={() => { if (command({ type: 'field.order', unitId: u.id, areaId: area, order: o })) { const next = s.field.units.find((x) => x.id !== u.id && !x.order && x.kind !== 'you'); if (next) setPicked(next.id); } }}>{label(s, o)}<small>{k}</small></button>; })}<button type="button" className="order plain" onClick={() => open(`powers:${area}`)}>Abilities<small>{s.powers.clout} clout</small></button>{u.order && !answering && !away && <button type="button" className="order plain" onClick={() => send({ type: 'field.recall', unitId: u.id })}>Stop<small>Wait for new orders</small></button>}</div>
    {(s.field.tired[area] ?? 0) > 0.45 && <p className="soft" style={{ marginTop: '.4rem' }}>People here have heard a lot from you lately. Work elsewhere for a while.</p>}</section>;
}
/** Who you are up against, what they are doing, and what just happened on the street. */
export function StreetPanel() {
  const s = useGame(); if (!active(s)) return null; const f = foes(s), see = scouting(s), r = s.field.rival, race = racing(s), truce = !race && r && s.day < r.truce, wait = r ? r.asked + DEAL.wait - s.day : 0, courted = !race && r?.courting ? s.council.find((c) => c.id === r.courting) : undefined;
  return <><Section title={f.length > 1 ? 'Your rivals' : 'Your rival'} aside={<SoundToggle />}><ul className="rows">{f.map((x) => <li key={x.id}><Portrait n={x.portrait} name={x.name} /><span className="grow"><span className="row-title">{x.name}</span><span className="row-sub">{x.note || 'Just getting started'}. {see && x.next ? <b>Next: {areaName(s, x.next)}.</b> : see ? '' : 'Scout to see where they go next.'}</span></span></li>)}</ul>
    {truce && <p className="note good">Truce until {fmtDate(r.truce)}.</p>}{courted && <p className="note bad">{r!.name} is courting {courted.name}. <Btn kind="link" onClick={() => open(`member:${courted.id}`)}>Meet with them</Btn></p>}
    {!race && ['mayor', 'governor', 'us-house', 'us-senate', 'president'].includes(s.office.id) && !truce && r && <><Btn disabled={(!!r.asked && wait > 0) || s.player.attention < DEAL.meetings} onClick={() => send({ type: 'field.deal' })}>Offer a truce</Btn><p className="soft small" style={{ marginTop: '.4rem' }}>{r.asked && wait > 0 ? `They will not talk again for ${wait} days.` : `Takes two meetings and shares some credit. About ${pct(Math.round(dealOdds(s) * 20) / 20)} likely. They stand down for two months.`}</p></>}</Section>
    <Section title={statewide(s) ? 'On the road' : 'On the street'}>{s.field.log.length ? <ul className="street" aria-live="polite">{s.field.log.slice(0, 6).map((p) => <li key={p.id}><b className={p.tone === 'good' ? 'good' : p.tone === 'bad' ? 'bad' : ''} aria-label={p.tone === 'good' ? 'Gain' : p.tone === 'bad' ? 'Loss' : 'Note'}>{p.tone === 'good' ? '▲' : p.tone === 'bad' ? '▼' : '•'}</b><span className="grow">{p.text}</span><span className="soft small num">{fmtDate(p.day).split(',')[0]}</span></li>)}</ul> : <p className="soft">Quiet so far. Give your teams an order and press play.</p>}</Section></>;
}
export const groundText = (n: number) => (n > 0.05 ? `Yours +${Math.round(n * 100)}` : n < -0.05 ? `Theirs +${Math.round(-n * 100)}` : 'Even');
