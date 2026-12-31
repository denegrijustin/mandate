import type { Backers, BackerOffer, Deal, DealStyle, Fallout, GameState, HistoryEvent, LocalTie, Money, Proposal } from './types.ts';
import { EngineError } from './types.ts';
import { COMMON, industriesFor, KIND, MOVED, PLEDGE, SAID, SERVICES, TIES, type Bite, type Pledge } from './content/backers.ts';
import type { EventTemplate, Effect } from './content/events.ts';
import { STORY } from './content/stories.ts';
import { findTies } from './agenda.ts';
import { THEME } from './content/themes.ts';
import { FIRST, LAST } from './content/names.ts';
import { clamp, hash32, int, pick, roll } from './rng.ts';
import { area, turf, interrupt, learn, money, newId, news, post, record, shiftOpinion, skill } from './core.ts';
import { areaName, campCash, heads, payCash, placeOf } from './place.ts';
import { localize, raise } from './events.ts';
import { close, isOpen } from './proposals.ts';
import { racing } from './field.ts';
import { cityName } from './metro.ts';
import { fmtDate } from './calendar.ts';

/** Companies offer campaign money for a promise. Once you hold office they come to collect. You can keep your word,
 *  ask for time or turn on them, and each choice costs something. The same few local companies follow a whole career,
 *  so a broken promise in one race can pay for your opponent in the next one, at any level of office. */
export const MAX_DEALS = 3, BURNED = -0.6;
export const emptyBackers = (): Backers => ({ word: 50, ties: {}, offers: [], deals: [], fallout: [], nextOffer: 0 });
const LOCAL = ['resident', 'mayor', 'council'], ST = 'backers';

// ---- Who they are
export interface Company { id: string; name: string; trade: string; rep: string; portrait: number; from: string; history: string; about: string; bite: Bite; heat: number; gives: Money; pledges: string[]; position: { tax: number; growth: number } }
const OLATHE_AT = [-94.82, 38.88] as const;
const team = (s: GameState) => s.metro.stadium?.team ?? null;
/** Real local stories behind the offers. A career begun before 0.6.1 uses the headlines it already saved. */
const found = new WeakMap<object, LocalTie[]>();
export function tiesHere(s: GameState): LocalTie[] {
  const g = s.agenda; if (!g || s.challenge) return []; if (g.ties) return g.ties; let l = found.get(g); if (!l) found.set(g, l = findTies([{ place: placeOf(s).name, headlines: g.items.filter((x) => x.level === 'local').flatMap((x) => x.sources) }])); return l;
}
/** The real story a promise is about, while it is still news. */
export const newsFor = (s: GameState, pledge: string): LocalTie | null => (s.day - s.startDay > 730 ? null : tiesHere(s).find((x) => STORY[x.story]!.pledges.includes(pledge)) ?? null);
/** The kinds of company that matter in this town, from what the area really lives on. The state's own industries join in for higher office. */
export function kindsHere(s: GameState): string[] {
  const p = placeOf(s), [lon, lat] = s.place ? [s.place.lon, s.place.lat] : OLATHE_AT, own = industriesFor(p.state, lon, lat), high = [s.office.id, s.race?.office ?? 'resident'].some((o) => !LOCAL.includes(o));
  const base = [...new Set([...COMMON.map((k) => k.id), ...own, SERVICES[hash32(`${p.id}/service`) % SERVICES.length]!.id])], drawn = tiesHere(s).map((x) => STORY[x.story]!).filter((x) => !base.some((k) => KIND[k]!.pledges.some((q) => x.pledges.includes(q)))).map((x) => x.kind);
  return [...new Set([...base, ...[...new Set(drawn)].slice(0, 2), ...(high ? industriesFor(p.state, 0, 0) : [])])];
}
/** The local version of a company. A town always gets the same names. */
export function company(s: GameState, id: string): Company {
  const k = KIND[id]!, p = placeOf(s), h = (tag: string, n: number) => hash32(`${p.id}/${id}/${tag}`) % n, a = h('a', LAST.length), b = (a + 1 + h('b', LAST.length - 1)) % LAST.length, towns = [p.name, ...p.near], t = id === 'club' ? team(s) : null, at = kindsHere(s).indexOf(id), story = (hash32(`${p.id}/ties`) + (at < 0 ? h('tie', TIES.length) : at)) % TIES.length,
    from = t ? cityName(s, s.metro.stadium!.home) : story === MOVED ? p.name : towns[h('from', towns.length)]!, rep = `${FIRST[h('first', FIRST.length)]} ${LAST[a]}`;
  return { id, name: t ? `The ${t}` : `${LAST[a]} & ${LAST[b]} ${k.suffix}`, trade: t ? 'Football team owners' : k.trade, rep, portrait: h('face', 12), from, history: fill(s, TIES[story]!, null), about: fill(s, t ? 'Owns the football team, and wants somebody else to buy the stadium.' : k.about, null), bite: k.bite, heat: k.heat, gives: k.gives * (t ? 1.4 : 1), pledges: t ? ['stadium'] : k.pledges, position: k.position };
}
export const companies = (s: GameState): Company[] => kindsHere(s).map((id) => company(s, id));
const countyName = (c: string, st: string) => (['AK', 'DC'].includes(st) || /region|city$/i.test(c) ? c : `${c} ${st === 'LA' ? 'Parish' : 'County'}`);
export function fill(s: GameState, text: string, areaId: string | null): string {
  const p = placeOf(s); return text.replace(/\{n:(\d+)\}/g, (_, n: string) => heads(s, Number(n)).toLocaleString('en-US')).replaceAll('{area}', areaId ? areaName(s, areaId) : p.name).replaceAll('{team}', team(s) ?? 'ballclub').replaceAll('{county}', countyName(p.county, p.state)).replaceAll('{town}', p.name).replaceAll('{near}', p.near.at(-1) ?? 'the next town').replaceAll('{state}', p.stateName);
}
export const promiseText = (s: GameState, d: Pick<Deal, 'pledge' | 'areaId'>) => fill(s, PLEDGE[d.pledge]!.promise, d.areaId);
export const tie = (s: GameState, id: string) => s.backers.ties[id] ?? 0;
const bond = (s: GameState, id: string, by: number) => { s.backers.ties[id] = clamp(tie(s, id) + by, -1, 1); };
const trust = (s: GameState, by: number) => { s.backers.word = clamp(Math.round(s.backers.word + by), 0, 100); };
export const wordOf = (n: number) => (n >= 75 ? 'Solid' : n >= 45 ? 'Untested' : n >= 20 ? 'Shaky' : 'Worthless');
export const liveDeals = (s: GameState) => s.backers.deals.filter((d) => d.status === 'open' || d.status === 'called');
export const dealsThisRace = (s: GameState) => (s.race ? s.backers.deals.filter((d) => d.raceId === s.race!.id).length : 0);
const me = (s: GameState) => (racing(s) ? s.race!.candidates[0]! : null);
const fame = (s: GameState) => { const r = s.race!, c = r.candidates[0]!; return r.areaIds.reduce((n, a) => n + c.known[a]!, 0) / r.areaIds.length; };
const nextVote = (s: GameState) => { const r = s.race!; return r.phase === 'primary' ? r.primary! : r.general; };

