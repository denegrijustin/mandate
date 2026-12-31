import type { Candidate, Contest, ElectionNight, ElectionRecord, GameState, Party, PrecinctResult, Race, Run, RunGroup, StateTally } from './types.ts';
import { EngineError } from './types.ts';
import { pres } from './president.ts';
import { overallApproval } from './opinion.ts';
import { ALL_DELEGATES, BALLOT_BY, calendar, CLOSES, CODES, conventionDay, countDay, DEBATE_WAYS, delegatesOf, ELECTORS, FLOOR_ASKS, FOUND, JOBS, MAJORITY, MATES, OPENINGS, RHYTHM, RIVAL_NOW, RIVALS, SCANDAL, SPEECHES, swearIn, TO_WIN, winnerTakesAll, type DebateWay, type Rhythm, type SpeechId } from './content/run.ts';
import { BACKGROUNDS } from './content/scenario.ts';
import { codeOf, freshNation, isUs, leanOf, NATION_IDS, nationLean, samePart, stateName, usId } from './nation.ts';
import { areaName, campCash, campScale, placeOf } from './place.ts';
import { DIFF, interrupt, learn, money, news, newId, pct, post, record, skill, staffEffect } from './core.ts';
import { clamp, int, normal, peek, peekNormal, pick, roll } from './rng.ts';
import { fmtDate, generalDay, isState, parts, toDay } from './calendar.ts';
import { mood, nationalName, president } from './congress.ts';
import { stanceAppeal, rivalStances } from './agenda.ts';
import { apportion, counted } from './election.ts';
import { reach } from './campaign.ts';
import { personName } from './people.ts';
import { block, foeWork, ground, push } from './field.ts';
import { startingFunds } from './assist.ts';
import { endCampaignStaff, openSeats, payroll, rememberInnerCircle } from './staffing.ts';
import { castFoe, opposes } from './cast.ts';

/** The run for president. It uses the same race, map, staff and money as every other campaign, and adds what only this one has:
 *  a primary season, a running mate, and a map of 538 electoral votes. */
const ST = 'run', SHOCK = 'votes';
const no = (text: string, code: 'invalid' | 'unavailable' | 'unauthorized' | 'not-found' | 'limit' | 'funds' = 'unavailable'): never => { throw new EngineError(code, text); };
export const onRun = (s: GameState) => s.race?.office === 'president' && !!s.run && !s.race.candidates[0]!.eliminated;
const need = (s: GameState): { r: Race; q: Run; me: Candidate } => (onRun(s) && s.day < s.race!.general ? { r: s.race!, q: s.run!, me: s.race!.candidates[0]! } : no('You need to be running for president.', 'unauthorized'));
const spend = (s: GameState, n: number) => { if (s.player.attention < n) no(n > 1 ? `This takes ${n} meetings. They reset on Monday.` : 'You have no meetings left this week. They reset on Monday.', 'limit'); s.player.attention -= n; };
const pay = (s: GameState, n: number, label: string) => { if (s.finance.balances.campaign < n) no(`This costs ${money(n)}. The campaign has ${money(s.finance.balances.campaign)}.`, 'funds'); post(s, 'campaign', -n, label); };
const side = (p: Party) => (p === 'Democratic' ? 1 : p === 'Republican' ? -1 : 0);
const live = (r: Race) => r.candidates.filter((c) => !c.eliminated);
const log = (r: Race, day: number, text: string) => { r.log.push({ day, text }); if (r.log.length > 120) r.log.splice(0, 20); };
export const homeCode = (s: GameState) => placeOf(s).state;
export const inPrimary = (s: GameState) => !!s.run && s.race?.office === 'president' && s.race.phase === 'primary';

// ---- Who is running
const RUNGS: ((s: GameState) => boolean)[] = [(s) => s.powers.held.some((x) => x === 'mayor' || x === 'council'), (s) => s.powers.held.some((x) => isState(x)), (s) => s.powers.held.includes('governor'), (s) => s.powers.held.some((x) => x === 'us-house' || x === 'us-senate')];
/** Steps of the ladder behind you, 0 to 4. */
export const rungs = (s: GameState) => RUNGS.filter((f) => f(s)).length;
export function skipsForRun(s: GameState): string[] {
  const [city, state, gov, us] = RUNGS.map((f) => f(s)), out: string[] = []; if (!city && !state) out.push('No local or state office behind you. Your story starts on the day you announce.'); if (!gov) out.push('Never governor. Voters wonder who would run the place.'); if (!us) out.push('Never in Congress. Few people outside your state know your name.'); return out;
}
/** The year of the next race that can still be entered. You announce the year before the vote. */
export const nextRunYear = (day: number) => { let y = parts(day).y; while (y % 4 !== 0 || day > runCloses(y)) y++; return y; };
export const runOpens = (year: number) => toDay(year - 1, 1, 2);
export const runCloses = (year: number) => toDay(year - 1, 11, 15);
/** The sitting president, when the law lets them run again. */
export function incumbent(s: GameState, year: number) { const p = president(s, toDay(year, 7, 1)); return s.pres && p.name === s.player.name ? null : year + 1 - p.since < 8 ? p : null; }
/** How well a state knows you, from the jobs you have held. */
function fame(s: GameState, code: string): number {
  const h = s.powers.held, o = s.office.id, home = code === homeCode(s), near = samePart(code, homeCode(s)), top = o === 'us-senate' || o === 'governor' ? 0.32 : h.includes('us-senate') || h.includes('governor') ? 0.27 : o === 'us-house' ? 0.2 : h.includes('us-house') ? 0.16 : o === 'mayor' ? 0.12 : h.length ? 0.1 : BACKGROUNDS[s.player.profession].known * 0.15;
  if (pres(s)) return 0.96; return clamp((s.pres ? 0.5 : 0) + top + nationalName(s) * 0.003 + s.elections.filter((e) => e.playerRan && e.office === 'president').length * 0.15 + (s.run ? 0.12 : 0) + (near ? 0.05 : 0) + (home ? 0.25 + top * 1.1 : 0), 0.05, 0.96);
}
const all = <T>(f: (id: string, code: string) => T) => Object.fromEntries(NATION_IDS.map((id) => [id, f(id, codeOf(id))])) as Record<string, T>;
function maker(s: GameState, party: Party, d: (typeof RIVALS)[number]): Candidate {
  const lvl = DIFF[s.difficulty].rival, home = pick(s.rng, ST, CODES.filter((c) => c !== homeCode(s) && c !== 'DC')), c: Candidate = {
    id: newId(s, 'cand'), name: personName(s), portrait: int(s.rng, ST, 0, 11), isPlayer: false, party, position: { tax: clamp((side(party) || 1) * clamp(0.34 + d.tax + normal(s.rng, ST, 0, 0.06), 0.04, 0.9), -1, 1), growth: clamp(normal(s.rng, ST, 0.1, 0.25), -1, 1) }, priorities: ['jobs', 'housing', 'safety'] as unknown as Candidate['priorities'], bio: `${d.bio}, ${stateName(home)}`, funds: Math.round(campCash(s, 24_000) * d.funds * lvl), valence: (d.valence + 0.1 + normal(s.rng, ST, 0, 0.03)) * lvl,
    known: all((_id, k) => clamp(d.known + normal(s.rng, ST, 0, 0.05) + (k === home ? 0.3 : 0), 0.05, 0.96)), persuasion: all((_id, k) => (k === home ? 0.3 : samePart(k, home) ? 0.05 : 0)), endorsements: [], strategy: d.strategy, volunteers: 20, lastMove: 'Announced a campaign', eliminated: false, formerAideId: null, at: usId(home), next: usId(home) };
  c.priorities = [...s.player.priorities]; c.stances = rivalStances(s, { office: 'president' }, c); return c;
}
const sitting = (s: GameState, c: Candidate, p: ReturnType<typeof president>) => { Object.assign(c, { name: p.name, portrait: p.portrait, position: { ...p.position }, bio: RIVAL_NOW }); c.valence += 0.07 + side(p.party) * mood(s, s.run?.year ?? parts(s.day).y) * 0.3; for (const id of NATION_IDS) c.known[id] = 0.97; c.stances = rivalStances(s, { office: 'president' }, c); return c; };
/** Someone for the other side. The president if they can run again, your old rival if you climbed with them, or a stranger. */
function nominee(s: GameState, party: Party, year: number): Candidate {
  const now = incumbent(s, year), kind = roll(s.rng, ST) < 0.5 ? 'governor' : 'senator', c = maker(s, party, RIVALS.find((x) => x.id === kind)!); for (const id of NATION_IDS) c.known[id] = Math.max(c.known[id]!, 0.72); c.valence = clamp(c.valence - 0.08, 0.06, 0.24);
  if (now?.party === party) return sitting(s, c, now); const old = s.story && rungs(s) >= 2 && opposes(s) ? castFoe(s) : null;
  if (old && old.party === party) { Object.assign(c, { name: old.name, portrait: old.portrait, bio: 'the rival who has followed you since your first race' }); c.valence += 0.02; } return c;
}
export function startRun(s: GameState, year: number): Race {
  const p = s.player.party, own = side(p) !== 0, lvl = DIFF[s.difficulty].rival, n = rungs(s), cal = calendar(year), bg = BACKGROUNDS[s.player.profession];
  const me: Candidate = { id: 'player', name: s.player.name, portrait: s.player.portrait, isPlayer: true, party: p, position: { ...s.player.position }, priorities: [...s.player.priorities], bio: bg.name, funds: 0, valence: 0.03 + n * 0.024 + nationalName(s) * 0.0008 + record4(s), known: all((_i, c) => fame(s, c)), persuasion: all((_i, c) => (c === homeCode(s) ? 0.16 + n * 0.04 : 0)), endorsements: [], strategy: 'ground', volunteers: 40 + n * 12, lastMove: '', eliminated: false, formerAideId: null };
  const race: Race = { id: newId(s, 'race'), office: 'president', title: placeOf(s).offices.president, year, phase: own ? 'primary' : 'general', primary: own ? cal[0]!.day : null, general: generalDay(year), candidates: [me], areaIds: [...NATION_IDS], nonpartisan: false, debates: [], prep: 0, plan: [], adSpend: { areaId: 'all', weekly: 0 }, polls: [], promises: [...s.player.priorities], log: [{ day: s.day, text: 'You announced you are running for president.' }], orgs: [] };
  s.race = race; const run: Run = { year, party: p, stage: 'early', filed: s.day, foe: null, beat: null, clinched: null, delegates: { player: 0 }, contests: [], momentum: { player: 0 }, gone: [], offices: {}, targets: [], weekly: 0, rhythm: 'road', leaders: {}, ballots: own ? null : Object.fromEntries(CODES.map((c) => [c, c === homeCode(s) ? 0.5 : 0])), mates: [], mate: null, speech: null, scandal: null, debates: [], owed: [], groups: [], dinners: 0, electors: null, winners: {}, popular: {}, winner: null, note: '', calls: {} };
  const again = s.run; s.run = run; const now = incumbent(s, year);
  if (own) {
    const deck = [...RIVALS]; const field: Candidate[] = []; if (now?.party === p) { field.push(sitting(s, maker(s, p, deck.shift()!), now)); deck.length = 3; }
    while (field.length < (now?.party === p ? 3 : lvl < 0.9 ? 3 : 4)) { const d = pick(s.rng, ST, deck); deck.splice(deck.indexOf(d), 1); field.push(maker(s, p, d)); }
    if (pres(s)) { field.length = 2; for (const c of field) c.valence -= 0.12; } race.candidates.push(...field); run.foe = nominee(s, p === 'Democratic' ? 'Republican' : 'Democratic', year);
  } else race.candidates.push(nominee(s, 'Democratic', year), nominee(s, 'Republican', year));
  for (const c of race.candidates) { run.delegates[c.id] = 0; run.momentum[c.id] = 0; }
  const days: [number, 'primary' | 'general'][] = [...(own ? ([[toDay(year - 1, 9, 20), 'primary'], [toDay(year - 1, 11, 15), 'primary'], [toDay(year, 1, 18), 'primary'], [cal[4]!.day - 6, 'primary']] as [number, 'primary'][]) : []), [race.general - 41, 'general'], [race.general - 27, 'general'], [race.general - 13, 'general']];
  run.debates = days.filter(([d]) => d > s.day + 14).map(([day, kind]) => ({ day, kind, foe: '', rounds: [], done: false, note: '' }));
  if (s.finance.balances.campaign === 0) post(s, 'campaign', startingFunds({ place: s.place, race: { office: 'president' } }, s.funding, s.player.profession, s.office.id !== 'resident'), 'Starting money from supporters');
  s.field.lastMoment = s.day; s.elected = null; openSeats(s); runHelp(s);
  record(s, { kind: 'campaign', title: `You are running for president, ${year}`, detail: `${race.candidates.slice(1).map((c) => c.name).join(', ')} are running too.`, importance: 3 });
  news(s, 'prairie', `${s.player.name} enters the race for president`, `${again ? 'It is not the first time. ' : ''}The field so far: ${race.candidates.slice(1).map((c) => `${c.name}, ${c.bio}`).join('; ')}.`); return race;
}

