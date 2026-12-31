import type { Compact, GameState, MayorStyle, MeasureId, Metro, MetroCity, MetroTown, Money, Offer, Payload, Prize, Proposal, TripTask, WantId } from './types.ts';
import { EngineError } from './types.ts';
import KC from '../data/metro-kc.json' with { type: 'json' };
import { areaName, cash, heads, placeOf } from './place.ts';
import { clamp, int, normal, peek, peekNormal, pick, roll } from './rng.ts';
import { money, area, interrupt, learn, newId, news, post, record, round, shiftOpinion, skill, staffEffect, totalPop } from './core.ts';
import { fmtDate, nth, parts } from './calendar.ts';
import { ACTS, COMPANIES, MEASURE, MEASURES, PRIZE, PRIZES, STYLES } from './content/metro.ts';
import { cdf, measure as avgOf } from './opinion.ts';
import { audit, close, isOpen, revise, submit } from './proposals.ts';
import { personName } from './people.ts';
import { MILL_2026 } from './content/scenario.ts';
import { dailyStadium, leaveStadium, monthlyStadium, seedStadium, stadiumProblem } from './stadium.ts';

/** Metro government. The cities around yours are real places run by fictional mayors. They compete with you for
 *  employers, vote with you on a regional council, and remember how you treat them. You send the same pieces that
 *  work the city map, so time spent across the city line is time away from your own streets. */
export const HOME = 'home';
export const emptyMetro = (): Metro => ({ towns: [], lines: [], cities: [], trips: [], prizes: [], nextPrize: 0, table: null, meets: 0, results: [], compacts: [], chair: '', running: false, stadium: null, log: [] });
export const townsOf = (s: GameState): MetroTown[] => (s.place ? s.metro.towns : (KC.towns as MetroTown[]));
export const packaged = () => KC.towns as MetroTown[];
export const linesOf = (s: GameState): string[] => (s.place ? s.metro.lines : KC.lines);
export const hasMetro = (s: GameState) => s.metro.cities.length > 0;
const town = (s: GameState, id: string) => townsOf(s).find((t) => t.id === id);
export const cityName = (s: GameState, id: string) => (id === HOME ? placeOf(s).name : (town(s, id)?.label ?? 'a neighboring city'));
export const city = (s: GameState, id: string): MetroCity => { const c = s.metro.cities.find((x) => x.id === id); if (!c) throw new EngineError('not-found', 'That city is not in your metro.'); return c; };
export const metroPop = (s: GameState) => totalPop(s) + s.metro.cities.reduce((n, c) => n + c.pop, 0);
/** Named for its largest city, the way people talk about it, unless that city is far away. */
export function metroName(s: GameState): string { const big = [...s.metro.cities].sort((a, b) => b.pop - a.pop)[0]; return `${big && big.pop > totalPop(s) && kmTo(s, big.id) < 60 ? (town(s, big.id)?.name ?? '') : placeOf(s).name} area`; }
export const canAct = (s: GameState) => s.office.id === 'mayor' && !s.retired && hasMetro(s);
const guard = (s: GameState) => { if (!hasMetro(s)) throw new EngineError('unavailable', 'Your town has no metro map yet.'); if (s.office.id !== 'mayor') throw new EngineError('unauthorized', 'Only the mayor speaks for the city in the region.'); };
export const tieWord = (n: number) => (n > 0.45 ? 'Ally' : n > 0.15 ? 'Friendly' : n > -0.15 ? 'Neutral' : n > -0.45 ? 'Wary' : 'Hostile');
export function say(s: GameState, cityId: string, tone: 'good' | 'bad' | 'plain', text: string) { s.metro.log.unshift({ id: newId(s, 'note'), day: s.day, cityId, tone, text }); s.metro.log.length = Math.min(s.metro.log.length, 24); }
export const bond = (c: MetroCity, by: number) => { c.tie = clamp(c.tie + (by > 0 ? by * (1 - Math.max(0, c.tie) * 0.7) : by), -1, 1); };
export const averageTie = (s: GameState) => (hasMetro(s) ? s.metro.cities.reduce((n, c) => n + c.tie, 0) / s.metro.cities.length : 0);

const STYLE_IDS = Object.keys(STYLES) as MayorStyle[];
/** Sets up neighbors once the map is known. Runs for new careers and for saves from before the metro existed. */
export function seedMetro(s: GameState) {
  const m = s.metro, list = townsOf(s); if (m.cities.length || !list.length) return; const top = Math.max(...list.map((t) => t.pop));
  for (const t of list) {
    const j = (k: string, sd: number) => peekNormal(t.id, `metro/${k}`) * sd, size = Math.log10(t.pop / top + 0.01), mark = (n: number) => Math.round(clamp(n, 15, 92));
    // Smaller towns have land and low taxes. Larger ones have workers. All of it is an estimate.
    m.cities.push({ id: t.id, mayor: personName(s), portrait: int(s.rng, 'metro', 0, 11), style: pick(s.rng, 'metro', STYLE_IDS), tie: clamp(normal(s.rng, 'metro', 0, 0.12), -0.3, 0.3), pop: t.pop, jobs: Math.round(t.pop * (0.5 + peek(t.id, 'metro/jobs') * 0.3)), owed: false, scouted: 0, note: 'Getting to know you',
      marks: { land: mark(46 - size * 14 + j('land', 7)), taxes: mark(50 - size * 5 + j('taxes', 7)), workers: mark(58 + size * 11 + j('workers', 5)), roads: mark(53 + j('roads', 7)), living: mark(53 + j('living', 7)) } });
  }
  m.chair = [...m.cities].sort((a, b) => b.pop - a.pop)[0]!.id; m.meets = nextMeeting(s.day); m.nextPrize = s.day + 24; m.stadium = seedStadium(s);
}
/** The game page adds the neighbors to a save that was made before the metro existed. */
export function survey(s: GameState, towns: MetroTown[], lines: string[]): string {
  if (!s.place || s.metro.towns.length) throw new EngineError('invalid', 'This career already has its metro map.'); if (!goodTowns(towns) || !goodLines(lines)) throw new EngineError('invalid', 'Those towns could not be read.');
  s.metro.towns = structuredClone(towns); s.metro.lines = [...lines]; seedMetro(s); return '';
}
const str = (x: unknown, n: number): x is string => typeof x === 'string' && x.length > 0 && x.length <= n, num = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && x >= lo && x <= hi;
export const goodTowns = (l: unknown): l is MetroTown[] => Array.isArray(l) && l.length <= 12 && new Set(l.map((t) => t?.id)).size === l.length && l.every((t) => t && str(t.id, 160) && t.id !== HOME && str(t.name, 80) && str(t.label, 90) && str(t.state, 2) && typeof t.county === 'string' && t.county.length <= 80 && num(t.pop, 1, 2e7) && num(t.lon, -180, 180) && num(t.lat, 10, 75) && Array.isArray(t.shape) && t.shape.length <= 400 && t.shape.every((x: unknown) => str(x, 60_000)));
export const goodLines = (l: unknown): l is string[] => Array.isArray(l) && l.length <= 60 && l.every((x) => str(x, 60_000));

