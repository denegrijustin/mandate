import type { CampaignAction, Candidate, CohortId, GameState, IssueId, OfficeId, Party, Poll, Race } from './types.ts';
import { areaName, campCash, campScale, placeOf } from './place.ts';
import { govInfo } from './content/governor.ts';
import { govLimited, openState, wide } from './governor.ts';
import { homeRegion } from './statemap.ts';
import { districtOf, nationalName } from './congress.ts';
import { usInfo } from './content/congress.ts';
import { EngineError } from './types.ts';
import { ACTIONS, ADULT_SHARE, BACKGROUNDS, COHORTS, ISSUES, ORGS, REGISTERED_SHARE } from './content/scenario.ts';
import { clamp, int, normal, peek, peekNormal, pick, roll } from './rng.ts';
import { DIFF, area, regionsNow, interrupt, learn, money, newId, news, post, record, shiftOpinion, skill, staffEffect } from './core.ts';
import { limitOf } from './content/capitol.ts';
import { chamber, yearsServed } from './capitol.ts';
import { filingDay, generalDay, isCongress, isHigh, isState, parts, primaryDay, startDay, toDay } from './calendar.ts';
import { openSeats } from './staffing.ts';
import { personName } from './people.ts';
import { campaignHelp, debateHelp, startingFunds } from './assist.ts';
import { block, campaignStop, foeWork, ground, rivalRuns, youAreBusy } from './field.ts';
import { hometown } from './town.ts';
import { castRuns } from './cast.ts';
import { dailyRun, endRun, nextRunYear, runCloses, runOpens, runOutlook, skipsForRun, startRun, weeklyRun } from './run.ts';
import { partyPull, rivalStances, salience, stanceAppeal } from './agenda.ts';