// ---- What voters think
const appeal = (s: GameState, r: Race, c: Candidate) => stanceAppeal(s, r, c, 'families') * 0.4 + stanceAppeal(s, r, c, 'trades') * 0.25 + stanceAppeal(s, r, c, 'retirees') * 0.35;
const onBallot = (q: Run, c: Candidate, code: string) => !c.isPlayer || !q.ballots || q.ballots[code]! >= 1;
/** Local help that only you have: offices, ground, a home state, a leader who vouches for you. */
const localHelp = (s: GameState, q: Run, id: string) => { const c = codeOf(id); return { office: q.offices[c] ?? 0, ground: ground(s, id), home: c === homeCode(s) ? 1 : 0, near: samePart(c, homeCode(s)) ? 1 : 0, mate: q.mate?.state === c ? MATES[q.mate.kind]!.home : 0 }; };
function weights(s: GameState, r: Race, ids: string[], shock: (id: string, c: Candidate) => number): Record<string, Record<string, number>> {
  const q = s.run!, list = live(r), liked = Object.fromEntries(list.map((c) => [c.id, appeal(s, r, c)])), fall = r.phase === 'general', wind = mood(s, r.year), nat = nationLean(), out: Record<string, Record<string, number>> = {};
  for (const id of ids) {
    const code = codeOf(id), lean = leanOf(code), w: Record<string, number> = {}; let sum = 0;
    for (const c of list) {
      if (fall && !onBallot(q, c, code)) { w[c.id] = 0; continue; } const h = c.isPlayer ? localHelp(s, q, id) : null, by = q.leaders[code]?.by === c.id ? 1 : 0, known = clamp(c.known[id] ?? 0, 0.02, 1), like = c.persuasion[id] ?? 0, hot = q.momentum[c.id] ?? 0, sd = side(c.party); let u: number;
      if (!fall) {
        u = 2 * (c.valence + like * 0.9 + hot * 0.6 - 0.35 * Math.abs(c.position.tax - clamp(sd * 0.36 + lean * 0.3, -1, 1)) + liked[c.id]!) + by * 0.18; if (h) u += h.ground * 0.25 + h.office * 0.12 + h.home * 0.5 + h.near * 0.1; u += Math.log(known) * 1.1;
      } else {
        u = 0.6 * c.valence + 0.3 * like + hot * 0.05 + liked[c.id]! * 0.5 - 0.1 * Math.abs(c.position.tax - lean * 0.5) + Math.log(known) * 0.14 + by * 0.03; if (h) u += rungs(s) * 0.007 + h.ground * 0.06 + h.office * 0.022 + h.home * 0.08 + h.near * 0.015 + h.mate; else if (r.candidates[0]!.eliminated === false) u += 0.02 * DIFF[s.difficulty].rival;
        u = sd ? u + sd * (Math.atanh(clamp(lean - nat, -0.9, 0.9)) + wind * 0.3) : u * 2.3 - 0.75;
      }
      w[c.id] = Math.exp(u + shock(id, c)); sum += w[c.id]!;
    }
    for (const k of Object.keys(w)) w[k]! /= sum; out[id] = w;
  } return out;
}
/** True support today. Only votes, polls and rival campaigns may use it. */
/** A president runs on the job they have done, for better or worse. */
const record4 = (s: GameState) => (pres(s) ? 0.1 + clamp(overallApproval(s) * 0.9, -0.3, 0.3) : 0);
export const support = (s: GameState, ids = NATION_IDS) => weights(s, s.race!, ids, () => 0);
const memo = new WeakMap<GameState, { mark: string; v: Record<string, Record<string, number>> }>();
/** The average of public polls in every state. It is wrong by a few points, and wrong in the same direction for a week. */
export function polls(s: GameState): Record<string, Record<string, number>> {
  const r = s.race!, week = Math.floor(s.day / 7), mark = `${s.day}/${s.nextId}/${live(r).length}/${r.phase}`, was = memo.get(s); if (was?.mark === mark) return was.v; const err = (r.phase === 'primary' ? 0.16 : 0.05) * DIFF[s.difficulty].error * (1 - staffEffect(s, 'pollster') * 0.5);
  const v = weights(s, r, NATION_IDS, (id, c) => peekNormal(s.seed, `poll/${r.id}/${c.id}/${week}`) * err * 0.6 + peekNormal(s.seed, `poll/${r.id}/${c.id}/${id}/${week}`) * err); memo.set(s, { mark, v }); return v;
}
export const leaderIn = (x: Record<string, number>) => Object.entries(x).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
/** Your lead over the best other candidate in a state, from public polls. Negative when you trail. */
export const lead = (s: GameState, id: string) => { const p = polls(s)[id]!, best = Math.max(...Object.entries(p).filter(([k]) => k !== 'player').map(([, v]) => v), 0); return (p.player ?? 0) - best; };
export const CLOSE_RACE = 0.05;
/** Electoral votes by who leads the public polls, with close states kept apart. */
export function forecast(s: GameState) { const out = { mine: 0, close: 0, theirs: 0 }; for (const id of NATION_IDS) { const l = lead(s, id), n = ELECTORS[codeOf(id)]!; if (Math.abs(l) < CLOSE_RACE) out.close += n; else if (l > 0) out.mine += n; else out.theirs += n; } return out; }
/** National support in public polls, weighted by people. */
export function national(s: GameState): Record<string, number> { const p = polls(s), out: Record<string, number> = {}; let all = 0; for (const a of freshNation()) { all += a.pop; for (const [k, v] of Object.entries(p[a.id]!)) out[k] = (out[k] ?? 0) + v * a.pop; } for (const k of Object.keys(out)) out[k]! /= all; return out; }

