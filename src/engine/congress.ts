import type { AreaState, Building, CohortId, Congress, ExtraId, GameState, HearingWay, IssueId, Money, NameChoice, PanelId, Position, PressId, RhythmId, StateAsk, StateBloc, Tally, UsBill, UsOffice, UsVote } from './types.ts';
import { EngineError } from './types.ts';
import { BLOC, EXTRAS, NATION } from './content/capitol.ts';
import { FED_WORK, FED_WORKS, HOUSE_SEATS, PANELS, PANEL_IDS, RANKS, RHYTHMS, TELLS, TOPICS, usInfo, WAYS, type FedWork, type UsInfo } from './content/congress.ts';
import type { StateMark } from './content/works.ts';
import { FIRST, LAST } from './content/names.ts';
import { subject, THEME, THEMES } from './content/themes.ts';
import { COHORTS } from './content/scenario.ts';
import { fmtDate, isCongress, parts, startDay, toDay } from './calendar.ts';
import { clamp, int, normal, peek, peekNormal, pick, roll } from './rng.ts';
import { areaName, placeOf } from './place.ts';
import { area, interrupt, learn, money, newId, news, post, record, shiftOpinion, skill } from './core.ts';
import { apart, billName, clean, def, lean, partyOf, share, strength, type Reason } from './capitol.ts';
import { personName } from './people.ts';
import { approachOf, settleStance } from './agenda.ts';
import { openState } from './governor.ts';
import { homeRegion, stateMap } from './statemap.ts';

/** Congress. You bargain with a dozen national groups, climb your party's ladder, run hearings, and bring projects home.
 *  Every week in Washington is a week away from the voters who sent you. Dates, rules and money are simplified.
 *  The groups, their leaders, the presidents and the size of each party are invented. */
export const MAX_US = 2, STEP = 32, FILE_BY = 210, HOLDS = 2, TRADE = 0.26, FED_SITES = 3, FED_YEAR = 7, GROW = 0.6;
const ST = 'congress';
/** Each step up is harder than the last. Falling is as easy as ever. */
export const up = (c: Congress, k: 'name' | 'party' | 'touch', by: number) => { c[k] = clamp(c[k] + (by > 0 ? by * Math.max(0, 1.15 - c[k] / 90) : by), 0, 100); };
export const usDesk = (s: GameState): Congress | null => (isCongress(s.office.id) && s.congress?.seated ? s.congress : null);
const no = (text: string, code: 'invalid' | 'unavailable' | 'unauthorized' | 'not-found' | 'limit' | 'stale' = 'unavailable'): never => { throw new EngineError(code, text); };
const need = (s: GameState): Congress => usDesk(s) ?? no('You need a seat in Congress for that.', 'unauthorized');
const spend = (s: GameState, n: number) => { if (s.player.attention < n) no(n > 1 ? `This takes ${n} meetings. They reset on Monday.` : 'You have no meetings left this week. They reset on Monday.', 'limit'); s.player.attention -= n; };
const note = (s: GameState, tone: 'good' | 'bad' | 'plain', text: string, areaId = '') => { const l = s.congress!.log; l.unshift({ id: newId(s, 'pulse'), day: s.day, areaId, tone, text }); l.length = Math.min(l.length, 14); };
const drop = (s: GameState, link: string) => { s.interrupts = s.interrupts.filter((i) => i.link !== link); };
export const usThemes = THEMES.filter((t) => t.level === 'federal');
export const usRules = (s: GameState, office: UsOffice): UsInfo => usInfo(placeOf(s).state, office)!;
export const chamberKey = (o: UsOffice) => (o === 'us-house' ? ('house' as const) : ('senate' as const));
const mine = (c: Congress) => chamberKey(c.chamber), far = (c: Congress) => (c.chamber === 'us-house' ? ('senate' as const) : ('house' as const));
export const usName = (k: 'house' | 'senate') => (k === 'house' ? 'House' : 'Senate');
export const usNeeded = (c: Congress) => (c.chamber === 'us-house' ? 218 : 60);
export const usLive = (b: UsBill) => b.stage !== 'law' && b.stage !== 'dead';
/** Lawmakers go home in August, before a national election and over the holidays. */
export function inWashington(day: number): boolean { const { y, m, d } = parts(day); return !(m === 8 || (m === 1 && d < 3) || (m === 12 && d > 15) || (y % 2 === 0 && (m === 10 || (m === 11 && d < 12)))); }

// ---- The country
/** The regions one House seat covers here: your own and the nearest ones. Real districts follow lines this map does not draw. */
export function usDistrict(state: string, county: string): string[] {
  const m = stateMap(state); if (!m) return []; const home = homeRegion(state, county); if (HOUSE_SEATS[state] === 1) return m.regions.map((r) => r.id);
  const seat = m.pop / HOUSE_SEATS[state]!, pops = new Map(m.regions.map((r) => [r.id, r.pop])), at = m.regions.find((r) => r.id === home)!.at, out = [home], left = m.regions.filter((r) => r.id !== home).sort((a, b) => Math.hypot(a.at[0] - at[0], a.at[1] - at[1]) - Math.hypot(b.at[0] - at[0], b.at[1] - at[1]));
  while (left.length && (out.length < 3 || out.reduce((n, id) => n + pops.get(id)!, 0) < seat)) out.push(left.shift()!.id); return m.regions.map((r) => r.id).filter((id) => out.includes(id));
}
export const districtOf = (s: GameState) => usDistrict(placeOf(s).state, placeOf(s).county);
/** Part of each region's voters who live in the district. A House seat is smaller than the regions it touches. */
export function slice(s: GameState, office: string): number { if (office !== 'us-house') return 1; const st = placeOf(s).state, m = stateMap(st)!, d = districtOf(s); return Math.min(1, m.pop / HOUSE_SEATS[st]! / m.regions.filter((r) => d.includes(r.id)).reduce((n, r) => n + r.pop, 0)); }
export interface President { name: string; portrait: number; party: 'Democratic' | 'Republican'; position: Position; term: number; since: number }
/** Presidents are invented. The same seed always gives the same ones, whether or not you ever meet them. */
export function president(s: Pick<GameState, 'seed'> & { chiefs?: GameState['chiefs'] }, day: number): President {
  const { y, m, d } = parts(day), yr = m === 1 && d < 20 ? y - 1 : y, last = yr - ((yr - 1) % 4); let party: President['party'] = peek(s.seed, 'president/2025') < 0.5 ? 'Democratic' : 'Republican', since = 2025;
  // Whoever really won a race you were in serves, and the invented ones follow from there.
  const chief = s.chiefs?.filter((c) => c.term <= last).at(-1); if (chief) { party = chief.party === 'Republican' ? 'Republican' : 'Democratic'; since = chief.since; if (chief.term === last) return { name: chief.name, portrait: chief.portrait, party, since, term: last, position: { ...chief.position } }; }
  for (let t = chief ? chief.term + 4 : 2029; t <= last; t += 4) { const p = peek(s.seed, `president/${t}`) < 0.5 + swing(s.seed, t - 1, party) * 2 ? 'Democratic' : 'Republican'; if (p !== party || t - since >= 8) since = t; party = p; }
  if (chief && since === chief.since) return { name: chief.name, portrait: chief.portrait, party, since, term: last, position: { ...chief.position } };
  const at = (k: string) => peek(s.seed, `president/${since}/${k}`), side = party === 'Democratic' ? 1 : -1; return { name: `${FIRST[Math.floor(at('f') * FIRST.length)]} ${LAST[Math.floor(at('l') * LAST.length)]}`, portrait: Math.floor(at('p') * 12), party, since, term: last, position: { tax: side * (0.2 + at('t') * 0.4), growth: 0.05 + at('g') * 0.35 } };
}
/** Voters tend to punish the president's party, most of all halfway through a term. */
function swing(seed: string, year: number, party: President['party']) { const side = party === 'Democratic' ? 1 : -1; return clamp(peekNormal(seed, `mood/${year}`) * 0.07 - side * (year % 4 === 2 ? 0.09 : 0.025), -0.22, 0.22); }
/** The national mood on an election day. Above zero helps Democrats, below zero helps Republicans. */
export const mood = (s: GameState, year: number) => swing(s.seed, year, president(s, toDay(year, 7, 1)).party);
export function moodText(s: GameState, year: number): string { const m = mood(s, year), who = m > 0 ? 'Democrats' : 'Republicans', a = Math.abs(m); return a < 0.03 ? 'The country is evenly split this year.' : `${a > 0.11 ? 'A strong' : a > 0.065 ? 'A clear' : 'A light'} national wind helps ${who} this year.`; }

