import type { CastRole, GameState } from './types.ts';
import { placeOf } from './place.ts';
import { STATES } from './content/states.ts';
import { STORY } from './content/stories.ts';
import { MAX_TIES } from './agenda.ts';
import { THEME } from './content/themes.ts';
import { ASSIST_IDS, assistAll, FUNDING } from './assist.ts';
import { hash32 } from './rng.ts';
import { DATA_VERSION, GAME_VERSION, SCHEMA } from './world.ts';
import { reconcile } from './core.ts';
import { emptyField, syncField } from './field.ts';
import { packaged, emptyMetro, goodLines, goodTowns, HOME, seedMetro } from './metro.ts';
import { COMPANIES, MEASURE, PRIZE, STYLES } from './content/metro.ts';
import { CLOUT_CAP, dailyGoals, emptyGoals, GOAL } from './goals.ts';
import { emptyPowers, noteOffice, POWER } from './powers.ts';
import { emptyBackers } from './backers.ts';
import { KIND, PLEDGE } from './content/backers.ts';
import { goodDate, KINDS, TWISTS } from './daily.ts';
import { MOMENT } from './content/moments.ts';
import { emptyPace } from './pace.ts';
import { stateMap } from './statemap.ts';
import { SITES } from './works.ts';
import { STATE_WORK } from './content/works.ts';
import { CALLS, KINDS as PICKS, POST_IDS, SERVICE_IDS } from './content/governor.ts';
import { FED_WORK, HOUSE_SEATS, NATIONAL, PANELS, RANKS, RHYTHMS, TELLS, TOPICS, WAYS } from './content/congress.ts';
import { FED_SITES } from './congress.ts';
import { isCongress } from './calendar.ts';
import { wide } from './governor.ts';
import { NATION_IDS } from './nation.ts';
import { MAX_OFFICE } from './run.ts';
import { CODES, DEBATE_WAYS, JOBS, MATES, OPENINGS, RHYTHM, SPEECHES } from './content/run.ts';
import { SLOTS, TOP_LEVEL } from './town.ts';
import { BUILDING, FACTION_IDS, ORDER } from './content/town.ts';
import { ROLES } from './cast.ts';
import { SCENE } from './content/cast.ts';
import { OPENING } from './content/opening.ts';
import { ASKS, BLOC, chamberOf, COMMITTEES, EXTRAS, PRESSES } from './content/capitol.ts';

export interface SaveFile { format: 'mandate-save'; schema: number; gameVersion: string; dataVersion: string; seed: string; checksum: string; savedDay: number; label: string; state: GameState }
export const checksum = (s: GameState) => { const t = JSON.stringify(s); return `${hash32(t).toString(16)}-${hash32([...t].length + t.slice(-4000)).toString(16)}-${t.length}`; };
export function toFile(s: GameState, label = ''): SaveFile { return { format: 'mandate-save', schema: SCHEMA, gameVersion: GAME_VERSION, dataVersion: DATA_VERSION, seed: s.seed, checksum: checksum(s), savedDay: s.day, label, state: s }; }