// ---- The calendar
export const contests = (s: GameState) => calendar(s.run!.year);
export const voted = (s: GameState, code: string) => !!s.run?.contests.some((c) => code in c.states);
export const contestOf = (s: GameState, code: string) => contests(s).find((c) => c.states.includes(code))!;
/** How much a state matters right now: soon and rich in delegates before the convention, close and rich in electors after. */
export function worth(s: GameState, id: string): number {
  const q = s.run; if (!q || !s.race) return 0; const code = codeOf(id); if (s.race.phase === 'primary') { if (voted(s, code)) return 0; const c = contestOf(s, code), left = c.day - s.day; return (delegatesOf(code) + (contests(s).indexOf(c) < 2 ? 90 : contests(s).indexOf(c) < 4 ? 30 : 0)) / (1 + left / 16); }
  if (q.ballots && s.day <= BALLOT_BY(q.year) && q.ballots[code]! < 1) return ELECTORS[code]! * 0.6; const l = lead(s, id); return ELECTORS[code]! * Math.exp(-((l / 0.07) ** 2)) + 0.05;
}
export const bestStates = (s: GameState, n: number) => [...NATION_IDS].map((id) => ({ id, v: worth(s, id) })).sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1)).slice(0, n).filter((x) => x.v > 0).map((x) => x.id);

// ---- Your week
export const MAX_OFFICE = 3, MAX_TARGETS = 8;
export const officeCost = (s: GameState, code: string) => campCash(s, 1_100 * (0.6 + ELECTORS[code]! / 18) * ((s.run?.offices[code] ?? 0) + 1));
export const adLimit = (s: GameState) => campCash(s, 40_000);
export const signCost = (s: GameState, code: string) => campCash(s, 45 * ELECTORS[code]!);
const idOf = (x: string) => { if (!NATION_IDS.includes(x)) no('That state is not on the map.', 'not-found'); return codeOf(x); };
export function openOffice(s: GameState, areaId: string): string {
  const { q } = need(s), c = idOf(areaId), n = q.offices[c] ?? 0; if (n >= MAX_OFFICE) no('This is already your biggest kind of office.', 'limit'); if (inPrimary(s) && voted(s, c)) no(`${stateName(c)} has already voted. Come back in the fall.`); pay(s, officeCost(s, c), `Campaign office, ${stateName(c)}`); q.offices[c] = n + 1; push(s, areaId, 0.05);
  return n ? `The ${stateName(c)} office takes over the floor above.` : `Your ${stateName(c)} office is open. Folding tables, bad coffee, forty volunteers.`;
}
export function setRunAds(s: GameState, targets: string[], weekly: number): string {
  const { q } = need(s); if (!Array.isArray(targets) || targets.length > MAX_TARGETS || new Set(targets).size !== targets.length) no(`Pick up to ${MAX_TARGETS} states.`, 'invalid'); const l = targets.map(idOf); if (!Number.isInteger(weekly) || weekly < 0 || weekly > adLimit(s)) no(`Weekly ads must be between $0 and ${money(adLimit(s))}.`, 'invalid'); q.targets = l; q.weekly = weekly; return weekly ? `Ads run every Monday ${l.length ? `in ${l.length} state${l.length > 1 ? 's' : ''}` : 'across the country'}.` : 'Ads are off.';
}
export function setRunRhythm(s: GameState, id: string): string { const { q } = need(s); if (!Object.hasOwn(RHYTHM, id)) no('Pick one of the listed weeks.', 'invalid'); q.rhythm = id; return `Your weeks: ${RHYTHM[id as Rhythm].name.toLowerCase()}.`; }
/** Winning over the one person in a state whose word travels. Rivals try too. */
export function courtLeader(s: GameState, areaId: string): string {
  const { q, me } = need(s), c = idOf(areaId), l = (q.leaders[c] ??= { by: null, work: 0 }); if (l.by) no(l.by === 'player' ? 'They already stand with you.' : 'They have made their choice.'); spend(s, 1);
  l.work += 0.3 + skill(s, 'negotiation') * 0.3 + (q.momentum.player ?? 0) * 0.2 + (c === homeCode(s) ? 0.4 : 0) + me.known[areaId]! * 0.15; learn(s, 'negotiation', 0.6);
  if (l.work < 1) return `A good hour in ${stateName(c)}. They want to see you again before they say it out loud.`; l.by = 'player'; reach(me, areaId, 0.12, 0.1); push(s, areaId, 0.12); log(s.race!, s.day, `${stateName(c)}’s most trusted voice endorsed you.`); return `They will stand next to you in ${stateName(c)}, and bring a crowd.`;
}
export function donorDinner(s: GameState): string { const { q, me } = need(s); spend(s, 1); const k = 0.62 ** q.dinners, n = Math.round(campScale(s) * (700 + 2_600 * mean(me.known)) * (0.7 + skill(s, 'charisma') * 0.5) * k * (0.85 + roll(s.rng, ST) * 0.3) * (s.race!.phase === 'general' ? 1.8 : 1)); q.dinners++; post(s, 'campaign', n, 'Donor dinner'); s.player.energy = clamp(s.player.energy - 2, 0, 100); return `${money(n)} from forty people and one very small portion of fish.${q.dinners > 1 ? ' The same people will not pay twice in a week.' : ''}`; }
/** Independents pay for signatures, or send volunteers to gather them. */
export function buySignatures(s: GameState, areaId: string): string {
  const { q } = need(s); if (!q.ballots) return no('Your party already has a place on every ballot.'); if (s.day > BALLOT_BY(q.year)) no('The deadline for signatures has passed.');
  if (areaId !== 'all') { const c = idOf(areaId); if (q.ballots[c]! >= 1) no(`You are already on the ballot in ${stateName(c)}.`); pay(s, signCost(s, c), `Signatures, ${stateName(c)}`); return sign(s, q, c, 0.5); }
  const list = CODES.filter((c) => q.ballots![c]! < 1).sort((a, b) => signCost(s, a) - signCost(s, b)); let n = 0; for (const c of list) { const x = signCost(s, c); if (s.finance.balances.campaign < x * 1.5) break; post(s, 'campaign', -x, `Signatures, ${stateName(c)}`); sign(s, q, c, 0.5); n++; } if (!n) no('There is not enough money for another state.', 'funds'); return `Clipboards are out in ${n} state${n > 1 ? 's' : ''}.`;
}
function sign(s: GameState, q: Run, c: string, by: number): string { q.ballots![c] = Math.min(1, Math.round((q.ballots![c]! + by) * 100) / 100); if (q.ballots![c]! < 1) return `Half the names you need in ${stateName(c)}.`; log(s.race!, s.day, `You are on the ballot in ${stateName(c)}.`); return `You are on the ballot in ${stateName(c)}.`; }
/** Volunteers working a state also carry clipboards. Called when they finish a job there. */
export function fieldNames(s: GameState, areaId: string) { const q = s.run; if (!q?.ballots || !isUs(areaId) || !onRun(s) || s.day > BALLOT_BY(q.year) || q.ballots[codeOf(areaId)]! >= 1) return; sign(s, q, codeOf(areaId), 0.25); }
const mean = (x: Record<string, number>) => freshNation().reduce((n, a) => n + (x[a.id] ?? 0) * a.pop, 0) / freshNation().reduce((n, a) => n + a.pop, 0);
export const fameNow = (s: GameState) => mean(s.race!.candidates[0]!.known);
const stir = (q: Run, id: string, by: number) => { q.momentum[id] = clamp((q.momentum[id] ?? 0) + by, -0.4, 0.9); };
/** Ad money bought per voter, so the same dollar goes further in Iowa than in California. */
function air(s: GameState, c: Candidate, codes: string[], spendNow: number, power: number) { const l = codes.length ? codes : CODES, votes = l.reduce((n, k) => n + ELECTORS[k]!, 0), x = Math.sqrt(spendNow / (campCash(s, 26) * votes)) * power * (codes.length ? 1 : 0.7); for (const k of l) reach(c, usId(k), 0.055 * x, 0.019 * x); }