// ---- The two chambers
export function fillSeats(s: GameState, k: 'house' | 'senate', dem: number, total: number): Record<string, number> {
  const out: Record<string, number> = {}; for (const [party, n] of [['Democratic', dem], ['Republican', total - dem]] as const) {
    const raw = NATION.filter((b) => b.party === party).map((b) => ({ id: b.id, v: b.share * (0.85 + roll(s.rng, ST) * 0.3) })), sum = raw.reduce((a, r) => a + r.v, 0), seats = raw.map((r) => ({ id: r.id, v: (r.v / sum) * n, k: Math.max(k === 'senate' ? 1 : 2, Math.floor((r.v / sum) * n)) })); let left = n - seats.reduce((a, r) => a + r.k, 0);
    for (const r of [...seats].sort((a, b) => b.v - b.k - (a.v - a.k))) if (left > 0) { r.k++; left--; } while (left < 0) { [...seats].sort((a, b) => b.k - a.k)[0]!.k--; left++; } for (const r of seats) out[r.id] = r.k;
  } return out;
}
export const usSeats = (c: Congress, k: 'house' | 'senate', party: 'Democratic' | 'Republican') => c.blocs.reduce((n, b) => n + (def(b).party === party ? b[k] : 0), 0);
/** Seats both parties hold after an election. Your own seat is counted apart. */
function elect(s: GameState, office: UsOffice, year: number) {
  const c = s.congress!, m = mood(s, year), was = c.blocs.length ? { house: usSeats(c, 'house', 'Democratic'), senate: usSeats(c, 'senate', 'Democratic') } : null, count = (k: 'house' | 'senate') => (k === 'house' ? 435 : 100) - (chamberKey(office) === k ? 1 : 0);
  const dem = (k: 'house' | 'senate') => { const all = count(k), mid = was ? was[k] * 0.35 + all * 0.325 : all / 2; return Math.round(clamp(mid + all * (m * 0.32 + normal(s.rng, ST, 0, k === 'house' ? 0.012 : 0.022)), all * 0.4, all * 0.6)); };
  const h = fillSeats(s, 'house', dem('house'), count('house')), u = fillSeats(s, 'senate', dem('senate'), count('senate'));
  c.blocs = NATION.map((b): StateBloc => { const old = c.blocs.find((x) => x.id === b.id), k = { house: h[b.id]!, senate: u[b.id]!, seats: h[b.id]! + u[b.id]! }; return old ? { ...old, ...k } : { id: b.id, ...k, leader: personName(s), portrait: int(s.rng, ST, 0, 11), tie: clamp(normal(s.rng, ST, partyOf(s) === null ? 0 : partyOf(s) === b.party ? 0.12 : -0.08, 0.07), -1, 1), owed: false }; });
  const top = (k: 'house' | 'senate') => { const d = usSeats(c, k, 'Democratic') + (chamberKey(office) === k && partyOf(s) === 'Democratic' ? 1 : 0); return d * 2 > (k === 'house' ? 435 : 100) || (d * 2 === 100 && president(s, s.day + 30).party === 'Democratic') ? ('Democratic' as const) : ('Republican' as const); }; c.majority = { house: top('house'), senate: top('senate') };
}
export const inMajority = (s: GameState) => partyOf(s) === s.congress!.majority[mine(s.congress!)];
/** The first day, and the first day of every later term. */
export function takeUs(s: GameState, office: UsOffice) {
  openState(s); const old = s.congress, y = parts(s.day).y, same = old?.chamber === office, chief = president(s, s.day);
  if (!old) s.congress = { chamber: office, seated: true, district: [], blocs: [], majority: { house: 'Republican', senate: 'Republican' }, president: { name: chief.name, tie: chief.party === partyOf(s) ? 0.15 : -0.1 }, panel: null, rank: 0, party: 45, touch: 58, name: 0, rhythm: 'split', terms: 0, served: { 'us-house': 0, 'us-senate': 0 }, filed: 0, bills: [], votes: [], nextVote: 0, missed: 0, holds: 0, taxed: 0, spending: null, hearing: null, nextHearing: 0, hearings: 0, laws: [], works: { built: [], left: 0, ask: null, nextAsk: s.day + 70 }, log: [] };
  const c = s.congress!; c.terms = same ? c.terms + 1 : 1; const was = c.seated; c.seated = true; if (!old) c.name = clamp((s.powers.held.includes('governor') ? 18 : 0) + (s.capitol?.laws.length ?? 0) + (office === 'us-senate' ? 6 : 0), 0, 40);
  if (!same || !was || !old) { c.chamber = office; c.district = office === 'us-house' ? districtOf(s) : s.gov!.regions.map((r) => r.id); c.panel = null; c.rank = Math.max(0, c.rank - 1); c.touch = Math.max(c.touch, 55); elect(s, office, y - 1); c.nextVote = s.day + 16; c.nextHearing = s.day + 45; if (!old) c.works.left = Math.round(yearMoney(s) * 0.55); }
  post(s, 'office', Math.max(0, budget(office) - s.finance.balances.office), 'Congressional office budget');
}
const budget = (o: UsOffice) => (o === 'us-house' ? 300_000 : 420_000);
/** The record stays with you. Unfinished work does not. */
export function leaveUs(s: GameState) {
  const c = s.congress; if (!c?.seated) return; c.seated = false; for (const b of c.bills) if (usLive(b)) end(s, b, 'You left before it finished.'); c.votes = c.votes.filter((v) => v.tally); c.hearing = null; c.spending = null; c.works.ask = null; for (const b of c.blocs) b.owed = false;
  const home = s.gov!.regions.find((r) => r.id === homeRegion(placeOf(s).state, placeOf(s).county)); if (home) for (const a of s.areas) for (const k of Object.keys(a.approval) as CohortId[]) a.approval[k] = clamp(home.approval[k] * 0.9 + 0.03, -1, 1);
  const left = s.finance.balances.office; if (left) post(s, 'office', -left, 'Returned at end of term'); s.interrupts = s.interrupts.filter((i) => !/^(us-|congress|hearing)/.test(i.link ?? ''));
}

// ---- Your place in the party
export const usYears = (c: Congress) => (c.served['us-house'] + c.served['us-senate']) / 365.25;
export const rankName = (s: GameState, r = s.congress!.rank) => (inMajority(s) ? RANKS[r]!.name : RANKS[r]!.lead);
/** What the next step up still asks for, or null at the top. */
export function nextRank(s: GameState): { name: string; ready: boolean; missing: string[] } | null {
  const c = s.congress!, r = RANKS[c.rank + 1]; if (!r) return null; const missing: string[] = []; if (usYears(c) < r.years) missing.push(`${Math.round(r.years)} years in Congress`); if (c.party < r.party) missing.push(`party standing of ${r.party}`); if (!c.panel) missing.push('a committee seat'); return { name: rankName(s, c.rank + 1), ready: !missing.length, missing };
}
function promote(s: GameState) { const c = s.congress!, n = nextRank(s); if (!n?.ready || partyOf(s) === null) return; c.rank++; up(c, 'name', 4); s.careerLog.push({ day: s.day, text: `Became ${n.name.toLowerCase()} in Congress` }); record(s, { kind: 'congress', title: `Your party moves you up: ${n.name.toLowerCase()}`, detail: RANKS[c.rank]!.about, importance: 3 }); note(s, 'good', `You are now ${n.name.toLowerCase()}`); interrupt(s, 'result', `You move up: ${n.name.toLowerCase()}`, RANKS[c.rank]!.about, 'congress'); }
export function choosePanel(s: GameState, id: PanelId): string {
  const c = need(s); if (!Object.hasOwn(PANELS, id)) no('Pick one of the listed committees.', 'invalid'); if (c.panel === id) no('You already sit there.', 'invalid'); const moved = !!c.panel; if (moved && c.rank > 0) c.rank--; c.panel = id; c.nextHearing = Math.max(c.nextHearing, s.day + 20); drop(s, 'congress'); note(s, 'plain', `You joined the committee on ${PANELS[id].name.toLowerCase()}`);
  return `You sit on ${PANELS[id].name.toLowerCase()}. ${PANELS[id].perk}${moved ? ' You start lower down on a new committee.' : ''}`;
}
export function setRhythm(s: GameState, id: RhythmId): string { const c = need(s); if (!Object.hasOwn(RHYTHMS, id)) no('Pick one of the listed plans.', 'invalid'); if (c.rhythm === id) no('That is already your week.', 'invalid'); c.rhythm = id; return `${RHYTHMS[id].name}, starting now. ${RHYTHMS[id].trade}`; }
/** Extra meetings that your week in Washington makes room for. */
export const usMeetings = (s: GameState) => { const c = usDesk(s); return c ? (c.rhythm === 'washington' ? 3 : c.rhythm === 'split' ? 2 : 1) + (c.rank > 2 ? 1 : 0) : 0; };
export function raiseForParty(s: GameState): string {
  const c = need(s); if (partyOf(s) === null) no('You belong to neither party.'); if ((s.cooldowns['us/party'] ?? 0) > s.day) no(`Donors need a rest. Try again ${fmtDate(s.cooldowns['us/party']!)}.`, 'limit'); spend(s, 1); s.cooldowns['us/party'] = s.day + 28; const by = 3 + skill(s, 'charisma') * 4; up(c, 'party', by); up(c, 'touch', -1.5); return 'Three hours of phone calls from a small room. Your party knows who made them.';
}
/** What your party wants on a vote, or null when it is split or you have none. */
export function partyLine(s: GameState, v: UsVote): boolean | null { const c = s.congress!, me = partyOf(s); if (!me) return null; const l = c.blocs.filter((b) => def(b).party === me), k = mine(c), n = l.reduce((a, b) => a + b[k], 0), yes = l.reduce((a, b) => a + b[k] * share(feelUs(s, b, voteOf(v)).yes), 0) / n; return yes > 0.62 ? true : yes < 0.38 ? false : null; }
/** How home would feel about a yes, about -1 to 1. Built from the same likes that later move approval. */
export function homeFeel(s: GameState, theme: string, approach: string): number {
  const a = approachOf(theme, approach)!, l = districtNow(s), pop = l.reduce((n, r) => n + r.pop, 0); return clamp(l.reduce((n, r) => n + r.pop * ((Object.keys(r.cohorts) as CohortId[]).reduce((m, k) => m + r.cohorts[k] * (a.likes[k] ?? 0), 0) + a.position.tax * r.lean.tax * 1.6), 0) / pop, -1, 1);
}
export const districtNow = (s: GameState): AreaState[] => { const c = s.congress!; return s.gov!.regions.filter((r) => c.district.includes(r.id)); };