/** What employers see when they look at your city. It follows your streets, parks, safety, taxes and size. */
export function myMarks(s: GameState): Record<WantId, number> {
  const m = (x: number) => Math.round(clamp(x, 10, 95)), rail = railOpen(s) ? 8 : 0, share = Math.log10(totalPop(s) / Math.max(1, ...s.metro.cities.map((c) => c.pop)) + 0.01);
  return { land: m(48 + (avgOf(s, 'housing') - 48) * 0.7), taxes: m(52 - (s.finance.budget.mill / MILL_2026 - 1) * 160), workers: m(58 + share * 11 + (s.economy.unemployment - 0.036) * 150 + rail), roads: m(avgOf(s, 'roads') * 0.6 + (100 + avgOf(s, 'transit')) * 0.4 - 3 + rail), living: m((avgOf(s, 'parks') + avgOf(s, 'safety')) / 2 - 15) };
}
const marksOf = (s: GameState, id: string) => (id === HOME ? myMarks(s) : city(s, id).marks);

// Trips
function kmTo(s: GameState, id: string): number { const t = town(s, id), p = placeOf(s); if (!t) return 0; const x = (p.bbox[0] + p.bbox[2]) / 2, y = (p.bbox[1] + p.bbox[3]) / 2; return Math.hypot((t.lon - x) * Math.cos((y * Math.PI) / 180), t.lat - y) * 111; }
/** A day across a couple of city lines, two to the far side of the metro. */
export function tripDays(s: GameState, id: string): number {
  return id === HOME ? 0 : kmTo(s, id) > 28 ? 2 : 1;
}
export const envoys = (s: GameState) => s.field.units.filter((u) => u.kind !== 'crew');
export const tripOf = (s: GameState, unitId: string) => s.metro.trips.find((t) => t.unitId === unitId);
export const courting = (s: GameState, cityId: string): Prize | undefined => s.metro.prizes.find((p) => p.status === 'open' && !p.passed && p.at === cityId);
export const TASKS: Record<TripTask, { name: string; about: string }> = { visit: { name: 'Meet the mayor', about: 'Builds trust. Trust wins votes, partners and help in a storm.' }, court: { name: 'Court the employer', about: 'Three good meetings can beat a bigger check.' }, scout: { name: 'Read their plans', about: 'Shows exactly what this city is offering, for six weeks.' } };
export function sendEnvoy(s: GameState, unitId: string, cityId: string, task: TripTask, mine = true): string {
  guard(s); const u = envoys(s).find((x) => x.id === unitId); if (!u) throw new EngineError('not-found', 'Only you and your aides can speak for the city.'); if (!Object.hasOwn(TASKS, task)) throw new EngineError('invalid', 'Pick one of the listed errands.');
  if (cityId !== HOME) city(s, cityId); else if (task !== 'court') throw new EngineError('invalid', 'You are already home.');
  if (u.order === 'answer' || u.order === 'away') throw new EngineError('unavailable', u.kind === 'you' ? 'You are already on your way somewhere.' : 'They are already on a trip.');
  const p = task === 'court' ? courting(s, cityId) : undefined; if (task === 'court' && !p) throw new EngineError('invalid', 'No employer is deciding there right now.'); if (task === 'court' && p!.visits >= 3) throw new EngineError('limit', `${p!.name} has heard all it needs from you.`);
  if (u.kind === 'you') { if (s.player.attention < 1) throw new EngineError('limit', 'You have no meetings left this week. They reset on Monday.'); if (s.player.energy < 18) throw new EngineError('limit', 'You are too tired. Rest for a few days first.'); s.player.attention--; s.player.energy = clamp(s.player.energy - 6, 0, 100); }
  const d = tripDays(s, cityId); Object.assign(u, { order: 'away', mine, to: null, left: null, arrives: null, until: null }); s.metro.trips = s.metro.trips.filter((t) => t.unitId !== unitId); s.metro.trips.push({ unitId, cityId, task, prizeId: p?.id ?? null, left: s.day, arrives: s.day + Math.max(1, d), until: s.day + Math.max(1, d * 2), done: false });
  return `${u.kind === 'you' ? 'You are' : `${u.name} are`} off to ${cityName(s, cityId)}. Back in ${Math.max(1, d * 2)} day${d ? 's' : ''}.`;
}
function trips(s: GameState) {
  const m = s.metro; m.trips = m.trips.filter((t) => { const u = s.field.units.find((x) => x.id === t.unitId); return u?.order === 'away'; });
  for (const u of s.field.units) if (u.order === 'away' && !tripOf(s, u.id) && !(u.kind === 'you' && s.pres?.world.trip)) Object.assign(u, { order: null, until: null });
  for (const t of m.trips) { const u = s.field.units.find((x) => x.id === t.unitId)!; if (!t.done && s.day >= t.arrives) { t.done = true; arrive(s, t.cityId, t.task, t.prizeId, u.kind === 'you'); } if (s.day >= t.until) Object.assign(u, { order: null, until: null }); }
  m.trips = m.trips.filter((t) => s.day < t.until);
}
function arrive(s: GameState, id: string, task: TripTask, prizeId: string | null, me: boolean) {
  const aide = 0.4 + 0.45 * Math.max(staffEffect(s, 'chief-of-staff', 'communication'), staffEffect(s, 'communications', 'communication')), k = me ? 0.6 + skill(s, 'charisma') * 0.35 + skill(s, 'negotiation') * 0.35 : aide * 0.85;
  if (task === 'visit') { const c = city(s, id); bond(c, 0.14 * k); c.note = me ? 'Hosted you at city hall' : 'Met with your aides'; if (me) learn(s, 'negotiation', 0.5); say(s, id, 'good', `${c.mayor} of ${cityName(s, id)} is warmer toward you`); }
  if (task === 'scout') { const c = city(s, id); c.scouted = s.day + 42; say(s, id, 'plain', `You know what ${cityName(s, id)} is offering, and to whom`); }
  if (task === 'court') { const p = s.metro.prizes.find((x) => x.id === prizeId); if (p?.status !== 'open') { say(s, id, 'plain', 'The employer had already decided by the time you got there'); return; } p.visits += k; if (me) learn(s, 'charisma', 0.4); say(s, id, 'good', `${p.name} liked what it heard about ${placeOf(s).name}`); if (p.moving && id !== HOME) bond(city(s, id), -0.06); }
}