export function weeklyRun(s: GameState) {
  const r = s.race, q = s.run; if (!r || !q || s.day >= r.general) return; const me = r.candidates[0]!, pl = s.player, fall = r.phase === 'general';
  const eff = (0.5 + 0.5 * clamp(pl.energy / 70)) * (1 + staffEffect(s, 'campaign-manager') * 0.15), hot = q.momentum.player ?? 0, rh = q.rhythm as Rhythm; q.dinners = 0;
  post(s, 'campaign', Math.round(campScale(s) * (240 + 1_500 * mean(me.known) * (1 + hot * 0.9)) * (0.7 + skill(s, 'charisma') * 0.35 + skill(s, 'economics') * 0.25) * (rh === 'donors' ? 1.8 : 1) * (1 + staffEffect(s, 'fundraiser') * 0.4) * (fall ? 2.4 : 1)), 'Donations this week');
  if (rh === 'media') { for (const id of NATION_IDS) reach(me, id, 0.026 * eff, 0.007 * eff); me.valence = clamp(me.valence + 0.004 * eff, -0.4, 0.45); learn(s, 'speaking', 0.4); } if (rh === 'road') learn(s, 'charisma', 0.3); if (rh === 'donors') learn(s, 'economics', 0.3);
  pl.energy = clamp(pl.energy + 9 - { road: 5, donors: 2, media: 3, rest: -9 }[rh], 0, 100); if (rh === 'rest') pl.stress = clamp(pl.stress - 5, 0, 100);
  for (const [c, n] of Object.entries(q.offices)) if (!inPrimary(s) || !voted(s, c)) reach(me, usId(c), 0.02 * n, 0.015 * n * (1 + staffEffect(s, 'field-director') * 0.35)); const rent = Object.values(q.offices).reduce((a, b) => a + b, 0) * campCash(s, 45); if (rent) post(s, 'campaign', -Math.min(rent, Math.max(0, s.finance.balances.campaign)), 'Campaign offices');
  if (q.weekly) { const n = Math.min(q.weekly, Math.max(0, s.finance.balances.campaign)); if (n > 0) { post(s, 'campaign', -n, 'Ads'); air(s, me, q.targets.filter((c) => !inPrimary(s) || !voted(s, c)), n, 1 + staffEffect(s, 'campaign-comms', 'communication') * 0.3); } }
  for (const c of live(r)) if (!c.isPlayer) rivalWeek(s, r, q, c);
  // A good night fades. So does a bad one.
  me.valence -= (me.valence - (0.03 + rungs(s) * 0.024 + record4(s))) * (pres(s) ? 0.07 : 0.035);
  for (const c of r.candidates) { for (const id of NATION_IDS) c.persuasion[id] = c.persuasion[id]! * 0.99; q.momentum[c.id] = (q.momentum[c.id] ?? 0) * 0.84; }
}
function rivalWeek(s: GameState, r: Race, q: Run, c: Candidate) {
  const lvl = DIFF[s.difficulty].rival, primary = r.phase === 'primary', v = (id: string) => worth(s, id) * (0.6 + peek(s.seed, `${c.id}/${id}/${s.day}`) * 0.9) * (1.3 - c.persuasion[id]!), l = [...NATION_IDS].sort((a, b) => v(b) - v(a)), t1 = c.next && l.slice(0, 14).includes(c.next) ? c.next : l[0]!, t2 = l.find((x) => x !== t1)!;
  const k = lvl * (primary ? 1 : 1.9); reach(c, t1, 0.11 * k * block(s, t1), 0.105 * k * block(s, t1)); reach(c, t2, 0.08 * k * block(s, t2), 0.07 * k * block(s, t2)); air(s, c, l.slice(0, primary ? 4 : 8).map(codeOf), campCash(s, (c.strategy === 'money' ? 2_300 : 1_300) * (primary ? 1 : 2.6)) * lvl, 0.9); for (const id of NATION_IDS) reach(c, id, c.strategy === 'media' ? 0.012 : 0.006, 0.0015);
  if (roll(s.rng, ST) < 0.08 * lvl) { const m = r.candidates[0]!; if (!m.eliminated && primary === false) m.valence = clamp(m.valence - 0.012, -0.4, 0.45); c.lastMove = `Ran ads about you in ${areaName(s, t1)}`; } else c.lastMove = pick(s.rng, ST, [`Drew a crowd in ${areaName(s, t1)}`, `Ate something on a stick in ${areaName(s, t1)}`, `Spent three days in ${areaName(s, t1)}`]);
  const w = codeOf(t1), lead_ = (q.leaders[w] ??= { by: null, work: 0 }); if (!lead_.by && roll(s.rng, ST) < 0.07 * lvl) { lead_.by = c.id; reach(c, t1, 0.05, 0.06); if (lead_.work > 0) interrupt(s, 'notice', `${stateName(w)}’s endorsement goes to ${c.name}`, 'You had been talking to the same person.', 'race'); }
  c.at = t1; foeWork(s, c.name, t1, 0.065 * lvl); c.next = [...NATION_IDS].sort((a, b) => v(b) - v(a)).find((x) => x !== t1)!;
}
/** The week a careful staff would plan. Used by the helpers, and by the scripted players that test balance. */
export function runHelp(s: GameState) {
  if (!onRun(s) || s.day >= s.race!.general) return; const q = s.run!, cash = () => s.finance.balances.campaign, best = bestStates(s, 10).map(codeOf);
  if (s.assist.week) { q.rhythm = s.player.energy < 45 ? 'rest' : cash() < campCash(s, 14_000) ? 'donors' : s.day < s.race!.general - 300 && Math.floor(s.day / 7) % 2 ? 'media' : 'road'; }
  if (s.assist.ads) {
    if (q.ballots && s.day <= BALLOT_BY(q.year)) { const l = CODES.filter((c) => q.ballots![c]! < 1).sort((a, b) => signCost(s, a) - signCost(s, b)); for (const c of l.slice(0, 6)) if (cash() > signCost(s, c) * 3) { post(s, 'campaign', -signCost(s, c), `Signatures, ${stateName(c)}`); sign(s, q, c, 0.5); } }
    const c = best.slice(0, 8).filter((x) => (q.offices[x] ?? 0) < (s.race!.phase === 'general' ? MAX_OFFICE : 2)).sort((a, b) => (q.offices[a] ?? 0) - (q.offices[b] ?? 0))[0]; if (c && cash() > officeCost(s, c) * 3) openOffice(s, usId(c));
    const next = s.race!.phase === 'primary' ? s.race!.primary! : s.race!.general, weeks = Math.max(1.5, Math.min(s.race!.phase === 'primary' ? 10 : 16, (next - s.day) / 7)), free = Math.max(0, cash() - payroll(s, 'campaign') / 6); q.targets = best.slice(0, s.race!.phase === 'primary' ? 5 : 8); q.weekly = Math.min(adLimit(s), Math.floor((free * 0.6) / weeks / 1000) * 1000);
  }
}

// ---- Every day
export function dailyRun(s: GameState) {
  const q = s.run; if (!q) return; if (q.stage === 'lost' && !q.winner && s.day === generalDay(q.year)) { resolveWithout(s, q); return; }
  const r = s.race; if (r?.office !== 'president') return; const me = r.candidates[0]!; if (q.stage === 'house') { if (s.day >= countDay(q.year)) houseVote(s, q); return; } if (me.eliminated || s.day >= r.general) return;
  if (q.stage === 'early' && q.ballots && s.day >= toDay(q.year, 6, 10)) chooseMates(s, q);
  if (q.ballots && s.day === BALLOT_BY(q.year)) { const n = CODES.filter((c) => q.ballots![c]! >= 1); interrupt(s, 'result', `You are on the ballot in ${n.length} of 51 places`, `They are worth ${n.reduce((a, c) => a + ELECTORS[c]!, 0)} electoral votes. You need ${TO_WIN}.`, 'race'); }
  for (const g of q.gone) if (!g.backs && s.day >= g.day + 14 && r.phase === 'primary') { const c = r.candidates.find((x) => x.id === g.id)!, to = live(r).filter((x) => !x.isPlayer).sort((a, b) => Math.abs(a.position.tax - c.position.tax) - Math.abs(b.position.tax - c.position.tax))[0]; if (to) endorse(s, r, q, c, to); }
  debateDay(s, r, q);
  if (s.day === conventionDay(q.year)) convention(s, r, q); if (q.speech === null && q.stage === 'mate' && s.day >= conventionDay(q.year) + 3) giveSpeech(s, 'home', true);
  if (s.day === conventionDay(q.year) + 28 && r.phase === 'general') { const c = topFoe(r); if (c) { c.valence = clamp(c.valence + 0.025, -0.4, 0.75); news(s, 'prairie', `${c.name} accepts the nomination`, 'Balloons fell on schedule. Polls moved a little their way.'); } }
  if (q.scandal !== null && s.day === q.scandal && q.mate) { const hit = 0.02 + q.mate.risk * 0.06; me.valence -= hit; const t = pick(s.rng, ST, SCANDAL); interrupt(s, 'result', t, `${q.mate.name} says there is an explanation. There are four, and they do not agree. Your support slips.`, 'race'); news(s, 'prairie', t, 'The campaign says it stands by the choice.'); }
}
const topFoe = (r: Race) => live(r).filter((c) => !c.isPlayer).sort((a, b) => b.valence - a.valence)[0];