// ---- Counting votes
interface Ask { theme: string; approach: string; extras?: ExtraId[]; partner?: string | null; moved?: Record<string, number>; sponsor?: string; lift?: number }
export const billAsk = (b: Pick<UsBill, 'theme' | 'approach' | 'extras' | 'partner' | 'moved'>): Ask => ({ theme: b.theme, approach: b.approach, extras: b.extras, partner: b.partner, moved: b.moved });
export const voteOf = (v: Pick<UsVote, 'theme' | 'approach' | 'sponsor' | 'lift'>): Ask => ({ theme: v.theme, approach: v.approach, sponsor: v.sponsor, lift: v.lift });
/** Why a group leans the way it does. */
export function feelUs(s: GameState, b: StateBloc, x: Ask): { yes: number; reasons: Reason[] } {
  const c = s.congress!, d = def(b), t = THEME[x.theme]!, a = approachOf(x.theme, x.approach)!, gap = apart(d.position, a.position), by = x.sponsor ? BLOC[x.sponsor]!.party : partyOf(s), r: Reason[] = [{ text: gap < 0.4 ? 'Close to their own views' : gap < 0.85 ? 'Some distance from their views' : 'Far from their views', by: (x.sponsor ? 0.24 : 0.0) - gap * 0.4 }];
  if (d.cares.includes(t.issue)) r.push({ text: 'It is a subject they care about', by: 0.06 }); if (by) r.push(by === d.party ? { text: 'It comes from their own party', by: 0.08 } : { text: 'It comes from the other party', by: x.partner ? -0.01 : -0.09 });
  if (x.partner === b.id) r.push({ text: 'They share the credit', by: 0.2 }); else if (x.partner && BLOC[x.partner]!.party === d.party && by !== d.party) r.push({ text: 'Someone they trust signed on', by: 0.05 }); for (const e of x.extras ?? []) r.push({ text: EXTRAS[e].name, by: lean(e, d, gap) });
  if (x.sponsor) { if (x.sponsor === b.id) r.push({ text: 'It is their own bill', by: 0.4 }); if (x.lift) r.push({ text: 'Leaders have been counting heads', by: x.lift }); }
  else { r.push({ text: b.tie > 0.05 ? 'They trust you' : b.tie < -0.05 ? 'They do not trust you' : 'They hardly know you', by: b.tie * 0.32 }); if (c.panel && PANELS[c.panel].themes.includes(x.theme)) r.push({ text: 'You sit on the committee', by: 0.04 + c.rank * 0.02 }); if (c.name > 25) r.push({ text: 'The country knows your name', by: (c.name - 25) * 0.0009 }); const m = x.moved?.[b.id] ?? 0; if (m) r.push({ text: 'Your talks with them', by: m }); }
  return { yes: r.reduce((n, z) => n + z.by, 0), reasons: r.sort((p, q) => Math.abs(q.by) - Math.abs(p.by)) };
}
export const usCount = (s: GameState, x: Ask, k: 'house' | 'senate', me: boolean) => s.congress!.blocs.reduce((n, b) => n + b[k] * share(feelUs(s, b, x).yes), me ? 1 : 0);
/** Expected yes votes in your own chamber, yours included for a bill of yours. */
export const usExpected = (s: GameState, x: Ask, me = !x.sponsor) => usCount(s, x, mine(s.congress!), me);
function rollCall(s: GameState, x: Ask, me: boolean): Tally { const c = s.congress!, k = mine(c), rows = c.blocs.map((b) => { const yes = Math.round(b[k] * share(feelUs(s, b, x).yes + normal(s.rng, ST, 0, 0.035))); return { id: b.id, yes, no: b[k] - yes }; }), yes = rows.reduce((n, r) => n + r.yes, me ? 1 : 0), n = usNeeded(c); return { yes, no: usRules(s, c.chamber).seats - yes, needed: n, passed: yes >= n, rows }; }
export const usVotesFrom = (s: GameState, b: StateBloc, x: UsBill, traded = false) => Math.round(b[mine(s.congress!)] * share(feelUs(s, b, billAsk(traded ? { ...x, moved: { ...x.moved, [b.id]: (x.moved[b.id] ?? 0) + TRADE } } : x)).yes));

