import { isHigh } from '../../engine/calendar.ts';
import type { ReactNode } from 'react';
import { open, send, useGame } from '../../app/store.ts';
import { approachOf, believed, inPlay, MAX_STANCES, partyPull } from '../../engine/agenda.ts';
import { THEME, type Approach } from '../../engine/content/themes.ts';
import { COHORTS } from '../../engine/content/scenario.ts';
import { money, regionsNow } from '../../engine/core.ts';
import { cash, placeOf } from '../../engine/place.ts';
import type { AgendaItem, CohortId, GameState, Party, Position } from '../../engine/types.ts';
import { Choices, Section, Sheet } from '../kit.tsx';
import { Scene, Thumb, type Setting } from '../../assets/registry.tsx';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = (d: string) => (/^\d{8}$/.test(d) ? `${MONTHS[Number(d.slice(4, 6)) - 1] ?? ''} ${Number(d.slice(6))}, ${d.slice(0, 4)}` : '');
const groups = (a: Approach, up: boolean) => (Object.entries(a.likes) as [CohortId, number][]).filter(([, v]) => (up ? v >= 0.3 : v <= -0.3)).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 3).map(([k]) => COHORTS[k].name.toLowerCase().replace(' and ', ' or '));
const and = (l: string[]) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** What an answer would do, who tends to like it, and what it costs. */
export const Impact = ({ a, price, me }: { a: Approach; price: (n: number) => number; me: Position }) => <>{a.detail}<br /><span className="good">{a.upside}{groups(a, true).length ? ` Popular with ${and(groups(a, true))}.` : ''}</span><br /><span className="bad">{a.downside}{groups(a, false).length ? ` Unpopular with ${and(groups(a, false))}.` : ''}</span><br />{a.cost ? `About ${money(price(a.cost))} if you win. ` : ''}{believed(me, a) < 1 ? 'Clashes with your views on taxes and growth, so voters only half believe it.' : ''}</>;
/** One subject people are raising, with its headlines and the answers you could give. */
export function IssueCard({ item, value, onChange, price, me, extra, start, at }: { at: Setting; item: AgendaItem; value: string | null; onChange?: ((id: string | null) => void) | undefined; price: (n: number) => number; me: Position; extra?: ReactNode; start?: boolean }) {
  const t = THEME[item.theme]!, mine = approachOf(item.theme, value);
  return <details className="issue" open={start}><summary><Thumb id={item.theme} at={at} /><span className="grow"><span className="row-title">{t.name}</span><span className="row-sub">{mine ? `You say: ${mine.label.toLowerCase()}` : t.ask}</span></span><span className={`tag${mine ? ' good' : ''}`}>{mine ? 'Your position' : item.live ? `${item.count} ${item.count === 1 ? 'story' : 'stories'}` : 'General'}</span></summary>
    <div className="stack"><Scene id={item.theme} at={at} />{mine && <p>{t.ask}</p>}{item.live ? <ul className="sources" aria-label="Headlines from the search">{item.sources.map((h) => <li key={h.url}><a href={h.url} target="_blank" rel="noopener noreferrer">{h.title}</a><span className="soft small">{[h.site, when(h.date)].filter(Boolean).join(', ')}</span></li>)}</ul> : <p className="soft small">A common concern in places like this. It did not come from the news.</p>}
      <p><b>What you can do:</b> {t.can}</p><p><b>What you can’t:</b> {t.limit}</p>{extra}
      {onChange ? <Choices legend="Your answer" name={`stance-${item.theme}`} value={value ?? 'none'} onChange={(x) => onChange(x === 'none' ? null : x)} options={[...t.approaches.map((a) => ({ id: a.id, label: a.label, about: <Impact a={a} price={price} me={me} /> })), { id: 'none', label: 'No position yet' }]} /> : mine ? null : <p className="soft">You have not taken a position. Expect to be asked about it.</p>}</div></details>;
}
export const PARTY_NAME: Record<Party, string> = { Democratic: 'a Democrat', Republican: 'a Republican', Libertarian: 'a Libertarian', Independent: 'an independent' };
/** How a party label plays with voters across a place, by the game's own estimate. */
export function partyLine(s: GameState, party: Party): string {
  const office = s.race?.office ?? 'mayor', list = isHigh(office) ? regionsNow(s).filter((r) => s.race!.areaIds.includes(r.id)) : s.areas, n = list.reduce((t, a) => t + partyPull(s, office, party, a.id, s.player.position.tax) * a.pop, 0) / list.reduce((t, a) => t + a.pop, 0);
  return n > 0.06 ? 'Your party label helps you here.' : n < -0.06 ? 'Your party label costs you some votes here.' : 'Your party label makes little difference here.';
}
export function IssuesSheet() {
  const s = useGame(), g = s.agenda, r = s.race && !s.race.candidates[0]!.eliminated ? s.race : null, at = placeOf(s);
  if (!g) return <Sheet title="What people are asking for"><p>This career began before issue searches were added. Start a new career to campaign on the issues in a town you choose.</p></Sheet>;
  const hot = r ? inPlay(s, r.office) : [], shown = g.items.filter((x) => g.surfaced.includes(x.theme) || hot.includes(x)), rivals = (theme: string) => { const l = (r?.candidates ?? []).filter((c) => !c.isPlayer && !c.eliminated && c.stances?.[theme]); return l.length ? <p><b>Rivals:</b> {l.map((c) => `${c.name}: ${approachOf(theme, c.stances![theme])?.label.toLowerCase()}`).join('. ')}.</p> : null; };
  const HEAD = { local: `In ${at.name}`, state: `Across ${at.stateName}`, federal: 'Across the country' } as const, WAIT = { local: '', state: 'State subjects reach you after a few months in office, or when you run for the statehouse.', federal: 'National subjects reach you later in your career.' } as const;
  return <Sheet title="What people are asking for"><p>{g.searched ? `From news gathered through ${g.searched}, read once when this career began.` : 'This career uses general concerns, because no news was read.'} Headlines are real. What happens next in the game is fiction.</p>{r && <p className="note">You are running as {PARTY_NAME[s.player.party]}. {partyLine(s, s.player.party)} Voters remember up to {MAX_STANCES} positions. After the first week, changing one costs you.</p>}
    {(['local', 'state', 'federal'] as const).map((l) => { const list = shown.filter((x) => x.level === l); return <Section key={l} title={HEAD[l]}>{list.length ? list.map((x) => <IssueCard key={x.theme} at={{ state: at.state, town: at.name }} item={x} value={s.stances[x.theme] ?? null} price={(n) => cash(s, n)} me={s.player.position} extra={rivals(x.theme)} onChange={hot.includes(x) ? (a) => send({ type: 'race.stance', theme: x.theme, approach: a }) : undefined} />) : <p className="soft">{WAIT[l]}</p>}</Section>; })}</Sheet>;
}
/** A short version for the race page. */
export function IssuesPanel() {
  const s = useGame(), r = s.race; if (!s.agenda || !r) return null; const list = [...inPlay(s, r.office)].sort((a, b) => b.weight - a.weight), n = list.filter((x) => s.stances[x.theme]).length;
  return <Section title="What people are asking for" aside={<span className="soft">{n} of {MAX_STANCES} positions</span>}><ul className="rows">{list.map((x) => { const a = approachOf(x.theme, s.stances[x.theme]); return <li key={x.theme}><Thumb id={x.theme} at={{ state: placeOf(s).state, town: placeOf(s).name }} /><span className="grow"><span className="row-title">{THEME[x.theme]!.name}</span><span className="row-sub">{a ? `You say: ${a.label.toLowerCase()}` : THEME[x.theme]!.ask}</span></span><span className={`tag${a ? ' good' : ''}`}>{a ? 'Position taken' : x.live ? `${x.count} ${x.count === 1 ? 'story' : 'stories'}` : 'General'}</span></li>; })}</ul><button type="button" className="btn primary block" onClick={() => open('issues')}>See the issues and take positions</button></Section>;
}
export const topics = (s: GameState) => { const l = s.agenda && s.race ? [...inPlay(s, s.race.office)].sort((a, b) => b.weight - a.weight).slice(0, 3).map((x) => THEME[x.theme]!.name.toLowerCase()) : []; return l.length === 3 ? `${l[0]}, ${l[1]} and ${l[2]}` : 'roads, taxes and growth'; };