// ---- Debates
export const debateNow = (s: GameState) => (onRun(s) ? s.run!.debates.find((d) => !d.done && s.day >= d.day) ?? null : null);
const setUp = (s: GameState, r: Race, d: Run['debates'][number]) => { if (d.rounds.length) return; const pool = Object.keys(OPENINGS), p = national(s); d.foe = live(r).filter((c) => !c.isPlayer).sort((a, b) => (p[b.id] ?? 0) - (p[a.id] ?? 0))[0]?.name ?? 'The moderator'; while (d.rounds.length < 3) { const x = pick(s.rng, ST, pool); if (d.rounds.some((y) => OPENINGS[y.opening]!.way === OPENINGS[x]!.way)) continue; d.rounds.push({ opening: x, way: null, hit: null }); } };
function debateDay(s: GameState, r: Race, q: Run) {
  const d = debateNow(s); if (!d) return; if ((d.kind === 'primary') !== (r.phase === 'primary')) { d.done = true; d.note = 'Called off.'; return; } setUp(s, r, d);
  if (s.assist.debates) { for (const x of d.rounds) if (x.way === null) answerDebate(s, roll(s.rng, ST) < 0.4 + skill(s, 'speaking') * 0.4 ? OPENINGS[x.opening]!.way : 'calm'); interrupt(s, 'notice', 'The debate is over', d.note, 'race'); return; }
  if (s.day === d.day) interrupt(s, 'election', 'Debate night', `${d.foe} is at the next podium. Three rounds, live, everywhere.`, 'run-debate'); else if (s.day > d.day + 1) { d.done = true; d.note = 'You did not show up.'; q.momentum.player = (q.momentum.player ?? 0) - 0.1; r.candidates[0]!.valence -= 0.04; s.interrupts = s.interrupts.filter((i) => i.link !== 'run-debate'); log(r, s.day, 'You missed a debate. They left your podium up.'); }
}
export function answerDebate(s: GameState, way: string): string {
  const { r, q, me } = need(s), d = debateNow(s); if (!d) return no('There is no debate right now.'); if (!Object.hasOwn(DEBATE_WAYS, way)) no('Pick one of the listed answers.', 'invalid'); setUp(s, r, d); const x = d.rounds.find((y) => y.way === null)!, w = DEBATE_WAYS[way as DebateWay], right = OPENINGS[x.opening]!.way === way;
  x.way = way; x.hit = roll(s.rng, ST) < (right ? 0.8 + skill(s, w.skill) * 0.2 : 0.08 + skill(s, w.skill) * 0.22); learn(s, 'speaking', 0.8); if (d.rounds.some((y) => y.way === null)) return x.hit ? 'That one landed. You can hear it in the room.' : 'It went past everyone, including you.';
  const n = d.rounds.filter((y) => y.hit).length, foe = r.candidates.find((c) => c.name === d.foe), fall = d.kind === 'general'; d.done = true; me.valence = clamp(me.valence + [-0.045, -0.01, 0.03, 0.06][n]! * (fall ? 0.7 : 1), -0.4, 0.45); stir(q, 'player', [-0.12, 0, 0.1, 0.22][n]!); if (foe && n === 3) foe.valence -= 0.025; for (const id of NATION_IDS) reach(me, id, fall ? 0.05 : 0.035, 0.004 * n);
  d.note = ['A long night. One answer already has its own song.', 'You got through it. Nobody will remember it, which is not all bad.', 'A good night. You sounded like someone who could do the job.', 'You won the night. Children are repeating your last line at breakfast.'][n]!; s.interrupts = s.interrupts.filter((i) => i.link !== 'run-debate'); log(r, s.day, d.note); news(s, 'prairie', n >= 2 ? `${s.player.name} stands out in debate` : `${d.foe} has the better night`, d.note); return d.note;
}

// ---- Rivals who leave
export const callBlock = (s: GameState, id: string): string | null => { const g = s.run?.gone.find((x) => x.id === id); return !g ? 'They are still running.' : g.backs ? (g.backs === 'player' ? 'They stand with you.' : 'They have made their choice.') : s.day < g.asked + 7 ? 'Give them a few days before you call again.' : null; };
export const openJobs = (s: GameState) => JOBS.filter((j) => !s.run?.owed.some((o) => o.job === j));
export function callOdds(s: GameState, id: string, job: boolean): number { const { r, q } = need(s), c = r.candidates.find((x) => x.id === id)!; return clamp(0.18 + skill(s, 'negotiation') * 0.4 + (q.momentum.player ?? 0) * 0.35 - Math.abs(c.position.tax - s.player.position.tax) * 0.3 + (job ? 0.38 : 0), 0.05, 0.95); }
export function callRival(s: GameState, id: string, job: string | null): string {
  const { r, q } = need(s), why = callBlock(s, id); if (why) no(why); if (job !== null && !openJobs(s).includes(job)) no('That job is already promised.', 'invalid'); spend(s, 1); const c = r.candidates.find((x) => x.id === id)!, g = q.gone.find((x) => x.id === id)!; g.asked = s.day; learn(s, 'negotiation', 1);
  if (roll(s.rng, ST) > callOdds(s, id, job !== null)) return job ? `${c.name} wants to think about it. The offer stays between you.` : `${c.name} was polite and did not say yes.`; if (job) q.owed.push({ who: c.name, job, day: s.day }); endorse(s, r, q, c, r.candidates[0]!); checkClinch(s, r, q); return `${c.name} will endorse you tomorrow morning.${job ? ` You owe them a job: ${job}.` : ''}`;
}
function endorse(s: GameState, r: Race, q: Run, c: Candidate, to: Candidate) {
  q.gone.find((x) => x.id === c.id)!.backs = to.id; q.delegates[to.id] = (q.delegates[to.id] ?? 0) + (q.delegates[c.id] ?? 0); q.delegates[c.id] = 0; for (const id of NATION_IDS) to.persuasion[id] = clamp(to.persuasion[id]! + 0.03 + c.persuasion[id]! * 0.25, -0.4, 0.75); stir(q, to.id, 0.08); log(r, s.day, `${c.name} endorsed ${to.isPlayer ? 'you' : to.name}.`); if (!to.isPlayer) interrupt(s, 'notice', `${c.name} endorses ${to.name}`, 'Their delegates and many of their voters go along.', 'race');
}
function quit(s: GameState, r: Race, q: Run, c: Candidate) { c.eliminated = true; q.gone.push({ id: c.id, day: s.day, backs: null, asked: 0 }); q.momentum[c.id] = 0; log(r, s.day, `${c.name} left the race.`); news(s, 'prairie', `${c.name} drops out`, `They leave with ${q.delegates[c.id] ?? 0} delegates and no endorsement yet.`); }