// ---- Bills that carry your name
const billOf = (s: GameState, id: string): UsBill => need(s).bills.find((b) => b.id === id) ?? no('That bill is no longer active.', 'not-found');
const open = (b: UsBill) => b.stage === 'committee' || b.stage === 'floor';
export function whyNoBill(s: GameState): string | null { const c = usDesk(s); if (!c) return 'You need a seat in Congress.'; const y = parts(s.day).y; if (c.filed >= MAX_US) return `You can carry ${MAX_US} bills a year.`; return s.day > startDay('us-house', y) + FILE_BY ? 'It is too late to start a bill this year. The calendar opens again on January 3.' : null; }
export function fileUs(s: GameState, theme: string, approach: string, extras: ExtraId[]): string {
  const c = need(s), why = whyNoBill(s); if (why) no(why, 'limit'); if (typeof theme !== 'string' || !usThemes.some((t) => t.id === theme) || !approachOf(theme, approach)) no('Pick a subject and an answer.', 'invalid'); if (c.bills.some((b) => usLive(b) && b.theme === theme)) no('You already carry a bill on that subject.', 'invalid'); if (c.laws.some((l) => l.theme === theme && l.approach === approach && s.day - l.day < 365 * 6)) no('That is already the law.', 'invalid');
  const b: UsBill = { id: newId(s, 'usbill'), theme, approach, extras: [...clean(extras)], partner: null, filed: s.day, stage: 'committee', day: s.day + STEP, moved: {}, met: {}, asks: { other: 0, president: 0 }, tally: null, note: '' }; c.bills.unshift(b); while (c.bills.length > 20) { const i = c.bills.findLastIndex((x) => !usLive(x)); if (i < 0) break; c.bills.splice(i, 1); } c.filed++; drop(s, 'us-bill:new');
  record(s, { kind: 'bill', title: `You file a bill in Congress. ${billName(b)}`, detail: THEME[theme]!.ask, importance: 2 }); note(s, 'plain', `You filed: ${billName(b)}`); return `Filed. The committee votes ${fmtDate(b.day)}.`;
}
export function amendUs(s: GameState, id: string, extras: ExtraId[]): string { const b = billOf(s, id); if (!open(b)) no('It is too late to change this bill.', 'stale'); b.extras = [...clean(extras)]; return extras.length ? 'Bill changed. Check how the groups feel now.' : 'Back to your original bill.'; }
export function shareUs(s: GameState, id: string, blocId: string): string {
  const c = need(s), b = billOf(s, id), g = c.blocs.find((x) => x.id === blocId) ?? no('That group is not in this chamber.', 'not-found'); if (!open(b)) no('It is too late to change this bill.', 'stale'); if (b.partner) no('You already share this bill.', 'limit'); if (partyOf(s) && def(g).party === partyOf(s)) no('Pick a group from the other party.', 'invalid'); spend(s, 1);
  if (feelUs(s, g, billAsk(b)).yes < -0.3) return `${g.leader} will not put their name on this. They are too far from it.`; b.partner = g.id; g.tie = clamp(g.tie + 0.08, -1, 1); up(c, 'party', -1.5); note(s, 'good', `${g.leader} will carry the bill with you`); return `${g.leader} will carry it with you. The whole other side listens a little more.`;
}
export function meetUs(s: GameState, blocId: string, billId: string | null, how: 'listen' | 'persuade' | 'trade'): string {
  const c = need(s), g = c.blocs.find((x) => x.id === blocId) ?? no('That group is not in this chamber.', 'not-found'); if (!['listen', 'persuade', 'trade'].includes(how)) no('Pick an approach.', 'invalid');
  if (how === 'listen') { spend(s, 1); g.tie = clamp(g.tie + (0.05 + skill(s, 'negotiation') * 0.05) * (1 - Math.max(0, g.tie)), -1, 1); learn(s, 'negotiation', 0.4); return `${g.leader} told you what matters: ${def(g).wants.replace(/^./, (x) => x.toLowerCase())}. They trust you a little more.`; }
  const b = billOf(s, billId ?? ''); if (!open(b)) no('This chamber is done with that bill.', 'stale'); const n = b.met[g.id] ?? 0;
  if (how === 'persuade') { if (n >= 2) no(`${g.leader} has heard your case twice. Trade or change the bill.`, 'limit'); spend(s, 1); const by = clamp((0.03 + skill(s, 'negotiation') * 0.06 + g.tie * 0.04) * (0.7 + roll(s.rng, ST) * 0.6) * (n ? 0.5 : 1), 0.01, 0.13); b.moved[g.id] = (b.moved[g.id] ?? 0) + by; b.met[g.id] = n + 1; learn(s, 'negotiation', 0.6); return by > 0.055 ? `${g.leader} came a long way toward you.` : `${g.leader} moved a little.`; }
  if (g.owed) no(`You already owe the ${groupName(g)} a vote.`, 'limit'); spend(s, 1); g.owed = true; b.moved[g.id] = (b.moved[g.id] ?? 0) + TRADE; note(s, 'plain', `You promised the ${groupName(g)} a vote`); return `Deal. ${g.leader} brings about ${usVotesFrom(s, g, b)} of ${g[mine(c)]} votes. You owe them yours on the next bill they bring.`;
}
/** Group names keep their party's capital letter in the middle of a sentence. */
export const groupName = (b: Pick<StateBloc, 'id'>) => def(b).name.replace(/^(Left|Factory|Big|Swing|Budget|Main|Farm)/, (x) => x.toLowerCase()).replace(/^main Street/, 'Main Street');
export function pushUs(s: GameState, id: string, to: 'other' | 'president'): string {
  const c = need(s), b = billOf(s, id); if (!['other', 'president'].includes(to)) no('Pick who to talk to.', 'invalid'); if (!usLive(b) || (to === 'other' && b.stage === 'president')) no('That step has passed.', 'stale'); if (b.asks[to] >= (to === 'other' ? 3 : 2)) no('You have made your case there as often as they will listen.', 'limit'); spend(s, 1); b.asks[to]++; learn(s, 'negotiation', 0.4);
  return to === 'other' ? `You crossed the building to the ${usName(far(c))}. A few more members know the bill now.` : `The White House took the meeting. President ${last(president(s, s.day).name)}’s staff wrote things down.`;
}
const last = (n: string) => n.split(' ').at(-1)!;
export function dropUs(s: GameState, id: string): string { const b = billOf(s, id); if (!usLive(b)) no('That bill is already finished.', 'stale'); end(s, b, 'You withdrew it.'); return 'Bill withdrawn.'; }
function end(s: GameState, b: UsBill, why: string) { b.stage = 'dead'; b.note = why; note(s, 'bad', `${billName(b)} is dead. ${why}`); drop(s, `us-bill:${b.id}`); }
/** The game's own odds for the steps you cannot count vote by vote. */
export function usOdds(s: GameState, b: UsBill, step: 'committee' | 'other' | 'president'): number {
  const c = s.congress!, x = billAsk(b), seats = usRules(s, c.chamber).seats, here = !!c.panel && PANELS[c.panel].themes.includes(b.theme), lead = c.blocs.find((g) => g.id === (c.majority[mine(c)] === 'Democratic' ? 'd-us-lead' : 'r-us-lead'))!;
  if (step === 'committee') return clamp(((usExpected(s, x) - usNeeded(c)) / seats) * 4 + 0.5 + (here ? 0.14 + c.rank * 0.08 : 0) + (inMajority(s) ? 0.08 : -0.1) + lead.tie * 0.3, 0.05, 0.92);
  if (step === 'other') { const k = far(c), half = { ...x, moved: Object.fromEntries(Object.entries(b.moved).map(([g, v]) => [g, v * 0.3])) }, ask = k === 'house' ? 218 : 60, all = k === 'house' ? 435 : 100; return clamp(((usCount(s, half, k, false) - ask) / all) * 5 + 0.42 + b.asks.other * 0.09 + c.rank * 0.03 + Math.max(0, c.name - 20) * 0.002, 0.05, 0.85); }
  const p = president(s, s.day); return clamp(0.78 - apart(p.position, approachOf(b.theme, b.approach)!.position) * 0.42 + (partyOf(s) === p.party ? 0.12 : b.partner ? 0.02 : -0.08) + c.president.tie * 0.4 + b.asks.president * 0.08 + b.extras.length * 0.02, 0.05, 0.93);
}
const HOME: Partial<Record<IssueId, { key: Exclude<StateMark, 'jobs'>; by: number }>> = { roads: { key: 'roads', by: 2.5 }, housing: { key: 'affordability', by: 2 }, storm: { key: 'stormwater', by: 2.5 }, safety: { key: 'safety', by: 2 }, transit: { key: 'congestion', by: -2 }, parks: { key: 'parks', by: 2.5 } };
/** What a new national law does at home. */
function felt(s: GameState, theme: string, k: number, causeId: string) { const t = THEME[theme]!, h = HOME[t.issue]; if (h) { for (const r of districtNow(s)) s.pendingEffects.push({ day: s.day + 150, type: 'area', key: h.key, areaId: r.id, amount: h.by * k, label: `The law on ${subject(t.id)}`, causeId }); } else if (t.issue === 'growth') s.economy.growth += 0.0025 * k; else s.economy.confidence = clamp(s.economy.confidence + 4 * k, 0, 100); }
function becomeLaw(s: GameState, b: UsBill, how: string) {
  const c = s.congress!, a = approachOf(b.theme, b.approach)!, t = THEME[b.theme]!, k = strength(b.extras, b.partner), ev = record(s, { kind: 'law', title: `Your bill is now the law of the land. ${billName(b)}`, detail: `${how} ${a.upside} ${a.downside}`, importance: 3 }); b.stage = 'law'; b.note = how; c.laws.push({ theme: b.theme, approach: b.approach, day: s.day, mine: true });
  shiftOpinion(s, null, 0.04 * k, `You passed a national law on ${subject(t.id)}`, ev.id); shiftOpinion(s, null, 0.055 * k, `The new law: ${a.label.replace(/^./, (z) => z.toLowerCase())}`, ev.id, a.likes); settleStance(s, b.theme, b.approach, ev.id); felt(s, b.theme, k, ev.id); if (t.issue === 'taxes' && a.position.tax > 0.4) c.taxed++;
  up(c, 'name', 9 * k); up(c, 'party', (b.partner ? 2 : 5)); learn(s, 'negotiation', 3); learn(s, 'administration', 1.5); note(s, 'good', `Signed into law: ${billName(b)}`); news(s, 'prairie', `${s.player.name}’s bill becomes national law`, `${a.detail} ${a.downside}`, ev.id); s.careerLog.push({ day: s.day, text: `Passed a national law on ${subject(t.id)}` }); interrupt(s, 'result', 'Your bill is the law of the land', `${billName(b)}. ${how}`, `us-bill:${b.id}`);
}
function stepBill(s: GameState, b: UsBill) {
  const c = s.congress!, lost = (why: string) => { end(s, b, why); record(s, { kind: 'bill', title: `Your bill fails. ${billName(b)}`, detail: why, importance: 2 }); interrupt(s, 'result', 'Your bill has died', `${billName(b)}. ${why}`, `us-bill:${b.id}`); }, on = (stage: UsBill['stage'], days: number, title: string, text: string) => { b.stage = stage; b.day = s.day + days; note(s, 'good', title); interrupt(s, 'result', title, `${billName(b)}. ${text}`, `us-bill:${b.id}`); };
  // Nothing moves while everyone is at home.
  if (b.stage !== 'president' && !inWashington(s.day)) { b.day = s.day + 1; return; } const p = president(s, s.day);
  if (b.stage === 'committee') { if (roll(s.rng, ST) < usOdds(s, b, 'committee')) on('floor', STEP, 'Your bill leaves committee', `The full ${usName(mine(c))} votes ${fmtDate(s.day + STEP)}. Count your votes.`); else lost('The committee never brought it to a vote.'); }
  else if (b.stage === 'floor') { b.tally = rollCall(s, billAsk(b), true); const v = b.tally, how = `${v.yes} to ${v.no}`; if (v.passed) { up(c, 'name', 3); on('other', STEP + 8, `Your bill passes the ${usName(mine(c))}, ${how}`, `The ${usName(far(c))} takes it up next.`); } else lost(c.chamber === 'us-senate' && v.yes > 50 ? `It had a majority, ${how}, but most bills need 60 votes in the Senate.` : `It lost on the floor, ${how}. It needed ${v.needed}.`); }
  else if (b.stage === 'other') { if (roll(s.rng, ST) < usOdds(s, b, 'other')) on('president', 10, `The ${usName(far(c))} passes your bill`, 'It goes to the president next.'); else lost(`It never got a vote in the ${usName(far(c))}.`); }
  else if (b.stage === 'president') { if (roll(s.rng, ST) < usOdds(s, b, 'president')) becomeLaw(s, b, `President ${last(p.name)} signed it.`); else if (b.tally && b.tally.yes / usRules(s, c.chamber).seats >= 2 / 3) { c.president.tie = clamp(c.president.tie - 0.1, -1, 1); becomeLaw(s, b, `President ${last(p.name)} vetoed it, and Congress overrode the veto.`); } else lost(`President ${last(p.name)} vetoed it.`); }
}