// Employers
const interest = (p: Prize) => PRIZE[p.template]!.wants;
const fit = (s: GameState, p: Prize, id: string) => { const m = marksOf(s, id); return Object.entries(interest(p)).reduce((n, [k, w]) => n + ((m[k as WantId] - 50) / 50) * w!, 0) * 0.9 + (p.moving && p.at === id ? 0.22 : 0); };
const sweet = (p: Prize, n: Money) => 0.85 * Math.sqrt(Math.min(Math.max(0, n) / Math.max(1, p.ask), 1.6));
/** Everyone still in the running, best first. `sure` uses true bids. Otherwise you see an estimate unless you scouted. */
export function standings(s: GameState, p: Prize, sure = false, offer: Offer | null = p.offer): { id: string; score: number; bid: Money; known: boolean; partner: boolean }[] {
  const l = Object.entries(p.bids).filter(([id]) => id !== offer?.partner && s.metro.cities.some((c) => c.id === id)).map(([id, b]) => { const known = sure || s.day < city(s, id).scouted, bid = known ? b : round(b * clamp(1 + peekNormal(s.seed, `bid/${p.id}/${id}/${Math.floor(s.day / 14)}`) * 0.28, 0.4, 1.8), tidy(p.ask)); return { id, score: fit(s, p, id) + sweet(p, bid), bid, known, partner: false }; });
  if (offer) l.push({ id: HOME, score: Math.max(fit(s, p, HOME), offer.partner ? fit(s, p, offer.partner) : -9) + sweet(p, offer.amount) + Math.min(3, p.visits) * 0.15 - (offer.clawback ? 0.09 : 0) + (offer.partner ? 0.16 : 0), bid: offer.amount, known: true, partner: !!offer.partner });
  return l.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
}
const tidy = (n: number) => 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1);
/** Offers keep growing until the deadline, so staff judge your chance against where each rival is likely to end up. */
const grown = (s: GameState, p: Prize, id: string, now: Money) => { const goal = p.ask * STYLES[city(s, id).style].push * 0.9; return Math.max(now, Math.min(p.ask * (truceMember(s, id) ? 0.4 : 1.6), now + (goal - now) * (1 - 0.78 ** (Math.max(0, p.closes - s.day) / 7)))); };
/** Your chance with this offer, as staff would judge it. */
export function chance(s: GameState, p: Prize, offer: Offer | null): number { if (!offer) return 0; const l = standings(s, p, false, offer), me = l.find((x) => x.id === HOME)!, best = Math.max(0.12, ...l.filter((x) => x.id !== HOME).map((x) => x.score - sweet(p, x.bid) + sweet(p, grown(s, p, x.id, x.bid)))); return clamp(cdf((me.score - best) / 0.21), 0.02, 0.98); }
export const offerCap = (s: GameState, p: Prize) => round(p.ask * (truceOn(s) ? 0.4 : 1.6), tidy(p.ask));
export const activeCompact = (s: GameState, id: MeasureId) => s.metro.compacts.find((c) => c.measure === id && c.joined);
const truceOn = (s: GameState) => !!activeCompact(s, 'truce');
export const railOpen = (s: GameState) => !!activeCompact(s, 'transit')?.opened;
export const myShare = (o: Offer) => (o.partner ? Math.round(o.amount * 0.6) : o.amount);
export const partners = (s: GameState, p: Prize) => s.metro.cities.filter((c) => c.tie >= 0.2 && p.at !== c.id && c.pop > 0).sort((a, b) => b.tie - a.tie).slice(0, 4);
export function openPrize(s: GameState, template?: string): Prize | null {
  const m = s.metro, used = m.prizes.slice(0, 5).map((p) => p.template), t = template ? PRIZE[template]! : pick(s.rng, 'metro', PRIZES.filter((x) => !used.includes(x.id))), names = COMPANIES.filter((c) => !m.prizes.some((p) => p.name === c));
  const home = !!t.moving && roll(s.rng, 'metro') < 0.3 && m.prizes.length > 1, big = [...m.cities].sort((a, b) => b.jobs - a.jobs), at = home ? HOME : t.moving ? pick(s.rng, 'metro', big.slice(0, 4)).id : pick(s.rng, 'metro', big.slice(0, 5)).id;
  const jobs = Math.max(4, heads(s, Math.round(t.jobs * (0.8 + roll(s.rng, 'metro') * 0.45) / 10) * 10)), ask = Math.max(1000, round(Math.min(cash(s, t.perJob * t.jobs) * (jobs / heads(s, t.jobs)), placeOf(s).reserves * 0.22), Math.max(100, tidy(placeOf(s).reserves * 0.02))));
  const p: Prize = { id: newId(s, 'prize'), template: t.id, name: pick(s.rng, 'metro', names.length ? names : COMPANIES), at, moving: !!t.moving, jobs, ask, opened: s.day, closes: s.day + int(s.rng, 'metro', 78, 104), bids: {}, offer: null, held: 0, proposalId: null, visits: 0, passed: false, status: 'open', winner: null, check: null, actual: null, result: '' };
  const want = [...m.cities].map((c) => ({ c, v: fit(s, p, c.id) + STYLES[c.style].push * 0.25 })).sort((a, b) => b.v - a.v).slice(0, 4); for (const { c } of want) p.bids[c.id] = 0; if (t.moving && !home) p.bids[at] ??= 0;
  m.prizes.unshift(p); m.prizes.length = Math.min(m.prizes.length, 14); m.nextPrize = s.day + int(s.rng, 'metro', 95, 150);
  const title = home ? `${p.name} may leave ${placeOf(s).name}` : `${p.name} is choosing a city`; record(s, { kind: 'metro', title, detail: `${t.name}, about ${jobs.toLocaleString('en-US')} jobs. They decide by ${fmtDate(p.closes)}.`, importance: 2 });
  news(s, 'watch', title, `${t.about} ${home ? 'Neighboring cities have already called.' : 'Several cities in the metro want it.'}`); interrupt(s, 'notice', title, `${t.name}, about ${jobs.toLocaleString('en-US')} jobs. ${home ? 'Neighbors are already bidding.' : 'Your neighbors want it too.'}`, `prize:${p.id}`); return p;
}
const prizeOf = (s: GameState, id: string) => { const p = s.metro.prizes.find((x) => x.id === id); if (!p) throw new EngineError('not-found', 'That employer is no longer looking.'); return p; };
export function checkOffer(s: GameState, p: Prize, o: Offer) {
  if (!o || !Number.isSafeInteger(o.amount) || o.amount < 0 || o.amount > offerCap(s, p) || typeof o.clawback !== 'boolean') throw new EngineError('invalid', truceOn(s) ? `Under the incentive truce you can offer up to ${money(offerCap(s, p))}.` : `Offer between nothing and ${money(offerCap(s, p))}.`);
  if (!s.areas.some((a) => a.id === o.areaId)) throw new EngineError('invalid', 'Pick a part of the city for it.'); if (o.partner !== null && !partners(s, p).some((c) => c.id === o.partner)) throw new EngineError('invalid', 'That mayor does not trust you enough to share a bid.');
}
/** A pitch with no money can go out today. Anything that spends money becomes a request that you sign and the council votes on. */
export function bid(s: GameState, id: string, o: Offer): string {
  guard(s); const p = prizeOf(s, id); if (p.status !== 'open') throw new EngineError('stale', 'They have already decided.'); checkOffer(s, p, o); p.passed = false; const offer = { amount: o.amount, clawback: o.clawback, areaId: o.areaId, partner: o.partner }, old = p.proposalId ? s.proposals[p.proposalId] : undefined;
  if (old && ['approved', 'scheduled'].includes(old.status)) throw new EngineError('invalid', 'The council has just approved your offer. It goes out tomorrow.');
  if (!offer.amount) { if (old && (isOpen(old) || old.status === 'external' || old.status === 'blocked')) close(s, old, 'withdrawn', 'player', 'You are bidding without money.'); refund(s, p); p.offer = offer; p.proposalId = null; return `Your pitch is with ${p.name}. It promises no money.`; }
  const cost = myShare(offer), t = PRIZE[p.template]!, payload: Payload = { kind: 'metro', act: 'bid', prizeId: p.id, offer }, summary = `Offer ${p.name} ${money(offer.amount)} for about ${p.jobs.toLocaleString('en-US')} jobs in ${areaName(s, offer.areaId)}${offer.partner ? `, with ${cityName(s, offer.partner)} paying 40%` : ''}.${offer.clawback ? ' They repay part of it if the jobs fall short.' : ''}`;
  if (old && ['pending', 'deferred', 'returned', 'external', 'blocked'].includes(old.status)) { revise(s, old, payload, { oneTime: cost, annual: 0, summary }, 'You changed the offer'); return 'Offer changed. Sign it to send it to the council.'; }
  const q = submit(s, { title: `Offer to ${p.name}`, summary, ownerId: 'player', payload, oneTime: cost, source: 'General fund reserves, only if you win', areaIds: [offer.areaId], due: p.closes, recommendation: `The economic development office likes it. New jobs bring in about ${money(perJob * p.jobs)} a year in taxes, so this pays for itself in about ${Math.max(1, Math.round(cost / (perJob * p.jobs)))} years.`,
    dissent: [t.catch, 'The finance director notes that the money is held in reserve from the day the council votes until they decide.'], evidence: [`${t.name}. They asked for ${money(p.ask)}.`, `They decide by ${fmtDate(p.closes)}.`], risks: ['Promised jobs do not always arrive.', offer.clawback ? 'They dislike repayment terms, which makes your offer a little weaker.' : 'Without repayment terms, the city cannot get money back.'], ifNothing: `${p.name} decides without an offer from you.` });
  p.proposalId = q.id; return 'The offer is ready for your signature.';
}
export function pass(s: GameState, id: string): string {
  guard(s); const p = prizeOf(s, id); if (p.status !== 'open') throw new EngineError('stale', 'They have already decided.'); const q = p.proposalId ? s.proposals[p.proposalId] : undefined; if (q && ['approved', 'scheduled'].includes(q.status)) throw new EngineError('invalid', 'The council has just approved your offer.'); if (q && (isOpen(q) || q.status === 'external' || q.status === 'blocked')) close(s, q, 'withdrawn', 'player', 'You stepped out of the contest.');
  refund(s, p); p.offer = null; p.proposalId = null; p.passed = true; return `You are out of the running for ${p.name}.`;
}
function refund(s: GameState, p: Prize) { if (p.held) { post(s, 'capital', -p.held, `Offer to ${p.name} returned`, p.proposalId); post(s, 'general', p.held, `Offer to ${p.name} returned`, p.proposalId); p.held = 0; } }
const perJob = 1_400;
function weeklyBids(s: GameState) {
  for (const p of s.metro.prizes) if (p.status === 'open') for (const id of Object.keys(p.bids)) {
    const c = s.metro.cities.find((x) => x.id === id); if (!c || p.offer?.partner === id) continue; const st = STYLES[c.style], heat = p.offer && ['dealmaker', 'showman'].includes(c.style) ? 1.18 : 1, goal = p.ask * st.push * heat * (0.65 + peek(s.seed, `push/${p.id}/${id}`) * 0.5) * (p.moving && p.at === id ? 1.1 : 1), cap = truceMember(s, id) ? 0.4 : 1.6;
    p.bids[id] = Math.round(Math.min(p.ask * cap, p.bids[id]! + (goal - p.bids[id]!) * 0.22));
  }
}
const truceMember = (s: GameState, id: string) => s.metro.compacts.some((c) => c.measure === 'truce' && s.day < c.until && c.members.includes(id));
function decide(s: GameState, p: Prize) {
  const q = p.proposalId ? s.proposals[p.proposalId] : undefined; if (q && (isOpen(q) || ['external', 'approved', 'scheduled', 'blocked'].includes(q.status))) close(s, q, 'expired', 'system', 'They decided before your offer was approved. Nothing was spent.');
  const l = standings(s, p, true).map((x) => ({ ...x, score: x.score + normal(s.rng, 'metro', 0, 0.12) })).sort((a, b) => b.score - a.score), top = l[0], t = PRIZE[p.template]!, stay = p.at === HOME, tried = !!p.offer;
  if (!top || top.score < 0.12) { if (!stay || !top) { p.status = 'gone'; p.result = `${p.name} chose another part of the country.`; refund(s, p); if (stay) lose(s, p); say(s, p.at, 'bad', p.result); interrupt(s, 'result', `${p.name} went elsewhere`, 'No city in the metro got it.', `prize:${p.id}`); return; } }
  const w = top!.id; p.winner = w;
  if (w === HOME) {
    const o = p.offer!, share = o.partner ? 0.6 : 1; p.status = 'won'; if (p.held) { post(s, 'capital', -p.held, `Incentive: ${p.name}`, p.proposalId); s.finance.ytd.expense += p.held; }
    const paid = p.held; p.held = 0; p.check = s.day + 270; p.result = stay ? `${p.name} is staying in ${placeOf(s).name}.` : `${p.name} is coming to ${placeOf(s).name}${o.partner ? ` and ${cityName(s, o.partner)}` : ''}.`;
    const ev = record(s, { kind: 'metro', title: p.result, detail: `${t.name}, about ${Math.round(p.jobs * share).toLocaleString('en-US')} jobs for your city.${paid ? ` You paid ${money(paid)}.` : ' You promised no money.'}`, areaIds: [o.areaId], causes: [q?.causeId], money: -paid, importance: 3 });
    shiftOpinion(s, null, stay ? 0.018 : 0.028, `${p.name} chose ${placeOf(s).name}`, ev.id, { trades: 1.6, professionals: 1.3, renters: 1, families: 0.8, retirees: 0.4 }); if (o.amount > p.ask * 1.15) shiftOpinion(s, null, -0.022, `The price paid for ${p.name}`, ev.id, { retirees: 2, families: 1, professionals: 0.8, trades: 0.6, renters: 0.6 });
    for (const x of l) if (x.id !== HOME) bond(city(s, x.id), x.id === p.at ? -0.16 : -0.05); if (o.partner) { bond(city(s, o.partner), 0.16); city(s, o.partner).jobs += Math.round(p.jobs * 0.4); } if (p.moving && !stay) city(s, p.at).jobs = Math.max(0, city(s, p.at).jobs - p.jobs);
    learn(s, 'economics', 1.5); say(s, HOME, 'good', p.result); news(s, 'watch', p.result, `${t.about} ${l[1] ? `${cityName(s, l[1].id)} finished second.` : ''}`, ev.id, [o.areaId]); interrupt(s, 'result', `You won ${p.name}`, p.result, `prize:${p.id}`); return;
  }
  p.status = 'lost'; refund(s, p); const c = city(s, w); c.jobs += p.jobs; c.note = `Landed ${p.name}`; p.result = `${p.name} chose ${cityName(s, w)}.`; if (p.moving && p.at !== w && p.at !== HOME) city(s, p.at).jobs = Math.max(0, city(s, p.at).jobs - p.jobs);
  const ev = record(s, { kind: 'metro', title: p.result, detail: `${t.name}, about ${p.jobs.toLocaleString('en-US')} jobs. ${cityName(s, w)} offered ${money(p.bids[w] ?? 0)}.${tried ? ' Your held money is back in reserves.' : ''}`, importance: 2 }); if (stay) lose(s, p, ev.id); else if (tried) shiftOpinion(s, null, -0.006, `Lost ${p.name} to ${cityName(s, w)}`, ev.id);
  say(s, w, 'bad', p.result); news(s, 'watch', p.result, `Mayor ${c.mayor} called it a great day. The city offered ${money(p.bids[w] ?? 0)}.`, ev.id); if (tried || stay) interrupt(s, 'result', `You lost ${p.name}`, p.result, `prize:${p.id}`);
}
function lose(s: GameState, p: Prize, cause: string | null = null) { const a = [...s.areas].sort((x, y) => y.jobs - x.jobs)[0]!, n = Math.min(p.jobs, Math.round(a.jobs * 0.5)); a.jobs -= n; s.finance.revenueBase.sales = Math.max(0, s.finance.revenueBase.sales - n * perJob); shiftOpinion(s, null, -0.035, `${p.name} left town`, cause, { trades: 1.8, professionals: 1.2, renters: 1, families: 0.8, retirees: 0.4 }); }
/** Nine months on, the promise is measured against the people actually hired. */
function audited(s: GameState, p: Prize) {
  p.check = null; const o = p.offer!, t = PRIZE[p.template]!, share = o.partner ? 0.6 : 1, lift = clamp(normal(s.rng, 'metro', 0.94, 0.17) + (s.economy.growth - 0.022) * 4, 0.4, 1.25), want = Math.round(p.jobs * share), n = Math.round(want * lift), a = area(s, o.areaId); p.actual = n;
  if (p.at !== HOME) { a.jobs += n; s.finance.revenueBase.sales += n * perJob; } a.congestion = clamp(a.congestion + t.traffic * 0.6, 0, 100); if (t.perk) a[t.perk] = clamp(a[t.perk] + 3, 0, 100);
  const back = o.clawback && lift < 0.9 ? Math.round(myShare(o) * (1 - lift)) : 0; if (back) post(s, 'general', back, `Repaid by ${p.name}`, p.proposalId);
  p.result = `${p.name} has ${n.toLocaleString('en-US')} jobs here, against ${want.toLocaleString('en-US')} promised.${back ? ` It repaid ${money(back)}.` : ''}`; const ev = record(s, { kind: 'metro', title: `${p.name} opens in ${areaName(s, o.areaId)}`, detail: p.result, areaIds: [o.areaId], money: back, importance: 2 });
  shiftOpinion(s, o.areaId, (lift - 0.75) * 0.12, `${p.name} opens`, ev.id); say(s, HOME, lift >= 0.9 ? 'good' : 'bad', p.result); interrupt(s, 'notice', `${p.name} is open`, p.result, `prize:${p.id}`);
}