// ---- Election nights
const chunks = (fall: boolean) => (fall ? 8 : 5);
const partyShare = (code: string, p: Party) => clamp(0.5 + (side(p) * leanOf(code)) / 2, 0.15, 0.85);
/** Counts a primary night, or November, in pieces of each state. Every ballot is cast here, before anything is shown. */
export function openRunNight(s: GameState, r: Race) {
  const q = s.run!, fall = r.phase === 'general', codes = fall ? CODES : contests(s).find((c) => c.day === s.day)!.states, list = live(r), sd = fall ? { all: 0.07, part: 0.035, state: 0.045 } : { all: 0.1, part: 0.08, state: 0.13 };
  const every = Object.fromEntries(list.map((c) => [c.id, normal(s.rng, SHOCK, 0, sd.all)])), parts_: Record<string, number> = {}, local: Record<string, number> = {}; for (const code of codes) for (const c of list) { const k = `${c.id}/${samePart(code, 'NY') ? 'n' : samePart(code, 'IA') ? 'm' : samePart(code, 'TX') ? 's' : 'w'}`; parts_[k] ??= normal(s.rng, SHOCK, 0, sd.part); local[`${c.id}/${code}`] = every[c.id]! + parts_[k]! + normal(s.rng, SHOCK, 0, sd.state); }
  const w = weights(s, r, codes.map(usId), (id, c) => local[`${c.id}/${codeOf(id)}`]!), precincts: PrecinctResult[] = []; q.calls = {}; let registered = 0;
  for (const code of codes) {
    const id = usId(code), pop = freshNation().find((a) => a.id === id)!.pop, reg = Math.round(pop * 0.68), ballots = Math.round(reg * (fall ? 0.67 : 0.27 * partyShare(code, q.party)) * clamp(normal(s.rng, SHOCK, 1, 0.05), 0.85, 1.15)), n = chunks(fall), size = apportion(ballots, Array.from({ length: n }, () => 0.5 + roll(s.rng, SHOCK))), close = CLOSES[code]!, mine: PrecinctResult[] = []; registered += Math.round(fall ? reg : reg * partyShare(code, q.party));
    const on = list.filter((c) => w[id]![c.id]! > 0), tilt = size.map(() => normal(s.rng, SHOCK, 0, 0.22)), mid = tilt.reduce((a, b) => a + b, 0) / n;
    size.forEach((b, i) => { const lean = on.map((c, j) => w[id]![c.id]! * Math.exp((tilt[i]! - mid) * (side(c.party) && fall ? side(c.party) : j % 2 ? 1 : -1))), v = apportion(b, lean), early = clamp(normal(s.rng, SHOCK, 0.4, 0.08), 0.15, 0.65); mine.push({ id: `${code}-${i}`, areaId: id, ballots: b, votes: Object.fromEntries(on.map((c, j) => [c.id, v[j]!])), advance: Object.fromEntries(on.map((c, j) => [c.id, Math.min(v[j]!, Math.round(v[j]! * early * (0.94 + roll(s.rng, SHOCK) * 0.12)))])), reportAt: close + 18 + Math.round((i / n) * (50 + ELECTORS[code]! * 1.8) + roll(s.rng, SHOCK) * 28) }); }); precincts.push(...mine);
    const tot = leaderIn(sumVotes(mine)), gap = (tot[0]![1] - (tot[1]?.[1] ?? 0)) / ballots, last = Math.max(...mine.map((p) => p.reportAt)); q.calls[code] = { to: tot[0]![0], at: Math.min(last + 4, close + (gap > 0.2 ? 1 : gap > 0.1 ? 20 : gap > 0.05 ? 48 : gap > 0.02 ? 85 : 400) + Math.round(roll(s.rng, SHOCK) * (gap > 0.2 ? 0 : 20))) };
  }
  s.night = { raceId: r.id, office: 'president', title: r.title, kind: r.phase, day: s.day, minute: 0, end: Math.max(...precincts.map((p) => p.reportAt)) + 6, registered, precincts, candidateIds: list.map((c) => c.id), names: Object.fromEntries(list.map((c) => [c.id, c.name])), calledFor: null, calledAt: null, speech: 'none', finished: false };
  interrupt(s, 'election', fall ? 'Election night' : `${contests(s).find((c) => c.day === s.day)!.name} votes`, fall ? 'The first polls close at 7 PM Eastern. You need 270.' : 'The first polls close at 7 PM Eastern.', 'night');
}
const sumVotes = (l: PrecinctResult[]) => { const out: Record<string, number> = {}; for (const p of l) for (const [k, v] of Object.entries(p.votes)) out[k] = (out[k] ?? 0) + v; return out; };
/** States called so far tonight, and what they add up to. */
export function board(s: GameState, n: ElectionNight) { const states: Record<string, string> = {}, sum: Record<string, number> = Object.fromEntries(n.candidateIds.map((c) => [c, 0])); for (const [code, c] of Object.entries(s.run?.calls ?? {})) if (n.finished || n.minute >= c.at) { states[code] = c.to; sum[c.to]! += ELECTORS[code]!; } return { states, sum }; }
export function callRun(s: GameState, n: ElectionNight) { if (n.calledFor || n.kind !== 'general') return; const top = leaderIn(board(s, n).sum)[0]!; if (top[1] >= TO_WIN) { n.calledFor = top[0]; n.calledAt = n.minute; } }
export function finishRunNight(s: GameState) { const n = s.night!; n.minute = n.end; n.finished = true; if (n.kind === 'primary') primaryOver(s, n); else novemberOver(s, n); }
function primaryOver(s: GameState, n: ElectionNight) {
  const r = s.race!, q = s.run!, k = contests(s).findIndex((c) => c.day === n.day), info = contests(s)[k]!, contest: Contest = { day: n.day, name: info.name, states: {} }, won: Record<string, number> = {}, whole = q.party === 'Republican' && n.day >= winnerTakesAll(q.year); let all = 0;
  for (const code of info.states) {
    const t = sumVotes(n.precincts.filter((p) => p.areaId === usId(code))), votes = Object.values(t).reduce((a, b) => a + b, 0), order = leaderIn(t), top = order[0]![0], many = delegatesOf(code), shares = Object.fromEntries(order.map(([c, v]) => [c, v / votes])), ok = order.filter(([, v]) => v / votes >= 0.15), split = whole || !ok.length ? { [top]: many } : Object.fromEntries(apportion(many, ok.map(([, v]) => v)).map((d, i) => [ok[i]![0], d]));
    contest.states[code] = { shares, delegates: split, winner: top } satisfies StateTally; all += many; for (const [c, d] of Object.entries(split)) { won[c] = (won[c] ?? 0) + d; q.delegates[c] = (q.delegates[c] ?? 0) + d; }
  }
  q.contests.push(contest); const early = k < 2 ? 1.7 : k < 4 ? 1.2 : 0.8, order = leaderIn(won), names = (id: string) => n.names[id]!; r.primary = contests(s)[k + 1]?.day ?? null; q.stage = 'primaries';
  const party = live(r); for (const c of party) { const got = (won[c.id] ?? 0) / all, fair = 1 / party.length; stir(q, c.id, (got - fair) * 0.34 * early); if (order[0]![0] === c.id) for (const id of NATION_IDS) reach(c, id, 0.05 * early, 0.008 * early); }
  const mine = info.states.filter((c) => contest.states[c]!.winner === 'player'), first = mine.length > 0 && !q.contests.slice(0, -1).some((c) => Object.values(c.states).some((x) => x.winner === 'player')), title = `${info.name}: ${names(order[0]![0])} wins the night`; log(r, s.day, `${info.name}. You won ${won.player ?? 0} of ${all} delegates${info.states.length > 1 ? ` and ${mine.length} of ${info.states.length} states` : ''}.`);
  const ev = record(s, { kind: 'election', title, detail: order.map(([c, d]) => `${names(c)} ${d} delegates`).join(', '), importance: 2 }); news(s, 'prairie', title, `${ev.detail}.`, ev.id); if (first) s.careerLog.push({ day: s.day, text: `Won a first primary: ${mine.map(stateName).join(', ')}` });
  // Money and hope run out together.
  const given = Object.values(q.delegates).reduce((a, b) => a + b, 0), rivals = live(r).filter((c) => !c.isPlayer).sort((a, b) => (q.delegates[b.id] ?? 0) - (q.delegates[a.id] ?? 0)), keep = k < 1 ? 9 : k < 5 ? 3 : 2, floor = k < 2 ? 0 : k < 4 ? 0.04 : k < 6 ? 0.1 : 0.16; rivals.forEach((c, i) => { if (i > 0 && (i >= keep || (q.delegates[c.id] ?? 0) / given < floor)) quit(s, r, q, c); });
  interrupt(s, 'result', mine.length ? (info.states.length > 1 ? `You won ${mine.length} of ${info.states.length} states` : `You won ${info.name}`) : `${names(order[0]![0])} wins ${info.states.length > 1 ? 'the night' : info.name}`, `You have ${q.delegates.player ?? 0} of the ${MAJORITY.toLocaleString('en-US')} delegates you need.`, 'night'); if (checkClinch(s, r, q)) return;
  if (r.primary === null) toFloor(s, r, q);
}
/** Ends the primaries once someone has a majority. */
function checkClinch(s: GameState, r: Race, q: Run): boolean {
  if (r.phase !== 'primary') return false; const x = live(r).find((c) => (q.delegates[c.id] ?? 0) >= MAJORITY); if (!x) return false; if (!x.isPlayer) { q.beat = structuredClone(x); endRun(s, `${x.name} has the delegates`, 'Your campaign for the nomination is over. You carried people who had never voted before.'); return true; } toFall(s, r, q); return true;
}
function toFall(s: GameState, r: Race, q: Run) {
  for (const c of live(r)) if (!c.isPlayer) quit(s, r, q, c); r.phase = 'general'; r.primary = null; q.clinched = s.day; q.momentum = { player: 0.25 }; const foe = q.foe!; q.foe = null; q.momentum[foe.id] = 0.1; q.delegates[foe.id] = 0; r.candidates.push(foe); const lvl = DIFF[s.difficulty].rival; foe.valence = clamp(foe.valence + 0.36 * lvl, 0, 0.7); for (const id of NATION_IDS) { foe.known[id] = Math.max(0.9, foe.known[id]!); foe.persuasion[id] = clamp(foe.persuasion[id]! + 0.12 * lvl, 0, 0.75); } q.targets = []; for (const k of Object.keys(q.leaders)) if (q.leaders[k]!.by !== 'player') q.leaders[k] = { by: null, work: 0 };
  // Party voters come home, so what you built before counts for less now.
  const me = r.candidates[0]!; me.valence *= 0.6; for (const id of NATION_IDS) { me.persuasion[id] = me.persuasion[id]! * 0.6; me.known[id] = clamp(me.known[id]! + 0.25, 0, 0.96); } post(s, 'campaign', campCash(s, 80_000), 'Party money for the fall'); s.careerLog.push({ day: s.day, text: `Won the ${q.party} nomination for president` }); record(s, { kind: 'campaign', title: `You are the ${q.party} nominee`, detail: `${foe.name}, ${foe.bio}, is waiting.`, importance: 3 });
  news(s, 'prairie', `${s.player.name} clinches the ${q.party} nomination`, `${foe.name} will be the other name on the ballot.`); interrupt(s, 'result', 'You are the nominee', `You will face ${foe.name}, ${foe.bio}. Choose a running mate before ${fmtDate(conventionDay(q.year))}.`, 'run-mate'); chooseMates(s, q);
}