// ---- Other people's bills
function callVote(s: GameState) {
  const c = s.congress!, k = mine(c), used = [...c.votes.slice(0, 5).map((v) => v.theme), ...c.bills.filter(usLive).map((b) => b.theme)], owed = c.blocs.filter((b) => b.owed && !c.votes.some((v) => v.owed && v.sponsor === b.id && !v.tally)), free = usThemes.filter((t) => !used.includes(t.id)), theme = pick(s.rng, ST, free.length ? free : usThemes), top = c.blocs.filter((b) => def(b).party === c.majority[k]);
  const g = pick(s.rng, ST, owed.length ? owed : roll(s.rng, ST) < 0.78 ? top : c.blocs), a = [...theme.approaches].sort((x, y) => apart(x.position, def(g).position) - apart(y.position, def(g).position))[0]!, v: UsVote = { id: newId(s, 'usvote'), theme: theme.id, approach: a.id, sponsor: g.id, opened: s.day, day: s.day + 11, lift: 0, aye: null, owed: owed.length > 0, there: false, held: null, tally: null, note: '' };
  // Leaders bring what they think they can pass, or come close to passing.
  const goal = usNeeded(c) + usRules(s, c.chamber).seats * normal(s.rng, ST, 0.005, 0.03); while (usExpected(s, voteOf(v)) < goal && v.lift < 0.6) v.lift = Math.round((v.lift + 0.01) * 100) / 100;
  c.votes.unshift(v); c.votes.length = Math.min(c.votes.length, 14); c.nextVote = s.day + int(s.rng, ST, 21, 29); interrupt(s, 'notice', v.owed ? `${g.leader} asks for the vote you promised` : `Vote ahead: ${subject(theme.id)}`, `${a.label}. The ${usName(k)} votes ${fmtDate(v.day)}.`, `us-vote:${v.id}`);
}
const voteBy = (s: GameState, id: string): UsVote => { const v = need(s).votes.find((x) => x.id === id); return v && !v.tally ? v : no('That vote is over.', 'stale'); };
export function castUs(s: GameState, id: string, aye: boolean): string { const v = voteBy(s, id); if (typeof aye !== 'boolean') no('Vote yes or no.', 'invalid'); if (v.held === 'won' && !aye) no('You gave your word for the project money.', 'unavailable'); v.aye = aye; drop(s, `us-vote:${id}`); return `You will vote ${aye ? 'yes' : 'no'} on ${fmtDate(v.day)}. You can change your mind until then.`; }
/** Chance that you miss a vote you did not promise to be there for. */
export const missOdds = (s: GameState) => { const r = s.congress!.rhythm; return r === 'washington' ? 0 : r === 'split' ? 0.1 : 0.4; };
export function beThere(s: GameState, id: string): string { const v = voteBy(s, id); if (v.there || !missOdds(s)) no('You will be there.', 'invalid'); spend(s, 1); v.there = true; return 'Your staff booked the early flight. You will be on the floor.'; }
/** Close enough that one vote is worth something. */
export const isClose = (s: GameState, v: UsVote) => Math.abs(usExpected(s, voteOf(v)) - usNeeded(s.congress!)) < usRules(s, s.congress!.chamber).seats * 0.028;
export function whyNoHold(s: GameState, v: UsVote): string | null { const c = s.congress!; return v.tally ? 'That vote is over.' : v.held ? 'They already gave you their answer.' : v.owed ? 'You promised this vote.' : v.aye !== null ? 'You already said how you will vote.' : c.holds >= HOLDS ? 'You have done this twice this year. They stopped calling back.' : !isClose(s, v) ? 'They do not need your vote. It is not close.' : null; }
export const holdOdds = (s: GameState) => { const c = s.congress!; return clamp(0.34 + skill(s, 'negotiation') * 0.35 + c.rank * 0.05 + (c.party - 50) * 0.002, 0.1, 0.85); };
export const holdPrize = (s: GameState): Money => round((yearMoney(s) / FED_YEAR) * 2);
export function holdOut(s: GameState, id: string): string {
  const c = need(s), v = voteBy(s, id), why = whyNoHold(s, v); if (why) no(why); spend(s, 1); c.holds++; const g = c.blocs.find((b) => b.id === v.sponsor)!; learn(s, 'negotiation', 1);
  if (roll(s.rng, ST) < holdOdds(s)) { const n = holdPrize(s); v.held = 'won'; v.aye = true; c.works.left += n; up(c, 'party', -3); drop(s, `us-vote:${id}`); note(s, 'good', `You held out and won ${money(n)} for home`); record(s, { kind: 'congress', title: 'You hold out for something for home', detail: `Leaders added ${money(n)} in projects to get your vote.`, importance: 2 }); return `They blinked. ${money(n)} in projects for home, and you vote yes.`; }
  v.held = 'lost'; up(c, 'party', -7); g.tie = clamp(g.tie - 0.1, -1, 1); return `${g.leader} found the vote somewhere else. You can still vote how you like.`;
}
function settleVote(s: GameState, v: UsVote) {
  const c = s.congress!, g = c.blocs.find((b) => b.id === v.sponsor)!, a = approachOf(v.theme, v.approach)!, t = THEME[v.theme]!, line = partyLine(s, v), home = homeFeel(s, v.theme, v.approach), gone = v.aye !== null && !v.there && v.held !== 'won' && roll(s.rng, ST) < missOdds(s); drop(s, `us-vote:${v.id}`); if (gone) v.aye = null; v.tally = rollCall(s, voteOf(v), v.aye === true); const sum = `${v.tally.passed ? 'Passed' : 'Failed'}, ${v.tally.yes} to ${v.tally.no}.`; v.note = gone ? 'You were at home and missed it.' : v.aye === null ? 'You never said how you would vote.' : '';
  const ev = record(s, { kind: 'vote', title: `${v.aye === null ? 'You missed the vote' : v.aye ? 'You vote yes' : 'You vote no'}: ${subject(t.id)}`, detail: `${a.label}. ${sum}`, importance: 2 }); note(s, v.aye === null ? 'bad' : 'plain', `${t.name}: ${sum}`);
  if (v.aye === null) { c.missed++; shiftOpinion(s, null, -0.018, 'You missed a vote in Congress', ev.id); up(c, 'party', -2); if (gone) interrupt(s, 'result', 'You missed a vote', `${t.name}. ${sum} Your flight was late.`, `us-vote:${v.id}`); }
  else {
    shiftOpinion(s, null, v.aye ? 0.02 : -0.012, `Your vote on ${subject(t.id)}`, ev.id, a.likes); shiftOpinion(s, null, (v.aye ? 1 : -1) * home * 0.022, home > 0 === v.aye ? 'You voted the way home wanted' : 'You voted against home', ev.id);
    if (line !== null) { const with_ = line === v.aye; up(c, 'party', (with_ ? 1.6 : -4.5)); if (!with_) { up(c, 'name', 1.5); note(s, 'plain', 'You broke with your party'); } }
    if (v.aye && t.issue === 'taxes' && a.position.tax > 0.4) c.taxed++; if (v.aye) { settleStance(s, v.theme, v.approach, ev.id); } else if (s.stances[v.theme] === v.approach) { shiftOpinion(s, null, -0.035, `You voted against your own position on ${subject(t.id)}`, ev.id); s.player.skills.trust = clamp(s.player.skills.trust - 2, 0, 100); }
  }
  if (v.tally.passed) { c.laws.push({ theme: v.theme, approach: v.approach, day: s.day, mine: false }); if (c.laws.length > 120) c.laws.splice(0, c.laws.length - 120); felt(s, v.theme, 0.25, ev.id); }
  if (v.owed) { g.owed = false; if (v.aye) { g.tie = clamp(g.tie + 0.1, -1, 1); note(s, 'good', `You kept your word to the ${groupName(g)}`); } else { g.tie = clamp(g.tie - 0.35, -1, 1); for (const b of c.blocs) if (b !== g) b.tie = clamp(b.tie - 0.05, -1, 1); record(s, { kind: 'promise', title: `You broke your word to the ${groupName(g)}`, detail: 'Every group noticed. Trades will be harder.', causes: [ev.id], importance: 2 }); interrupt(s, 'result', 'A broken promise', `${g.leader} is telling everyone.`, `us-bloc:${g.id}`); } } else if (v.aye !== null) g.tie = clamp(g.tie + (v.aye ? 0.04 : -0.025), -1, 1);
}

