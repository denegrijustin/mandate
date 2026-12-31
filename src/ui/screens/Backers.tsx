import { useState } from 'react';
import { back, open, send, useGame } from '../../app/store.ts';
import { BITES, coldReason, companies, company, crossCost, dealOf, dealRequest, dealsThisRace, fill, liveDeals, MAX_DEALS, newsFor, openAmount, promiseText, tie, tiesHere, whyNow, wordOf } from '../../engine/backers.ts';
import { PLEDGE, WARNING } from '../../engine/content/backers.ts';
import { fmtDate } from '../../engine/calendar.ts';
import { money } from '../../engine/core.ts';
import { racing } from '../../engine/field.ts';
import { isOpen } from '../../engine/proposals.ts';
import type { Deal, DealStyle, GameState, LocalTie } from '../../engine/types.ts';
import { Portrait } from '../../assets/registry.tsx';
import { Btn, Choices, Facts, Go, Meter, Section, Sheet } from '../kit.tsx';

const mood = (n: number): [string, string] => (n <= -0.6 ? ['Enemy', 'bad'] : n < -0.1 ? ['Cool', 'bad'] : n > 0.3 ? ['Friend', 'good'] : n > 0.1 ? ['Warm', 'good'] : ['Neutral', '']);
const state = (s: GameState, d: Deal): [string, string] => (d.status === 'kept' ? ['Kept', 'good'] : d.status === 'broken' ? ['Broken', 'bad'] : d.status === 'void' ? ['Closed', ''] : d.status === 'called' ? ['Due now', 'warn'] : [s.office.id === 'resident' ? 'If you win' : 'Not due yet', '']);
const DealRow = ({ s, d }: { s: GameState; d: Deal }) => { const [t, c] = state(s, d); return <Go to={`deal:${d.id}`} title={company(s, d.backer).name} sub={`${money(d.amount)} to ${promiseText(s, d)}`} right={<span className={`tag ${c}`}>{t}</span>} />; };
const Invented = () => <p className="soft small">Every company and person here is made up. In real life, trading an official act for campaign money is a crime.</p>;
const day = (d: string) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const Story = ({ x }: { x: LocalTie }) => <li><a href={x.headline.url} target="_blank" rel="noopener noreferrer">{x.headline.title}</a><span className="soft small">{x.place}. {x.headline.site}, {day(x.headline.date)}</span></li>;
const Head = ({ s, id }: { s: GameState; id: string }) => { const c = company(s, id), [m, k] = mood(tie(s, id)); return <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}><Portrait n={c.portrait} name={c.rep} big /><div className="grow"><p className="row-title">{c.rep}</p><p className="soft">{c.name}. {c.trade}, {c.from}.</p><p style={{ marginTop: '.3rem' }}><span className={`tag ${k}`}>{m}</span></p></div></div>; };