// ---- What they offer
/** Why a company is asking now, when the town is already talking about it. */
export function whyNow(s: GameState, pledge: string): string | null {
  const p = PLEDGE[pledge]!, st = s.metro.stadium, real = newsFor(s, pledge); if (real) return `People in ${real.place} are already arguing about ${STORY[real.story]!.name}.`;
  if (pledge === 'stadium' && st) return st.stage === 'talks' ? `The talks are on. The ${st.team} choose a home by ${fmtDate(st.decides)}.` : st.stage === 'quiet' ? `Their lease ends ${fmtDate(st.leaseEnds)}, and they are looking around.` : null;
  if (['district', 'subdivision'].includes(pledge)) { const x = Object.values(s.projects).find((q) => q.terms.template === 'mixed-use' && ['negotiation', 'council', 'design', 'construction'].includes(q.stage)); if (x) return `${x.name} is already on the table, and they want in.`; }
  const top = s.agenda?.items.filter((x) => x.level === 'local' && x.live).sort((a, b) => b.weight - a.weight).slice(0, 5) ?? []; const hit = top.find((x) => THEME[x.theme]?.issue === p.issue); return hit ? `${THEME[hit.theme]!.name} is one of the top issues people here are raising.` : null;
}
const stadiumLive = (s: GameState) => ['quiet', 'talks'].includes(s.metro.stadium?.stage ?? '');
function asks(s: GameState, c: Company): string[] { const used = new Set(liveDeals(s).map((d) => d.pledge)); return c.pledges.filter((x) => !used.has(x) && (x !== 'stadium' || stadiumLive(s))); }
/** Why this company will not deal with you now, or null when it would. */
export function coldReason(s: GameState, c: Company): string | null {
  if (tie(s, c.id) <= BURNED) return `${c.rep} does not take your calls.`; if (liveDeals(s).some((d) => d.backer === c.id)) return 'You already owe them a promise.'; if (s.backers.offers.some((o) => o.backer === c.id)) return 'Their offer is waiting for your answer.'; return asks(s, c).length ? null : 'They want nothing from you right now.';
}
function price(s: GameState, c: Company): Money {
  const big = LOCAL.includes(s.race!.office) ? 1 : 1.4, n = campCash(s, c.gives * (0.6 + 0.7 * fame(s)) * (0.5 + s.backers.word / 100) * (0.9 + 0.25 * tie(s, c.id)) * (s.office.id === 'resident' ? 1 : 1.35) * big), step = 10 ** Math.max(1, Math.floor(Math.log10(Math.max(10, n))) - 1); return Math.max(10, Math.round(n / step) * step);
}
function bring(s: GameState, c: Company): BackerOffer {
  const list = asks(s, c), real = list.filter((x) => newsFor(s, x)), hot = real.length ? real : list.filter((x) => whyNow(s, x)), id = pick(s.rng, ST, hot.length ? hot : list), p = PLEDGE[id]!, o: BackerOffer = { id: newId(s, 'offer'), backer: c.id, pledge: id, areaId: p.area ? pick(s.rng, ST, s.race!.areaIds) : null, amount: price(s, c), opened: s.day, expires: Math.min(s.day + 14, nextVote(s) - 1), pushed: false };
  s.backers.offers.push(o); return o;
}
/** Companies whose views fit yours, or with something at stake now, call first. */
function visitor(s: GameState): Company | null {
  const at = s.player.position, list = companies(s).filter((c) => !coldReason(s, c)).map((c) => ({ c, w: Math.max(0.1, 1.3 - Math.hypot(c.position.tax - at.tax, c.position.growth - at.growth) / 1.6 + tie(s, c.id)) * (asks(s, c).some((x) => newsFor(s, x)) ? 4 : asks(s, c).some((x) => whyNow(s, x)) ? 2.5 : 1) })); let r = roll(s.rng, ST) * list.reduce((n, x) => n + x.w, 0);
  for (const x of list) { r -= x.w; if (r <= 0) return x.c; } return list.at(-1)?.c ?? null;
}
function dailyOffers(s: GameState) {
  const b = s.backers; if (!racing(s)) { b.offers = []; b.nextOffer = 0; return; }
  b.offers = b.offers.filter((o) => s.day <= o.expires); if (!b.nextOffer) { b.nextOffer = s.day + int(s.rng, ST, 5, 9); return; } if (s.day < b.nextOffer) return;
  b.nextOffer = s.day + int(s.rng, ST, 13, 21) * (b.word < 20 ? 2 : 1); if (b.offers.length >= 2 || dealsThisRace(s) >= MAX_DEALS || nextVote(s) - s.day < 10) return;
  const c = visitor(s); if (!c) return; const o = bring(s, c); interrupt(s, 'notice', `${c.name} would like a word`, `${c.rep} has ${money(o.amount)} for your campaign, and one thing to ask for.${whyNow(s, o.pledge) ? ` ${whyNow(s, o.pledge)}` : ''}`, `offer:${o.id}`);
}

