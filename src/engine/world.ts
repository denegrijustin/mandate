import type { Agenda, AreaState, Assist, BackgroundId, CohortId, CouncilMember, Difficulty, Funding, GameState, IssueId, MetroTown, OpeningPick, Party, Player, Position, SkillId } from './types.ts';
import { ANNUAL_GROWTH, BACKGROUNDS, MILL_2026, POP_2020 } from './content/scenario.ts';
import { placeFrom, placeOf, type PlaceSeed } from './place.ts';
import { chamberOf } from './content/capitol.ts';
import { emptyPace } from './pace.ts';
import { govInfo } from './content/governor.ts';
import { takeGov } from './governor.ts';
import { FILE_BY, takeSeat } from './capitol.ts';
import { takeUs } from './congress.ts';
import { usInfo } from './content/congress.ts';
import { clamp, int, normal, pick } from './rng.ts';
import { filingDay, fmtDate, isCongress, isState, parts, startDay, termStart } from './calendar.ts';
import { interrupt, newId, news, record } from './core.ts';
import { personName } from './people.ts';
import { startRace } from './campaign.ts';
import { takeOffice } from './tick.ts';
import { makePromises, weeklyOpinion } from './opinion.ts';
import { EngineError } from './types.ts';
import { takePres } from './president.ts';
import { approachOf, MAX_STANCES } from './agenda.ts';
import { emptyField, fieldHelp, syncField } from './field.ts';
import { emptyMetro, goodLines, goodTowns, seedMetro } from './metro.ts';
import { assistAll, ASSIST_IDS, FUNDING, weeklyHelp } from './assist.ts';
import { dailyGoals, emptyGoals } from './goals.ts';
import { emptyBackers } from './backers.ts';
import { newTown } from './town.ts';
import { applyOpening, newStory } from './cast.ts';
import { emptyPowers, noteOffice } from './powers.ts';
export const SCHEMA = 13, GAME_VERSION = '0.16.0', DATA_VERSION = 'us-2027.1';