// Regional council
/** Quarterly: the first Thursday of February, May, August and November. */
export function nextMeeting(after: number): number { const { y } = parts(after); for (const [yy, mm] of [[y, 2], [y, 5], [y, 8], [y, 11], [y + 1, 2]] as const) { const d = nth(yy, mm, 4, 1); if (d > after) return d; } return after + 90; }
const isBigLeague = (s: GameState) => !!s.metro.stadium;
export const weightOf = (s: GameState, id: string) => { const share = (id === HOME ? totalPop(s) : city(s, id).pop) / metroPop(s); return share > 0.2 ? 3 : share > 0.07 ? 2 : 1; };
export const totalWeight = (s: GameState) => weightOf(s, HOME) + s.metro.cities.reduce((n, c) => n + weightOf(s, c.id), 0);
/** Ideas that could go on the agenda now. Nothing already in force, and nothing voted on in the last nine months. */
export const openMeasures = (s: GameState) => MEASURES.filter((d) => (!d.big || isBigLeague(s)) && !s.metro.compacts.some((c) => c.measure === d.id && s.day < c.until && (c.joined || !c.settled)) && s.metro.table?.measure !== d.id && !s.metro.results.some((r) => r.measure === d.id && s.day - r.day < 270));
const start = (s: GameState, measure: MeasureId, sponsor: string) => { s.metro.table = { measure, sponsor, opened: s.day, day: s.metro.meets, lobby: {}, vote: sponsor === HOME ? true : null }; };
export function propose(s: GameState, id: MeasureId): string {
  guard(s); const m = s.metro; if (m.table) throw new EngineError('limit', `${MEASURE[m.table.measure]!.name} is already on the agenda. One idea at a time.`); if (!openMeasures(s).some((x) => x.id === id)) throw new EngineError('invalid', 'That idea cannot go on the agenda now.'); if (m.meets - s.day < 7) throw new EngineError('limit', 'The agenda closes a week before the meeting.');
  if (s.player.attention < 1) throw new EngineError('limit', 'You have no meetings left this week. They reset on Monday.'); s.player.attention--; start(s, id, HOME); say(s, HOME, 'plain', `You put ${MEASURE[id]!.name.toLowerCase()} on the regional agenda`); return `${MEASURE[id]!.name} goes to a vote on ${fmtDate(m.meets)}. Now find the votes.`;
}
/** Where a mayor stands before the vote, with the main reason. Above zero means yes. */
export function stance(s: GameState, c: MetroCity, id: MeasureId, sponsor: string, lobby = 0): { score: number; reason: string } {
  const d = MEASURE[id]!, need = id === 'transit' || id === 'housing' ? (55 - c.marks.roads) / 220 : id === 'watershed' ? (55 - c.marks.living) / 220 : id === 'truce' ? (50 - c.marks.taxes) / 260 : 0;
  const r = [{ v: d.like[c.style] * 1.5, t: d.like[c.style] > 0 ? `A ${STYLES[c.style].name.toLowerCase()} likes this kind of idea` : `A ${STYLES[c.style].name.toLowerCase()} dislikes this kind of idea` }, { v: sponsor === HOME ? c.tie * 0.3 : sponsor === c.id ? 0.9 : 0.05, t: sponsor === c.id ? 'It is their own idea' : c.tie > 0 ? 'Trusts you' : 'Does not trust you' }, { v: lobby, t: lobby > 0 ? 'You won them over' : 'Did not like being pushed' }, { v: need, t: need > 0 ? 'Their city needs it' : 'Their city can do without it' }, { v: sponsor === HOME && s.metro.chair === HOME ? 0.07 : 0, t: 'You chair the council' }];
  const score = r.reduce((n, x) => n + x.v, 0) - 0.1; return { score, reason: [...r].sort((a, b) => (score > 0 ? b.v - a.v : a.v - b.v))[0]!.t };
}
export const tally = (s: GameState) => { const t = s.metro.table; if (!t) return { yes: 0, need: 0 }; return { yes: (t.vote ? weightOf(s, HOME) : 0) + s.metro.cities.filter((c) => stance(s, c, t.measure, t.sponsor, t.lobby[c.id]).score > 0.06).reduce((n, c) => n + weightOf(s, c.id), 0), need: Math.floor(totalWeight(s) / 2) + 1 }; };
export function lobby(s: GameState, id: string, how: 'persuade' | 'trade'): string {
  guard(s); const t = s.metro.table, c = city(s, id); if (!t) throw new EngineError('invalid', 'Nothing is on the regional agenda.'); if (t.lobby[id] !== undefined) throw new EngineError('limit', `${c.mayor} has already given you an answer on this.`); if (t.sponsor === id) throw new EngineError('invalid', 'It is their own idea.'); if (t.vote === null) throw new EngineError('invalid', 'Decide how you will vote first.');
  if (!['persuade', 'trade'].includes(how)) throw new EngineError('invalid', 'Pick a way to ask.'); if (how === 'trade' && c.owed) throw new EngineError('limit', `You already owe ${c.mayor} a vote.`); if (s.player.attention < 1) throw new EngineError('limit', 'You have no meetings left this week. They reset on Monday.'); s.player.attention--; learn(s, 'negotiation', 1); const side = t.vote ? 1 : -1;
  if (how === 'trade') { c.owed = true; t.lobby[id] = 0.45 * side; return `${c.mayor} is with you. You owe a yes vote on the next idea they bring.`; }
  // Each further talk on the same idea helps less, because word gets around. A mayor who dislikes the idea is harder to move.
  const n = Object.keys(t.lobby).length, against = MEASURE[t.measure]!.like[c.style] * side < -0.1, k = (0.02 + skill(s, 'negotiation') * 0.36 + c.tie * 0.16) * 0.82 ** n * (against ? 0.6 : 1) + normal(s.rng, 'metro', 0, 0.08); t.lobby[id] = clamp(k, -0.12, 0.45) * side; return k > 0.2 ? `${c.mayor} came away more open to it.` : k > 0.03 ? `${c.mayor} heard you out but made no promise.` : `${c.mayor} did not like being pushed.`;
}
export function vote(s: GameState, aye: boolean, mine = true): string { guard(s); const t = s.metro.table; if (!t) throw new EngineError('invalid', 'Nothing is on the regional agenda.'); if (t.sponsor === HOME) throw new EngineError('invalid', 'It is your own idea. You are a yes.'); if (Object.keys(t.lobby).length && t.vote !== aye) throw new EngineError('invalid', 'You already asked other mayors to vote your way.'); t.vote = aye; return mine ? `You will vote ${aye ? 'yes' : 'no'} on ${fmtDate(t.day)}.` : ''; }
function meeting(s: GameState) {
  const m = s.metro, t = m.table, { m: month } = parts(s.day); m.table = null; m.meets = nextMeeting(s.day);
  if (t) {
    const d = MEASURE[t.measure]!, votes = m.cities.map((c) => { const x = stance(s, c, t.measure, t.sponsor, t.lobby[c.id]), v = x.score + normal(s.rng, 'metro', 0, 0.09); return { cityId: c.id, aye: v > 0, weight: weightOf(s, c.id), reason: v > 0 === x.score > 0 ? x.reason : 'Changed their mind at the last minute' }; }); const me = s.office.id === 'mayor' ? t.vote : null; if (me !== null) votes.unshift({ cityId: HOME, aye: me, weight: weightOf(s, HOME), reason: t.sponsor === HOME ? 'Your idea' : 'Your vote' });
    const sum = (f: (v: (typeof votes)[number]) => boolean) => votes.filter(f).reduce((n, v) => n + v.weight, 0), yes = sum((v) => v.aye), no = sum((v) => !v.aye), passed = yes > totalWeight(s) / 2; m.results.unshift({ measure: t.measure, day: s.day, yes, no, passed, votes }); m.results.length = Math.min(m.results.length, 12);
    const sp = m.cities.find((c) => c.id === t.sponsor); if (sp && s.office.id === 'mayor') { if (me) bond(sp, sp.owed ? 0.1 : 0.06); else { bond(sp, sp.owed ? -0.4 : me === false ? -0.07 : -0.03); if (sp.owed) { s.player.skills.trust = Math.max(0, s.player.skills.trust - 2); say(s, sp.id, 'bad', `You broke your word to ${sp.mayor}`); } } sp.owed = false; }
    const ev = record(s, { kind: 'metro', title: `Regional council ${passed ? 'approves' : 'rejects'}: ${d.name.toLowerCase()}`, detail: `${yes} weighted votes to ${no}. It needed more than half of ${totalWeight(s)}.`, importance: 2 }); news(s, 'prairie', ev.title, d.about, ev.id); say(s, t.sponsor, passed ? 'good' : 'plain', ev.title);
    if (passed) { if (t.sponsor === HOME) { shiftOpinion(s, null, 0.012, `You led on ${d.name.toLowerCase()}`, ev.id); learn(s, 'negotiation', 2); } form(s, t.measure, votes.filter((v) => v.aye && v.cityId !== HOME).map((v) => v.cityId), ev.id); }
    if (s.office.id === 'mayor') interrupt(s, 'result', `${passed ? 'Passed' : 'Failed'}: ${d.name.toLowerCase()}`, `${yes} to ${no} at the regional council.${passed ? ' Joining is now up to you and your own council.' : ''}`, 'region');
  }
  if (month === 2) chairVote(s);
}
/** The region agrees first. Then each city decides whether to pay its share. */
function form(s: GameState, id: MeasureId, members: string[], cause: string) {
  const m = s.metro, d = MEASURE[id]!, c: Compact = { id: newId(s, 'compact'), measure: id, since: s.day, until: s.day + d.years * 365, members, joined: false, settled: s.office.id !== 'mayor', annual: cash(s, d.annual), proposalId: null, opened: id !== 'transit' }; m.compacts = m.compacts.filter((x) => x.measure !== id); m.compacts.push(c); if (s.office.id !== 'mayor') return;
  const p = submit(s, { title: `Join: ${d.name.toLowerCase()}`, summary: `${d.about} ${d.effect}`, ownerId: 'planning', payload: { kind: 'metro', act: 'join', compactId: c.id, measure: id }, annual: c.annual, source: c.annual ? 'General fund, every year' : id === 'sports' ? 'A small regional sales tax' : 'No cost', due: s.day + 45, causeId: cause, recommendation: `The city manager supports joining. ${members.length} neighbors already voted yes.`, dissent: [d.annual ? `The finance director points out that ${d.years} years comes to ${money(c.annual * d.years)}.` : id === 'sports' ? 'Store owners near the city line worry about the extra tax.' : 'The economic development office hates to give up its best tool.'], evidence: [`It runs until ${fmtDate(c.until)}.`], risks: [d.annual ? 'The city cannot leave early, even in a bad budget year.' : id === 'truce' ? 'Cities outside the truce can still outbid you.' : 'The board is independent. You get one voice on it, not control.'], ifNothing: 'Your city stays out. Neighbors who voted yes will remember.' });
  c.proposalId = p.id;
}
function settleJoins(s: GameState) {
  for (const c of s.metro.compacts) if (!c.settled) { const p = c.proposalId ? s.proposals[c.proposalId] : undefined; if (c.joined) c.settled = true; else if (!p || ['rejected', 'expired', 'withdrawn'].includes(p.status)) { c.settled = true; for (const id of c.members) bond(city(s, id), -0.06); say(s, HOME, 'bad', `${placeOf(s).name} stayed out of ${MEASURE[c.measure]!.name.toLowerCase()}`); } }
  for (const c of s.metro.compacts) if (s.day >= c.until && c.joined) { say(s, HOME, 'plain', `The agreement on ${MEASURE[c.measure]!.name.toLowerCase()} has run out`); if (s.office.id === 'mayor') interrupt(s, 'notice', `${MEASURE[c.measure]!.name} has run out`, 'You can bring it back to the regional council.', 'region'); } s.metro.compacts = s.metro.compacts.filter((c) => s.day < c.until);
}
export const chairName = (s: GameState) => { const m = s.metro; return m.chair === HOME ? s.player.name : m.cities.find((c) => c.id === m.chair)?.mayor ?? 'Nobody'; };
/** Weight of mayors who would back you for chair today. */
export const chairSupport = (s: GameState) => weightOf(s, HOME) + s.metro.cities.filter((c) => c.tie > 0.16).reduce((n, c) => n + weightOf(s, c.id), 0);
export function run(s: GameState, on: boolean): string { guard(s); if (typeof on !== 'boolean') throw new EngineError('invalid', 'Choose whether to run.'); if (on && s.metro.chair === HOME) { s.metro.running = true; return 'You will ask for another year as chair.'; } s.metro.running = on; return on ? 'You are running for chair. The mayors vote each February.' : 'You are not running for chair.'; }
function chairVote(s: GameState) {
  const m = s.metro, was = m.chair, ran = m.running && s.office.id === 'mayor', mine = ran ? weightOf(s, HOME) + m.cities.filter((c) => c.tie + normal(s.rng, 'metro', 0, 0.07) + (was === HOME ? 0.04 : 0) > 0.16).reduce((n, c) => n + weightOf(s, c.id), 0) : 0; m.running = false;
  const best = [...m.cities].sort((a, b) => weightOf(s, b.id) + peek(s.seed, `chair/${b.id}/${s.day}`) * 2 - weightOf(s, a.id) - peek(s.seed, `chair/${a.id}/${s.day}`) * 2)[0]!; m.chair = mine > totalWeight(s) / 2 ? HOME : best.id;
  if (m.chair === HOME && was !== HOME) { s.careerLog.push({ day: s.day, text: `Chosen to chair the ${metroName(s)} regional council` }); const ev = record(s, { kind: 'metro', title: `You chair the regional council`, detail: `Mayors with ${mine} of ${totalWeight(s)} votes backed you.`, importance: 3 }); shiftOpinion(s, null, 0.02, 'Chosen to lead the region', ev.id); news(s, 'prairie', `${s.player.name} to lead the ${metroName(s)}`, 'Neighboring mayors chose the new chair on Thursday.', ev.id); }
  if (ran) interrupt(s, 'result', m.chair === HOME ? 'You chair the regional council' : `${best.mayor} is the new chair`, `You had ${mine} of the ${Math.floor(totalWeight(s) / 2) + 1} votes you needed.`, 'region');
}
/** Someone always has an idea. A mayor you owe goes first. */
function agenda(s: GameState) {
  const m = s.metro; if (m.table || m.meets - s.day !== 38) return; const list = openMeasures(s); if (!list.length) return; const owed = m.cities.filter((c) => c.owed), c = pick(s.rng, 'metro', owed.length ? owed : m.cities), d = [...list].sort((a, b) => b.like[c.style] + peek(s.seed, `idea/${b.id}/${s.day}`) * 0.3 - a.like[c.style] - peek(s.seed, `idea/${a.id}/${s.day}`) * 0.3)[0]!;
  start(s, d.id, c.id); say(s, c.id, 'plain', `${c.mayor} wants the region to vote on ${d.name.toLowerCase()}`); if (s.office.id === 'mayor' && !s.assist.metro) interrupt(s, 'notice', `Regional vote: ${d.name.toLowerCase()}`, `${c.mayor} of ${cityName(s, c.id)} brought the idea. The mayors vote on ${fmtDate(m.meets)}.`, 'region');
}