// ---- Your answers
const offerOf = (s: GameState, id: string) => { const o = s.backers.offers.find((x) => x.id === id); if (!o || !racing(s)) throw new EngineError('not-found', 'That offer is gone.'); return o; };
export const openAmount = (n: Money) => Math.round((n * 0.7) / 10) * 10;
export function acceptOffer(s: GameState, id: string, style: DealStyle): string {
  const o = offerOf(s, id); if (style !== 'quiet' && style !== 'open') throw new EngineError('invalid', 'Decide whether people will know.'); if (dealsThisRace(s) >= MAX_DEALS) throw new EngineError('limit', `You have made ${MAX_DEALS} promises in this race. Nobody would believe another.`);
  const c = company(s, o.backer), r = s.race!, amount = style === 'open' ? openAmount(o.amount) : o.amount, d: Deal = { id: newId(s, 'deal'), backer: o.backer, pledge: o.pledge, areaId: o.areaId, amount, style, made: s.day, raceId: r.id, call: null, stalled: false, status: 'open', ended: null, exposed: style === 'open', how: '' };
  s.backers.offers = s.backers.offers.filter((x) => x !== o); s.backers.deals.push(d); bond(s, c.id, 0.12); learn(s, 'negotiation', 0.6);
  const ev = record(s, { kind: 'deal', title: `${c.name} backs you`, detail: `${money(amount)} for your campaign. You promised to ${promiseText(s, d)}.${style === 'quiet' ? ' Nobody else was in the room.' : ''}`, money: amount, importance: 2 }); post(s, 'campaign', amount, `Backing from ${c.name}`, ev.id); r.log.push({ day: s.day, text: `${c.name} gave ${money(amount)}.` });
  if (style === 'open') { r.candidates[0]!.valence -= 0.04; news(s, 'ledger', `${s.player.name} takes ${money(amount)} from ${c.name}`, `The candidate named the backer and the promise: to ${promiseText(s, d)}. Critics called it a price list.`, ev.id); }
  else if (roll(s.rng, ST) < c.heat * 0.4) s.backers.fallout.push({ id: newId(s, 'fall'), deal: d.id, kind: 'found', day: int(s.rng, ST, s.day + 10, Math.max(s.day + 11, r.general - 4)) });
  return `${money(amount)} is in the bank. ${c.rep} will remember what you said.`;
}
/** Asks for more, once. They may pay it, hold firm or walk out. */
export function pushOffer(s: GameState, id: string): string {
  const o = offerOf(s, id), c = company(s, o.backer); if (o.pushed) throw new EngineError('limit', 'You already asked for more.'); o.pushed = true; learn(s, 'negotiation', 0.8);
  if (roll(s.rng, ST) < 0.3 + skill(s, 'negotiation') * 0.5) { o.amount = Math.round((o.amount * 1.25) / 10) * 10; return `${c.rep} laughs, then agrees to ${money(o.amount)}.`; }
  if (roll(s.rng, ST) < 0.3) { s.backers.offers = s.backers.offers.filter((x) => x !== o); bond(s, c.id, -0.1); const who = fund(s, c, o.amount * 0.6); return `${c.rep} puts the check away.${who ? ` ${who} has it by evening.` : ''}`; }
  return `“That is the number,” says ${c.rep}.`;
}
export function declineOffer(s: GameState, id: string, loud: boolean): string {
  const o = offerOf(s, id), c = company(s, o.backer), p = me(s)!; s.backers.offers = s.backers.offers.filter((x) => x !== o); bond(s, c.id, loud ? -0.3 : -0.04);
  if (!loud) return `${c.rep} shrugs. “You know where to find us.”`; p.valence += 0.03 * clamp(1 - p.valence / 0.4); const who = fund(s, c, o.amount * 0.7);
  const ev = record(s, { kind: 'deal', title: `You turn down ${c.name} in public`, detail: `You read the offer out loud: ${money(o.amount)} to ${promiseText(s, o)}.`, importance: 2 }); news(s, 'ledger', `${s.player.name} says no to ${c.name}`, `${ev.detail}${who ? ` The company is now backing ${who}.` : ''}`, ev.id); return `Voters like it.${who ? ` ${c.name} now backs ${who}.` : ''}`;
}
/** A coffee with someone who has money. Warms them up, and may bring an offer. */
export function courtBacker(s: GameState, id: string): string {
  if (s.challenge) throw new EngineError('unavailable', 'Companies stay out of daily challenges.'); if (s.race?.office === 'president') throw new EngineError('unavailable', 'A local company is no help in a race for president. Try a donor dinner.'); if (!kindsHere(s).includes(id)) throw new EngineError('not-found', 'That company does not work here.'); const c = company(s, id); if (tie(s, id) <= BURNED) throw new EngineError('unavailable', `${c.rep} does not take your calls.`); if (s.player.attention < 1) throw new EngineError('limit', 'You have no meetings left this week. They reset on Monday.');
  s.player.attention--; bond(s, id, 0.05 + skill(s, 'negotiation') * 0.08); learn(s, 'negotiation', 0.4);
  if (racing(s) && !coldReason(s, c) && s.backers.offers.length < 2 && dealsThisRace(s) < MAX_DEALS && nextVote(s) - s.day >= 5 && roll(s.rng, ST) < 0.3 + fame(s) * 0.4 + tie(s, id) * 0.4) { const o = bring(s, c); return `${c.rep} names a number: ${money(o.amount)}. Read the offer before you answer.`; }
  return racing(s) ? `A pleasant hour with ${c.rep}. No offer yet, but they are warmer to you.` : `A pleasant hour with ${c.rep}. They are warmer to you.`;
}
/** Money for the strongest opponent. Returns their name. */
function fund(s: GameState, c: Company, amount: Money): string | null {
  if (!racing(s)) return null; const r = s.race!, foe = r.candidates.filter((x) => !x.isPlayer && !x.eliminated).sort((a, b) => strength(b, r.areaIds) - strength(a, r.areaIds))[0]; if (!foe) return null; foe.funds += Math.round(amount); for (const a of r.areaIds) foe.known[a] = clamp(foe.known[a]! + 0.03, 0, 0.97); foe.lastMove = `Took money from ${c.name}`; return foe.name;
}
const strength = (c: { known: Record<string, number>; persuasion: Record<string, number> }, ids: string[]) => ids.reduce((n, a) => n + c.known[a]! * (1 + c.persuasion[a]!), 0);