type Json = Record<string, unknown>;
/** Each step upgrades a save by one version. The original file is always kept as a backup first. */
export const MIGRATIONS: Record<number, (s: Json) => Json> = {
  // Version 1 had a single on/off alert setting and no inner circle.
  1: (s) => ({ ...s, schema: 2, alerts: typeof s.alerts === 'object' && s.alerts ? s.alerts : { urgent: true, expiring: true, elections: true, emergencies: true, notices: s.alerts !== false }, innerCircle: s.innerCircle ?? [], incoming: s.incoming ?? null }),
  // Version 2 knew only Olathe, and named the state legislature after Kansas.
  2: (s) => ({ ...(JSON.parse(JSON.stringify(s).replaceAll('"kansas-house"', '"state-house"')) as Json), schema: 3, place: null, agenda: null, stances: {} }),
  // Version 3 had no standing help, no alert for it and one starting amount.
  3: (s) => ({ ...s, schema: 4, alerts: { ...(s.alerts as Json), auto: true }, assist: assistAll(false), funding: 'standard' }),
  // Version 4 had no live map. People who had the game run their campaign week get help with it.
  4: (s) => ({ ...s, schema: 5, field: emptyField(), assist: { ...(s.assist as Json), field: !!(s.assist as Json)?.week } }),
  // Version 5 had no neighbors. Olathe’s are packaged. The game page finds the others after loading.
  5: (s) => ({ ...s, schema: 6, metro: emptyMetro(), assist: { ...(s.assist as Json), metro: false } }),
  // Version 6 had no goals, abilities or daily challenge. Offices already held still count.
  6: (s) => ({ ...s, schema: 7, goals: emptyGoals(), powers: { ...emptyPowers(), held: heldBefore(s) }, challenge: null }),
  // Version 7 had no companies offering money for promises.
  7: (s) => ({ ...s, schema: 8, backers: emptyBackers() }),
  // Version 8 had no quiet stretches and only a light seat in the statehouse. The seat opens in full the next day.
  8: (s) => ({ ...s, schema: 9, pace: emptyPace(), capitol: null, origin: { office: 'mayor', start: (s.careerLog as Json[])[0]?.text === 'Began as mayor' ? 'office' : 'campaign' } }),
  // Version 9 had no governor's office.
  9: (s) => ({ ...s, schema: 10, gov: null }),
  // Version 10 had no Congress.
  10: (s) => ({ ...s, schema: 11, congress: null }),
  // Version 11 had no race for president.
  11: (s) => ({ ...s, schema: 12, run: null, chiefs: [] }),
};
function heldBefore(s: Json): string[] {
  const won = (s.elections as Json[]).filter((e) => e.kind === 'general' && (e.winnerIds as string[])[0] === 'player' && (s.day as number) > (e.day as number) + 75).map((e) => String(e.office)), now = String((s.office as Json).id), started = (s.careerLog as Json[])[0]?.text === 'Began as mayor' ? ['mayor'] : [];
  return ['council', 'mayor', 'state-house'].filter((x) => x === now || won.includes(x) || started.includes(x));
}
export class SaveError extends Error {}
const obj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const SHAPE: Record<string, 'number' | 'string' | 'boolean' | 'object' | 'array'> = {
  schema: 'number', seed: 'string', nextId: 'number', day: 'number', startDay: 'number', lastBriefing: 'number', difficulty: 'string', rng: 'object', alerts: 'object', player: 'object', office: 'object', areas: 'array', people: 'object', seats: 'object', council: 'array', mayorName: 'string', managerName: 'string', clerkName: 'string', proposals: 'object', policies: 'array', audit: 'array', finance: 'object', economy: 'object', projects: 'object', storms: 'array', readiness: 'number', elections: 'array', opinionShifts: 'array', approvalHistory: 'array', promises: 'array', cooldowns: 'object', history: 'array', news: 'array', interrupts: 'array', pendingEffects: 'array', world: 'object', careerLog: 'array', innerCircle: 'array', retired: 'boolean', stances: 'object', ironman: 'boolean', assist: 'object', funding: 'string', field: 'object', metro: 'object', goals: 'object', powers: 'object', pace: 'object', origin: 'object', backers: 'object',
};
/** Treats a file purely as data. Rejects anything malformed, oversized or tampered with. */
export function fromText(text: string): { state: GameState; migratedFrom: number | null; label: string } {
  if (text.length > 40_000_000) throw new SaveError('This file is too large to be a MANDATE save.');
  let f: unknown; try { f = JSON.parse(text, (k, v) => { if (k === '__proto__' || k === 'constructor' || k === 'prototype') throw new SaveError('This file contains unsafe keys.'); return v; }); } catch (e) { throw e instanceof SaveError ? e : new SaveError('This file is not a readable save.'); }
  if (!obj(f) || f.format !== 'mandate-save' || !obj(f.state)) throw new SaveError('This is not a MANDATE save file.');
  if (f.checksum !== checksum(f.state as unknown as GameState)) throw new SaveError('This save is damaged or was edited. Try an earlier copy.');
  let st: Json = f.state; const from = Number(st.schema); if (!Number.isInteger(from) || from < 1) throw new SaveError('This save has no valid version.');
  if (from > SCHEMA) throw new SaveError('This save comes from a newer version of the game. Update first.');
  for (let v = from; v < SCHEMA; v++) { const m = MIGRATIONS[v]; if (!m) throw new SaveError(`Saves from version ${v} are no longer supported.`); st = m(st); }
  validate(st); if (from < SCHEMA) { syncField(st as unknown as GameState); seedMetro(st as unknown as GameState); noteOffice(st as unknown as GameState); const m = st as unknown as GameState; if (!m.night || m.night.finished) dailyGoals(m); } return { state: st as unknown as GameState, migratedFrom: from === SCHEMA ? null : from, label: typeof f.label === 'string' ? f.label.slice(0, 120) : '' };
}
/** The town comes from a file, so every field is checked before the map is drawn from it. */
function checkPlace(p: unknown) {
  if (p === null) return; const str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, num = (x: unknown, lo: number, hi: number) => typeof x === 'number' && x >= lo && x <= hi;
  if (!obj(p) || !str(p.id, 160) || !str(p.name, 80) || !p.name || !str(p.state, 2) || !Object.hasOwn(STATES, p.state as string) || !str(p.county, 80) || !num(p.pop, 500, 2e7) || !num(p.lon, -180, 180) || !num(p.lat, 10, 75) || !Array.isArray(p.shape) || p.shape.length > 400 || !p.shape.every((x) => str(x, 60_000)) || !Array.isArray(p.near) || p.near.length > 12 || !p.near.every((x) => str(x, 80))) throw new SaveError('This save has a damaged town.');
}
/** Headlines come from other people's sites, so links must be plain web addresses. */
export const webLink = (u: unknown): u is string => typeof u === 'string' && u.length < 2000 && /^https?:\/\/[^\s"'<>]+$/i.test(u);
function checkAgenda(g: unknown, st: unknown) {
  const fail = () => { throw new SaveError('This save has damaged local issues.'); }, str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n;
  if (!obj(st) || Object.entries(st).some(([t, a]) => !Object.hasOwn(THEME, t) || !THEME[t]!.approaches.some((x) => x.id === a))) fail();
  if (g === null) return; if (!obj(g) || !(g.searched === null || str(g.searched, 40)) || !Array.isArray(g.items) || g.items.length > 40 || !Array.isArray(g.surfaced) || !g.surfaced.every((x) => str(x, 40))) return fail();
  for (const x of g.items as Json[]) if (!obj(x) || !Object.hasOwn(THEME, String(x.theme)) || THEME[String(x.theme)]!.level !== x.level || typeof x.weight !== 'number' || !(x.weight >= 0 && x.weight <= 3) || typeof x.count !== 'number' || typeof x.live !== 'boolean' || !Array.isArray(x.sources) || x.sources.length > 5 || !(x.sources as Json[]).every((h) => obj(h) && str(h.title, 400) && str(h.site, 120) && str(h.date, 40) && webLink(h.url))) fail();
  if (g.ties !== undefined && (!Array.isArray(g.ties) || g.ties.length > MAX_TIES || !(g.ties as Json[]).every((x) => obj(x) && Object.hasOwn(STORY, String(x.story)) && str(x.place, 80) && obj(x.headline) && str(x.headline.title, 400) && str(x.headline.site, 120) && str(x.headline.date, 40) && webLink(x.headline.url)))) fail();
}
/** The map draws straight from this part, so every place and piece must exist. */
function checkField(f: Json, areas: Set<string>) {
  const at = (x: unknown) => typeof x === 'string' && areas.has(x), day = (x: unknown) => x === null || Number.isInteger(x), str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, list = (x: unknown, n: number): x is Json[] => Array.isArray(x) && x.length <= n && x.every(obj), levels = (x: unknown, lo: number) => obj(x) && Object.entries(x).every(([k, v]) => areas.has(k) && typeof v === 'number' && v >= lo && v <= 1);
  const r = f.rival, ok = levels(f.ground, -1) && levels(f.tired, 0) && Number.isInteger(f.scouted) && Number.isInteger(f.lastMoment)
    && list(f.units, 6) && f.units.every((u) => str(u.id, 20) && str(u.name, 40) && ['you', 'crew', 'aide'].includes(u.kind as string) && at(u.at) && (u.to === null || (at(u.to) && Number.isInteger(u.left) && Number.isInteger(u.arrives))) && day(u.until) && (u.order === null || ['canvass', 'rally', 'hold', 'scout', 'answer', 'away'].includes(u.order as string)))
    && (r === null || (obj(r) && str(r.name, 80) && Number.isInteger(r.portrait) && at(r.at) && at(r.next) && str(r.note, 200) && Number.isInteger(r.truce) && Number.isInteger(r.asked) && Number.isInteger(r.courtedOn)))
    && list(f.moments, 16) && f.moments.every((m) => str(m.id, 40) && Object.hasOwn(MOMENT, String(m.template)) && at(m.areaId) && str(m.rival, 80) && Number.isInteger(m.expires) && str(m.result, 400) && (m.choice === null || MOMENT[String(m.template)]!.options.some((o) => o.id === m.choice)))
    && list(f.log, 14) && f.log.every((p) => str(p.id, 40) && at(p.areaId) && str(p.text, 400) && Number.isInteger(p.day));
  if (!ok) throw new SaveError('This save has a damaged live map.');
}
/** The metro map, its votes and its offers all point at cities, so each one must exist. */
function checkMetro(g: GameState) {
  const m = g.metro as unknown as Json, str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, int = (x: unknown) => Number.isSafeInteger(x), num = (x: unknown, lo: number, hi: number) => typeof x === 'number' && x >= lo && x <= hi, list = (x: unknown, n: number): x is Json[] => Array.isArray(x) && x.length <= n && x.every(obj), fail = () => { throw new SaveError('This save has a damaged metro map.'); };
  if (!goodTowns(m.towns) || !goodLines(m.lines) || (g.place === null && (m.towns.length || m.lines.length)) || !list(m.cities, 12)) return fail();
  const known = new Set((g.place ? g.metro.towns : packaged()).map((t) => t.id)), ids = new Set(m.cities.map((c) => c.id as string)), at = (x: unknown) => typeof x === 'string' && ids.has(x), any = (x: unknown) => x === HOME || at(x), areas = new Set(g.areas.map((a) => a.id)), signed = (x: unknown) => x === null || str(x, 40);
  const offer = (o: unknown) => o === null || (obj(o) && int(o.amount) && (o.amount as number) >= 0 && typeof o.clawback === 'boolean' && areas.has(o.areaId as string) && (o.partner === null || at(o.partner))), terms = (t: unknown) => t === null || (obj(t) && any(t.host) && num(t.publicShare, 0, 1) && int(t.years) && ['team', 'public'].includes(t.upkeep as string) && ['team', 'city'].includes(t.rights as string)), st = m.stadium;
  const ok = ids.size === m.cities.length && (ids.size === 0 || (ids.size === known.size && [...ids].every((x) => known.has(x)))) && m.cities.every((c) => str(c.mayor, 80) && int(c.portrait) && Object.hasOwn(STYLES, String(c.style)) && num(c.tie, -1, 1) && num(c.pop, 1, 1e8) && num(c.jobs, 0, 1e8) && typeof c.owed === 'boolean' && int(c.scouted) && str(c.note, 200) && obj(c.marks) && ['land', 'taxes', 'workers', 'roads', 'living'].every((k) => num((c.marks as Json)[k], 0, 100)))
    && list(m.trips, 6) && m.trips.every((t) => g.field.units.some((u) => u.id === t.unitId) && any(t.cityId) && ['visit', 'court', 'scout'].includes(t.task as string) && (t.prizeId === null || str(t.prizeId, 40)) && int(t.left) && int(t.arrives) && int(t.until) && typeof t.done === 'boolean')
    && list(m.prizes, 14) && m.prizes.every((p) => str(p.id, 40) && Object.hasOwn(PRIZE, String(p.template)) && COMPANIES.includes(p.name as string) && any(p.at) && int(p.jobs) && int(p.ask) && (p.ask as number) > 0 && int(p.held) && (p.held as number) >= 0 && int(p.closes) && num(p.visits, 0, 20) && obj(p.bids) && Object.entries(p.bids).every(([k, v]) => at(k) && num(v, 0, 1e12)) && offer(p.offer) && signed(p.proposalId) && ['open', 'won', 'lost', 'gone'].includes(p.status as string) && (p.winner === null || any(p.winner)) && (p.check === null || (int(p.check) && p.offer !== null)) && str(p.result, 400))
    && (m.table === null || (obj(m.table) && Object.hasOwn(MEASURE, String(m.table.measure)) && any(m.table.sponsor) && int(m.table.day) && obj(m.table.lobby) && Object.entries(m.table.lobby).every(([k, v]) => at(k) && num(v, -2, 2)) && (m.table.vote === null || typeof m.table.vote === 'boolean')))
    && int(m.meets) && int(m.nextPrize) && list(m.results, 12) && m.results.every((r) => Object.hasOwn(MEASURE, String(r.measure)) && int(r.day) && int(r.yes) && int(r.no) && typeof r.passed === 'boolean' && list(r.votes, 13) && r.votes.every((v) => any(v.cityId) && typeof v.aye === 'boolean' && int(v.weight) && str(v.reason, 200)))
    && list(m.compacts, 12) && m.compacts.every((c) => str(c.id, 40) && Object.hasOwn(MEASURE, String(c.measure)) && int(c.since) && int(c.until) && int(c.annual) && (c.annual as number) >= 0 && Array.isArray(c.members) && c.members.every(at) && typeof c.joined === 'boolean' && typeof c.settled === 'boolean' && typeof c.opened === 'boolean' && signed(c.proposalId))
    && (ids.size === 0 ? m.chair === '' : any(m.chair)) && typeof m.running === 'boolean' && list(m.log, 24) && m.log.every((n) => str(n.id, 40) && any(n.cityId) && str(n.text, 400) && int(n.day))
    && (st === null || (obj(st) && str(st.team, 60) && any(st.home) && int(st.cost) && int(st.talks) && int(st.decides) && int(st.leaseEnds) && ['quiet', 'talks', 'building', 'open', 'settled'].includes(st.stage as string) && Array.isArray(st.hosts) && st.hosts.every(any) && num(st.rivalShare, 0, 1) && terms(st.terms) && terms(st.counter) && int(st.patience) && num(st.progress, 0, 1) && signed(st.proposalId) && (st.winner === null || any(st.winner)) && str(st.reply, 400) && (!st.authorized || (st.terms !== null && st.proposalId !== null))))
    && g.field.moments.every((x) => (MOMENT[x.template]!.when === 'metro') === (x.cityId !== undefined) && (x.cityId === undefined || at(x.cityId)));
  if (!ok) fail();
}
/** Goals name places and people, and clout buys real effects, so both are held to their limits. */
function checkGoals(g: GameState) {
  const day = (x: unknown) => Number.isSafeInteger(x), str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, num = (x: unknown) => typeof x === 'number' && Number.isFinite(x), list = (x: unknown, n: number): x is Json[] => Array.isArray(x) && x.length <= n, kinds = ['race', 'mayor', 'council', 'state-house', 'state-senate', 'governor', 'us-house', 'us-senate', 'president'];
  const q = g.goals as unknown as Json, p = g.powers as unknown as Json, c = g.challenge as unknown;
  const ok = (q.kind === null || kinds.includes(q.kind as string)) && [q.opened, q.until, q.mark, q.met, q.sweeps].every(day) && typeof q.swapped === 'boolean' && list(q.last, 3) && q.last.every((x) => str(x, 20))
    && list(q.items, 3) && q.items.every((x) => obj(x) && str(x.id, 200) && typeof x.template === 'string' && !!GOAL[x.template] && num(x.start) && num(x.target) && ['open', 'met'].includes(x.status as string) && (x.ref === null || str(x.ref, 160)) && (x.template !== 'gain' || spots(g).has(String(x.ref))))
    && day(p.clout) && (p.clout as number) >= 0 && (p.clout as number) <= CLOUT_CAP && list(p.held, 9) && p.held.every((x) => ['council', 'mayor', 'state-house', 'state-senate', 'governor', 'us-house', 'us-senate', 'president', 'chair'].includes(x as unknown as string)) && obj(p.used) && Object.entries(p.used).every(([k, v]) => Object.hasOwn(POWER, k) && day(v))
    && (c === null || (obj(c) && goodDate(c.date) && Object.hasOwn(KINDS, String(c.kind)) && Object.hasOwn(TWISTS, String(c.twist)) && day(c.end) && (c.result === null || (obj(c.result) && num(c.result.score) && list(c.result.parts, 6) && c.result.parts.every((x) => obj(x) && str(x.label, 60) && num(x.points) && num(x.of))))));
  if (!ok) throw new SaveError('This save has damaged goals or abilities.');
}
/** Bills, groups and votes all point at the game's own lists, so each name must exist. */
function checkCapitol(g: GameState) {
  const int = (x: unknown) => Number.isSafeInteger(x), str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, num = (x: unknown, lo: number, hi: number) => typeof x === 'number' && x >= lo && x <= hi, list = (x: unknown, n: number): x is Json[] => Array.isArray(x) && x.length <= n && x.every(obj), fail = () => { throw new SaveError('This save has a damaged statehouse.'); };
  const o = g.origin as unknown as Json, p = g.pace as unknown as Json, c = g.capitol as unknown; if (!['mayor', 'state-house', 'state-senate', 'governor', 'us-house', 'us-senate', 'president'].includes(o.office as string) || !['campaign', 'office'].includes(o.start as string) || typeof p.quiet !== 'boolean' || !list(p.held, 60) || !p.held.every((i) => str(i.id, 40) && int(i.day) && str(i.level, 20) && str(i.title, 400) && str(i.detail, 2000) && (i.link === null || str(i.link, 200)))) return fail();
  if (c === null) return; if (!obj(c) || !(c.chamber === 'state-house' || c.chamber === 'state-senate') || !chamberOf(placeOf(g).state, c.chamber, placeOf(g).id) || !list(c.blocs, 14)) return fail();
  const party = (x: unknown) => x === 'Democratic' || x === 'Republican', group = (x: unknown) => typeof x === 'string' && Object.hasOwn(BLOC, x) && !NATIONAL.includes(x), idea = (x: Json) => Object.hasOwn(THEME, String(x.theme)) && THEME[String(x.theme)]!.level === 'state' && THEME[String(x.theme)]!.approaches.some((a) => a.id === x.approach), extras = (x: unknown) => Array.isArray(x) && x.length <= 2 && x.every((e) => typeof e === 'string' && Object.hasOwn(EXTRAS, e)), nums = (x: unknown) => obj(x) && Object.entries(x).every(([k, v]) => group(k) && num(v, -3, 20));
  const tally = (t: unknown) => t === null || (obj(t) && int(t.yes) && int(t.no) && int(t.needed) && typeof t.passed === 'boolean' && list(t.rows, 14) && t.rows.every((r) => group(r.id) && int(r.yes) && int(r.no))), gov = c.governor, b = c.budget, served = c.served;
  const ok = typeof c.seated === 'boolean' && party(c.majority) && c.blocs.every((x) => group(x.id) && int(x.seats) && num(x.seats, 1, 500) && str(x.leader, 80) && int(x.portrait) && num(x.tie, -1, 1) && typeof x.owed === 'boolean') && c.blocs.length > 0 && c.blocs.some((x) => x.id === (c.majority === 'Democratic' ? 'd-lead' : 'r-lead'))
    && obj(gov) && str(gov.name, 80) && int(gov.portrait) && party(gov.party) && obj(gov.position) && num(gov.position.tax, -1, 1) && num(gov.position.growth, -1, 1) && num(gov.tie, -1, 1) && [c.opens, c.closes, c.terms, c.filed, c.nextVote].every(int) && (c.committee === null || Object.hasOwn(COMMITTEES, String(c.committee)))
    && list(c.bills, 24) && c.bills.every((x) => str(x.id, 40) && idea(x) && extras(x.extras) && (x.partner === null || group(x.partner)) && int(x.filed) && int(x.day) && ['committee', 'floor', 'other', 'governor', 'law', 'dead'].includes(x.stage as string) && nums(x.moved) && nums(x.met) && obj(x.push) && num(x.push.other, 0, 3) && num(x.push.governor, 0, 2) && tally(x.tally) && str(x.note, 300))
    && list(c.votes, 14) && c.votes.every((x) => str(x.id, 40) && idea(x) && group(x.sponsor) && int(x.opened) && int(x.day) && (x.aye === null || typeof x.aye === 'boolean') && typeof x.owed === 'boolean' && tally(x.tally) && (x.tally !== null || (c.blocs as Json[]).some((z) => z.id === x.sponsor)))
    && (b === null || (obj(b) && int(b.year) && int(b.day) && (b.ask === null || (Object.hasOwn(ASKS, String(b.ask)) && Object.hasOwn(PRESSES, String(b.press)))) && (b.areaId === null || g.areas.some((a) => a.id === b.areaId)) && (b.won === null || typeof b.won === 'boolean') && typeof b.paid === 'boolean' && str(b.note, 300)))
    && list(c.laws, 200) && c.laws.every((x) => idea(x) && int(x.day) && (x.chamber === 'state-house' || x.chamber === 'state-senate')) && obj(served) && int(served['state-house']) && int(served['state-senate']) && (c.heir === null || str(c.heir, 80)) && list(c.log, 14) && c.log.every((x) => str(x.id, 40) && str(x.text, 400) && int(x.day));
  if (!ok) fail();
}
/** Every place a save may name: this town's areas and, once you have run statewide, the regions of the state. */
const spots = (g: GameState) => new Set([...[...g.areas, ...(g.gov?.regions ?? [])].map((a) => a.id), ...(g.run ? NATION_IDS : [])]);
/** The governor's office holds money, votes and named places, so each part is checked against the game's own lists. */
function checkGov(g: GameState) {
  const v = g.gov as unknown, fail = () => { throw new SaveError('This save has a damaged governor’s office.'); }, map = stateMap(placeOf(g).state); if (v === null) { if (wide(g.office.id) || (g.race && wide(g.race.office)) || g.congress) fail(); return; } if (!obj(v) || !map) return fail();
  const int = (x: unknown) => Number.isSafeInteger(x), str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, num = (x: unknown, lo: number, hi: number) => typeof x === 'number' && x >= lo && x <= hi, yes = (x: unknown) => typeof x === 'boolean', list = (x: unknown, n: number): x is Json[] => Array.isArray(x) && x.length <= n && x.every(obj), party = (x: unknown) => x === 'Democratic' || x === 'Republican', group = (x: unknown) => typeof x === 'string' && Object.hasOwn(BLOC, x) && !NATIONAL.includes(x), here = (x: unknown) => typeof x === 'string' && !!map.names[x];
  const idea = (x: Json) => Object.hasOwn(THEME, String(x.theme)) && THEME[String(x.theme)]!.level === 'state' && THEME[String(x.theme)]!.approaches.some((a) => a.id === x.approach), nums = (x: unknown) => obj(x) && Object.entries(x).every(([k, n]) => group(k) && num(n, -3, 20)), four = (x: unknown, lo: number, hi: number, whole = false) => obj(x) && SERVICE_IDS.every((k) => num(x[k], lo, hi) && (!whole || int(x[k])));
  const one = (t: unknown) => t === null || (obj(t) && int(t.yes) && int(t.no) && int(t.needed) && yes(t.passed) && list(t.rows, 14) && t.rows.every((r) => group(r.id) && int(r.yes) && int(r.no))), two = (t: unknown) => obj(t) && one(t.house) && one(t.senate), secretary = (x: unknown) => obj(x) && str(x.id, 40) && str(x.name, 80) && int(x.portrait) && typeof x.kind === 'string' && Object.hasOwn(PICKS, x.kind) && party(x.party) && num(x.skill, 0, 100) && str(x.bio, 200);
  const works = (w: unknown) => { const lots = new Set<string>(), whole = (x: unknown) => int(x) && (x as number) >= 0; return obj(w) && list(w.built, map.regions.length * SITES) && w.built.every((x) => { const lot = `${x.areaId}/${x.slot}`, first = !lots.has(lot); lots.add(lot); return first && str(x.id, 40) && typeof x.kind === 'string' && !!STATE_WORK[x.kind] && here(x.areaId) && whole(x.slot) && (x.slot as number) < SITES && x.level === 1 && int(x.started) && int(x.opens) && yes(x.open) && whole(x.cost) && (x.named === null || str(x.named, 160)); }) && int(w.year) && whole(w.left) && yes(w.extra) && int(w.nextAsk) && (w.ask === null || (obj(w.ask) && here(w.ask.areaId) && typeof w.ask.kind === 'string' && !!STATE_WORK[w.ask.kind] && int(w.ask.opened) && int(w.ask.due))); };
  const r = v.regions as Json[], p = v.plan, b = v.book, d = v.disaster, posts = v.posts as Record<string, Json>, m = v.majority;
  const ok = Array.isArray(r) && r.length === map.regions.length && r.every((x, i) => obj(x) && x.id === map.regions[i]!.id && num(x.pop, 1, 1e8) && ['roads', 'stormwater', 'parks', 'congestion', 'affordability', 'safety'].every((k) => num(x[k], 0, 100)) && num(x.jobs, 0, 1e9) && num(x.housing, 0, 1e9) && num(x.turnout, 0, 3) && obj(x.lean) && num(x.lean.tax, -1, 1) && num(x.lean.growth, -1, 1) && ['families', 'renters', 'trades', 'professionals', 'retirees'].every((k) => obj(x.cohorts) && obj(x.approval) && num(x.cohorts[k], 0, 1) && num(x.approval[k], -1, 1)))
    && yes(v.seated) && yes(v.fresh) && [v.row, v.terms, v.plans, v.vetoes, v.nextBill, v.opens, v.closes, v.reserve].every(int) && (v.reserve as number) >= 0 && (v.left === null || int(v.left)) && four(v.marks, 0, 100) && four(v.levels, -2, 2, true) && num(v.tax, -2, 2) && int(v.tax) && num(v.ready, 0, 100)
    && list(v.blocs, 14) && v.blocs.every((x) => group(x.id) && int(x.seats) && int(x.house) && int(x.senate) && num(x.house, 0, 500) && num(x.senate, 0, 500) && str(x.leader, 80) && int(x.portrait) && num(x.tie, -1, 1) && yes(x.owed)) && (!v.seated || v.blocs.length > 0) && obj(m) && (m.house === null || party(m.house)) && party(m.senate)
    && obj(posts) && POST_IDS.every((k) => obj(posts[k]) && (posts[k]!.holder === null || secretary(posts[k]!.holder)) && list(posts[k]!.slate, 4) && (posts[k]!.slate as Json[]).every(secretary) && (posts[k]!.named === null || (obj(posts[k]!.named) && str((posts[k]!.named as Json).id, 40) && int((posts[k]!.named as Json).day))))
    && (p === null || (obj(p) && str(p.id, 40) && idea(p) && Array.isArray(p.extras) && p.extras.length <= 2 && p.extras.every((e) => typeof e === 'string' && Object.hasOwn(EXTRAS, e)) && int(p.filed) && int(p.day) && ['talks', 'law', 'dead'].includes(p.stage as string) && nums(p.moved) && nums(p.met) && Array.isArray(p.toured) && p.toured.length <= 4 && p.toured.every(here) && (p.tally === null || two(p.tally)) && str(p.note, 300)))
    && (b === null || (obj(b) && int(b.year) && int(b.day) && four(b.levels, -2, 2, true) && int(b.tax) && num(b.tax, -2, 2) && ['draft', 'sent', 'law', 'theirs'].includes(b.stage as string) && nums(b.moved) && nums(b.met) && (b.tally === null || two(b.tally)) && str(b.note, 300)))
    && list(v.desk, 14) && v.desk.every((x) => str(x.id, 40) && idea(x) && (v.blocs as Json[]).concat(g.capitol ? (g.capitol.blocs as unknown as Json[]) : []).some((z) => z.id === x.sponsor || x.result !== null) && group(x.sponsor) && int(x.opened) && int(x.day) && yes(x.owed) && two(x.tally) && (x.call === null || ['sign', 'veto', 'pass'].includes(x.call as string)) && (x.result === null || ['law', 'stopped', 'overridden'].includes(x.result as string)) && str(x.note, 300))
    && (d === null || (obj(d) && str(d.id, 40) && str(d.kind, 80) && int(d.day) && int(d.ends) && num(d.severity, 0, 1) && list(d.hits, 3) && d.hits.length > 0 && d.hits.every((h) => here(h.id) && num(h.need, 0, 200) && int(h.crews) && num(h.crews, 0, 12) && int(h.homes)) && int(d.crews) && Array.isArray(d.calls) && d.calls.every((c) => typeof c === 'string' && Object.hasOwn(CALLS, c)) && (d.aid === null || (obj(d.aid) && int(d.aid.day) && (d.aid.won === null || yes(d.aid.won)))) && int(d.cost) && (d.cost as number) >= 0 && (d.share === null || num(d.share, 0, 1)) && ['response', 'rebuild', 'closed'].includes(d.stage as string) && str(d.note, 300)))
    && list(v.past, 12) && v.past.every((x) => str(x.kind, 80) && int(x.day) && str(x.note, 400)) && list(v.laws, 120) && v.laws.every((x) => idea(x) && int(x.day) && yes(x.mine)) && list(v.log, 14) && v.log.every((x) => str(x.id, 40) && str(x.text, 400) && int(x.day) && (x.areaId === '' || here(x.areaId))) && works(v.works);
  if (!ok) fail();
}
/** The race for president names states, people and votes on every line, so each is checked against the game's own lists. */
function checkRun(g: GameState) {
  const q = g.run as unknown, fail = () => { throw new SaveError('This save has a damaged race for president.'); }, int = (x: unknown) => Number.isSafeInteger(x), str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, num = (x: unknown, lo: number, hi: number) => typeof x === 'number' && x >= lo && x <= hi, yes = (x: unknown) => typeof x === 'boolean', list = (x: unknown, n: number): x is Json[] => Array.isArray(x) && x.length <= n && x.every(obj), party = (x: unknown) => ['Democratic', 'Republican', 'Independent'].includes(x as string), day = (x: unknown) => x === null || int(x), state = (x: unknown) => CODES.includes(x as string), text = (x: unknown, n: number) => x === null || str(x, n);
  const place = (x: unknown) => obj(x) && num(x.tax, -1, 1) && num(x.growth, -1, 1); if (!list(g.chiefs, 60) || !(g.chiefs as unknown as Json[]).every((c) => str(c.name, 80) && int(c.portrait) && party(c.party) && place(c.position) && int(c.term) && int(c.since))) fail();
  if (q === null) { if (g.race?.office === 'president' || g.office.id === 'president' || g.elected?.office === 'president') fail(); return; } if (!obj(q)) return fail();
  const whole = (x: unknown, hi: number) => obj(x) && Object.entries(x).every(([k, v]) => str(k, 40) && int(v) && num(v, 0, hi)), by = (x: unknown, f: (v: unknown) => boolean) => obj(x) && Object.entries(x).every(([k, v]) => state(k) && f(v)), levels = (x: unknown, lo: number) => obj(x) && NATION_IDS.every((k) => num(x[k], lo, 1));
  const person = (c: unknown) => c === null || (obj(c) && str(c.id, 40) && str(c.name, 80) && int(c.portrait) && str(c.bio, 200) && party(c.party) && place(c.position) && num(c.valence, -2, 2) && levels(c.known, 0) && levels(c.persuasion, -1)), mate = (m: unknown) => obj(m) && str(m.id, 40) && typeof m.kind === 'string' && Object.hasOwn(MATES, m.kind) && str(m.name, 80) && int(m.portrait) && state(m.state) && num(m.risk, 0, 1) && int(m.checks) && text(m.found, 200);
  const ok = int(q.year) && (q.year as number) % 4 === 0 && party(q.party) && ['early', 'primaries', 'mate', 'floor', 'general', 'count', 'house', 'won', 'lost'].includes(q.stage as string) && int(q.filed) && person(q.foe) && person(q.beat) && day(q.clinched) && whole(q.delegates, 3000) && obj(q.momentum) && Object.values(q.momentum).every((v) => num(v, -2, 2))
    && list(q.contests, 12) && q.contests.every((c) => int(c.day) && str(c.name, 60) && by(c.states, (t) => obj(t) && whole(t.delegates, 300) && obj(t.shares) && Object.values(t.shares).every((v) => num(v, 0, 1)) && str(t.winner, 40)))
    && list(q.gone, 8) && q.gone.every((x) => str(x.id, 40) && int(x.day) && text(x.backs, 40) && int(x.asked)) && by(q.offices, (v) => int(v) && num(v, 0, MAX_OFFICE)) && Array.isArray(q.targets) && q.targets.length <= 8 && q.targets.every(state) && int(q.weekly) && num(q.weekly, 0, 1e9) && typeof q.rhythm === 'string' && Object.hasOwn(RHYTHM, q.rhythm)
    && by(q.leaders, (v) => obj(v) && text(v.by, 40) && num(v.work, 0, 10)) && (q.ballots === null || by(q.ballots, (v) => num(v, 0, 1))) && list(q.mates, 6) && q.mates.every(mate) && (q.mate === null || mate(q.mate)) && (q.speech === null || (typeof q.speech === 'string' && Object.hasOwn(SPEECHES, q.speech))) && day(q.scandal)
    && list(q.debates, 8) && q.debates.every((d) => int(d.day) && ['primary', 'general'].includes(d.kind as string) && str(d.foe, 80) && yes(d.done) && str(d.note, 200) && list(d.rounds, 3) && d.rounds.every((x) => typeof x.opening === 'string' && Object.hasOwn(OPENINGS, x.opening) && (x.way === null || (typeof x.way === 'string' && Object.hasOwn(DEBATE_WAYS, x.way))) && (x.hit === null || yes(x.hit))))
    && list(q.owed, 5) && q.owed.every((x) => str(x.who, 80) && JOBS.includes(x.job as string) && int(x.day)) && list(q.groups, 8) && q.groups.every((x) => str(x.id, 40) && str(x.name, 120) && str(x.leader, 80) && int(x.votes) && num(x.votes, 0, 3000) && num(x.tie, 0, 1) && str(x.ask, 100) && int(x.met) && yes(x.promised)) && int(q.dinners)
    && (q.electors === null || whole(q.electors, 538)) && by(q.winners, (v) => str(v, 40)) && whole(q.popular, 1e9) && text(q.winner, 80) && str(q.note, 300) && by(q.calls, (v) => obj(v) && str(v.to, 40) && int(v.at));
  if (!ok || (g.race?.office === 'president' && (g.race.areaIds.length !== 51 || !g.race.candidates.every((c) => person(c))))) fail();
}
/** Congress holds votes, promises and project money, so every group, bill and project must be one the game knows. */
function checkCongress(g: GameState) {
  const c = g.congress as unknown, fail = () => { throw new SaveError('This save has a damaged Congress.'); }, st = placeOf(g).state; if (c === null) { if (isCongress(g.office.id)) fail(); return; } if (!obj(c) || !HOUSE_SEATS[st] || !g.gov) return fail();
  const int = (x: unknown) => Number.isSafeInteger(x), whole = (x: unknown) => int(x) && (x as number) >= 0, str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, num = (x: unknown, lo: number, hi: number) => typeof x === 'number' && x >= lo && x <= hi, yes = (x: unknown) => typeof x === 'boolean', list = (x: unknown, n: number): x is Json[] => Array.isArray(x) && x.length <= n && x.every(obj), known = (o: object, x: unknown) => typeof x === 'string' && Object.hasOwn(o, x), party = (x: unknown) => x === 'Democratic' || x === 'Republican', group = (x: unknown) => NATIONAL.includes(x as string), here = (x: unknown) => g.gov!.regions.some((r) => r.id === x), office = (x: unknown) => x === 'us-house' || x === 'us-senate';
  const idea = (x: Json) => known(THEME, x.theme) && THEME[String(x.theme)]!.level === 'federal' && THEME[String(x.theme)]!.approaches.some((a) => a.id === x.approach), nums = (x: unknown) => obj(x) && Object.entries(x).every(([k, n]) => group(k) && num(n, -3, 20)), tally = (t: unknown) => t === null || (obj(t) && int(t.yes) && int(t.no) && int(t.needed) && yes(t.passed) && list(t.rows, 12) && t.rows.every((r) => group(r.id) && int(r.yes) && int(r.no)));
  const lots = new Set<string>(), w = c.works, p = c.president, sp = c.spending, h = c.hearing, m = c.majority, served = c.served;
  const works = () => obj(w) && list(w.built, g.gov!.regions.length * FED_SITES) && w.built.every((x) => { const lot = `${x.areaId}/${x.slot}`, first = !lots.has(lot); lots.add(lot); return first && str(x.id, 40) && known(FED_WORK, x.kind) && here(x.areaId) && whole(x.slot) && (x.slot as number) < FED_SITES && [1, 2, 3].includes(x.level as number) && int(x.started) && int(x.opens) && yes(x.open) && whole(x.cost) && (x.named === null || str(x.named, 160)); }) && whole(w.left) && int(w.nextAsk) && (w.ask === null || (obj(w.ask) && here(w.ask.areaId) && known(FED_WORK, w.ask.kind) && int(w.ask.opened) && int(w.ask.due)));
  const ok = office(c.chamber) && yes(c.seated) && (c.seated !== true || !isCongress(g.office.id) || c.chamber === g.office.id) && Array.isArray(c.district) && c.district.length > 0 && c.district.every(here) && Array.isArray(c.blocs) && c.blocs.length === NATIONAL.length && c.blocs.every((x, i) => obj(x) && x.id === NATIONAL[i] && int(x.seats) && whole(x.house) && whole(x.senate) && str(x.leader, 80) && int(x.portrait) && num(x.tie, -1, 1) && yes(x.owed)) && obj(m) && party(m.house) && party(m.senate)
    && obj(p) && str(p.name, 80) && num(p.tie, -1, 1) && (c.panel === null || known(PANELS, c.panel)) && whole(c.rank) && (c.rank as number) < RANKS.length && [c.party, c.touch, c.name].every((x) => num(x, 0, 100)) && known(RHYTHMS, c.rhythm) && [c.terms, c.filed, c.missed, c.holds, c.taxed, c.hearings].every(whole) && [c.nextVote, c.nextHearing].every(int) && obj(served) && whole(served['us-house']) && whole(served['us-senate'])
    && list(c.bills, 24) && c.bills.every((x) => str(x.id, 40) && idea(x) && Array.isArray(x.extras) && x.extras.length <= 2 && x.extras.every((e) => known(EXTRAS, e)) && (x.partner === null || group(x.partner)) && int(x.filed) && int(x.day) && ['committee', 'floor', 'other', 'president', 'law', 'dead'].includes(x.stage as string) && nums(x.moved) && nums(x.met) && obj(x.asks) && num(x.asks.other, 0, 3) && num(x.asks.president, 0, 2) && tally(x.tally) && str(x.note, 300))
    && list(c.votes, 14) && c.votes.every((x) => str(x.id, 40) && idea(x) && group(x.sponsor) && int(x.opened) && int(x.day) && num(x.lift, 0, 1) && (x.aye === null || yes(x.aye)) && yes(x.owed) && yes(x.there) && [null, 'won', 'lost'].includes(x.held as string | null) && tally(x.tally) && str(x.note, 300))
    && (sp === null || (obj(sp) && int(sp.year) && int(sp.day) && (sp.press === null || known(PRESSES, sp.press)) && ['open', 'shut', 'done'].includes(sp.stage as string) && (sp.since === null ? sp.stage !== 'shut' : int(sp.since)) && [null, 'deal', 'fight'].includes(sp.stand as string | null) && (sp.share === null || num(sp.share, 0, 5)) && str(sp.note, 300)))
    && (h === null || (obj(h) && str(h.id, 40) && known(TOPICS, h.topic) && str(h.witness, 80) && int(h.portrait) && int(h.opened) && int(h.day) && list(h.rounds, 3) && h.rounds.length === 3 && h.rounds.every((r) => known(TELLS, r.tell) && (r.way === null || known(WAYS, r.way)))))
    && list(c.laws, 200) && c.laws.every((x) => idea(x) && int(x.day) && yes(x.mine)) && list(c.log, 14) && c.log.every((x) => str(x.id, 40) && str(x.text, 400) && int(x.day) && (x.areaId === '' || here(x.areaId))) && works();
  if (!ok) fail();
}
/** Every building, order and promise must name something the game knows, on a real lot. */
function checkTown(g: GameState) {
  const t = g.town as unknown; if (t === undefined) return; const day = (x: unknown) => Number.isSafeInteger(x), str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, list = (x: unknown, n: number): x is Json[] => Array.isArray(x) && x.length <= n && x.every(obj), at = (x: unknown) => g.areas.some((a) => a.id === x), known = (o: object, x: unknown) => typeof x === 'string' && Object.hasOwn(o, x), lots = new Set<string>();
  const ok = obj(t) && list(t.built, g.areas.length * SLOTS) && t.built.every((b) => { const lot = `${b.areaId}/${b.slot}`, fresh = !lots.has(lot); lots.add(lot); return fresh && str(b.id, 40) && known(BUILDING, b.kind) && at(b.areaId) && day(b.slot) && (b.slot as number) >= 0 && (b.slot as number) < SLOTS && day(b.level) && (b.level as number) >= 1 && (b.level as number) <= TOP_LEVEL && day(b.started) && day(b.opens) && typeof b.open === 'boolean' && day(b.cost) && (b.named === null || str(b.named, 120)); })
    && list(t.orders, 3) && t.orders.every((o) => known(ORDER, o.id) && day(o.since)) && new Set(t.orders.map((o) => o.id)).size === t.orders.length && obj(t.mood) && FACTION_IDS.every((f) => { const m = (t.mood as Json)[f]; return typeof m === 'number' && m >= -1 && m <= 1; })
    && (t.ask === null || (obj(t.ask) && str(t.ask.id, 40) && FACTION_IDS.includes(t.ask.who as never) && (t.ask.want === 'build' ? known(BUILDING, t.ask.ref) && at(t.ask.areaId) : ['sign', 'stop'].includes(t.ask.want as string) && known(ORDER, t.ask.ref) && t.ask.areaId === null) && day(t.ask.opened) && day(t.ask.due) && typeof t.ask.promised === 'boolean'))
    && list(t.pledges, 3) && t.pledges.every((p) => known(BUILDING, p.building) && at(p.areaId) && day(p.made) && (p.due === null || day(p.due))) && obj(t.fund) && str(t.fund.key, 40) && day(t.fund.left) && (t.fund.left as number) >= 0 && typeof t.fund.extra === 'boolean' && [t.nextAsk, t.kept, t.broken].every(day);
  if (!ok) throw new SaveError('This save has a damaged town.');
}
/** The cast and their scenes point at the game's own script, so each name must exist in it. */
function checkStory(g: GameState) {
  const st = g.story as unknown; if (st === undefined) return; const day = (x: unknown) => Number.isSafeInteger(x), str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, list = (x: unknown, n: number): x is Json[] => Array.isArray(x) && x.length <= n && x.every(obj), role = (x: unknown) => ROLES.includes(x as CastRole), of = (x: unknown, k: string) => obj(x) && Object.hasOwn(OPENING.podiums, String(x.podium)) && Object.hasOwn(OPENING.halls, String(x.hall)) && Object.hasOwn(OPENING.quotes, String(x[k]));
  const ok = obj(st) && obj(st.cast) && ROLES.every((r) => { const m = (st.cast as Json)[r]; return obj(m) && m.role === r && str(m.name, 80) && !!m.name && day(m.portrait) && day(m.age) && typeof m.bond === 'number' && m.bond >= -1 && m.bond <= 1 && str(m.job, 80) && ['near', 'away', 'gone'].includes(m.place as string) && day(m.since) && (m.before === undefined || str(m.before, 80)); })
    && (st.opening === null || of(st.opening, 'quote')) && (st.center === undefined || g.areas.some((a) => a.id === st.center)) && Array.isArray(st.facts) && st.facts.length <= 600 && st.facts.every((x) => str(x, 60)) && list(st.memories, 90) && st.memories.every((m) => str(m.id, 40) && role(m.who) && day(m.day) && str(m.key, 60) && str(m.text, 400) && ['good', 'bad', 'plain'].includes(m.tone as string))
    && list(st.scenes, 8) && st.scenes.every((x) => str(x.id, 40) && Object.hasOwn(SCENE, String(x.template)) && day(x.opened) && day(x.expires) && ['open', 'done', 'lapsed'].includes(x.status as string) && (x.choice === null || SCENE[String(x.template)]!.options.some((o) => o.id === x.choice)) && str(x.result, 600))
    && list(st.lines, 12) && st.lines.every((x) => str(x.id, 40) && role(x.who) && day(x.day) && str(x.text, 400)) && [st.next, st.mark, st.counted].every(day) && obj(st.calls) && Object.entries(st.calls).every(([k, v]) => role(k) && day(v));
  if (!ok) throw new SaveError('This save has a damaged story.');
}
/** Deals move money and name places, so each must point at a real company, promise and area. */
function checkBackers(g: GameState) {
  const b = g.backers as unknown as Json, day = (x: unknown) => Number.isSafeInteger(x), str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n, list = (x: unknown, n: number): x is Json[] => Array.isArray(x) && x.length <= n && x.every(obj), num = (x: unknown, lo: number, hi: number) => typeof x === 'number' && x >= lo && x <= hi, yes = (x: unknown) => typeof x === 'boolean';
  const deal = (d: Json) => str(d.id, 40) && !!KIND[String(d.backer)] && !!PLEDGE[String(d.pledge)] && (PLEDGE[String(d.pledge)]!.area ? spots(g).has(String(d.areaId)) : d.areaId === null) && day(d.amount) && (d.amount as number) > 0;
  const ok = num(b.word, 0, 100) && day(b.nextOffer) && obj(b.ties) && Object.entries(b.ties).every(([k, v]) => !!KIND[k] && num(v, -1, 1)) && list(b.offers, 4) && b.offers.every((o) => deal(o) && day(o.opened) && day(o.expires) && yes(o.pushed))
    && list(b.deals, 80) && b.deals.every((d) => deal(d) && ['quiet', 'open'].includes(d.style as string) && ['open', 'called', 'kept', 'broken', 'void'].includes(d.status as string) && day(d.made) && str(d.raceId, 40) && (d.call === null || day(d.call)) && (d.status !== 'called' || d.call !== null) && (d.ended === null || day(d.ended)) && yes(d.stalled) && yes(d.exposed) && str(d.how, 200))
    && list(b.fallout, 80) && b.fallout.every((f) => str(f.id, 40) && str(f.deal, 40) && day(f.day) && ['found', 'story', 'proof', 'rival', 'leak', 'jobs', 'council', 'ads'].includes(f.kind as string));
  if (!ok) throw new SaveError('This save has damaged company deals.');
}
export function validate(s: Json) {
  for (const [k, t] of Object.entries(SHAPE)) { const v = s[k], ok = t === 'array' ? Array.isArray(v) : t === 'object' ? obj(v) : typeof v === t; if (!ok || (t === 'number' && !Number.isFinite(v))) throw new SaveError(`This save is missing or has a bad value for “${k}”.`); }
  if (ASSIST_IDS.some((k) => typeof (s.assist as Json)[k] !== 'boolean') || !Object.hasOwn(FUNDING, s.funding as string)) throw new SaveError('This save has damaged help settings.');
  const g = s as unknown as GameState; checkPlace(s.place); checkAgenda(s.agenda, s.stances); const at = placeOf(g); if (g.areas.length !== at.areas.length || g.areas.some((a, i) => a?.id !== at.areas[i]!.id)) throw new SaveError('This save has the wrong number of areas.');
  checkGov(g); checkCongress(g); checkRun(g); checkField(s.field as Json, spots(g)); checkMetro(g); checkGoals(g); checkCapitol(g); checkBackers(g); checkStory(g); checkTown(g);
  if (Object.values(g.finance.balances).some((b) => !Number.isSafeInteger(b))) throw new SaveError('This save has an invalid balance.');
  if (Object.values(reconcile(g)).some((d) => d !== 0)) throw new SaveError('The money in this save does not add up.');
  for (const [id, p] of Object.entries(g.proposals)) if (!obj(p) || p.id !== id || !obj(p.payload)) throw new SaveError('This save has a damaged request.');
  for (const seat of Object.values(g.seats)) if (seat.personId && !g.people[seat.personId]) throw new SaveError('This save refers to a person who does not exist.');
}