// ---- The yearly spending bill, and shutdowns
/** Money you can place in a normal year. An estimate from the people you speak for. */
export const yearMoney = (s: GameState): Money => { const c = s.congress!, st = stateMap(placeOf(s).state)!, pop = c.chamber === 'us-house' ? st.pop / HOUSE_SEATS[placeOf(s).state]! : st.pop; return round(pop * 6 * FED_YEAR * s.economy.costIndex); };
const round = (n: number) => Math.round(n / 1e5) * 1e5;
/** Part of a normal year's money that you can expect, by how you ask. */
export function spendShare(s: GameState, press: PressId): number { const c = s.congress!; return clamp(0.62 + (inMajority(s) ? 0.12 : 0) + c.rank * 0.08 + (c.panel === 'money' ? 0.2 : 0) + (c.party - 50) * 0.004 + (press === 'trade' ? 0.24 : press === 'public' ? 0.05 + (c.touch - 50) * 0.006 : 0), 0.25, 1.7); }
export function askSpending(s: GameState, press: PressId): string {
  const c = need(s), b = c.spending; if (!b || b.stage !== 'open') return no('The spending bill is not being written right now.'); if (b.press) no('Your requests are already in.', 'limit'); if (!['quiet', 'trade', 'public'].includes(press)) no('Pick how to ask.', 'invalid'); const lead = c.blocs.find((g) => g.id === (c.majority[mine(c)] === 'Democratic' ? 'd-us-lead' : 'r-us-lead'))!;
  if (press === 'trade') { if (lead.owed) no('You already owe the leaders a vote.', 'limit'); lead.owed = true; } if (press === 'public') { up(c, 'party', -2); learn(s, 'speaking', 0.8); } b.press = press; drop(s, 'us-spend'); return `Your requests are in, worth about ${money(round(yearMoney(s) * spendShare(s, press)))}. The bill is due ${fmtDate(b.day)}.`;
}
/** Chance that both parties agree in time. */
export const shutRisk = (s: GameState) => { const c = s.congress!, p = president(s, s.day).party, split = [c.majority.house, c.majority.senate].filter((x) => x !== p).length; return split === 0 ? 0.12 : split === 1 ? 0.34 : 0.42; };
function dueSpending(s: GameState) {
  const c = s.congress!, b = c.spending!; if (roll(s.rng, ST) >= shutRisk(s)) return settleSpending(s, 'It passed on the last night, as usual.');
  b.stage = 'shut'; b.since = s.day; b.day = s.day + 7; drop(s, 'us-spend'); const ev = record(s, { kind: 'congress', title: 'The government shuts down', detail: 'Congress missed its own deadline. Parks close and paychecks stop.', importance: 3 }); news(s, 'prairie', ev.title, ev.detail, ev.id); note(s, 'bad', 'The government shut down'); interrupt(s, 'emergency', 'The government shuts down', 'Parks close and paychecks stop. Work on a deal, or stand with your side.', 'us-spend');
}
export function standShut(s: GameState, stand: 'deal' | 'fight'): string {
  const c = need(s), b = c.spending; if (b?.stage !== 'shut') return no('The government is open.', 'stale'); if (b.stand) no('You have already picked your side.', 'limit'); if (!['deal', 'fight'].includes(stand)) no('Pick where you stand.', 'invalid'); spend(s, stand === 'deal' ? 2 : 1); b.stand = stand; drop(s, 'us-spend');
  if (stand === 'deal') { up(c, 'party', -5); up(c, 'name', 4); shiftOpinion(s, null, 0.02, 'You worked to reopen the government'); for (const g of c.blocs) if (g.id.endsWith('-mid')) g.tie = clamp(g.tie + 0.1, -1, 1); learn(s, 'negotiation', 1.5); return 'Eight of you met in a room with bad coffee and a whiteboard. Your own side is not pleased.'; }
  up(c, 'party', 6); up(c, 'name', 2); shiftOpinion(s, null, -0.012, 'You held out while the government was shut'); return 'You gave the speech your side wanted. The parks are still closed.';
}
function dailyShut(s: GameState) { const c = s.congress!, b = c.spending!; if (s.day < b.day) return; b.day = s.day + 7; const weeks = (s.day - b.since!) / 7; shiftOpinion(s, null, -0.008, 'The government is still shut'); if (roll(s.rng, ST) < 0.2 + weeks * 0.12 + (b.stand === 'deal' ? 0.25 : b.stand === 'fight' ? -0.08 : 0)) { if (b.stand === 'deal') { up(c, 'name', 3); shiftOpinion(s, null, 0.02, 'Your deal reopened the government'); } settleSpending(s, `The government reopened after ${Math.round(weeks)} ${Math.round(weeks) === 1 ? 'week' : 'weeks'}${b.stand === 'deal' ? ', with your deal' : ''}.`); } }
function settleSpending(s: GameState, how: string) {
  const c = s.congress!, b = c.spending!, k = spendShare(s, b.press ?? 'quiet') * (b.press ? 1 : 0.7) * (0.9 + roll(s.rng, ST) * 0.2), n = round(yearMoney(s) * k); b.stage = 'done'; b.share = Math.round(k * 100) / 100; b.note = `${how} You have ${money(n)} in projects to place at home.`; c.works.left = Math.min(c.works.left, yearMoney(s)) + n; drop(s, 'us-spend');
  const ev = record(s, { kind: 'congress', title: 'The spending bill passes', detail: b.note, importance: 2 }); shiftOpinion(s, null, 0.008 * k, 'You brought home project money', ev.id); note(s, 'good', `${money(n)} in projects for home`); interrupt(s, 'result', 'Project money for home', b.note, 'us-works');
}

// ---- Hearings
const newHearing = (s: GameState) => {
  const c = s.congress!, list = Object.entries(TOPICS).filter(([, t]) => t.panel === c.panel).map(([id]) => id), topic = list[(c.hearings + Math.floor(peek(s.seed, 'topic') * 2)) % list.length]!, tells: string[] = [], keys = Object.keys(TELLS); while (tells.length < 3) { const x = pick(s.rng, ST, keys); if (!tells.includes(x)) tells.push(x); }
  c.hearing = { id: newId(s, 'hearing'), topic, witness: personName(s), portrait: int(s.rng, ST, 0, 11), opened: s.day, day: s.day + 12, rounds: tells.map((tell) => ({ tell, way: null })) }; interrupt(s, 'notice', `Hearing: ${TOPICS[topic]!.title.replace(/^(The|What|Why|Four|Nine|Boots|Veterans|Checks) /, (x) => x.toLowerCase())}`, `Your committee has a witness and you have three questions. Ask them by ${fmtDate(s.day + 12)}.`, 'hearing');
};
export const hits = (h: NonNullable<Congress['hearing']>) => h.rounds.filter((r) => r.way !== null && TELLS[r.tell]!.way === r.way).length;
export function askWitness(s: GameState, way: HearingWay): string {
  const c = need(s), h = c.hearing; if (!h) return no('There is no hearing today.', 'stale'); if (!Object.hasOwn(WAYS, way)) no('Pick how to ask.', 'invalid'); const r = h.rounds.find((x) => x.way === null); if (!r) return no('The hearing is over.', 'stale'); if (h.rounds.every((x) => x.way === null)) spend(s, 1); r.way = way; const hit = TELLS[r.tell]!.way === way, done = h.rounds.every((x) => x.way !== null);
  const said = hit ? { facts: 'You read their own number back to them. The room goes quiet.', press: '“Yes or no,” you say. After a long wait, they say it.', listen: 'You wait. Then they tell the truth, all of it.' }[way] : { facts: 'The number was right. You lose a minute to arithmetic.', press: 'You push, and the room feels sorry for them.', listen: 'You wait, and they use up your time.' }[way]; if (done) closeHearing(s); return said;
}
function closeHearing(s: GameState) {
  const c = s.congress!, h = c.hearing!, n = hits(h), t = TOPICS[h.topic]!, asked = h.rounds.some((r) => r.way !== null); c.hearing = null; c.nextHearing = s.day + int(s.rng, ST, 95, 140); drop(s, 'hearing'); c.hearings++;
  if (!asked) { up(c, 'party', -2); up(c, 'name', -1); note(s, 'bad', 'You skipped a hearing'); record(s, { kind: 'congress', title: `You skipped the hearing. ${t.title}`, detail: 'Your chair sat empty on camera.' }); return; }
  up(c, 'name', [0, 1.5, 4, 8][n]! * (1 + c.rank * 0.15)); up(c, 'party', n); learn(s, 'speaking', 0.6 * n + 0.3); if (n > 1) shiftOpinion(s, null, 0.006 * n, 'Your questions at a hearing'); const text = ['A long afternoon for everyone.', 'One good question, and the news used it.', 'Two clean hits. The clip is going around.', 'Three for three. The whole country has seen it.'][n]!;
  const ev = record(s, { kind: 'congress', title: `Hearing: ${t.title}`, detail: text, importance: 2 }); note(s, n > 1 ? 'good' : 'plain', text); if (n > 1) news(s, 'prairie', `${s.player.name} corners a witness`, `${t.title}. ${text}`, ev.id);
}