// Approvals
type Pay = Extract<Payload, { kind: 'metro' }>;
export function metroProblem(s: GameState, p: Proposal, pay: Pay): string | null {
  if (pay.act === 'bid') { const z = s.metro.prizes.find((x) => x.id === pay.prizeId); if (z?.status !== 'open' || z.proposalId !== p.id) return 'They have already decided.'; try { checkOffer(s, z, pay.offer); } catch (e) { return (e as Error).message; } return s.finance.balances.general + z.held - p.oneTime < 12_000_000 * placeOf(s).scale ? 'Not enough money: reserves would fall too low.' : null; }
  if (pay.act === 'join') { const c = s.metro.compacts.find((x) => x.id === pay.compactId); return !c || c.settled ? 'That agreement is no longer open to you.' : null; }
  return stadiumProblem(s, p, pay.terms);
}
export function executeMetro(s: GameState, p: Proposal, pay: Pay) {
  if (pay.act === 'bid') { const z = prizeOf(s, pay.prizeId); refund(s, z); post(s, 'general', -p.oneTime, `Held for ${z.name}`, p.id); post(s, 'capital', p.oneTime, `Held for ${z.name}`, p.id); z.held = p.oneTime; z.offer = { ...pay.offer }; p.causeId = record(s, { kind: 'metro', title: `Offer made to ${z.name}`, detail: `${money(pay.offer.amount)}. The city’s part is held until they decide.`, areaIds: [pay.offer.areaId] }).id; return; }
  if (pay.act === 'join') { const c = s.metro.compacts.find((x) => x.id === pay.compactId)!; c.joined = true; c.settled = true; for (const id of c.members) bond(city(s, id), 0.05); const d = MEASURE[c.measure]!, ev = record(s, { kind: 'metro', title: `${placeOf(s).name} joins ${d.name.toLowerCase()}`, detail: d.effect, causes: [p.causeId], importance: 2 }); say(s, HOME, 'good', ev.title); if (c.measure === 'sports') shiftOpinion(s, null, -0.02, 'A new regional sales tax', ev.id, { retirees: 1.6, trades: 1.4, families: 1, renters: 0.8, professionals: 0.4 }); if (c.measure === 'housing') shiftOpinion(s, null, 0.006, 'Joined the regional housing plan', ev.id, { renters: 3, trades: 1, families: 0, professionals: 0.4, retirees: -3 }); return; }
  s.metro.stadium!.authorized = true; audit(s, p, 'authorized', 'council', 'Stadium terms', 'Your offer is final until the team decides');
}