/** On the Politics tab: offers to answer and promises still owed. */
export function BackersPanel() {
  const s = useGame(), b = s.backers, live = liveDeals(s); if (s.challenge || (s.retired && !b.deals.length)) return null;
  return <Section title="Company money" aside={<Btn kind="link" onClick={() => open('backers')}>See everyone</Btn>}>{b.offers.length || live.length ? <ul className="rows">{b.offers.map((o) => <Go key={o.id} to={`offer:${o.id}`} title={`${company(s, o.backer).name} offers ${money(o.amount)}`} sub={`They want you to ${promiseText(s, o)}`} right={<span className="tag warn">Answer by {fmtDate(o.expires)}</span>} />)}{live.map((d) => <DealRow key={d.id} s={s} d={d} />)}</ul> : <p className="soft">{racing(s) ? 'No offers yet. Local companies call when they think you might win.' : 'You owe no company a promise.'}</p>}</Section>;
}
export function BackersSheet() {
  const s = useGame(), b = s.backers, list = companies(s), past = b.deals.filter((d) => !liveDeals(s).includes(d)).reverse(), here = racing(s);
  return <Sheet title="Company money"><p>Local companies will pay for your campaign if you promise them something. If you win, they come to collect. You can keep your word or turn on them, and either way it costs you.</p>
    <Section title={`Your word: ${wordOf(b.word).toLowerCase()}`}><Meter value={b.word / 100} label="How far companies trust you" /><p className="soft small" style={{ marginTop: '.4rem' }}>Keep promises and offers grow. Break them and offers shrink.{here ? ` You have made ${dealsThisRace(s)} of ${MAX_DEALS} promises you can make in this race.` : ''}</p></Section>
    {!!b.offers.length && <Section title="Offers"><ul className="rows">{b.offers.map((o) => <Go key={o.id} to={`offer:${o.id}`} title={`${company(s, o.backer).name}: ${money(o.amount)}`} sub={`They want you to ${promiseText(s, o)}`} right={<span className="tag warn">{Math.max(0, o.expires - s.day)} days</span>} />)}</ul></Section>}
    {!!liveDeals(s).length && <Section title="Promises you owe"><ul className="rows">{liveDeals(s).map((d) => <DealRow key={d.id} s={s} d={d} />)}</ul></Section>}
    {!!tiesHere(s).length && <Section title="Real news behind the offers"><ul className="sources">{tiesHere(s).map((x) => <Story key={x.headline.url} x={x} />)}</ul><p className="soft small">These stories are real. The companies below are not, and have no part in them.</p></Section>}
    <Section title="Who is who"><ul className="rows">{list.map((c) => { const [m, k] = mood(tie(s, c.id)); return <Go key={c.id} to={`company:${c.id}`} left={<Portrait n={c.portrait} name={c.rep} />} title={c.name} sub={`${c.trade}, ${c.from}`} right={<span className={`tag ${k}`}>{m}</span>} />; })}</ul></Section>
    {!!past.length && <Section title="Settled"><ul className="rows">{past.map((d) => <DealRow key={d.id} s={s} d={d} />)}</ul></Section>}<Invented /></Sheet>;
}
export function CompanySheet({ id }: { id: string }) {
  const s = useGame(), known = companies(s).some((c) => c.id === id) || s.backers.deals.some((d) => d.backer === id); if (!known) return <Sheet title="Company"><p>This company does not work here.</p></Sheet>; const c = company(s, id), cold = coldReason(s, c), deals = s.backers.deals.filter((d) => d.backer === id), here = companies(s).some((x) => x.id === id);
  return <Sheet title={c.name}><Head s={s} id={id} /><p>{c.about} {c.history}</p><p className="note"><b>If you cross them:</b> {WARNING[c.bite]}</p>
    <Section title="What they usually want"><ul className="stack">{c.pledges.map((p) => <li key={p}>{PLEDGE[p]!.name}</li>)}</ul></Section>
    {cold && <p className="soft">{cold}</p>}{here && !s.challenge && !s.retired && <Btn block kind="primary" disabled={s.player.attention < 1 || tie(s, id) <= -0.6} onClick={() => send({ type: 'backer.meet', id })}>Meet {c.rep} (1 meeting)</Btn>}
    {!!deals.length && <Section title="Your history"><ul className="rows">{deals.map((d) => <DealRow key={d.id} s={s} d={d} />)}</ul></Section>}<Invented /></Sheet>;
}
export function OfferSheet({ id }: { id: string }) {
  const s = useGame(), o = s.backers.offers.find((x) => x.id === id), [style, setStyle] = useState<DealStyle>('quiet'); if (!o) return <Sheet title="Offer"><p>This offer is no longer on the table.</p></Sheet>;
  const c = company(s, o.backer), p = PLEDGE[o.pledge]!, now = whyNow(s, o.pledge), real = newsFor(s, o.pledge), full = dealsThisRace(s) >= MAX_DEALS, take = () => { if (send({ type: 'backer.accept', id, style })) back(); };
  return <Sheet title={`${c.name} has an offer`} foot={<Btn kind="primary" block disabled={full} onClick={take}>Promise it and take {money(style === 'open' ? openAmount(o.amount) : o.amount)}</Btn>}><Head s={s} id={o.backer} />
    <p style={{ fontSize: '1.08rem' }}>“{fill(s, p.ask, o.areaId)}”</p><p>{c.history}{now ? ` ${now}` : ''}</p>{real && <Section title="In the real news"><ul className="sources"><Story x={real} /></ul><p className="soft small">{c.name} is made up and has no part in this story.</p></Section>}
    <Facts items={[['They would give', money(o.amount)], ['You would promise to', promiseText(s, o)], ['They collect', 'Some months after you take office'], ['Answer by', fmtDate(o.expires)]]} />
    <Choices legend="Who will know?" name="style" value={style} onChange={setStyle} options={[{ id: 'quiet', label: `Nobody. Take ${money(o.amount)}`, about: 'It can come out later, and then it hurts.' }, { id: 'open', label: `Everybody. Take ${money(openAmount(o.amount))}`, about: 'Some voters dislike it today. There is no secret to find, but turning on them later wins less applause.' }]} />
    <p className="note bad"><b>If you turn on them later:</b> {crossCost(s, { ...o, style } as unknown as Deal)}</p>{full && <p className="bad">You have made {MAX_DEALS} promises in this race. Nobody would believe another.</p>}
    <div className="actions"><Btn disabled={o.pushed} onClick={() => send({ type: 'backer.push', id })}>{o.pushed ? 'You asked for more' : 'Ask for more'}</Btn><Btn onClick={() => { if (send({ type: 'backer.decline', id, loud: false })) back(); }}>Say no</Btn><Btn onClick={() => { if (send({ type: 'backer.decline', id, loud: true })) back(); }}>Say no in public</Btn></div>
    <p className="soft small">Asking for more can end the talk. A public no wins you some respect, and they will probably fund a rival.</p><Invented /></Sheet>;
}
export function DealSheet({ id }: { id: string }) {
  const s = useGame(), d = dealOf(s, id), [sure, setSure] = useState(false); if (!d) return <Sheet title="Promise"><p>This promise is long forgotten.</p></Sheet>;
  const c = company(s, d.backer), p = PLEDGE[d.pledge]!, live = d.status === 'open' || d.status === 'called', q = dealRequest(s, d), wait = q && isOpen(q), signed = q && ['approved', 'scheduled', 'external'].includes(q.status), [t, k] = state(s, d);
  return <Sheet title={`Your promise to ${c.name}`}><Head s={s} id={d.backer} /><p style={{ fontSize: '1.08rem' }}>You promised to {promiseText(s, d)}.</p>
    <Facts items={[['They gave', money(d.amount)], ['Shook hands', fmtDate(d.made)], ['Status', <span className={`tag ${k}`} key="t">{t}</span>], ['Who knows', d.exposed ? 'Everybody' : 'Only the two of you']]} />
    {d.how && <p>{d.how}</p>}{d.status === 'open' && <p>{s.office.id === 'resident' ? 'If you win, they come to collect some months after you take office.' : 'They have not called yet. They will.'}</p>}
    {wait && <Btn kind="primary" block onClick={() => open(`proposal:${q.id}`)}>Answer them</Btn>}{signed && <p className="note">You have signed your answer. It takes effect soon.</p>}{d.status === 'called' && !q && <Btn kind="primary" block onClick={() => open('stadium')}>Go to the stadium talks</Btn>}
    {live && !signed && <Section title="Turn on them"><p>{fill(s, p.cross.detail, d.areaId)} You keep the money.</p><p className="note bad" style={{ margin: '.6rem 0' }}><b>What it costs:</b> {crossCost(s, d)}</p>{sure ? <div className="actions"><Btn onClick={() => setSure(false)}>Not yet</Btn><Btn kind="danger" onClick={() => { send({ type: 'deal.cross', id }); setSure(false); }}>Double-cross them</Btn></div> : <Btn kind="danger" onClick={() => setSure(true)}>Double-cross {c.name}</Btn>}</Section>}
    {d.status === 'broken' && <p className="note bad">{BITES[c.bite]} They also pay for whoever runs against you next.</p>}<Invented /></Sheet>;
}