// ---- The running mate and the convention
function chooseMates(s: GameState, q: Run) {
  q.stage = 'mate'; const r = s.race!, foe = topFoe(r), home = homeCode(s), near = [...NATION_IDS].map(codeOf).filter((c) => c !== home && c !== 'DC').sort((a, b) => Math.abs(lead(s, usId(a))) - ELECTORS[a]! / 90 - (Math.abs(lead(s, usId(b))) - ELECTORS[b]! / 90)).slice(0, 5); const ran = q.gone.map((g) => r.candidates.find((c) => c.id === g.id)!).filter((c) => c && c.bio !== RIVAL_NOW).sort((a, b) => b.valence - a.valence)[0];
  q.mates = Object.keys(MATES).filter((k) => k !== 'runner' || ran).map((kind) => { const code = kind === 'neighbor' ? pick(s.rng, ST, near) : kind === 'runner' ? codeOf(leaderIn(ran!.persuasion)[0]![0]) : pick(s.rng, ST, CODES.filter((c) => c !== home && c !== 'DC')); return { id: newId(s, 'mate'), kind, name: kind === 'runner' ? ran!.name : personName(s), portrait: kind === 'runner' ? ran!.portrait : int(s.rng, ST, 0, 11), state: code, risk: clamp(MATES[kind]!.risk + normal(s.rng, ST, 0, 0.25), 0, 1), checks: 0, found: null }; }); const v = pres(s)?.vice; if (v) q.mates = [{ id: newId(s, 'mate'), kind: v.kind, name: v.name, portrait: v.portrait, state: v.state, risk: 0.08, checks: 1, found: 'Four years down the hall from you. You already know about the singing.' }, ...q.mates.filter((m) => m.kind !== v.kind).slice(0, 3)];
  if (q.ballots) interrupt(s, 'result', 'Time to choose a running mate', `${foe ? `${foe.name} has one already. ` : ''}Pick before ${fmtDate(conventionDay(q.year))}.`, 'run-mate');
}
export function checkMate(s: GameState, id: string): string { const { q } = need(s), m = q.mates.find((x) => x.id === id); if (!m) return no('That person is not on your list.', 'not-found'); if (q.mate) no('You have already chosen.'); if (m.checks) no('Your researchers have finished with them.', 'limit'); spend(s, 1); m.checks = 1; const l = m.risk < 0.3 ? FOUND.clean : m.risk < 0.6 ? FOUND.some : FOUND.bad; m.found = pick(s.rng, ST, l); return `${m.name}: ${m.found}`; }
export function pickMate(s: GameState, id: string): string {
  const { q, me } = need(s), m = q.mates.find((x) => x.id === id); if (q.mate) no('You have already chosen.'); if (!m) return no('That person is not on your list.', 'not-found'); const k = MATES[m.kind]!; q.mate = m; me.valence = clamp(me.valence + k.lift + (q.gone.length ? k.unity * 0.5 : 0), -0.4, 0.45); reach(me, usId(m.state), 0.15, 0.1); stir(q, 'player', 0.1); if (roll(s.rng, ST) < m.risk * 0.8) q.scandal = int(s.rng, ST, conventionDay(q.year) + 25, generalDay(q.year) - 18);
  s.interrupts = s.interrupts.filter((i) => i.link !== 'run-mate'); log(s.race!, s.day, `${m.name} of ${stateName(m.state)} joined your ticket.`); news(s, 'prairie', `${s.player.name} picks ${m.name}`, k.about); return `${m.name} of ${stateName(m.state)} is on the ticket.`;
}
function convention(s: GameState, r: Race, q: Run) {
  if (q.stage === 'floor') { floorVote(s, r, q); if (!onRun(s)) return; } if (q.stage !== 'mate') return;
  if (!q.mate) { const m = [...q.mates].sort((a, b) => MATES[a.kind]!.risk - MATES[b.kind]!.risk)[0]!; pickMate(s, m.id); interrupt(s, 'notice', `${m.name} is your running mate`, 'You ran out of time, so your staff made the safe call.', 'race'); }
  interrupt(s, 'election', q.ballots ? 'Your national rally' : 'The convention', 'Twenty thousand people and every camera in the country. What is this about?', 'run-speech'); if (s.assist.debates) giveSpeech(s, (Object.keys(SPEECHES) as SpeechId[]).sort((a, b) => skill(s, SPEECHES[b].skill) - skill(s, SPEECHES[a].skill))[0]!, true);
}
export const canSpeak = (s: GameState) => onRun(s) && s.run!.stage === 'mate' && !!s.run!.mate && s.day >= conventionDay(s.run!.year);
export function giveSpeech(s: GameState, id: string, auto = false): string {
  const { q, me } = need(s); if (!Object.hasOwn(SPEECHES, id)) no('Pick one of the listed speeches.', 'invalid'); if (!canSpeak(s)) no('That speech is for the convention.'); const x = SPEECHES[id as SpeechId], now = president(s, s.day), wind = mood(s, q.year) * side(q.party), good = skill(s, x.skill) * 0.7 + skill(s, 'speaking') * 0.3 + (id === 'change' ? (now.party === q.party ? -0.25 : 0.05 + wind) : 0) + normal(s.rng, ST, 0, 0.08), by = clamp(0.02 + (good - 0.4) * 0.12, 0, 0.09);
  q.speech = id; q.stage = 'general'; me.valence = clamp(me.valence + by, -0.4, 0.45); stir(q, 'player', by * 4); for (const c of NATION_IDS) reach(me, c, 0.12, 0.02); learn(s, 'speaking', 3); s.interrupts = s.interrupts.filter((i) => i.link !== 'run-speech'); const said = by > 0.06 ? 'The room did not sit down for four minutes. Polls jump.' : by > 0.03 ? 'A strong night. Your own voters are awake now.' : 'Fine, and a little long. The balloons got the best reviews.'; log(s.race!, s.day, `${x.name}. ${said}`); if (auto) interrupt(s, 'notice', 'Your speech is done', said, 'race'); return said;
}

// ---- When nobody has a majority
function toFloor(s: GameState, r: Race, q: Run) {
  q.stage = 'floor'; q.groups = r.candidates.filter((c) => !c.isPlayer && (q.delegates[c.id] ?? 0) > 0).map((c, i): RunGroup => ({ id: c.id, name: `${c.name}’s delegates`, leader: c.name, votes: q.delegates[c.id]!, tie: clamp(0.2 - Math.abs(c.position.tax - s.player.position.tax) * 0.35 + (c.eliminated ? 0.15 : -0.05), 0, 0.6), ask: FLOOR_ASKS[i % FLOOR_ASKS.length]!, met: 0, promised: false }));
  record(s, { kind: 'campaign', title: 'Nobody has a majority', detail: 'The nominee will be chosen on the convention floor.', importance: 3 }); interrupt(s, 'result', 'Nobody has a majority', `The convention on ${fmtDate(conventionDay(q.year))} will decide. You have ${q.delegates.player ?? 0} delegates and until then to find the rest.`, 'run-floor');
}
/** Votes you would get today on the convention floor, or in the House. */
export const floorCount = (s: GameState) => { const q = s.run!, base = q.stage === 'house' ? 0 : q.delegates.player ?? 0; return { mine: base + q.groups.reduce((n, g) => n + Math.round(g.votes * share(g.tie)), 0), needed: q.stage === 'house' ? 26 : MAJORITY }; };
const share = (t: number) => clamp(1 / (1 + Math.exp(-(t - 0.5) * 9)), 0.02, 0.98);
export const groupShare = (g: RunGroup) => share(g.tie);
export function meetGroup(s: GameState, id: string, job: string | null): string {
  const q = s.run, g = q?.groups.find((x) => x.id === id); if (!q || !['floor', 'house'].includes(q.stage) || !g) return no('There is nobody to bargain with right now.'); if (job !== null && !openJobs(s).includes(job)) no('That job is already promised.', 'invalid'); if (job && g.promised) no('They already have a promise from you.', 'limit'); spend(s, 1); g.met++; learn(s, 'negotiation', 1);
  if (job) { g.promised = true; g.tie = clamp(g.tie + 0.13 + skill(s, 'negotiation') * 0.1, 0, 1); q.owed.push({ who: g.leader, job, day: s.day }); return `${g.leader} shakes your hand. You owe a job: ${job}.`; } const by = (0.035 + skill(s, 'negotiation') * 0.065) * 0.72 ** (g.met - 1); g.tie = clamp(g.tie + by, 0, 1); return `They want ${g.ask}. You did not say no. ${g.name} move a little.`;
}
function floorVote(s: GameState, r: Race, q: Run) {
  const { mine } = floorCount(s), noise = Math.round(normal(s.rng, SHOCK, 0, 24)), got = mine + noise; q.groups = []; if (got >= MAJORITY) { q.delegates.player = Math.min(ALL_DELEGATES, got); toFall(s, r, q); q.note = `Chosen on the convention floor with ${got.toLocaleString('en-US')} delegates.`; return; } const x = r.candidates.filter((c) => !c.isPlayer).sort((a, b) => (q.delegates[b.id] ?? 0) - (q.delegates[a.id] ?? 0))[0]!; q.beat = structuredClone(x); endRun(s, `${x.name} wins on the floor`, `You had ${got.toLocaleString('en-US')} delegates when the counting stopped. The convention hall is very loud, and it is not for you.`);
}
function toHouse(s: GameState, r: Race, q: Run) {
  q.stage = 'house'; const p = side(q.party), kinds: [string, string, (l: number) => boolean][] = [['d', 'States led by Democrats', (l) => l > 0.1], ['dl', 'States that lean Democratic', (l) => l > 0.03 && l <= 0.1], ['m', 'Evenly split states', (l) => Math.abs(l) <= 0.03], ['rl', 'States that lean Republican', (l) => l < -0.03 && l >= -0.13], ['r', 'States led by Republicans', (l) => l < -0.13]], tie: Record<string, number> = p ? { d: 0.5 + p * 0.4, dl: 0.5 + p * 0.22, m: 0.48, rl: 0.5 - p * 0.22, r: 0.5 - p * 0.4 } : { d: 0.185, dl: 0.305, m: 0.44, rl: 0.305, r: 0.185 }, top = leaderIn(q.popular)[0]![0] === 'player';
  q.groups = kinds.map(([id, name, f], i) => ({ id, name, leader: personName(s), votes: CODES.filter((c) => c !== 'DC' && f(leanOf(c))).length, tie: clamp(tie[id]! + (top ? 0.1 : -0.02), 0, 1), ask: FLOOR_ASKS[i]!, met: 0, promised: false }));
  interrupt(s, 'result', 'Nobody has 270', `The House of Representatives will choose on ${fmtDate(countDay(q.year))}. Each state has one vote, and 26 win.`, 'run-floor');
}
function houseVote(s: GameState, q: Run) {
  const r = s.race!, got = clamp(floorCount(s).mine + Math.round(normal(s.rng, SHOCK, 0, 2.2)), 0, 50), won = got >= 26, w = won ? r.candidates[0]! : live(r).filter((c) => !c.isPlayer).sort((a, b) => (q.electors![b.id] ?? 0) - (q.electors![a.id] ?? 0))[0]!; q.groups = []; q.note = `The House chose ${w.name}. You had ${got} of 50 states.`; const e = s.elections.findLast((x) => x.raceId === r.id)!; e.winnerIds = [w.id]; e.recount = q.note; record(s, { kind: 'election', title: `The House chooses ${w.name}`, detail: q.note, importance: 3 }); news(s, 'prairie', `The House chooses ${w.name}`, q.note); settle(s, r, q, w);
}