export type StartOffice = GameState['origin']['office'];
/** When a career that begins with this office starts, and the election it follows or runs in. */
export function firstDay(place: PlaceSeed | null | undefined, office: StartOffice, start: 'campaign' | 'office'): { day: number; year: number } {
  if (office === 'president') { return start === 'office' ? { year: 2028, day: startDay('president', 2029) } : { year: 2028, day: filingDay(2027) }; }
  const at = placeFrom(place), k = isState(office) ? chamberOf(at.state, office, at.id) : office === 'governor' ? govInfo(at.state) : { every: 4, rem: 3 }; if (!k && !isCongress(office)) throw new EngineError('invalid', 'That office does not exist in this state.');
  if (isCongress(office)) { const u = usInfo(at.state, office); if (!u) throw new EngineError('invalid', 'That office does not exist here.'); let n = start === 'campaign' ? 2027 : 2026; while (!u.votes(n)) n++; return { year: n, day: start === 'campaign' ? filingDay(n) : startDay(office, n + 1) }; }
  let y = start === 'campaign' || office === 'mayor' ? 2027 : 2026; while (y % k!.every !== k!.rem) y++; return { year: y, day: start === 'campaign' ? filingDay(y) : termStart(y + 1) };
}
export interface NewCareer {
  seed: string; start: 'campaign' | 'office'; /** Leave out to begin at city hall. */ office?: StartOffice; name: string; age: number; hometown: string; portrait: number; education: string; profession: BackgroundId; family: string; party: Party; position: Position; priorities: IssueId[];
  style: Player['style']; ambition: Player['ambition']; ethics: Player['ethics']; difficulty: Difficulty; ironman: boolean;
  /** Leave out to run everything yourself. */ assist?: Assist; /** Leave out for what your background would raise. */ funding?: Funding;
  /** Leave out for the guided Olathe scenario. */ place?: PlaceSeed | null; /** Real neighbors for any other town. */ metro?: { towns: MetroTown[]; lines: string[] } | null; agenda?: Agenda | null; stances?: Record<string, string>;
  /** What you did on the night before. Only for a career that begins with a run for mayor. */ opening?: OpeningPick | null; /** Daily challenges have no cast. */ solo?: boolean;
}
export function makeMember(s: GameState, seat: string, ward: number | null, nextElection: number): CouncilMember {
  const n = (m: number, sd: number) => clamp(normal(s.rng, 'council-make', m, sd), -1, 1), job = ['teacher', 'accountant', 'contractor', 'nurse', 'attorney', 'coach', 'engineer', 'pastor'];
  return { id: newId(s, 'cm'), name: personName(s), seat, ward, position: { tax: n(-0.1, 0.4), growth: n(0.1, 0.42) }, safety: clamp(normal(s.rng, 'council-make', 0.5, 0.25), 0, 1), neighborhoods: clamp(normal(s.rng, 'council-make', 0.5, 0.25), 0, 1), relationship: n(0.05, 0.16), nextElection, portrait: int(s.rng, 'council-make', 0, 11), commitments: {}, bio: `Former ${pick(s.rng, 'council-make', job)}` };
}
export function createCareer(o: NewCareer): GameState {
  if (!o.name.trim() || o.name.length > 60) throw new EngineError('invalid', 'Enter a name of up to 60 characters.');
  if (!Number.isInteger(o.age) || o.age < 18 || o.age > 90) throw new EngineError('invalid', 'You must be between 18 and 90 to run.');
  if (new Set(o.priorities).size !== 3) throw new EngineError('invalid', 'Pick three priorities.');
  if (!Object.hasOwn(BACKGROUNDS, o.profession)) throw new EngineError('invalid', 'Pick a background.');
  if (o.funding && !Object.hasOwn(FUNDING, o.funding)) throw new EngineError('invalid', 'Pick a starting amount.');
  if (o.assist && ASSIST_IDS.some((k) => typeof o.assist![k] !== 'boolean')) throw new EngineError('invalid', 'Choose what the game should handle.');
  const office: StartOffice = o.office ?? 'mayor', campaign = o.start === 'campaign', { day, year } = firstDay(o.place, office, o.start), y = parts(day), at = placeFrom(o.place), k = isState(office) ? chamberOf(at.state, office, at.id) : null, pop = at.olathe ? POP_2020 * (1 + ANNUAL_GROWTH) ** (y.y + (y.m - 4) / 12 - 2020) : at.popStart, bg = BACKGROUNDS[o.profession];
  const cohort = (v: number) => Object.fromEntries((['families', 'renters', 'trades', 'professionals', 'retirees'] as CohortId[]).map((k) => [k, v])) as Record<CohortId, number>;
  const shareSum = at.areas.reduce((n, a) => n + a.popShare, 0);
  const areas: AreaState[] = at.areas.map((g) => { const { jobsPer, landmark: _l, ...seed } = at.seeds[g.id]!, p = Math.round((pop * g.popShare) / shareSum), hh = Math.round(p / 2.75); return { id: g.id, pop: p, households: hh, housing: Math.round(hh * 1.035), jobs: Math.round(p * jobsPer), ...structuredClone(seed), approval: cohort(campaign ? 0 : 0.06) }; });
  const skills: Record<SkillId, number> = { charisma: 45, trust: 45, negotiation: 40, administration: 40, crisis: 35, economics: 40, speaking: 42, endurance: 50 };
  for (const [k, v] of Object.entries(bg.skills)) skills[k as SkillId] += v;
  if (o.style === 'collaborative') skills.negotiation += 5; if (o.style === 'decisive') skills.crisis += 5; if (o.style === 'analytical') skills.economics += 5; if (o.ethics === 'strict') skills.trust += 4; else skills.negotiation += 4;
  const depts = { ...at.depts }, zero = { general: 0, capital: 0, office: 0, campaign: 0, personal: 0 };
  const start = { ...zero, general: at.reserves, personal: bg.funds * 2 };
  const s: GameState = {
    schema: SCHEMA, gameVersion: GAME_VERSION, dataVersion: DATA_VERSION, seed: o.seed, rng: { seed: o.seed, counters: {} }, nextId: 1, day, startDay: day, lastBriefing: day, difficulty: o.difficulty, ironman: o.ironman, assist: { ...(o.assist ?? assistAll(false)) }, funding: o.funding ?? 'standard',
    alerts: { urgent: true, expiring: true, elections: true, emergencies: true, notices: true, auto: true },
    player: { name: o.name.trim(), age: o.age, hometown: o.hometown, portrait: o.portrait, education: o.education, profession: o.profession, family: o.family, party: o.party, position: { ...o.position }, priorities: [...o.priorities], style: o.style, ambition: o.ambition, ethics: o.ethics, skills, energy: 85, stress: 20, attention: 5 },
    office: { id: 'resident', since: day, until: null }, pursuit: null, place: o.place ? structuredClone(o.place) : null, agenda: o.agenda ? structuredClone(o.agenda) : null, stances: {}, areas, people: {}, seats: {}, council: [], mayorName: '', managerName: '', clerkName: '', proposals: {}, policies: [], audit: [],
    finance: { balances: { ...start }, opening: { ...start }, ledger: [], debts: [], budget: { fy: y.y, mill: MILL_2026, depts }, adopted: null, revenueBase: { ...at.revenue }, years: [], ytd: { revenue: 0, expense: 0, debtService: 0 } },
    economy: { growth: 0.021, inflation: 0.026, interest: 0.041, unemployment: 0.036, salesIndex: 1, valueIndex: 1, costIndex: 1, confidence: 55, history: [] },
    projects: {}, storms: [], readiness: 42, race: null, elected: null, incoming: null, innerCircle: [], night: null, elections: [], opinionShifts: [], approvalHistory: [], promises: [], cooldowns: {}, history: [], news: [], interrupts: [], pendingEffects: [], world: { region: [] }, careerLog: [{ day, text: campaign ? `Filed to run: ${at.offices[office]}` : office === 'mayor' ? 'Began as mayor' : `Began in office: ${at.offices[office]}` }], origin: { office, start: o.start }, pace: emptyPace(), capitol: null, gov: null, congress: null, run: null, chiefs: [], pres: null, retired: false, field: emptyField(), metro: emptyMetro(), goals: emptyGoals(), powers: emptyPowers(), backers: emptyBackers(), challenge: null,
  };
  if (!o.solo) { s.story = newStory(o.seed, day); s.town = newTown(day); }
  s.managerName = personName(s); s.clerkName = personName(s); s.mayorName = personName(s);
  // Half the council is chosen with the mayor and half two years later.
  const next = (rem: number) => { let n = y.y; while (n % 4 !== rem) n++; return n; }, a = next(3), b = next(1);
  s.council = [makeMember(s, 'Ward 1', 1, a), makeMember(s, 'Ward 2', 2, a), makeMember(s, 'Ward 3', 3, b), makeMember(s, 'Ward 4', 4, b), makeMember(s, 'At large', null, a), makeMember(s, 'At large', null, b)];
  if (o.stances && s.agenda) for (const [t, a] of Object.entries(o.stances).slice(0, MAX_STANCES)) if (s.agenda.items.some((x) => x.theme === t) && approachOf(t, a)) s.stances[t] = a;
  weeklyOpinion(s);
  const top = office === 'governor' ? govInfo(at.state)! : null;
  if (top) { if (o.age < top.age) throw new EngineError('invalid', `You must be ${top.age} to serve as governor of ${at.stateName}.`); const past = pastOf(s, 'governor'); s.careerLog.unshift({ day, text: past }); record(s, { kind: 'career', title: 'Before this story began', detail: `${past}. The game filled this in.` }); }
  if (k) { if (o.age < k.age) throw new EngineError('invalid', `You must be ${k.age} to serve in the ${k.name}.`); const past = pastOf(s, office); s.careerLog.unshift({ day, text: past }); record(s, { kind: 'career', title: 'Before this story began', detail: `${past}. The game filled this in.` }); }
  const us = isCongress(office) ? usInfo(at.state, office)! : null; if (us) { if (o.age < us.age) throw new EngineError('invalid', `You must be ${us.age} to serve in the ${at.offices[office].split(',')[0]}.`); const past = pastOf(s, office); s.careerLog.unshift({ day, text: past }); record(s, { kind: 'career', title: 'Before this story began', detail: `${past}. The game filled this in.` }); }
  if (office === 'president') { if (o.age < (campaign ? 33 : 35)) throw new EngineError('invalid', 'You must be 35 to serve as president.'); const past = pastOf(s, office); s.careerLog.unshift({ day, text: past }); record(s, { kind: 'career', title: 'Before this story began', detail: `${past}. The game filled this in.` }); }
  if (campaign) { startRace(s, office, year); s.careerLog.at(-1)!.text = office === 'mayor' ? `Filed to run for mayor of ${at.name}` : `Filed to run: ${at.offices[office]}`; interrupt(s, 'notice', 'Welcome to the race', s.assist.week ? 'Your first week is planned. Press play to begin.' : 'Plan your first week, then press play.', 'race'); }
  else if (k && isState(office)) {
    s.office = { id: office, since: day, until: termStart(year + 1 + k.every) }; makePromises(s, s.player.priorities, s.office.until! - 30); takeSeat(s, office);
    record(s, { kind: 'career', title: `You take office: ${at.offices[office]}`, importance: 3 }); news(s, 'prairie', `${s.player.name} sworn in as ${k.member}`, `The new member is one of ${k.seats} in the ${k.short}.`); interrupt(s, 'result', `Welcome to ${at.info.capital}`, `The session opens today. Pick a committee and file your bills by ${fmtDate(s.capitol!.opens + FILE_BY)}.`, 'capitol');
  } else if (top) {
    s.office = { id: 'governor', since: day, until: termStart(year + 1 + top.every) }; takeGov(s, false); makePromises(s, s.player.priorities, s.office.until! - 30);
    record(s, { kind: 'career', title: `You take office: ${at.offices.governor}`, importance: 3 }); news(s, 'prairie', `${s.player.name} sworn in as governor`, `The new governor leads a state of ${Math.round(s.gov!.regions.reduce((n, r) => n + r.pop, 0) / 1e5) / 10} million people.`); interrupt(s, 'result', `Welcome to ${at.info.capital}`, 'Name your cabinet, write a budget by February 15 and pick one big plan for the year.', 'government');
  } else if (us && isCongress(office)) {
    s.office = { id: office, since: day, until: startDay(office, year + 1 + us.every) }; takeUs(s, office); makePromises(s, s.player.priorities, s.office.until! - 30);
    record(s, { kind: 'career', title: `You take office: ${at.offices[office]}`, importance: 3 }); news(s, 'prairie', `${s.player.name} sworn in to Congress`, `The new ${us.member} is one of ${us.seats} in the ${us.short}.`); interrupt(s, 'result', 'Welcome to Washington', 'Pick a committee, plan your weeks, and place your first projects at home.', 'congress');
  } else if (office === 'president') {
    s.office = { id: office, since: day, until: startDay('president', year + 5) }; s.chiefs = [{ name: s.player.name, portrait: s.player.portrait, party: s.player.party, position: { ...s.player.position }, term: year + 1, since: year + 1 }]; takePres(s, false); makePromises(s, s.player.priorities, s.office.until! - 30);
    record(s, { kind: 'career', title: `You take office: ${at.offices.president}`, importance: 3 }); news(s, 'prairie', `${s.player.name} sworn in as president`, 'It was cold, and the speech was short, and the whole world was watching.'); interrupt(s, 'result', 'Welcome to the White House', 'Name your cabinet, decide how to spend your weeks, and write a budget by April 15.', 'pres-cabinet');
  } else {
    s.office = { id: 'mayor', since: day, until: termStart(2032) }; s.mayorName = s.player.name; takeOffice(s); makePromises(s, s.player.priorities, s.office.until! - 30);
    record(s, { kind: 'career', title: `You take office: ${at.offices.mayor}`, importance: 3 }); news(s, 'ledger', `${s.player.name} sworn in as mayor`, 'The new mayor leads a seven-member council. The city manager runs daily operations.'); interrupt(s, 'result', 'Welcome to city hall', 'Your transition briefing is ready.', 'briefing');
  }
  if (o.place && o.metro && goodTowns(o.metro.towns) && goodLines(o.metro.lines)) { s.metro.towns = structuredClone(o.metro.towns); s.metro.lines = [...o.metro.lines]; }
  weeklyHelp(s); syncField(s); seedMetro(s); if (o.opening && campaign && office === 'mayor') applyOpening(s, o.opening); if (s.assist.field) fieldHelp(s); noteOffice(s); dailyGoals(s); return s;
}
/** A short, believable past for someone who starts above city hall. */
function pastOf(s: GameState, office: StartOffice): string {
  const job = BACKGROUNDS[s.player.profession].name.toLowerCase(), p = placeOf(s), years = clamp(Math.round((s.player.age - 22) / 3), 1, 12);
  return `${years} ${years === 1 ? 'year' : 'years'} as ${/^[aeiou]/.test(job) ? 'an' : 'a'} ${job} in ${p.name}, then ${office === 'president' ? 'one speech at a town meeting that eleven million people watched' : isCongress(office) ? 'years as the person every campaign in the state called first' : office === 'governor' ? 'years raising money for hospitals and other people’s campaigns, in every corner of the state' : office === 'state-senate' ? 'time on the library board and two seasons running other people’s campaigns' : 'volunteer work on a neighborhood board'}`;
}
/** Everything needed to begin this career again: same person, town, issues and world seed, on day one. */
export function restartOptions(s: GameState): NewCareer {
  const p = s.player, local = new Set(s.agenda?.items.filter((x) => x.level === 'local').map((x) => x.theme));
  return {
    seed: s.seed, start: s.origin.start, office: s.origin.office, name: p.name, age: p.age, hometown: p.hometown, portrait: p.portrait, education: p.education, profession: p.profession, family: p.family, party: p.party, position: { ...p.position }, priorities: [...p.priorities], style: p.style, ambition: p.ambition, ethics: p.ethics,
    difficulty: s.difficulty, ironman: s.ironman, assist: { ...s.assist }, funding: s.funding, place: s.place, metro: s.metro.towns.length ? { towns: s.metro.towns, lines: s.metro.lines } : null, opening: s.story?.opening ?? null, solo: !s.story, agenda: s.agenda ? { ...s.agenda, surfaced: [...local] } : null, stances: Object.fromEntries(Object.entries(s.stances).filter(([t]) => local.has(t))),
  };
}