// ---- Coming to collect
export const dealOf = (s: GameState, id: string) => s.backers.deals.find((d) => d.id === id);
export const dealRequest = (s: GameState, d: Deal): Proposal | undefined => Object.values(s.proposals).filter((p) => p.payload.kind === 'decision' && p.payload.templateId === `deal:${d.id}`).at(-1);
/** A stadium promise is settled in the real talks while you are mayor. */
const atTable = (s: GameState, d: Deal) => d.pledge === 'stadium' && s.office.id === 'mayor' && stadiumLive(s);
export function dealTemplate(s: GameState, id: string): EventTemplate | undefined {
  const story = id.startsWith('story:'), d = dealOf(s, id.slice(id.indexOf(':') + 1)); if (!d) return undefined; const p: Pledge = PLEDGE[d.pledge]!, c = company(s, d.backer), x = (t: string) => fill(s, t, d.areaId), mayor = s.office.id === 'mayor', offices = [s.office.id];
  const base = { version: 1 as const, offices, issue: p.issue, when: [], weight: 0, cooldown: 0, urgent: false, testSeed: id };
  if (story) return localize(s, { ...base, id, title: `A reporter asks about ${c.name}`, text: `They have heard about ${money(d.amount)}, a closed door and a promise to ${promiseText(s, d)}. The story runs with or without your answer.`, days: 7, urgent: true, options: [
    { id: 'own', label: 'Tell the whole story yourself', detail: 'Names, dates and amounts, from you first.', effects: [], upside: 'It is over in a week.', downside: 'People now know for certain.' }, { id: 'deny', label: 'Deny everything', detail: 'There was no promise, you say. Half the time, that is the end of it.', effects: [], upside: 'The story dies for lack of proof.', downside: 'Proof turns up, and now you are a liar too.' }, { id: 'rule', label: 'Announce a rule against it', detail: 'You admit nothing and propose that every such deal be made public.', effects: [], upside: 'You look like part of the cure.', downside: 'Every company in town feels betrayed.' }],
    ifNothing: 'The story runs without your side of it.', lapse: [], evidence: 'The reporter has a date and a dollar figure.', dissent: 'Your lawyer would like you to say nothing at all.' }, id + s.day);
  const cross: Effect = { type: 'opinion', delta: p.cross.delta * (d.style === 'open' ? 0.5 : 1), on: p.cross.on, cohorts: p.cross.cohorts };
  return localize(s, { ...base, id, title: `${c.name} wants what you promised`, text: `${c.rep} is on the phone. “${x(p.ask)}” They gave ${money(d.amount)} to your campaign, and you promised to ${promiseText(s, d)}.${mayor ? '' : ' They expect you to use your office to get it done.'}`, days: 21, options: [
    { id: 'keep', label: p.keep.label, detail: x(p.keep.detail), ...(mayor && p.keep.general ? { general: p.keep.general } : {}), stance: p.stance, effects: p.keep.effects.map((e) => (e.type === 'area' && !mayor && s.office.id !== 'governor' ? { ...e, delta: e.delta * 0.6 } : e)), upside: x(p.keep.upside), downside: x(p.keep.downside) },
    ...(d.stalled ? [] : [{ id: 'stall', label: 'Ask for more time', detail: 'They will wait a few months. Once.', effects: [], upside: 'The problem moves to another day.', downside: 'They start to wonder about you.' }]),
    { id: 'cross', label: p.cross.label, detail: `${x(p.cross.detail)} You keep the money.`, effects: [cross], upside: d.style === 'open' ? 'Some people cheer. Others remember you promised this in public.' : 'People cheer.', downside: x(crossCost(s, d)) }],
    ifNothing: 'They count silence as a broken promise, and nobody cheers.', lapse: [], evidence: `You shook hands on ${fmtDate(d.made)}. ${c.history}`, dissent: `${c.rep} says: “We are patient people, up to a point.”` }, id + s.day + s.office.id);
}
export const BITES: Record<Bite, string> = { leak: 'They release the recording.', jobs: 'They move jobs out of town.', council: 'They turn your colleagues against you.', ads: 'They fill every screen with ads about you.' };
export const crossCost = (s: GameState, d: Deal) => `They pay for your next opponent. ${d.style === 'open' && KIND[d.backer]!.bite === 'leak' ? BITES.ads : BITES[KIND[d.backer]!.bite]} Other companies trust you less.`;
function collect(s: GameState, d: Deal) {
  const c = company(s, d.backer); d.status = 'called';
  if (atTable(s, d)) { interrupt(s, 'notice', `${c.name} expect you at the table`, `You promised to ${promiseText(s, d)}. Win council approval for an offer with public money before they choose.`, 'stadium'); return; }
  const t = dealTemplate(s, `deal:${d.id}`)!; raise(s, t, d.areaId, null); delete s.cooldowns[`event/${t.id}`];
}
export function dailyBackers(s: GameState) {
  // Local companies do not bankroll a race for president, but old promises still come due.
  if (s.retired || s.challenge) return; if (s.race?.office !== 'president') dailyOffers(s);
  for (const d of liveDeals(s)) follow(s, d);
  for (const f of [...s.backers.fallout]) if (s.day >= f.day) land(s, f);
  if (s.backers.deals.length > 60) s.backers.deals.splice(0, s.backers.deals.length - 60);
}
function follow(s: GameState, d: Deal) {
  if (d.status === 'open' && d.call === null) {
    const r = s.race?.id === d.raceId ? s.race : null; if (r) { if (!r.candidates[0]!.eliminated) return; const lost = s.elections.some((e) => e.raceId === d.raceId && e.playerRan); drop(s, d, !lost); return; }
    if (!s.elections.some((e) => e.raceId === d.raceId && e.kind === 'general' && e.winnerIds[0] === 'player')) { drop(s, d, false); return; }
    if (s.office.id !== 'resident' && s.office.since > d.made) d.call = s.day + int(s.rng, ST, 45, 210); return;
  }
  if (s.office.id === 'resident') { if (!s.elected) turn(s, d, 'left', null); return; }
  if (d.status === 'open') { if (s.day < d.call!) return; if (atTable(s, d) && s.metro.stadium!.stage === 'quiet') { d.call = s.metro.stadium!.talks + 3; return; } collect(s, d); return; }
  if (d.pledge === 'stadium' && !dealRequest(s, d)) { const st = s.metro.stadium; if (st?.authorized && st.terms && st.terms.publicShare > 0) keep(s, d, null); else if (s.office.id !== 'mayor') { d.status = 'open'; d.call = s.day + 20; } else if (!st || !stadiumLive(s)) turn(s, d, 'lapse', null); return; }
  const p = dealRequest(s, d); if (!p || p.status === 'withdrawn' || p.status === 'blocked') { d.status = 'open'; d.call = s.day + 30; return; }
  if (p.status === 'rejected' && p.external?.vote && !p.external.vote.passed) { finish(s, d, 'kept', 'You fought for it and the council said no.'); bond(s, d.backer, 0.05); trust(s, 4); const c = company(s, d.backer); interrupt(s, 'notice', `${c.name} saw you try`, `The council voted it down. ${c.rep} considers the debt paid, just about.`, `deal:${d.id}`); }
}
function finish(s: GameState, d: Deal, status: Deal['status'], how: string) { d.status = status; d.ended = s.day; d.how = how; }
/** The race ended without a win, so there is nothing to collect. Quitting with the money is another matter. */
function drop(s: GameState, d: Deal, quit: boolean) { finish(s, d, 'void', quit ? 'You left the race and kept the money.' : 'You lost, so they had nothing to collect.'); bond(s, d.backer, quit ? -0.5 : -0.05); if (quit) trust(s, -12); }
export function keep(s: GameState, d: Deal, causeId: string | null) {
  const c = company(s, d.backer); finish(s, d, 'kept', `You did what you said you would.`); bond(s, d.backer, 0.35); trust(s, 14); record(s, { kind: 'deal', title: `You keep your word to ${c.name}`, detail: `You promised to ${promiseText(s, d)}.`, causes: [causeId], areaIds: d.areaId ? [d.areaId] : [], importance: 2 });
  if (d.style === 'quiet' && !d.exposed && roll(s.rng, ST) < c.heat) later(s, d, 'story', 40, 240); interrupt(s, 'notice', `${c.name} is happy`, `“${pick(s.rng, ST, SAID.thanks)}” says ${c.rep}. Companies hear that your word is good.`, `deal:${d.id}`);
}
type Turn = 'cross' | 'lapse' | 'left' | 'conflict';
const TURNED: Record<Turn, string> = { cross: 'You turned on them in public.', lapse: 'You let the deadline pass.', left: 'You left office without doing it.', conflict: 'Another decision of yours broke it.' };
/** The promise is broken. What follows arrives over the next months, and the money for a rival waits for your next race. */
export function turn(s: GameState, d: Deal, how: Turn, causeId: string | null): HistoryEvent {
  const c = company(s, d.backer), wasQuiet = d.style === 'quiet' && !d.exposed; finish(s, d, 'broken', TURNED[how]); s.backers.ties[d.backer] = -1; trust(s, how === 'left' ? -18 : -30); for (const k of kindsHere(s)) if (k !== d.backer) bond(s, k, -0.12);
  const ev = record(s, { kind: 'deal', title: how === 'cross' ? `You double-cross ${c.name}` : `You break your word to ${c.name}`, detail: `You took ${money(d.amount)} and promised to ${promiseText(s, d)}. ${TURNED[how]}`, causes: [causeId], areaIds: d.areaId ? [d.areaId] : [], importance: 3 });
  if (how === 'cross') { news(s, 'ledger', `${s.player.name} turns on ${c.name}`, `${fill(s, PLEDGE[d.pledge]!.cross.detail, d.areaId)} The company helped pay for the campaign. “${pick(s.rng, ST, SAID.furious)}” said ${c.rep}.`, ev.id, d.areaId ? [d.areaId] : []); const p = me(s); if (p) p.valence = clamp(p.valence + (d.style === 'open' ? 0.02 : 0.05), -0.4, 0.5); }
  else if (d.style === 'open') shiftOpinion(s, null, -0.02, 'You broke a public promise', ev.id);
  later(s, d, 'rival', 5, 20); later(s, d, c.bite === 'leak' && !wasQuiet ? 'ads' : c.bite, how === 'cross' ? 14 : 30, 90); interrupt(s, 'notice', `${c.name} will not forget this`, `“${pick(s.rng, ST, SAID.furious)}” ${c.rep} hangs up. Expect them to act.`, `deal:${d.id}`); return ev;
}
const later = (s: GameState, d: Deal, kind: Fallout['kind'], lo: number, hi: number) => { s.backers.fallout.push({ id: newId(s, 'fall'), deal: d.id, kind, day: s.day + int(s.rng, ST, lo, hi) }); };
/** Turning on a company before, or while, it comes to collect. */
export function crossDeal(s: GameState, id: string): string {
  const d = dealOf(s, id); if (!d) throw new EngineError('not-found', 'There is no such promise.'); if (d.status !== 'open' && d.status !== 'called') throw new EngineError('stale', 'That promise is already settled.');
  const p = dealRequest(s, d); if (p && ['approved', 'scheduled', 'external'].includes(p.status)) throw new EngineError('invalid', 'You already signed an answer to them.'); if (p && isOpen(p)) close(s, p, 'withdrawn', 'player', 'You turned on them first.');
  const x = PLEDGE[d.pledge]!.cross, ev = turn(s, d, 'cross', null); shiftOpinion(s, x.on === 'area' ? d.areaId : null, x.delta * (d.style === 'open' ? 0.5 : 1), `You turned on ${company(s, d.backer).name}`, ev.id, x.cohorts); return 'You said it on camera. The money stays with you, and so does their grudge.';
}
/** Runs after any decision or budget takes effect. Ordinary choices can keep or break a promise too. */
export function settleDecision(s: GameState, templateId: string, choice: string, causeId: string) {
  if (templateId.startsWith('deal:')) {
    const d = dealOf(s, templateId.slice(5)); if (!d || d.status !== 'called') return; if (choice === 'keep') keep(s, d, causeId); else if (choice === 'cross') turn(s, d, 'cross', causeId);
    else { d.status = 'open'; d.stalled = true; d.call = s.day + int(s.rng, ST, 80, 130); bond(s, d.backer, -0.2); trust(s, -4); } return;
  }
  if (templateId.startsWith('story:')) {
    const d = dealOf(s, templateId.slice(6)); if (!d) return; if (choice === 'own') expose(s, d, 'You told the story yourself.', 0.5); else if (choice === 'deny') { if (roll(s.rng, ST) < 0.5) later(s, d, 'proof', 20, 60); else shiftOpinion(s, null, -0.008, 'Rumors about a backer', causeId); }
    else { for (const k of kindsHere(s)) bond(s, k, -0.25); shiftOpinion(s, null, -0.012, 'You proposed a rule on campaign deals', causeId); } return;
  }
  for (const { d, breaks } of touches(s, templateId, choice)) { const p = dealRequest(s, d); if (p && isOpen(p)) close(s, p, 'withdrawn', 'player', 'Another decision settled this.'); if (breaks) turn(s, d, 'conflict', causeId); else keep(s, d, causeId); }
}
export function lapseDecision(s: GameState, templateId: string, causeId: string) {
  const d = dealOf(s, templateId.slice(templateId.indexOf(':') + 1)); if (!d) return; if (templateId.startsWith('deal:') && d.status === 'called') turn(s, d, 'lapse', causeId); if (templateId.startsWith('story:')) expose(s, d, 'A reporter told the story without you.', 1);
}
/** Promises that a choice in some other decision would keep or break. */
export function touches(s: GameState, templateId: string, choice: string): { d: Deal; breaks: boolean }[] {
  const key = `${templateId}:${choice}`; return liveDeals(s).flatMap((d): { d: Deal; breaks: boolean }[] => { const p = PLEDGE[d.pledge]!; return p.breaks?.includes(key) ? [{ d, breaks: true }] : p.keeps?.includes(key) ? [{ d, breaks: false }] : []; });
}