// ---- November and after
function novemberOver(s: GameState, n: ElectionNight) {
  const r = s.race!, q = s.run!, t = sumVotes(n.precincts), ballots = Object.values(t).reduce((a, b) => a + b, 0), order = leaderIn(t); q.electors = Object.fromEntries(n.candidateIds.map((c) => [c, 0])); q.popular = t; for (const [code, c] of Object.entries(q.calls)) { q.winners[code] = c.to; q.electors[c.to]! += ELECTORS[code]!; }
  const top = leaderIn(q.electors)[0]!, winner = top[1] >= TO_WIN ? top[0] : null, me = q.electors.player ?? 0, name = (id: string) => n.names[id]!;
  const rec: ElectionRecord = { raceId: r.id, office: 'president', title: r.title, kind: 'general', day: n.day, totals: order.map(([id, votes]) => ({ id, name: name(id), votes })), byArea: Object.fromEntries(NATION_IDS.map((a) => [a, counted(n, n.end, a).totals])), turnout: ballots / n.registered, registered: n.registered, ballots, winnerIds: winner ? [winner] : [], playerRan: n.candidateIds.includes('player'), certified: null, recount: null }; s.elections.push(rec);
  const ev = record(s, { kind: 'election', title: winner ? `${name(winner)} is elected president` : 'Nobody wins 270 electoral votes', detail: leaderIn(q.electors).map(([c, v]) => `${name(c)} ${v}`).join(', '), importance: 3 }); news(s, 'ledger', ev.title, `Electoral votes: ${ev.detail}. Popular vote: ${order.map(([c, v]) => `${name(c)} ${pct(v / ballots, 1)}`).join(', ')}.`, ev.id);
  if (!winner) { toHouse(s, r, q); return; } q.stage = 'count'; s.careerLog.push({ day: s.day, text: `${winner === 'player' ? 'Elected' : 'Lost the race for'} president, ${me} electoral votes` }); interrupt(s, 'result', winner === 'player' ? 'You will be president' : 'You lost', winner === 'player' ? `${me} electoral votes. Someone just called you “the president-elect” and you looked behind you.` : `You won ${me} electoral votes. You can concede tonight and plan what comes next.`, 'night');
}
/** A week after election day, or once the House has chosen. */
export function certifyRun(s: GameState, e: ElectionRecord) { const r = s.race, q = s.run; if (!q || !r || r.id !== e.raceId) return; if (q.stage === 'house') { staffGoes(s); return; } settle(s, r, q, r.candidates.find((c) => c.id === e.winnerIds[0])!); }
const staffGoes = (s: GameState) => { rememberInnerCircle(s); endCampaignStaff(s); };
function crown(s: GameState, q: Run, w: Pick<Candidate, 'name' | 'portrait' | 'party' | 'position'>) { const now = president(s, generalDay(q.year)); q.winner = w.name; s.chiefs = [...s.chiefs.filter((c) => c.term !== q.year + 1), { name: w.name, portrait: w.portrait, party: w.party, position: { ...w.position }, term: q.year + 1, since: now.name === w.name ? now.since : q.year + 1 }]; }
function settle(s: GameState, r: Race, q: Run, w: Candidate) {
  const left = s.finance.balances.campaign; staffGoes(s); if (left > 0) post(s, 'campaign', -left, 'Leftover money given to charity'); crown(s, q, w); s.race = null; q.stage = w.isPlayer ? 'won' : 'lost'; if (!w.isPlayer) return;
  s.elected = { office: 'president', start: swearIn(q.year), areaIds: [...r.areaIds] }; interrupt(s, 'result', 'Your victory is official', `You are sworn in on January 20, ${q.year + 1}.${q.owed.length ? ` You promised ${q.owed.length} job${q.owed.length > 1 ? 's' : ''} along the way. People remember.` : ''}`, null);
}
/** Leaves the race before November. The rest of the country finishes it without you. */
export function endRun(s: GameState, title: string, detail: string) {
  const r = s.race!, q = s.run!; r.candidates[0]!.eliminated = true; q.stage = 'lost'; q.beat ??= structuredClone(live(r).filter((c) => !c.isPlayer).sort((a, b) => (q.delegates[b.id] ?? 0) - (q.delegates[a.id] ?? 0) || b.valence - a.valence)[0] ?? null); if (r.phase === 'general') q.foe ??= structuredClone(live(r).filter((c) => !c.isPlayer && c.id !== q.beat?.id)[0] ?? null); q.groups = []; staffGoes(s); const left = s.finance.balances.campaign; if (left > 0) post(s, 'campaign', -left, 'Leftover money given to charity');
  s.interrupts = s.interrupts.filter((i) => !i.link?.startsWith('run-')); s.race = null; s.careerLog.push({ day: s.day, text: `Ended the ${q.year} campaign for president` }); record(s, { kind: 'campaign', title, detail, importance: 3 }); interrupt(s, 'result', title, detail, 'career');
}
function resolveWithout(s: GameState, q: Run) {
  const a = q.beat, b = q.foe; if (!a) { q.winner = president(s, countDay(q.year) + 60).name; return; } const p = b ? 1 / (1 + Math.exp(-((a.valence - b.valence) * 3 + side(a.party) * mood(s, q.year) * 6 + side(a.party) * nationLean() * 6))) : 1, w = !b || roll(s.rng, SHOCK) < p ? a : b; crown(s, q, w); const t = `${w.name} is elected president`; record(s, { kind: 'election', title: t, detail: 'You watched from home.', importance: 2 }); news(s, 'ledger', t, b ? `They beat ${w === a ? b.name : a.name}.` : 'It was not close.'); interrupt(s, 'notice', t, 'You watched it on the couch, like everyone else.', null);
}
/** Words after a night: a primary win or loss, or November. */
export function speakRun(s: GameState): string {
  const n = s.night!, q = s.run!; if (n.kind === 'primary') { const won = q.contests.at(-1)!.states, mine = Object.values(won).some((x) => x.winner === 'player'); n.speech = mine ? 'victory' : 'concession'; if (onRun(s)) stir(q, 'player', mine ? 0.06 : 0.04); learn(s, 'speaking', 1); return mine ? 'You thanked volunteers by name until the clock ran out.' : 'You said it was not over, and it sounded true.'; }
  const won = q.electors && (q.electors.player ?? 0) >= TO_WIN; n.speech = won ? 'victory' : 'concession'; learn(s, won ? 'speaking' : 'trust', won ? 3 : 5); return won ? 'You spoke to the people who voted against you first. It was quiet, and then it was not.' : q.stage === 'house' ? 'You told them to go home and sleep. This will take a while.' : 'You called the winner, then you thanked everyone in the kitchen. People will remember how you did it.';
}
/** A rough chance before you file, 0 to 1. */
export const runOutlook = (s: GameState) => clamp(0.07 + (pres(s) ? 0.12 + overallApproval(s) : 0) + rungs(s) * 0.075 + nationalName(s) * 0.0018 + (side(s.player.party) ? 0 : -0.07) + (side(s.player.party) * mood(s, nextRunYear(s.day))) * 0.5 + (0.95 - DIFF[s.difficulty].rival) * 0.4 - (incumbent(s, nextRunYear(s.day))?.party === s.player.party ? 0.08 : 0), 0.03, 0.6);