export const SLOTS = (s: GameState) => (s.office.id === 'resident' ? 5 : 3);
export const orgName = (s: GameState, id: string) => placeOf(s).orgs[id] ?? id;
export const adCap = (s: GameState) => campCash(s, 40_000);
export interface Opening { office: Exclude<OfficeId, 'resident'>; title: string; year: number; files: number; general: number; eligible: boolean; why: string; needs: string; sacrifice: string }
/** Races the player could enter now. Closed or unlawful options explain why. */
export const minAge = (s: GameState, office: OfficeId) => (isState(office) ? chamber(s, office)?.age ?? 18 : isCongress(office) ? usInfo(placeOf(s).state, office)?.age ?? 25 : office === 'governor' ? govInfo(placeOf(s).state)?.age ?? 30 : office === 'president' ? 35 : 18);
function termLimited(s: GameState, office: OfficeId) { if (office === 'governor') return govLimited(s); if (!isState(office)) return false; const l = limitOf(placeOf(s).state), k = chamber(s, office); return !!l && !!k && yearsServed(s, office, l.both) + k.every > l.years; }
/** What you would start without, for someone who has not held the jobs that usually come first. */
export function skipCost(s: GameState, office: OfficeId): string[] {
  if (office === 'president') return skipsForRun(s);
  if (!isHigh(office) || s.powers.held.includes(office as 'governor')) return []; const h = s.powers.held, out: string[] = [];
  if (!h.includes('mayor') && !h.includes('council')) out.push('No city office behind you, so fewer voters know your name.'); if (office === 'state-senate' && !h.includes('state-house')) out.push('No House record. Your rival starts with more money and support, and you miss the House’s abilities.');
  if (isCongress(office)) {
    if (!h.includes('governor') && !h.some((x) => isState(x))) out.push('No state office behind you. Your rival starts with more money and support, and you miss those offices’ abilities.');
    if (office === 'us-senate' && !h.includes('governor') && !h.includes('us-house')) out.push('Never governor and never in the U.S. House. Fewer people across the state can picture you there.'); return out;
  }
  if (wide(office) && !h.some((x) => isState(x))) out.push('No statehouse record. Lawmakers do not know you, you miss their offices’ abilities, and your rival starts with more money and support.');
  return out;
}
/** A rough outlook before you file: 0 to 1, from things anyone can see. Never a forecast of the result. */
export function outlook(s: GameState, office: OfficeId): number {
  if (office === 'president') return runOutlook(s);
  const list = office === 'state-house' ? placeOf(s).district : (office === 'us-house' ? regionsNow(s).filter((r) => districtOf(s).includes(r.id)) : wide(office) ? regionsNow(s) : s.areas).map((a) => a.id), pop = list.reduce((n, id) => n + area(s, id).pop, 0), pull = list.reduce((n, id) => n + partyPull(s, office, s.player.party, id, s.player.position.tax) * area(s, id).pop, 0) / pop;
  const work = s.office.id === 'resident' ? 0 : list.reduce((n, id) => n + (area(s, id).approval.families + area(s, id).approval.trades + area(s, id).approval.retirees) / 3 * area(s, id).pop, 0) / pop + 0.1;
  return clamp(0.44 + pull * 0.75 + work * 1.1 + Math.min(0.12, s.elections.filter((e) => e.playerRan && e.kind === 'general').length * 0.05) - skipCost(s, office).length * 0.07 + (0.9 - DIFF[s.difficulty].rival) * 0.4, 0.05, 0.92);
}
export function openings(s: GameState): Opening[] {
  const { y } = parts(s.day), pl = placeOf(s), out: Opening[] = [];
  const add = (office: Opening['office'], year: number, needs: string, sacrifice: string) => {
    const top = office === 'president', f = top ? runCloses(year) : filingDay(year), opens = top ? runOpens(year) : toDay(year, 1, 2);
    const why = s.retired ? 'You retired.' : s.race ? 'You are already running.' : s.elected ? 'You just won an election.' : s.player.age + Math.floor((startDay(office, year + 1) - s.startDay) / 365.25) < minAge(s, office) ? `You must be ${minAge(s, office)} to serve.` : termLimited(s, office) ? `You have reached the state’s term limit for this ${office === 'governor' ? 'office' : 'chamber'}.` : top && (s.pres?.terms ?? 0) >= 2 ? 'Nobody may be elected president more than twice.' : s.office.id === 'president' && !top ? 'You are president. Finish your term first.' : office === 'council' && s.office.id === 'mayor' ? 'You already lead the council as mayor.' : s.office.id === office && s.office.until !== null && s.office.until > generalDay(year) + 90 ? 'Your current term runs past this election.' : s.day > f ? 'Filing has closed.' : s.day < opens ? `${top ? 'You can announce from' : 'Filing opens in'} January ${top ? year - 1 : year}.` : '';
    out.push({ office, title: placeOf(s).offices[office], year, files: f, general: generalDay(year), eligible: !why, why, needs, sacrifice });
  };
  const next = (ok: (yr: number) => boolean) => { let yr = y; while (!ok(yr) || s.day > filingDay(yr)) yr++; return yr; };
  add('mayor', next((x) => x % 4 === 3), `18 or older, U.S. citizen, registered voter, ${pl.name} resident`, s.office.id === 'mayor' ? 'Campaigning takes time from the job.' : 'Five months of long days');
  add('council', next((x) => x % 4 === 1), `18 or older, U.S. citizen, registered voter, ${pl.name} resident`, 'You would share power with six others.');
  for (const id of ['state-house', 'state-senate'] as const) { const k = chamber(s, id); if (k) add(id, next((x) => x % k.every === k.rem), `${k.age} or older, registered voter living in the district (illustrative district)`, s.office.id === 'mayor' ? 'If you win, you must leave the mayor’s office.' : s.office.id === 'council' ? 'If you win, you must leave the council.' : isState(s.office.id) && s.office.id !== id ? 'If you win, you change chambers and start over with its members.' : `Months each year in ${pl.info.capital}`); }
  const g = govInfo(pl.state); if (g) add('governor', next((x) => x % g.every === g.rem), `${g.age} or older, registered voter in ${pl.stateName}`, s.office.id === 'governor' ? 'Campaigning takes time from the job.' : s.office.id === 'resident' ? 'Five months on the road, in every region' : 'If you win, you must leave the office you hold.');
  for (const id of ['us-house', 'us-senate'] as const) { const u = usInfo(pl.state, id); if (u) add(id, id === 'us-senate' && s.office.id === id ? Math.max(parts(s.office.until!).y - 1, y) : next(u.votes), `${u.age} or older, U.S. citizen, resident of ${pl.stateName}${id === 'us-house' ? ' (illustrative district)' : ''}`, s.office.id === id ? 'Campaigning takes time from the job.' : s.office.id === 'resident' ? 'Five months on the road, and then a life in two places' : 'If you win, you must leave the office you hold.'); }
  add('president', nextRunYear(s.day), '35 or older, born a U.S. citizen, 14 years living in the country', s.office.id === 'president' ? 'You run the country and a campaign at the same time.' : s.office.id === 'resident' ? 'More than a year on the road, in 50 states' : 'More than a year on the road. You keep your office while you run, and leave it if you win.');
  return out.sort((a, b) => a.general - b.general);
}
const issueIds = Object.keys(ISSUES) as IssueId[];
function rival(s: GameState, i: number, areaIds: string[], partisan: Party | null): Candidate {
  const r = () => roll(s.rng, 'race'), strategy = (['ground', 'money', 'media'] as const)[i % 3]!, home = pick(s.rng, 'race', areaIds), base = [0.27, 0.21, 0.16][i] ?? 0.16;
  const jobs = ['former school board member', 'small business owner', 'retired fire captain', 'hospital administrator', 'real estate broker', 'nonprofit director', 'civil engineer', 'neighborhood association president'];
  const pos = { tax: clamp(normal(s.rng, 'race', [-0.45, 0.35, 0][i] ?? 0, 0.2), -1, 1), growth: clamp(normal(s.rng, 'race', [0.45, 0.1, -0.45][i] ?? 0, 0.2), -1, 1) };
  const pri: IssueId[] = []; while (pri.length < 3) { const x = pick(s.rng, 'race', issueIds); if (!pri.includes(x)) pri.push(x); }
  return {
    id: newId(s, 'cand'), name: personName(s), portrait: int(s.rng, 'race', 0, 11), isPlayer: false, party: partisan ?? pick(s.rng, 'race', ['Democratic', 'Republican', 'Independent'] as const), position: pos, priorities: pri, bio: `${pick(s.rng, 'race', jobs)}, ${int(s.rng, 'race', 34, 66)}`,
    funds: Math.round(campCash(s, strategy === 'money' ? 30_000 : 14_000) * DIFF[s.difficulty].rival), valence: normal(s.rng, 'race', 0.06, 0.09) * DIFF[s.difficulty].rival, known: Object.fromEntries(areaIds.map((a) => [a, clamp(base + (a === home ? 0.14 : 0) + r() * 0.05, 0, 1)])), persuasion: Object.fromEntries(areaIds.map((a) => [a, a === home ? 0.08 : 0])),
    endorsements: [], strategy, volunteers: strategy === 'ground' ? 26 : 12, lastMove: 'Filed to run', eliminated: false, formerAideId: null,
  };
}
export function startRace(s: GameState, office: OfficeId, year: number): Race {
  if (office === 'president') return startRun(s, year);
  const top = wide(office), regions = top ? openState(s).regions : null, home = top ? homeRegion(placeOf(s).state, placeOf(s).county) : '', missing = top && s.office.id !== office ? skipCost(s, office).length : 0, us = isCongress(office);
  const house = isHigh(office), upper = office === 'state-senate', proven = isState(s.office.id) || s.powers.held.some((x) => isState(x)), areaIds = office === 'us-house' ? districtOf(s) : office === 'state-house' ? placeOf(s).district : (regions ?? s.areas).map((a) => a.id), bg = BACKGROUNDS[s.player.profession], sitting = s.office.id !== 'resident', past = s.elections.filter((e) => e.playerRan && e.kind === 'general').length;
  const me: Candidate = {
    id: 'player', name: s.player.name, portrait: s.player.portrait, isPlayer: true, party: s.player.party, position: { ...s.player.position }, priorities: [...s.player.priorities], bio: bg.name, funds: 0, valence: 0,
    known: Object.fromEntries(areaIds.map((a) => [a, top ? fame(s, office, a, a === home) + past * 0.03 : clamp((s.office.id === 'mayor' ? 0.82 : isState(s.office.id) ? 0.76 : s.office.id === 'council' ? 0.45 : bg.known) * (upper && !proven && s.office.id !== 'mayor' ? 0.85 : 1) + past * 0.09 + (s.pursuit === 'commentator' ? 0.08 : 0), 0, 0.92)])), persuasion: Object.fromEntries(areaIds.map((a) => [a, hometown(s)])), endorsements: [], strategy: 'ground', volunteers: bg.org === 'neighbors' ? 22 : 10 + past * 4, lastMove: '', eliminated: false, formerAideId: null,
  };
  const count = house ? 1 : s.office.id === office ? 2 : 3, rivals = Array.from({ length: count }, (_, i) => rival(s, i, areaIds, house ? (s.player.party === 'Democratic' ? 'Republican' : 'Democratic') : null));
  // A dismissed aide with ambition may come back as an opponent.
  const foe = Object.values(s.people).find((p) => p.employment.length && p.status === 'elsewhere' && p.relationship < -0.3 && p.ambition > 55);
  const known = (office === 'mayor' || (house && isHigh(s.office.id) && s.field.rival?.party !== s.player.party) || (top && s.office.id !== 'resident' && s.field.rival?.party !== s.player.party)) && rivalRuns(s, rivals[0]!, areaIds);
  const cast = castRuns(s, rivals[0]!, office, known);
  if (foe && !house) { const c = rivals[known || cast ? 1 : 0]!; c.name = foe.name; c.formerAideId = foe.id; c.portrait = foe.portrait; c.bio = 'former member of your staff'; foe.employment.push({ roleId: 'opponent', from: s.day, to: null }); foe.ambition = 0; interrupt(s, 'notice', `${foe.name} is running against you`, 'They used to work for you and know how you operate.', 'race'); }
  // Away from the guided scenario at least one rival carries the other party's banner.
  if (s.agenda && !house && !known && !cast && ['Democratic', 'Republican'].includes(s.player.party)) rivals[0]!.party = s.player.party === 'Democratic' ? 'Republican' : 'Democratic';
  if (top) {
    // A record counts. Each step of the ladder behind you, and the job itself, makes you easier to picture as governor.
    me.valence = us ? 0.115 + (2 - missing) * 0.1 + (s.office.id === office ? (office === 'us-senate' ? -0.02 : -0.105) + ((s.congress?.touch ?? 50) - 50) * 0.0022 + s.congress!.missed * -0.004 : 0) + nationalName(s) * 0.0006 : 0.115 + (2 - missing) * 0.085 + (s.office.id === 'governor' ? 0.08 : 0);
    const c = rivals[0]!, now = s.capitol?.governor, k = campScale({ place: s.place, race: { office } }) / placeOf(s).camp; c.funds = Math.round(c.funds * k * (1 + missing * 0.2)); c.valence += 0.02 + missing * 0.035;
    if (!known) c.position.tax = (c.party === 'Democratic' ? 1 : -1) * clamp(Math.abs(normal(s.rng, 'race', 0.36, 0.14)), 0.1, 0.8);
    if (!known && !us && s.office.id !== 'governor' && now && now.party === c.party && roll(s.rng, 'race') < 0.5) { Object.assign(c, { name: now.name, portrait: now.portrait, position: { ...now.position }, bio: 'governor since the last election' }); c.valence += 0.04; for (const a of areaIds) c.known[a] = clamp(c.known[a]! + 0.2); }
    for (const a of areaIds) c.known[a] = clamp(c.known[a]! + 0.2 + missing * 0.05, 0, 0.92);
  }
  if (upper && !proven) for (const c of rivals) { c.funds = Math.round(c.funds * 1.4); c.valence += 0.05; for (const a of areaIds) c.known[a] = clamp(c.known[a]! + 0.08); }
  if (s.agenda) for (const c of rivals) c.stances = rivalStances(s, { office }, c);
  const general = generalDay(year), needPrimary = !house && rivals.length + 1 > 2, primary = needPrimary ? primaryDay(year) : null;
  if (s.finance.balances.campaign === 0) { post(s, 'campaign', startingFunds(top ? { place: s.place, race: { office } } : s, s.funding, s.player.profession, sitting), 'Starting money from supporters'); }
  const race: Race = {
    id: newId(s, 'race'), office, title: placeOf(s).offices[office], year, phase: needPrimary ? 'primary' : 'general', primary, general, candidates: [me, ...rivals], areaIds, nonpartisan: !house, debates: [...(primary ? [{ day: primary - 13, done: false }] : []), { day: general - 20, done: false }], prep: 0,
    plan: [], adSpend: { areaId: 'all', weekly: 0 }, polls: [], promises: [...s.player.priorities], log: [{ day: s.day, text: 'You filed to run.' }],
    orgs: Object.keys(ORGS).map((id, i) => ({ id, relations: Object.fromEntries([['player', bg.org === id ? 0.35 : 0], ...rivals.map((c) => [c.id, roll(s.rng, 'race') * 0.2])]), decides: (primary && i % 2 === 0 ? primary - 20 + i : general - 40 + i * 4), choice: null })),
  };
  s.race = race; s.field.lastMoment = s.day; s.elected = null; openSeats(s); campaignHelp(s);
  record(s, { kind: 'campaign', title: `You enter the race: ${race.title}`, detail: `${rivals.map((c) => c.name).join(', ')} ${rivals.length > 1 ? 'are' : 'is'} also running.`, importance: 2 });
  news(s, 'ledger', `${s.player.name} joins the race: ${race.title}`, `The field includes ${rivals.map((c) => `${c.name}, ${c.bio}`).join('; ')}.`);
  return race;
}
/** How many people in a region already know your name, from the jobs you have held. */
function fame(s: GameState, office: OfficeId, at: string, home: boolean): number { const h = s.powers.held, o = s.office.id, mine = !!s.congress?.district.includes(at), best = o === 'us-senate' ? 0.9 : o === 'us-house' ? (mine ? 0.84 : 0.42) : h.includes('us-senate') ? 0.78 : h.includes('us-house') && mine ? 0.66 : o === 'governor' ? 0.94 : h.includes('governor') ? 0.82 : o === 'state-senate' ? 0.52 : o === 'state-house' ? 0.48 : o === 'mayor' ? 0.42 : h.some((x) => isState(x)) ? 0.4 : h.includes('mayor') ? 0.34 : o === 'council' ? 0.24 : BACKGROUNDS[s.player.profession].known * 0.6; return clamp(best + (home ? 0.2 : office === 'us-house' ? 0.08 : 0) + nationalName(s) * 0.002, 0.06, 0.95); }
/** How well a candidate's views and priorities match one voter group in one area. */
export function fit(s: GameState, c: Candidate, areaId: string, k: CohortId): number {
  const a = area(s, areaId), h = COHORTS[k], loud = salience(s), d = Math.hypot(c.position.tax - clamp(h.tax + a.lean.tax, -1, 1), c.position.growth - clamp(h.growth + a.lean.growth, -1, 1));
  return 0.55 * (1 - d / 1.6) + 0.75 * c.priorities.reduce((n, i) => n + (h.issues[i] ?? 0) * (loud?.[i] ?? 1), 0);
}
/** Expected vote shares for one group. Used by elections and, with added error, by polls. */
export function shares(s: GameState, r: Race, areaId: string, k: CohortId, shock: Record<string, number> = {}): Record<string, number> {
  const list = r.candidates.filter((c) => !c.eliminated), w: Record<string, number> = {}; let sum = 0;
  for (const c of list) {
    let u = 1.5 * fit(s, c, areaId, k) + 1.4 * c.valence + 1.55 * (c.persuasion[areaId] ?? 0) + (shock[c.id] ?? 0);
    for (const o of c.endorsements) u += (ORGS[o]!.reach[k] ?? 0) * 1.5;
    if (c.isPlayer) { u += (skill(s, 'charisma') + skill(s, 'trust') - 0.9) * 0.3; if (s.office.id !== 'resident') u += area(s, areaId).approval[k] * 1.9 + 0.08; else u += area(s, areaId).approval[k] * 0.6; u += ground(s, areaId) * 0.3; }
    u += partyPull(s, r.office, c.party, areaId, COHORTS[k].tax) + stanceAppeal(s, r, c, k);
    w[c.id] = Math.pow(clamp(c.known[areaId] ?? 0, 0.02, 1), 0.85) * Math.exp(u); sum += w[c.id]!;
  }
  for (const id of Object.keys(w)) w[id]! /= sum;
  return w;
}
export function turnoutRate(s: GameState, r: Pick<Race, 'office' | 'phase'>, areaId: string, k: CohortId): number {
  const base = isState(r.office) ? 0.5 : wide(r.office) ? (parts(s.day).y % 4 === 0 ? 0.62 : 0.5) : r.phase === 'primary' ? 0.115 : 0.258;
  return clamp(base * COHORTS[k].turnout * area(s, areaId).turnout, 0.01, 0.92);
}
export const registered = (pop: number) => Math.round(pop * ADULT_SHARE * REGISTERED_SHARE);
/** True expected standing across the electorate. Only elections and polls may use it, never the interface. */
export function standing(s: GameState, r: Race, areaIds = r.areaIds): Record<string, number> {
  const tot: Record<string, number> = {}; let all = 0;
  for (const id of areaIds) { const a = area(s, id); for (const k of Object.keys(a.cohorts) as CohortId[]) { const v = a.pop * a.cohorts[k] * turnoutRate(s, r, id, k), sh = shares(s, r, id, k); all += v; for (const c of Object.keys(sh)) tot[c] = (tot[c] ?? 0) + sh[c]! * v; } }
  for (const c of Object.keys(tot)) tot[c]! /= all;
  return tot;
}
export function setPlan(s: GameState, plan: CampaignAction[]) {
  const r = s.race; if (!r || r.office === 'president') throw new EngineError('invalid', r ? 'Choose what kind of week you want instead.' : 'You are not running for office.');
  if (plan.length > SLOTS(s)) throw new EngineError('limit', `You can plan ${SLOTS(s)} activities a week.`);
  for (const a of plan) { const d = Object.hasOwn(ACTIONS, a.type) ? ACTIONS[a.type] : undefined; if (!d) throw new EngineError('invalid', 'Unknown activity.'); if (d.needs === 'area' && !r.areaIds.includes(a.areaId ?? '')) throw new EngineError('invalid', `${d.name} needs an area.`); if (d.needs === 'org' && !Object.hasOwn(ORGS, a.orgId ?? '')) throw new EngineError('invalid', `${d.name} needs a group.`); }
  r.plan = plan.map((a) => ({ ...a }));
}
export function setAds(s: GameState, areaId: string | 'all', weekly: number) {
  const r = s.race; if (!r || r.office === 'president') throw new EngineError('invalid', r ? 'Pick your target states instead.' : 'You are not running for office.');
  if (!Number.isInteger(weekly) || weekly < 0 || weekly > adCap(s) || (areaId !== 'all' && !r.areaIds.includes(areaId))) throw new EngineError('invalid', 'Weekly ads must be between $0 and ' + money(adCap(s)) + '.');
  r.adSpend = { areaId, weekly };
}
const up = (x: number, rate: number, cap = 1) => x + Math.max(0, cap - x) * clamp(rate, 0, 0.5);
export function reach(c: Candidate, areaId: string, known: number, persuade: number) { c.known[areaId] = up(c.known[areaId] ?? 0, known, 0.97); c.persuasion[areaId] = up(c.persuasion[areaId] ?? 0, persuade, 0.75); }
/** Ads fade as spending grows, and a citywide buy reaches each area much more thinly than a focused one. */
function ads(s: GameState, c: Candidate, r: Race, areaId: string | 'all', spend: number, power: number) { const ids = areaId === 'all' ? r.areaIds : [areaId], x = (Math.sqrt(spend / campCash(s, 3000)) / ids.length ** 0.62) * power; for (const id of ids) reach(c, id, 0.09 * x, 0.014 * x); }
function doAction(s: GameState, r: Race, a: CampaignAction) {
  const me = r.candidates[0]!, d = ACTIONS[a.type], pl = s.player, cost = campCash(s, d.cost);
  if (s.finance.balances.campaign < cost) { r.log.push({ day: s.day, text: `Skipped: ${d.name.toLowerCase()}. The campaign is out of money.` }); return; }
  if (cost) post(s, 'campaign', -cost, d.name);
  const eff = (0.45 + 0.55 * clamp(pl.energy / 70)) * (1 + staffEffect(s, 'campaign-manager') * 0.22), field = 1 + staffEffect(s, 'field-director') * 0.35, comms = 1 + staffEffect(s, 'campaign-comms', 'communication') * 0.35;
  pl.energy = clamp(pl.energy - d.energy * (1.25 - skill(s, 'endurance') * 0.5), 0, 100);
  switch (a.type) {
    case 'doors': { const crew = 0.55 + Math.sqrt(me.volunteers) / 8; reach(me, a.areaId!, 0.084 * eff * crew * field, 0.076 * eff * crew * field * (0.7 + skill(s, 'charisma') * 0.6)); learn(s, 'charisma', 0.35); campaignStop(s, a.areaId!, false); break; }
    case 'townhall': reach(me, a.areaId!, 0.125 * eff, 0.06 * eff * (0.5 + skill(s, 'speaking'))); learn(s, 'speaking', 0.7); learn(s, 'trust', 0.3); campaignStop(s, a.areaId!, true); break;
    case 'press': for (const id of r.areaIds) reach(me, id, 0.016 * eff * comms, 0.012 * eff * comms); me.valence = up(me.valence, 0.025 * eff * comms, 0.4); learn(s, 'economics', 0.3); break;
    case 'calls': { const k = r.areaIds.reduce((n, x) => n + me.known[x]!, 0) / r.areaIds.length, raised = Math.round(campScale(s) * (600 + 2_500 * (k + 0.2) * (0.6 + skill(s, 'economics') * 0.5 + skill(s, 'charisma') * 0.4)) * eff * (0.75 + roll(s.rng, 'race') * 0.5) * 0.68 ** r.plan.slice(0, Math.max(0, r.plan.indexOf(a))).filter((x) => x.type === 'calls').length); post(s, 'campaign', raised, 'Donations from calls'); break; }
    case 'volunteers': me.volunteers += Math.round((2 + skill(s, 'charisma') * 4) * eff * field); break;
    case 'debate-prep': r.prep = Math.min(3, r.prep + eff * comms); learn(s, 'speaking', 0.4); break;
    case 'endorsement': { const o = r.orgs.find((x) => x.id === a.orgId)!; if (!o.choice) o.relations.player = Math.min(1, (o.relations.player ?? 0) + 0.13 * eff * (0.7 + skill(s, 'negotiation') * 0.6)); break; }
    case 'rest': pl.stress = clamp(pl.stress - 6, 0, 100); break;
  }
}
/** Rivals plan from the same menu. They shore up weak areas and answer whoever is gaining. */
function rivalWeek(s: GameState, r: Race, c: Candidate) {
  const lvl = DIFF[s.difficulty].rival, eff = 0.92 * lvl * (wide(r.office) ? 0.84 : 1), me = r.candidates[0]!;
  const need = [...r.areaIds].sort((a, b) => value(s, r, c, b) - value(s, r, c, a)), t1 = c.next && r.areaIds.includes(c.next) ? c.next : need[0]!, t2 = need.find((x) => x !== t1) ?? t1, h1 = block(s, t1) * 1.25, h2 = block(s, t2), hot = [...r.areaIds].sort((a, b) => me.persuasion[b]! - me.persuasion[a]!)[0]!;
  const crew = 0.55 + Math.sqrt(c.volunteers) / 8, base = (1_700 * eff + c.known[t1]! * 2_000) * campScale(s); c.funds += Math.round(base * (c.strategy === 'money' ? 1.7 : 0.8));
  if (c.strategy === 'ground') { reach(c, t1, 0.12 * eff * crew * h1, 0.11 * eff * crew * h1); reach(c, t2, 0.07 * eff * crew * h2, 0.06 * eff * crew * h2); c.volunteers += 1; c.lastMove = `Knocked on doors in ${areaName(s, t1)}`; }
  else if (c.strategy === 'media') { for (const id of r.areaIds) reach(c, id, 0.034 * eff, 0.022 * eff); reach(c, t1, 0.09 * eff * h1, 0.04 * eff * h1); c.valence = up(c.valence, 0.02, 0.3); c.lastMove = 'Released a plan and did interviews'; }
  else { reach(c, t1, 0.07 * eff * h1, 0.05 * eff * h1); reach(c, t2, 0.07 * eff * h2, 0.04 * eff * h2); c.lastMove = `Met donors, then campaigned in ${areaName(s, t1)}`; }
  const spend = Math.min(c.funds, campCash(s, c.strategy === 'money' ? 5_200 : 1_800)); c.funds -= spend; ads(s, c, r, c.strategy === 'money' ? 'all' : t1, spend, 0.95);
  if (me.persuasion[hot]! > 0.22 && roll(s.rng, 'race') < 0.35) { reach(c, hot, 0.05 * eff, 0.06 * eff); c.lastMove = `Answered your push in ${areaName(s, hot)}`; }
  if (roll(s.rng, 'race') < 0.1 * lvl) { const id = pick(s.rng, 'race', r.areaIds); me.persuasion[id] = clamp(me.persuasion[id]! - 0.03, -0.4, 0.75); c.lastMove = `Criticized your record in ${areaName(s, id)}`; }
  const o = r.orgs.filter((x) => !x.choice).sort((x, y) => orgFit(c, y.id) - orgFit(c, x.id))[0]; if (o) o.relations[c.id] = Math.min(1, (o.relations[c.id] ?? 0) + 0.05 * lvl);
  // They set out for the next place now, so a scout can see it coming.
  c.at = t1; foeWork(s, c.name, t1, (c.strategy === 'ground' ? 0.1 : 0.07) * lvl); c.next = [...r.areaIds].sort((a, b) => value(s, r, c, b) - value(s, r, c, a)).find((x) => x !== t1) ?? t1;
}
const value = (s: GameState, _r: Race, c: Candidate, id: string) => area(s, id).pop * (1.4 - c.known[id]! - c.persuasion[id]!) * (1 + peek(s.seed, `${c.id}/${id}/${s.day}`) * 0.3);
const orgFit = (c: Candidate, id: string) => { const o = ORGS[id]!; return 0.6 * (1 - Math.hypot(c.position.tax - o.position.tax, c.position.growth - o.position.growth) / 1.6) + (c.priorities.includes(o.issue) ? 0.25 : 0); };
export function weeklyRace(s: GameState) {
  const r = s.race; if (!r) return; if (r.office === 'president') { weeklyRun(s); return; } const me = r.candidates[0]!;
  if (!me.eliminated) {
    if (r.adSpend.weekly) { const spend = Math.min(r.adSpend.weekly, Math.max(0, s.finance.balances.campaign)); if (spend > 0) { post(s, 'campaign', -spend, 'Ads'); ads(s, me, r, r.adSpend.areaId, spend, 1 + staffEffect(s, 'campaign-comms', 'communication') * 0.3); } }
    const f = staffEffect(s, 'fundraiser'); if (f) post(s, 'campaign', Math.round(f * campCash(s, 2_300) * (0.8 + roll(s.rng, 'race') * 0.4)), 'Money raised by your fundraiser');
    s.player.energy = clamp(s.player.energy + 9, 0, 100);
  }
  for (const c of r.candidates) if (!c.isPlayer && !c.eliminated) rivalWeek(s, r, c);
}
export function dailyRace(s: GameState) {
  dailyRun(s); const r = s.race; if (!r || r.office === 'president') return; const me = r.candidates[0]!, dow = parts(s.day).dow;
  // Planned activities happen Monday to Friday, in order.
  if (!me.eliminated && dow >= 1 && dow <= 5 && !youAreBusy(s)) { const a = r.plan[dow - 1]; if (a) doAction(s, r, a); }
  for (const o of r.orgs) if (!o.choice && s.day >= o.decides) {
    const list = r.candidates.filter((c) => !c.eliminated).map((c) => ({ c, v: orgFit(c, o.id) + (o.relations[c.id] ?? 0) + normal(s.rng, 'race', 0, 0.06) })).sort((a, b) => b.v - a.v);
    const top = list[0]; if (!top || top.v < 0.5) { o.choice = 'none'; continue; }
    o.choice = top.c.id; top.c.endorsements.push(o.id); r.log.push({ day: s.day, text: `${orgName(s, o.id)} endorsed ${top.c.isPlayer ? 'you' : top.c.name}.` });
    news(s, 'ledger', `${orgName(s, o.id)} backs ${top.c.name}`, `The group cited ${ISSUES[ORGS[o.id]!.issue].name.toLowerCase()} as its top concern.`); interrupt(s, 'notice', `Endorsement: ${orgName(s, o.id)}`, top.c.isPlayer ? 'They chose you.' : `They chose ${top.c.name}.`, 'race');
  }
  const d = r.debates.find((x) => !x.done && s.day >= x.day);
  if (d && !me.eliminated) {
    if (debateHelp(s)) { /* Done for the player. */ } else if (s.day === d.day) interrupt(s, 'election', 'Debate night', 'Choose how you will approach the debate.', 'debate');
    else if (s.day > d.day + 1) { d.done = true; me.valence -= 0.05; r.log.push({ day: s.day, text: 'You missed the debate. Voters noticed.' }); }
  }
}
export function debate(s: GameState, approach: 'policy' | 'contrast' | 'personal'): string {
  const r = s.race, d = r?.debates.find((x) => !x.done && s.day >= x.day); if (!r || !d) throw new EngineError('invalid', 'There is no debate right now.');
  if (!['policy', 'contrast', 'personal'].includes(approach)) throw new EngineError('invalid', 'Pick an approach.');
  const me = r.candidates[0]!, base = { policy: skill(s, 'economics') * 0.5 + skill(s, 'administration') * 0.5, contrast: skill(s, 'negotiation') * 0.4 + skill(s, 'speaking') * 0.6, personal: skill(s, 'charisma') * 0.5 + skill(s, 'trust') * 0.5 }[approach];
  const score = base * 0.7 + skill(s, 'speaking') * 0.3 + r.prep * 0.09 + (s.player.energy - 60) / 400 + normal(s.rng, 'race', 0, approach === 'contrast' ? 0.17 : 0.1), foe = r.candidates.filter((c) => !c.isPlayer && !c.eliminated).sort((a, b) => b.valence - a.valence)[0]!;
  const gain = clamp((score - 0.5) * 0.5, -0.12, 0.2); d.done = true; r.prep = 0; learn(s, 'speaking', 2.5); me.valence = clamp(me.valence + gain, -0.4, 0.5);
  for (const id of r.areaIds) me.known[id] = up(me.known[id]!, 0.08, 0.97);
  if (approach === 'contrast') { if (gain > 0.02) foe.valence -= 0.07; else me.valence -= 0.03; }
  const text = gain > 0.07 ? 'You won the night. Clips of your best answer are everywhere.' : gain > 0 ? 'A solid night. You came across as ready.' : gain > -0.05 ? 'A flat night. Few minds changed.' : 'A rough night. One answer keeps being replayed.';
  r.log.push({ day: s.day, text }); news(s, 'prairie', gain > 0.03 ? `${s.player.name} stands out in debate` : gain < -0.03 ? `${s.player.name} struggles in debate` : 'Candidates trade answers in debate', text); s.interrupts = s.interrupts.filter((i) => i.link !== 'debate');
  return text;
}
/** Buys a poll. The sample comes from its own random stream, so the election result cannot move. */
export function poll(s: GameState, sample: number): Poll {
  const r = s.race; if (!r) throw new EngineError('invalid', 'You can only commission a poll during a campaign.');
  if (r.office === 'president') throw new EngineError('invalid', 'Public polls are free in this race.');
  if (![300, 500, 900].includes(sample)) throw new EngineError('invalid', 'Choose 300, 500 or 900 people.');
  const pro = staffEffect(s, 'pollster'), cost = pollCost(s, sample); if (s.finance.balances.campaign < cost) throw new EngineError('funds', `This poll costs ${money(cost)}. The campaign has ${money(s.finance.balances.campaign)}.`);
  const id = newId(s, 'poll'); post(s, 'campaign', -cost, `Poll of ${sample} voters`, id);
  const noisy = (ids: string[], n: number, tag: string) => { const t = standing(s, r, ids), out: Record<string, number> = {}; let sum = 0; for (const c of Object.keys(t)) { const v = Math.max(0.005, t[c]! + peekNormal(s.seed, `${id}/${tag}/${c}`) * Math.sqrt((t[c]! * (1 - t[c]!)) / n) + peekNormal(s.seed, `house/${r.id}/${c}`) * 0.025 * (1 - pro * 0.7) * DIFF[s.difficulty].error); out[c] = v; sum += v; } for (const c of Object.keys(out)) out[c]! /= sum; return out; };
  const know = r.areaIds.reduce((n, a) => n + Math.max(...r.candidates.filter((c) => !c.eliminated).map((c) => c.known[a]!)), 0) / r.areaIds.length;
  const p: Poll = { id, day: s.day, field: `${sample} likely voters, last 4 days`, sample, margin: 0.98 / Math.sqrt(sample), shares: noisy(r.areaIds, sample, 'all'), undecided: clamp(0.36 - know * 0.3 - (r.phase === 'general' ? 0.05 : 0), 0.04, 0.4), byArea: Object.fromEntries(r.areaIds.map((a) => [a, noisy([a], sample / r.areaIds.length, a)])), source: pro ? 'Your pollster' : 'An outside firm' };
  r.polls.push(p); return p;
}
export const pollCost = (s: GameState, sample: number) => Math.round(sample * (placeOf(s).olathe ? 9 : 9 * placeOf(s).camp ** 0.7) * (wide(s.race?.office ?? '') ? 6 : 1) * (1 - staffEffect(s, 'pollster') * 0.4));
export function withdraw(s: GameState) {
  const r = s.race; if (!r) throw new EngineError('invalid', 'You are not running.');
  if (s.night && !s.night.finished) throw new EngineError('invalid', 'Votes are being counted.');
  if (r.office === 'president') { if (s.day >= r.general) throw new EngineError('invalid', 'The votes are in.'); endRun(s, 'You left the race for president', 'You told your staff in person. Some of them already knew.'); return; }
  r.candidates[0]!.eliminated = true; r.log.push({ day: s.day, text: 'You left the race.' }); record(s, { kind: 'campaign', title: 'You withdrew from the race', importance: 2 }); shiftOpinion(s, null, -0.02, 'You left the race');
}