// ---- Projects on the state map
export const fedCost = (s: GameState, w: FedWork): Money => round((yearMoney(s) / FED_YEAR) * w.cost);
export const fedIn = (c: Congress, areaId: string) => c.works.built.filter((b) => b.areaId === areaId);
export const fedSites = (c: Congress, areaId: string) => Array.from({ length: FED_SITES }, (_, i) => i).filter((i) => !fedIn(c, areaId).some((b) => b.slot === i));
export const fedPaired = (c: Congress, kind: string, areaId: string) => fedIn(c, areaId).some((b) => b.open && b.kind === FED_WORK[kind]!.pair);
export const fedName = (b: Building) => b.named ?? FED_WORK[b.kind]!.name;
export function whyNoFed(s: GameState, kind: string, areaId: string): string | null {
  const c = usDesk(s), w = FED_WORK[kind]; if (!c) return 'Only a member of Congress can do this.'; if (!w) return 'Pick something from the list.'; if (!c.district.includes(areaId)) return 'This region is outside your district.'; if (fedIn(c, areaId).some((b) => b.kind === kind)) return 'This region already has one.'; if (!fedSites(c, areaId).length) return 'Every site here is taken.';
  const n = fedCost(s, w); return c.works.left < n ? `Costs ${money(n)}. You have ${money(c.works.left)}. More comes with the spending bill each fall.` : null;
}
const answered = (s: GameState, areaId: string, kind: string, ev: string) => { const c = s.congress!, a = c.works.ask; if (!a || a.areaId !== areaId || a.kind !== kind) return ''; c.works.ask = null; shiftOpinion(s, areaId, 0.035, 'You brought the region what it asked for', ev); s.powers.clout = Math.max(s.powers.clout, Math.min(10, s.powers.clout + 1)); up(c, 'touch', 4); drop(s, 'us-works'); return ' They asked for this one, and you earn 1 clout.'; };
export function buildFed(s: GameState, kind: string, areaId: string, slot: number): string {
  const c = need(s), why = whyNoFed(s, kind, areaId); if (why) no(why); if (!fedSites(c, areaId).includes(slot)) no('That site is taken.', 'invalid'); const w = FED_WORK[kind]!, cost = fedCost(s, w), where = areaName(s, areaId); c.works.left -= cost;
  const ev = record(s, { kind: 'works', title: `Federal money for ${where}: ${w.name.toLowerCase()}`, detail: w.about, areaIds: [areaId], importance: 2 }); c.works.built.push({ id: `fed-${s.nextId++}`, kind, areaId, slot, level: 1, started: s.day, opens: s.day + w.days, open: false, cost, named: null }); up(c, 'touch', 2); shiftOpinion(s, areaId, 0.012, `Work starts on ${w.a}`, ev.id);
  for (const b of c.blocs) if (def(b).cares.some((i) => w.likes.includes(i))) b.tie = clamp(b.tie + 0.015, -1, 1); return `${w.name} started in the ${where} region. It opens in ${w.days} days.${answered(s, areaId, kind, ev.id)}`;
}
/** Each new wing costs more than the last one. */
export const TOP = 3, growCost = (s: GameState, b: Building): Money => round(fedCost(s, FED_WORK[b.kind]!) * GROW * b.level);
export function whyNoGrow(s: GameState, b: Building): string | null { const c = usDesk(s); if (!c) return 'Only a member of Congress can do this.'; if (!c.district.includes(b.areaId)) return 'This region is outside your district.'; if (!b.open) return 'Wait until it opens.'; if (b.level >= TOP) return 'It is as big as it gets.'; const n = growCost(s, b); return c.works.left < n ? `Costs ${money(n)}. You have ${money(c.works.left)}.` : null; }
export function growFed(s: GameState, id: string): string { const c = need(s), b = c.works.built.find((x) => x.id === id) ?? no('That project is not there.', 'not-found'), why = whyNoGrow(s, b); if (why) no(why); const w = FED_WORK[b.kind]!; c.works.left -= growCost(s, b); Object.assign(b, { level: b.level + 1, open: false, opens: s.day + Math.round(w.days * 0.6) }); shiftOpinion(s, b.areaId, 0.01, `${w.name} is growing`); return `Crews are back. The new wing opens ${fmtDate(b.opens)}.`; }
function openFed(s: GameState, b: Building) {
  const c = s.congress!, w = FED_WORK[b.kind]!, k = (fedPaired(c, b.kind, b.areaId) ? 1.4 : 1) * (b.level > 1 ? 0.7 : 1), r = area(s, b.areaId), where = areaName(s, b.areaId); b.open = true; for (const [m, n] of Object.entries(w.does) as [StateMark, number][]) if (m === 'jobs') r.jobs += Math.round((n * k * r.pop) / 100_000); else r[m] = clamp(r[m] + n * k, 0, 100);
  const ev = record(s, { kind: 'works', title: `${b.level > 1 ? 'Now bigger' : 'Now open'}: ${w.name}, ${where} region`, detail: w.opens, areaIds: [b.areaId], importance: 2 }); shiftOpinion(s, b.areaId, 0.035 * k, `${w.name} opened`, ev.id); news(s, 'prairie', ev.title, `${w.opens}${k > 1 ? ` ${w.pairNote}` : ''}`, ev.id, [b.areaId]); if (c.seated && !b.named) interrupt(s, 'result', `${w.name} opens near ${where}`, `${w.opens} Cut the ribbon and give it a name.`, `us-work:${b.id}`);
}
export function fedNames(s: GameState, b: Building): { id: NameChoice; label: string; about: string }[] {
  const title = FED_WORK[b.kind]!.name.replace(/ \w/g, (x) => x.toUpperCase()), at = (k: string, l: string[]) => l[Math.floor(peek(s.seed, `fed/${b.id}/${k}`) * l.length)], hero = `${at('f', FIRST)} ${at('l', LAST)}`;
  return [{ id: 'local', label: `The ${hero} ${title}`, about: 'For a nurse who came home from the war and kept working. The region approves.' }, { id: 'you', label: `The ${s.player.name.trim().split(' ').at(-1)} ${title}`, about: 'The country learns your name. Your colleagues learn it too.' }, { id: 'sponsor', label: `The President ${last(president(s, s.day).name)} ${title}`, about: 'The White House sends a very nice photograph, and remembers.' }];
}
export function nameFed(s: GameState, id: string, name: NameChoice): string {
  const c = need(s), b = c.works.built.find((x) => x.id === id) ?? no('That project is not there.', 'not-found'), n = fedNames(s, b).find((x) => x.id === name) ?? no('Pick one of the names.', 'invalid'); if (b.named) no('It already has a name.'); if (!b.open) no('Wait for the ribbon.'); b.named = n.label; up(c, 'touch', 3);
  if (name === 'local') shiftOpinion(s, b.areaId, 0.025, `${n.label} named`); else if (name === 'you') { up(c, 'name', 2.5); for (const g of c.blocs) g.tie = clamp(g.tie - 0.015, -1, 1); } else { c.president.tie = clamp(c.president.tie + 0.15, -1, 1); shiftOpinion(s, b.areaId, (area(s, b.areaId).lean.tax > 0) === (president(s, s.day).party === 'Democratic') ? 0.008 : -0.015, 'The president’s name on a local project'); } drop(s, `us-work:${b.id}`); return `${n.label} it is.`;
}
export function fedWorth(s: GameState, w: FedWork, areaId: string): number { const c = s.congress!, a = area(s, areaId); let n = 0; for (const [m, v] of Object.entries(w.does) as [StateMark, number][]) n += m === 'jobs' ? v / 80 : m === 'congestion' ? (-v * a.congestion) / 55 : (v * (100 - a[m])) / 40; return n * (fedPaired(c, w.id, areaId) ? 1.4 : 1) * (fedIn(c, areaId).length ? 0.8 : 1) * (0.7 + (a.pop / districtNow(s).reduce((x, r) => x + r.pop, 0)) * 0.6); }
export function fedTip(s: GameState): { text: string; kind?: string; areaId?: string; link?: string } | null {
  const c = usDesk(s); if (!c) return null; const rib = c.works.built.find((b) => b.open && !b.named); if (rib) return { text: `The ${FED_WORK[rib.kind]!.name.toLowerCase()} near ${areaName(s, rib.areaId)} needs a name. I brought the big scissors.`, link: `us-work:${rib.id}` };
  const a = c.works.ask; if (a && !whyNoFed(s, a.kind, a.areaId)) return { text: `People around ${areaName(s, a.areaId)} have asked twice for ${FED_WORK[a.kind]!.a}.`, kind: a.kind, areaId: a.areaId };
  let top: { kind: string; areaId: string } | null = null, best = 0; for (const w of FED_WORKS) for (const r of c.district) { if (whyNoFed(s, w.id, r)) continue; const n = fedWorth(s, w, r) / Math.sqrt(w.cost); if (n > best) { best = n; top = { kind: w.id, areaId: r }; } } if (top) return { text: `The ${areaName(s, top.areaId)} region could use ${FED_WORK[top.kind]!.a}${fedPaired(c, top.kind, top.areaId) ? `. It goes well with the ${FED_WORK[FED_WORK[top.kind]!.pair]!.name.toLowerCase()}` : ''}.`, ...top };
  const g = c.works.built.find((b) => !whyNoGrow(s, b)); return g ? { text: `The ${FED_WORK[g.kind]!.name.toLowerCase()} near ${areaName(s, g.areaId)} is already full. It could use another wing.`, link: `us-work:${g.id}` } : null;
}
export const fedAskText = (s: GameState, a: StateAsk) => `Mayors around ${areaName(s, a.areaId)} want ${FED_WORK[a.kind]!.a}.`;
function dailyFed(s: GameState) {
  const c = s.congress!, w = c.works; for (const b of w.built) if (!b.open && s.day >= b.opens) openFed(s, b); if (!c.seated) return; const a = w.ask;
  if (a && (s.day >= a.due || !fedSites(c, a.areaId).length)) { w.ask = null; if (s.day >= a.due) { const ev = record(s, { kind: 'works', title: `You passed over the ${areaName(s, a.areaId)} region`, detail: `They asked for ${FED_WORK[a.kind]!.a} and waited.`, areaIds: [a.areaId] }); shiftOpinion(s, a.areaId, -0.04, ev.title, ev.id); } drop(s, 'us-works'); }
  if (!w.ask && s.day >= w.nextAsk) { w.nextAsk = s.day + int(s.rng, ST, 230, 320); const spots = c.district.filter((r) => fedSites(c, r).length); if (spots.length) { const areaId = pick(s.rng, ST, spots), list = FED_WORKS.filter((x) => !fedIn(c, areaId).some((b) => b.kind === x.id)).sort((x, y) => fedWorth(s, y, areaId) / Math.sqrt(y.cost) - fedWorth(s, x, areaId) / Math.sqrt(x.cost)).slice(0, 3); w.ask = { areaId, kind: pick(s.rng, ST, list).id, opened: s.day, due: s.day + 300 }; interrupt(s, 'notice', `The ${areaName(s, areaId)} region wants a word`, `${fedAskText(s, w.ask)} They will wait until ${fmtDate(w.ask.due)}.`, 'us-works'); } }
}