// ---- What follows
function expose(s: GameState, d: Deal, how: string, force: number) {
  if (d.exposed) return; d.exposed = true; const c = company(s, d.backer), hit = force * (s.player.ethics === 'strict' ? 1.25 : 1), fine = Math.min(Math.max(0, s.finance.balances.personal), Math.round(payCash(s, 5_000) * force));
  const ev = record(s, { kind: 'scandal', title: `Your deal with ${c.name} comes out`, detail: `${money(d.amount)} for a promise to ${promiseText(s, d)}. ${how}${fine ? ` The ethics board fines you ${money(fine)}.` : ''}`, money: -fine, importance: 3 }); if (fine) post(s, 'personal', -fine, 'Ethics fine', ev.id);
  shiftOpinion(s, null, -0.07 * hit, `Your deal with ${c.name}`, ev.id); const p = me(s); if (p) p.valence = clamp(p.valence - 0.09 * hit, -0.4, 0.5); news(s, 'ledger', ev.title, ev.detail, ev.id); interrupt(s, 'urgent', ev.title, `${how} People feel sold.`, `deal:${d.id}`);
}
function land(s: GameState, f: Fallout) {
  const d = dealOf(s, f.deal), done = () => { s.backers.fallout = s.backers.fallout.filter((x) => x.id !== f.id); }; if (!d) { done(); return; } const c = company(s, d.backer), busy = s.office.id !== 'resident', tell = (title: string, detail: string) => { const ev = record(s, { kind: 'deal', title, detail, areaIds: d.areaId ? [d.areaId] : [], importance: 2 }); news(s, 'ledger', title, detail, ev.id); interrupt(s, 'notice', title, detail, `deal:${d.id}`); return ev.id; };
  // This one waits as long as it takes. A grudge has no term limit.
  if (f.kind === 'rival') { if (!racing(s) || s.day > nextVote(s) - 7) return; done(); const who = fund(s, c, d.amount * 2), p = me(s)!, foe = s.race!.candidates.find((x) => x.name === who); if (foe) foe.valence = clamp(foe.valence + 0.07, -0.4, 0.5); for (const a of s.race!.areaIds) p.persuasion[a] = clamp(p.persuasion[a]! - 0.07, -0.4, 0.75); tell(`${c.name} backs ${who ?? 'your opponent'}`, `${money(d.amount * 2)}, and a mailer with your face on it. They have not forgotten.`); return; }
  done();
  if (f.kind === 'found') { expose(s, d, 'A reporter followed the money.', 1); return; } if (f.kind === 'proof') { expose(s, d, 'You denied it, and then the proof turned up.', 1.6); return; }
  if (f.kind === 'story') { if (d.exposed) return; if (!busy) { expose(s, d, 'A reporter followed the money.', 1); return; } const t = dealTemplate(s, `story:${d.id}`)!; raise(s, t, null, null); delete s.cooldowns[`event/${t.id}`]; return; }
  if (f.kind === 'leak' && !d.exposed) { expose(s, d, `${c.name} released the recording.`, 0.9); return; }
  if (f.kind === 'jobs') { const at = d.areaId ?? turf(s).reduce((a, b) => (b.jobs > a.jobs ? b : a)).id, a = area(s, at), n = Math.min(Math.round(a.jobs * 0.05), Math.max(1, heads(s, 240))), near = placeOf(s).near[0] ?? 'the next town'; a.jobs -= n; const id = tell(`${c.name} moves ${n.toLocaleString('en-US')} jobs to ${near}`, `The company blamed “leaders who cannot be trusted.” Workers in ${areaName(s, at)} blame you both.`); shiftOpinion(s, null, -0.042, `${c.name} moved jobs away`, id, { families: 0.8, renters: 1, trades: 2, professionals: 0.8, retirees: 0.4 }); return; }
  if (f.kind === 'council' && ['mayor', 'council'].includes(s.office.id)) { const l = [...s.council].sort((a, b) => b.position.growth - a.position.growth).slice(0, 3); for (const m of l) m.relationship = clamp(m.relationship - 0.25, -1, 1); tell(`${c.name} has lunch with your council`, `${l.map((m) => m.name).join(', ')} trust you less than they did last week.`); shiftOpinion(s, null, -0.025, `${c.name} turned the council on you`); return; }
  const id = tell(`${c.name} buys ads against you`, 'The ads run during the ball game, the weather and the other ads.'); shiftOpinion(s, null, -0.05, `${c.name} ran ads against you`, id); const p = me(s); if (p) for (const a of s.race!.areaIds) p.persuasion[a] = clamp(p.persuasion[a]! - 0.025, -0.4, 0.75);
}