// The clock
export function dailyMetro(s: GameState) {
  if (!hasMetro(s)) return; trips(s); const m = s.metro;
  for (const p of m.prizes) { if (p.status === 'open' && s.day >= p.closes) decide(s, p); if (p.check !== null && s.day >= p.check) audited(s, p); }
  if (s.office.id === 'mayor' && s.day >= Math.max(m.nextPrize, s.office.since + 20) && m.prizes.filter((p) => p.status === 'open').length < 2) openPrize(s);
  if (s.day >= m.meets) meeting(s); agenda(s); settleJoins(s); dailyStadium(s);
}
export function weeklyMetro(s: GameState) { if (!hasMetro(s)) return; weeklyBids(s); if (s.assist.metro) metroHelp(s); }
export function monthlyMetro(s: GameState) {
  if (!hasMetro(s)) return; const m = s.metro, { m: month } = parts(s.day);
  for (const c of m.cities) { c.tie *= 0.965; const st = city(s, c.id); st.pop = Math.round(st.pop * (1 + 0.0006 + (st.marks.living - 50) / 90_000)); st.jobs = Math.round(st.jobs * (1 + (s.economy.growth * 0.45) / 12)); for (const k of Object.keys(st.marks) as WantId[]) st.marks[k] = clamp(st.marks[k] + (52 - st.marks[k]) * 0.004, 10, 95); }
  for (let i = 0; i < (m.cities.length > 4 ? 2 : 1); i++) { const c = pick(s.rng, 'metro', m.cities), recent = s.world.region.slice(0, 6).map((x) => x.note), list = ACTS.filter((a) => a.by.includes(c.style) && !recent.includes(a.note)); if (!list.length) continue; const a = pick(s.rng, 'metro', list); if (a.jobs) c.jobs = Math.round(c.jobs * (1 + a.jobs)); if (a.pop) c.pop = Math.round(c.pop * (1 + a.pop)); for (const [k, v] of Object.entries(a.marks ?? {})) c.marks[k as WantId] = clamp(c.marks[k as WantId] + v!, 10, 95); c.note = a.note[0]!.toUpperCase() + a.note.slice(1); s.world.region.unshift({ city: cityName(s, c.id), note: a.note, day: s.day }); }
  s.world.region.length = Math.min(24, s.world.region.length);
  if (month === 1) for (const c of m.cities) if (roll(s.rng, 'metro') < 0.17) { const old = c.mayor; Object.assign(c, { mayor: personName(s), portrait: int(s.rng, 'metro', 0, 11), style: pick(s.rng, 'metro', STYLE_IDS), tie: c.tie * 0.3, owed: false, scouted: 0, note: 'New to the job' }); say(s, c.id, 'plain', `${c.mayor} replaces ${old} as mayor of ${cityName(s, c.id)}`); }
  for (const c of m.compacts) if (c.joined) {
    if (c.annual) { const n = Math.round(c.annual / 12); post(s, 'general', -n, `Regional share: ${MEASURE[c.measure]!.name.toLowerCase()}`, c.proposalId); s.finance.ytd.expense += n; }
    if (c.measure === 'watershed') for (const a of s.areas) a.stormwater = clamp(a.stormwater + 0.28, 0, 100); if (c.measure === 'housing') for (const a of s.areas) a.affordability = clamp(a.affordability + 0.11, 0, 95);
    if (c.measure === 'transit') { if (!c.opened && s.day - c.since > 540) { c.opened = true; const ev = record(s, { kind: 'metro', title: 'The regional rail line opens', detail: `Trains now link ${placeOf(s).name} with ${c.members.length} neighbors.`, importance: 3 }); shiftOpinion(s, null, 0.05, 'The regional rail line opened', ev.id, { renters: 1.8, professionals: 1.1, trades: 0.9, families: 0.7, retirees: 0.5 }); news(s, 'prairie', ev.title, ev.detail, ev.id); interrupt(s, 'notice', ev.title, ev.detail, 'metro'); } if (c.opened) for (const a of s.areas) a.congestion = clamp(a.congestion - 0.3, 0, 100); }
  }
  monthlyStadium(s);
}
export const regionalShare = (s: GameState) => s.metro.compacts.filter((c) => c.joined).reduce((n, c) => n + c.annual, 0);
/** Leaving office ends every errand and offer. Agreements the city signed carry on. */
export function leaveMetro(s: GameState) { const m = s.metro; for (const p of m.prizes) if (p.status === 'open') { refund(s, p); p.offer = null; p.proposalId = null; } m.trips = []; for (const u of s.field.units) if (u.order === 'away') Object.assign(u, { order: null, until: null }); if (m.table && m.table.sponsor === HOME) m.table = null; else if (m.table) m.table.vote = null; for (const c of m.cities) c.owed = false; m.running = false; if (m.chair === HOME) m.chair = [...m.cities].sort((a, b) => b.pop - a.pop)[0]?.id ?? ''; leaveStadium(s); }
/** Standing help: an aide keeps in touch with neighbors, and your vote follows your views. It never spends, bids or trades. */
export function metroHelp(s: GameState) {
  if (!canAct(s)) return; const m = s.metro, t = m.table;
  if (t && t.vote === null) { const d = MEASURE[t.measure]!, me = s.player.position, owed = m.cities.find((c) => c.id === t.sponsor)?.owed; vote(s, !!owed || d.stance.tax * me.tax + d.stance.growth * me.growth > -0.04, false); }
  const u = envoys(s).find((x) => x.kind === 'aide' && x.order !== 'away' && !(x.order && x.mine)); if (!u || Math.floor(s.day / 7) % 3) return; const p = m.prizes.find((x) => x.status === 'open' && x.offer && x.visits < 2), c = [...m.cities].sort((a, b) => a.tie - weightOf(s, a.id) * 0.12 - b.tie + weightOf(s, b.id) * 0.12)[0]!; sendEnvoy(s, u.id, p ? p.at : c.id, p ? 'court' : 'visit', false);
}