// ---- Life at home
/** What people in a region would think from daily life and from how often they see you. */
export function livedUs(s: GameState, a: AreaState, k: CohortId): number {
  const c = s.congress!, chief = president(s, s.day), me = partyOf(s), q: Record<IssueId, number> = { roads: (a.roads - 60) / 45, housing: (a.affordability - 50) / 45, safety: (a.safety - 70) / 45, taxes: -c.taxed * 0.04, growth: (s.economy.growth - 0.022) * 14 - (s.economy.unemployment - 0.036) * 8, parks: (a.parks - 60) / 45, storm: (a.stormwater - 56) / 60, transit: -(a.congestion - 52) / 45 };
  return clamp(-0.05 + ((c.touch - 50) / 100) * 0.42 + (Object.entries(COHORTS[k].issues) as [IssueId, number][]).reduce((n, [i, v]) => n + q[i] * v, 0) * 0.4 + (me === null ? 0 : (me === 'Democratic' ? 1 : -1) * a.lean.tax * 0.22) + (me === chief.party ? (s.economy.growth - 0.02) * 2 - 0.015 : 0), -0.7, 0.7);
}
/** Runs once a day. */
export function dailyUs(s: GameState) {
  const c = s.congress; if (!c) return; if (c.seated && !isCongress(s.office.id)) leaveUs(s); dailyFed(s); if (!c.seated || !isCongress(s.office.id)) return; const { y, m, d, dow } = parts(s.day), chief = president(s, s.day), jan3 = m === 1 && d === 3; c.served[c.chamber]++;
  if (chief.name !== c.president.name) { c.president = { name: chief.name, tie: chief.party === partyOf(s) ? 0.12 : -0.1 }; const ev = record(s, { kind: 'world', title: `President ${chief.name} is sworn in`, detail: `A ${chief.party === 'Democratic' ? 'Democrat' : 'Republican'} holds the White House.`, importance: 2 }); news(s, 'prairie', ev.title, ev.detail, ev.id); note(s, 'plain', ev.title); }
  if (jan3) {
    if (y % 2 === 1 && s.day !== s.office.since) { for (const b of c.bills) if (usLive(b)) end(s, b, 'It ran out of time when the new Congress began.'); elect(s, c.chamber, y - 1); }
    if (s.day !== s.office.since) { c.filed = 0; c.holds = 0; promote(s); for (const b of c.blocs) b.tie *= 0.95; const p = partyOf(s); interrupt(s, 'result', y % 2 === 1 ? 'A new Congress opens' : 'Congress is back', `${y % 2 === 1 ? `${c.majority.house === c.majority.senate ? `${c.majority.house === 'Democratic' ? 'Democrats' : 'Republicans'} hold both chambers.` : 'Each party holds one chamber.'}${p ? ` You are in the ${inMajority(s) ? 'majority' : 'minority'}.` : ''} ` : ''}File up to ${MAX_US} bills this year.`, 'congress'); post(s, 'office', Math.max(0, budget(c.chamber) - s.finance.balances.office), 'Congressional office budget'); }
  }
  if (!c.panel && s.day === s.office.since + 21) { c.panel = pick(s.rng, ST, PANEL_IDS); note(s, 'plain', `Your party put you on ${PANELS[c.panel].name.toLowerCase()}`); drop(s, 'congress'); }
  for (const b of c.bills) if (usLive(b) && s.day >= b.day) stepBill(s, b); for (const v of c.votes) if (!v.tally && s.day >= v.day) settleVote(s, v); const here = inWashington(s.day);
  if (here && inWashington(s.day + 11) && s.day >= c.nextVote) callVote(s); if (c.hearing && s.day >= c.hearing.day) closeHearing(s); if (here && c.panel && !c.hearing && s.day >= c.nextHearing) newHearing(s);
  if (m === 6 && d === 10) { c.spending = { year: y, day: toDay(y, 9, 30), press: null, stage: 'open', since: null, stand: null, share: null, note: '' }; interrupt(s, 'notice', 'The yearly spending bill is being written', 'Send in your projects for home, and choose how hard to push.', 'us-spend'); }
  if (c.spending?.stage === 'open' && s.day >= c.spending.day) dueSpending(s); else if (c.spending?.stage === 'shut') dailyShut(s);
  if (dow === 1) { c.touch = clamp(c.touch + (c.rhythm === 'washington' ? -1.1 : c.rhythm === 'home' ? 1.3 : (52 - c.touch) * 0.03) * (here ? 1 : 0.4) + (here ? 0 : 0.7) - (c.touch - 50) * 0.012, 0, 100); up(c, 'party', (45 - c.party) * 0.006 + (here ? (c.rhythm === 'washington' ? 0.28 : c.rhythm === 'home' ? -0.22 : 0) : 0)); c.name = clamp(c.name - c.name * 0.003, 0, 100); }
  if (d === 1) monthly(s);
}
/** Regions keep changing while someone else runs the state. */
function monthly(s: GameState) { for (const r of s.gov!.regions) { r.roads = clamp(r.roads + (60 - r.roads) * 0.004, 0, 100); r.congestion = clamp(r.congestion + 0.02, 5, 98); r.pop = Math.round(r.pop * 1.0004); r.households = Math.round(r.pop / 2.6); r.jobs = Math.round(r.jobs * (1 + (s.economy.growth * 0.45) / 12)); } }
/** How far your name travels, for the next race. */
export const nationalName = (s: GameState) => s.congress?.name ?? 0;
