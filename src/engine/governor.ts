import type { AreaState, Bloc, CohortId, DeskBill, Disaster, DisasterCall, ExtraId, GameState, Governorship, IssueId, Money, Position, Post, PostId, Push, Secretary, ServiceId, StateBloc, StateBook, StatePlan, Tally, TwoTally } from './types.ts';
import { EngineError } from './types.ts';
import { BLOC, EXTRAS } from './content/capitol.ts';
import { CALLS, govInfo, KINDS, POSTS, POST_IDS, SERVICES, SERVICE_IDS, TAX_STEP } from './content/governor.ts';
import { THEME } from './content/themes.ts';
import { COHORTS } from './content/scenario.ts';
import { fmtDate, isCongress, parts, termStart, toDay } from './calendar.ts';
import { clamp, int, normal, pick, roll } from './rng.ts';
import { areaName, placeOf } from './place.ts';
import { interrupt, learn, money, newId, news, post, record, shiftOpinion, skill } from './core.ts';
import { apart, billName, chamber, clean, def, lean, major, partyOf, seat, share, stateThemes, strength, type Reason } from './capitol.ts';
import { personName } from './people.ts';
import { approachOf, settleStance } from './agenda.ts';
import { areaApproval, overallApproval } from './opinion.ts';
import { freshRegions, homeRegion, stateMap } from './statemap.ts';
import { push } from './field.ts';
import { dailyWorks, leaveWorks, newWorks, worksRun } from './works.ts';

/** The governor's office. You name a cabinet, write the state budget, sign or veto bills, push one big plan a year and lead
 *  the state through disasters. Lawmakers vote in the same groups as at the statehouse, so old friends and grudges come along.
 *  Dates, hearings and money are simplified and the same in every state. */
export const PLAN_BY = 60, TOURS = 4, TRADE = 0.26, ANSWER = 10;
const ST = 'governor';
/** Offices fought over on the map of the state: governor, and both chambers of Congress. */
export const wide = (office: string): office is 'governor' | 'us-house' | 'us-senate' => office === 'governor' || isCongress(office);
export const desk = (s: GameState): Governorship | null => (s.office.id === 'governor' && s.gov?.seated ? s.gov : null);
export const inGovSession = (s: GameState) => { const g = desk(s); return !!g && s.day >= g.opens && s.day <= g.closes; };
export const other = (p: 'Democratic' | 'Republican') => (p === 'Democratic' ? 'Republican' : 'Democratic');
const side = (s: GameState) => partyOf(s) ?? 'Republican';
const need = (s: GameState): Governorship => { const g = desk(s); if (!g) throw new EngineError('unauthorized', 'Only the governor can do this.'); return g; };
const note = (g: Governorship, s: GameState, tone: 'good' | 'bad' | 'plain', text: string, areaId = '') => { g.log.unshift({ id: newId(s, 'pulse'), day: s.day, areaId, tone, text }); g.log.length = Math.min(g.log.length, 14); };
const spend = (s: GameState, n: number) => { if (s.player.attention < n) throw new EngineError('limit', 'You have no meetings left this week. They reset on Monday.'); s.player.attention -= n; };
/** Everything the state takes in and spends in a year. An estimate from its population. */
export const stateMoney = (s: GameState): Money => Math.round(s.gov!.regions.reduce((n, r) => n + r.pop, 0) * 4_300);
const bucks = (n: number) => Math.round(n / 1e6) * 1e6;
const zero = (): Record<ServiceId, number> => ({ schools: 0, health: 0, roads: 0, safety: 0 });
const session = (y: number) => ({ opens: termStart(y), closes: toDay(y, 5, 10) });

// ---- The state itself
/** Opens the statewide map the first time you run. Your own region starts out knowing what your town thinks of you. */
export function openState(s: GameState): Governorship {
  if (s.gov) return s.gov; const p = placeOf(s), m = stateMap(p.state); if (!m) throw new EngineError('invalid', 'This place has no map of the state.');
  const regions = structuredClone(freshRegions(p.state)), home = regions.find((r) => r.id === homeRegion(p.state, p.county))!, town = s.areas.reduce((n, a) => n + a.pop, 0), known = s.office.id !== 'resident' || s.powers.held.length > 0;
  if (known) for (const k of Object.keys(home.approval) as CohortId[]) { const v = s.areas.reduce((n, a) => n + a.approval[k] * a.pop, 0) / town, state = s.powers.held.some((x) => x.startsWith('state')); home.approval[k] = clamp(v * (0.35 + 0.65 * Math.min(1, (town / home.pop) * 3)), -1, 1); for (const r of regions) if (r !== home) r.approval[k] = clamp(v * (state ? 0.6 : 0.3), -1, 1); }
  const mark = () => Math.round(clamp(normal(s.rng, ST, 50, 5), 36, 64)), d = session(parts(s.day).y + 1);
  s.gov = { regions, seated: false, row: 0, terms: 0, left: null, blocs: [], majority: { house: null, senate: 'Republican' }, posts: Object.fromEntries(POST_IDS.map((k): [PostId, Post] => [k, { holder: null, slate: [], named: null }])) as Record<PostId, Post>, marks: { schools: mark(), health: mark(), roads: mark(), safety: mark() }, ready: mark() - 6, reserve: 0, levels: zero(), tax: 0, book: null, plan: null, plans: 0, desk: [], nextBill: 0, ...d, disaster: null, past: [], laws: [], fresh: false, vetoes: 0, log: [], works: newWorks(s.day) };
  s.gov.reserve = bucks(stateMoney(s) * 0.07); return s.gov;
}
function seatAll(s: GameState, was: Bloc[]): Pick<Governorship, 'blocs' | 'majority'> {
  const house = seat(s, 'state-house', was, true), up = chamber(s, 'state-senate') ? seat(s, 'state-senate', house, true) : [], ids = [...new Set([...house, ...up].map((b) => b.id))];
  const blocs = ids.map((id): StateBloc => { const h = house.find((b) => b.id === id), u = up.find((b) => b.id === id); return { ...(h ?? u)!, house: h?.seats ?? 0, senate: u?.seats ?? 0, seats: (h?.seats ?? 0) + (u?.seats ?? 0) }; });
  // Nebraska's one chamber confirms and overrides on its own.
  return up.length ? { blocs, majority: { house: major(house), senate: major(up) } } : { blocs: blocs.map((b) => ({ ...b, senate: b.house, house: 0 })), majority: { house: null, senate: major(house) } };
}
export const seatsIn = (g: Governorship, c: 'house' | 'senate') => g.blocs.reduce((n, b) => n + b[c], 0);
export const chambers = (g: Governorship): ('house' | 'senate')[] => (g.majority.house ? ['house', 'senate'] : ['senate']);
export const chamberName = (s: GameState, c: 'house' | 'senate') => (c === 'house' || !s.gov!.majority.house ? chamber(s, 'state-house')!.short : 'Senate');

const draft = (g: Governorship, y: number): StateBook => ({ year: y, levels: { ...g.levels }, tax: g.tax, stage: 'draft', day: toDay(y, 4, 29), moved: {}, met: {}, tally: null, note: '' });
/** The first day, and the first day of every later term in a row. */
export function takeGov(s: GameState, again: boolean) {
  const g = openState(s), y = parts(s.day).y; g.terms++; if (!again) g.works.nextAsk = s.day + 80; g.row = again ? g.row + 1 : 1; g.left = null;
  if (!again) {
    const was = s.capitol?.blocs.map((b) => ({ ...b, tie: clamp(b.tie * 0.9, -1, 1), owed: false })) ?? g.blocs; Object.assign(g, seatAll(s, was), session(y), { seated: true, levels: zero(), tax: 0, plan: null, plans: 0, desk: [], book: null, disaster: null }); g.nextBill = g.opens + 24; if (s.day >= g.opens) g.book = draft(g, y);
    for (const k of POST_IDS) { if (!g.posts[k].slate.length) g.posts[k].slate = slate(s, k); if (g.posts[k].named) g.posts[k].named!.day = s.day + 14; } if (s.capitol) Object.assign(s.capitol.governor, { name: s.player.name, portrait: s.player.portrait, party: side(s), position: { ...s.player.position } });
  }
  post(s, 'office', 420_000, 'Governor’s office budget');
}
export function leaveGov(s: GameState) {
  const g = s.gov; if (!g?.seated) return; g.seated = false; g.left = s.day; leaveWorks(g);
  // Your own town judges you by how the state did, a little more warmly than the rest.
  const home = g.regions.find((r) => r.id === homeRegion(placeOf(s).state, placeOf(s).county)); if (home) for (const a of s.areas) for (const k of Object.keys(a.approval) as CohortId[]) a.approval[k] = clamp(home.approval[k] * 0.9 + 0.03, -1, 1); if (g.plan?.stage === 'talks') Object.assign(g.plan, { stage: 'dead', note: 'You left before the vote.' }); if (g.book && ['draft', 'sent'].includes(g.book.stage)) g.book = null; g.desk = g.desk.filter((b) => b.result); if (g.disaster) { g.past.unshift({ kind: g.disaster.kind, day: g.disaster.day, note: 'You left before the work was done.' }); g.disaster = null; }
  for (const k of POST_IDS) g.posts[k] = { holder: null, slate: [], named: null }; for (const b of g.blocs) b.owed = false; const left = s.finance.balances.office; if (left) post(s, 'office', -left, 'Returned at end of term');
  if (s.capitol) { const e = s.elections.filter((x) => x.office === 'governor' && x.kind === 'general').at(-1), won = e?.totals[0]; const lost = !!won && won.id !== 'player' && e!.day > s.day - 120, party = lost ? other(side(s)) : roll(s.rng, ST) < clamp(0.5 + (stateMap(placeOf(s).state)?.lean ?? 0), 0.1, 0.9) ? 'Democratic' : 'Republican', d = party === 'Democratic' ? 1 : -1; Object.assign(s.capitol.governor, { name: lost ? won!.name : personName(s), portrait: int(s.rng, ST, 0, 11), party, position: { tax: clamp(normal(s.rng, ST, d * 0.35, 0.15), -1, 1), growth: clamp(normal(s.rng, ST, 0.2, 0.2), -1, 1) }, tie: partyOf(s) === party ? 0.1 : -0.1 }); }
  s.interrupts = s.interrupts.filter((i) => !/^(gov|post|desk|plan|state-book|state-work|disaster)/.test(i.link ?? ''));
}
/** Why the law keeps you from running again, or null. */
export function govLimited(s: GameState): boolean {
  const l = govInfo(placeOf(s).state)?.limit, g = s.gov; if (!l || !g) return false; if (l.life) return g.terms >= l.terms; return g.row >= l.terms && (g.seated || (g.left !== null && s.day - g.left < 365 * 3));
}

// ---- The cabinet
const WORK: Record<PostId, string[]> = { money: ['state auditor', 'bank economist', 'city finance director'], schools: ['school superintendent', 'college president', 'high school principal'], health: ['hospital director', 'county health officer', 'nurse turned manager'], roads: ['highway engineer', 'transit director', 'construction manager'], safety: ['police chief', 'fire marshal', 'National Guard colonel'], jobs: ['factory owner', 'chamber of commerce director', 'farm co-op president'] };
function someone(s: GameState, k: PostId, kind: Secretary['kind']): Secretary {
  const mine = side(s), taken = new Set(POST_IDS.flatMap((x) => [s.gov!.posts[x].holder?.name, ...s.gov!.posts[x].slate.map((y) => y.name)])), old = kind === 'ally' ? Object.values(s.people).find((p) => p.employment.length > 0 && p.relationship > 0.1 && p.status !== 'elsewhere' && !taken.has(p.name)) : undefined, base = { expert: [64, 90], ally: [46, 74], bridge: [52, 80] }[kind] as [number, number];
  return { id: newId(s, 'sec'), name: old?.name ?? personName(s), portrait: old?.portrait ?? int(s.rng, ST, 0, 11), kind, party: kind === 'bridge' ? other(mine) : kind === 'ally' || roll(s.rng, ST) < 0.6 ? mine : other(mine), skill: old ? Math.round(old.traits.competence) : int(s.rng, ST, ...base), bio: old ? 'Worked for you before, and would again' : `Former ${pick(s.rng, ST, WORK[k])}` };
}
const slate = (s: GameState, k: PostId): Secretary[] => (['expert', 'ally', 'bridge'] as const).map((x) => someone(s, k, x));
/** The Senate, or the one chamber, votes on every name. */
export function confirmOdds(s: GameState, x: Secretary): number {
  const g = s.gov!, top = g.majority.senate, lead = g.blocs.find((b) => b.id === (top === 'Democratic' ? 'd-lead' : 'r-lead')); return clamp(0.66 + (x.party === top ? 0.16 : -0.14) + (x.kind === 'expert' ? 0.1 : x.kind === 'bridge' ? 0.08 : 0) + (lead?.tie ?? 0) * 0.5 + (x.skill - 60) * 0.004, 0.12, 0.98);
}
/** You may choose people as soon as your win is official. */
export const canName = (s: GameState) => !!desk(s) || s.elected?.office === 'governor';
export function readySlates(s: GameState) { const g = openState(s); for (const k of POST_IDS) if (!g.posts[k].holder && !g.posts[k].slate.length) g.posts[k].slate = slate(s, k); }
export function namePost(s: GameState, k: PostId, id: string): string {
  if (!canName(s) || !s.gov) throw new EngineError('unauthorized', 'Only the governor can fill the cabinet.'); if (!Object.hasOwn(POSTS, k)) throw new EngineError('invalid', 'Pick one of the listed jobs.'); const p = s.gov.posts[k], x = p.slate.find((y) => y.id === id); if (!x) throw new EngineError('not-found', 'That person is no longer available.'); if (p.holder) throw new EngineError('invalid', 'That job is filled.');
  p.named = { id, day: (desk(s) ? s.day : s.elected!.start) + 14 }; s.interrupts = s.interrupts.filter((i) => i.link !== 'cabinet' || POST_IDS.some((q) => !s.gov!.posts[q].holder && !s.gov!.posts[q].named)); return `You name ${x.name}. The vote is ${fmtDate(p.named.day)}.`;
}
export function dismissPost(s: GameState, k: PostId): string {
  const g = need(s); if (!Object.hasOwn(POSTS, k) || !g.posts[k].holder) throw new EngineError('invalid', 'Nobody holds that job.'); const x = g.posts[k].holder!; g.posts[k] = { holder: null, slate: [], named: null }; g.posts[k].slate = slate(s, k); shiftOpinion(s, null, -0.008, `You dismissed the ${POSTS[k].title.toLowerCase()}`);
  record(s, { kind: 'cabinet', title: `${x.name} leaves the cabinet`, detail: `You dismissed your ${POSTS[k].title.toLowerCase()}.`, importance: 2 }); note(g, s, 'plain', `${x.name} left the cabinet`); return `${x.name} is out. Pick someone new.`;
}
function hearing(s: GameState, k: PostId) {
  const g = s.gov!, p = g.posts[k], x = p.slate.find((y) => y.id === p.named!.id); p.named = null; if (!x) return;
  if (roll(s.rng, ST) < confirmOdds(s, x)) { p.holder = x; p.slate = []; for (const b of g.blocs) b.tie = clamp(b.tie + (x.kind === 'bridge' ? (def(b).party === x.party ? 0.06 : -0.02) : x.kind === 'ally' && def(b).party === side(s) ? 0.03 : 0), -1, 1); record(s, { kind: 'cabinet', title: `${x.name} is confirmed as ${POSTS[k].title.toLowerCase()}`, detail: x.bio, importance: 2 }); note(g, s, 'good', `${x.name} is confirmed`); if (POST_IDS.every((q) => g.posts[q].holder)) interrupt(s, 'result', 'Your cabinet is complete', 'All six jobs are filled.', 'cabinet'); return; }
  p.slate = [...p.slate.filter((y) => y !== x), someone(s, k, x.kind)]; shiftOpinion(s, null, -0.006, `The ${chamberName(s, 'senate')} turned down ${x.name}`); note(g, s, 'bad', `${x.name} was voted down`); interrupt(s, 'result', `${x.name} is voted down`, `The ${chamberName(s, 'senate')} said no. Pick someone else for ${POSTS[k].short.toLowerCase()}.`, 'cabinet');
}
export const postSkill = (s: GameState, k: PostId) => s.gov!.posts[k].holder?.skill ?? 36;

// ---- Winning votes
/** Where a budget sits on the same two axes as everything else. */
export const bookPosition = (levels: Record<ServiceId, number>, tax: number): Position => ({ tax: clamp(tax * 0.34 + (levels.schools + levels.health) * 0.16 + (levels.roads + levels.safety) * 0.04, -1, 1), growth: clamp(levels.roads * 0.2, -1, 1) });
type Ask = { on: 'plan'; plan: Pick<StatePlan, 'theme' | 'approach' | 'extras' | 'moved' | 'toured'> } | { on: 'budget'; book: Pick<StateBook, 'levels' | 'tax' | 'moved'> };
const ISSUE_OF: Record<ServiceId, IssueId[]> = { schools: ['parks'], health: ['housing'], roads: ['roads', 'transit', 'growth'], safety: ['safety'] };
/** Why a group leans the way it does on your plan or your budget. */
export function feel(s: GameState, b: StateBloc, x: Ask): { yes: number; reasons: Reason[] } {
  const d = def(b), mine = partyOf(s), r: Reason[] = [], ap = clamp(overallApproval(s) * 0.4, -0.07, 0.1);
  if (x.on === 'plan') {
    const t = THEME[x.plan.theme]!, a = approachOf(x.plan.theme, x.plan.approach)!, far = apart(d.position, a.position); r.push({ text: far < 0.4 ? 'Close to their own views' : far < 0.85 ? 'Some distance from their views' : 'Far from their views', by: 0.105 - far * 0.42 });
    if (d.cares.includes(t.issue)) r.push({ text: 'It is a subject they care about', by: 0.07 }); for (const e of x.plan.extras) r.push({ text: EXTRAS[e].name, by: lean(e, d, far) }); if (x.plan.toured.length) r.push({ text: 'You took it to the people', by: x.plan.toured.length * 0.022 });
  } else {
    const q = bookPosition(x.book.levels, x.book.tax), far = Math.abs(d.position.tax - q.tax) * 0.9 + Math.abs(d.position.growth - q.growth) * 0.1; r.push({ text: far < 0.35 ? 'It fits how they would spend' : far < 0.8 ? 'Not how they would spend' : 'Far from how they would spend', by: 0.24 - far * 0.4 });
    const extra = SERVICE_IDS.reduce((n, k) => n + (d.cares.some((i) => ISSUE_OF[k].includes(i)) ? x.book.levels[k] * 0.035 : 0), 0) - (d.cares.includes('taxes') ? x.book.tax * 0.04 : 0); if (extra) r.push({ text: extra > 0 ? 'It pays for what they care about' : 'It cuts what they care about', by: extra });
  }
  r.push(mine === null ? { text: 'You belong to neither party', by: -0.01 } : mine === d.party ? { text: 'You lead their party', by: 0.09 } : { text: 'You lead the other party', by: -0.07 });
  r.push({ text: b.tie > 0.05 ? 'They trust you' : b.tie < -0.05 ? 'They do not trust you' : 'They hardly know you', by: b.tie * 0.32 }, { text: ap >= 0 ? 'Voters back you' : 'Voters are unhappy with you', by: ap }); const m = (x.on === 'plan' ? x.plan : x.book).moved[b.id] ?? 0; if (m) r.push({ text: 'Your talks with them', by: m });
  return { yes: r.reduce((n, z) => n + z.by, 0), reasons: r.sort((p, q) => Math.abs(q.by) - Math.abs(p.by)) };
}
export const askPlan = (plan: Extract<Ask, { on: 'plan' }>['plan']): Ask => ({ on: 'plan', plan }), askBook = (book: Extract<Ask, { on: 'budget' }>['book']): Ask => ({ on: 'budget', book });
export const majorityOf = (g: Governorship, c: 'house' | 'senate') => Math.floor(seatsIn(g, c) / 2) + 1;
export const countVotes = (s: GameState, x: Ask, c: 'house' | 'senate') => s.gov!.blocs.reduce((n, b) => n + b[c] * share(feel(s, b, x).yes), 0);
function tallyOf(g: Governorship, c: 'house' | 'senate', yesShare: (b: StateBloc) => number): Tally { const rows = g.blocs.filter((b) => b[c]).map((b) => { const yes = Math.round(b[c] * yesShare(b)); return { id: b.id, yes, no: b[c] - yes }; }), yes = rows.reduce((n, r) => n + r.yes, 0), n = majorityOf(g, c); return { yes, no: seatsIn(g, c) - yes, needed: n, passed: yes >= n, rows }; }
const both = (g: Governorship, f: (b: StateBloc) => number): TwoTally => ({ house: g.majority.house ? tallyOf(g, 'house', f) : null, senate: tallyOf(g, 'senate', f) });
export const passed = (t: TwoTally) => (t.house?.passed ?? true) && (t.senate?.passed ?? true);
export const scoreText = (t: TwoTally) => [t.house, t.senate].filter((x) => !!x).map((x) => `${x!.yes} to ${x!.no}`).join(' and ');
const rollBoth = (s: GameState, x: Ask) => both(s.gov!, (b) => share(feel(s, b, x).yes + normal(s.rng, ST, 0, 0.045)));
export function meetGroup(s: GameState, blocId: string, on: 'plan' | 'budget' | null, how: 'listen' | 'persuade' | 'trade'): string {
  const g = need(s), b = g.blocs.find((x) => x.id === blocId); if (!b) throw new EngineError('not-found', 'That group has no seats this term.'); if (!['listen', 'persuade', 'trade'].includes(how)) throw new EngineError('invalid', 'Pick an approach.');
  if (how === 'listen') { spend(s, 1); const n = 0.05 + skill(s, 'negotiation') * 0.05; b.tie = clamp(b.tie + n * (1 - Math.max(0, b.tie)), -1, 1); learn(s, 'negotiation', 0.4); return `${b.leader} told you what matters: ${def(b).wants.replace(/^./, (x) => x.toLowerCase())}. They trust you a little more.`; }
  const w: Push | null = on === 'plan' && g.plan?.stage === 'talks' ? g.plan : on === 'budget' && g.book?.stage === 'sent' ? g.book : null; if (!w) throw new EngineError('stale', 'There is nothing of yours for them to vote on.'); const n = w.met[b.id] ?? 0;
  if (how === 'persuade') { if (n >= 2) throw new EngineError('limit', `${b.leader} has heard your case twice. Trade or change what you offer.`); spend(s, 1); const by = clamp((0.045 + skill(s, 'negotiation') * 0.08 + b.tie * 0.05) * (0.7 + roll(s.rng, ST) * 0.6) * (n ? 0.6 : 1), 0.02, 0.17); w.moved[b.id] = (w.moved[b.id] ?? 0) + by; w.met[b.id] = n + 1; learn(s, 'negotiation', 0.6); return by > 0.075 ? `${b.leader} came a long way toward you.` : `${b.leader} moved a little.`; }
  if (b.owed) throw new EngineError('limit', `You already owe the ${def(b).name.toLowerCase()} a signature.`); spend(s, 1); b.owed = true; w.moved[b.id] = (w.moved[b.id] ?? 0) + TRADE; note(g, s, 'plain', `You promised to sign a bill for the ${def(b).name.toLowerCase()}`); return `Deal. ${b.leader} will bring their members. You owe them a signature on the next bill they send you.`;
}

// ---- One big plan a year
export function whyNoPlan(s: GameState): string | null { const g = desk(s); if (!g) return 'Only the governor can do this.'; if (g.plans) return 'You can push one big plan a year.'; if (s.day < g.opens) return `The session opens ${fmtDate(g.opens)}.`; return s.day > g.opens + PLAN_BY ? 'It is too late to start a plan this session. The next one opens in January.' : null; }
export const planCost = (s: GameState, theme: string, approach: string, extras: ExtraId[]): Money => bucks(stateMoney(s) * Math.max(0, approachOf(theme, approach)!.position.tax) * 0.012 * (extras.includes('cap') ? 0.6 : 1));
export function startPlan(s: GameState, theme: string, approach: string, extras: ExtraId[]): string {
  const g = need(s), no = whyNoPlan(s); if (no) throw new EngineError('limit', no); if (typeof theme !== 'string' || !stateThemes.some((t) => t.id === theme) || !approachOf(theme, approach)) throw new EngineError('invalid', 'Pick a subject and an answer.');
  const e = [...clean(extras)], c = planCost(s, theme, approach, e); if (c > g.reserve) throw new EngineError('funds', `This costs ${money(c)}, and the state has ${money(g.reserve)} in savings.`); if (g.laws.some((l) => l.theme === theme && l.approach === approach)) throw new EngineError('invalid', 'That is already the law.');
  g.plan = { id: newId(s, 'plan'), theme, approach, extras: e, filed: s.day, day: toDay(parts(s.day).y, 4, 22), stage: 'talks', moved: {}, met: {}, toured: [], tally: null, note: '' }; g.plans = 1; s.interrupts = s.interrupts.filter((i) => i.link !== 'plan');
  const ev = record(s, { kind: 'plan', title: `Your big plan. ${billName(g.plan)}`, detail: THEME[theme]!.ask, importance: 2 }); news(s, 'prairie', `Governor ${s.player.name} bets the year on ${THEME[theme]!.name.toLowerCase()}`, `${approachOf(theme, approach)!.detail} Lawmakers vote in late April.`, ev.id); return `Your plan is out. Lawmakers vote ${fmtDate(g.plan.day)}.`;
}
const talks = (s: GameState): StatePlan => { const p = need(s).plan; if (p?.stage !== 'talks') throw new EngineError('stale', 'There is no plan before lawmakers.'); return p; };
export function amendPlan(s: GameState, extras: ExtraId[]): string { talks(s).extras = [...clean(extras)]; return extras.length ? 'Plan changed. Check how the groups feel now.' : 'Back to your original plan.'; }
/** Sells the plan outside the capitol. Voters there lean on their own lawmakers. */
export function tour(s: GameState, areaId: string): string {
  const p = talks(s), g = s.gov!, r = g.regions.find((x) => x.id === areaId); if (!r) throw new EngineError('not-found', 'Pick a region of the state.'); if (p.toured.includes(areaId)) throw new EngineError('limit', 'You already took it there.'); if (p.toured.length >= TOURS) throw new EngineError('limit', 'People have heard enough speeches about it.'); if (s.player.energy < 20) throw new EngineError('limit', 'You are too tired. Rest for a few days first.');
  spend(s, 1); s.player.energy = clamp(s.player.energy - 8, 0, 100); p.toured.push(areaId); push(s, areaId, 0.07); shiftOpinion(s, areaId, 0.012 + skill(s, 'speaking') * 0.014, 'You brought your plan there'); learn(s, 'speaking', 0.8); note(g, s, 'good', `You sold your plan in ${areaName(s, areaId)}`, areaId); return `A full room in ${areaName(s, areaId)}. Every group hears about it from home.`;
}
const SERVES: Record<string, ServiceId> = { 'st-school-funding': 'schools', 'st-health': 'health', 'st-roads': 'roads', 'st-crime': 'safety' };
/** What a new law does to the state. Laws that spend do more and cost more. */
function enact(s: GameState, x: { theme: string; approach: string; extras: ExtraId[] }, force: number, causeId: string) {
  const g = s.gov!, a = approachOf(x.theme, x.approach)!, k = force * strength(x.extras, null), paid = Math.max(0, a.position.tax), sv = SERVES[x.theme]; g.reserve = Math.max(0, g.reserve - Math.round(planCost(s, x.theme, x.approach, x.extras) * Math.min(1, force)));
  if (sv) g.marks[sv] = clamp(g.marks[sv] + (3 + paid * 2) * k, 0, 100); else if (x.theme === 'st-water') g.ready = clamp(g.ready + (7 + paid * 3) * k, 0, 100); else if (x.theme === 'st-housing') for (const r of g.regions) r.affordability = clamp(r.affordability + 2.5 * k, 0, 100); else if (x.theme === 'st-energy') s.economy.growth += 0.002 * k; else s.economy.confidence = clamp(s.economy.confidence + 3 * k, 0, 100);
  shiftOpinion(s, null, 0.055 * k, `The new law: ${a.label.replace(/^./, (z) => z.toLowerCase())}`, causeId, a.likes); settleStance(s, x.theme, x.approach, causeId);
}
function votePlan(s: GameState) {
  const g = s.gov!, p = g.plan!; p.tally = rollBoth(s, askPlan(p)); const how = scoreText(p.tally), name = billName(p); s.interrupts = s.interrupts.filter((i) => i.link !== 'plan');
  if (!passed(p.tally)) { const at = p.tally.house && !p.tally.house.passed ? 'house' : 'senate'; p.stage = 'dead'; p.note = `It failed in the ${chamberName(s, at)}, ${p.tally[at]!.yes} to ${p.tally[at]!.no}.`; const ev = record(s, { kind: 'plan', title: `Your plan fails. ${name}`, detail: p.note, importance: 3 }); shiftOpinion(s, null, -0.025, 'Your big plan failed', ev.id); note(g, s, 'bad', `Your plan failed, ${how}`); interrupt(s, 'result', 'Your plan has failed', `${name}. ${p.note}`, 'plan'); return; }
  p.stage = 'law'; p.note = `Passed ${how}. You signed it the same day.`; const ev = record(s, { kind: 'law', title: `Your plan is law. ${name}`, detail: `${p.note} ${approachOf(p.theme, p.approach)!.upside} ${approachOf(p.theme, p.approach)!.downside}`, importance: 3 }); g.laws.push({ theme: p.theme, approach: p.approach, day: s.day, mine: true }); shiftOpinion(s, null, 0.045, 'You passed your big plan', ev.id); enact(s, p, 1.4, ev.id);
  learn(s, 'negotiation', 3); learn(s, 'administration', 2); note(g, s, 'good', `Your plan is law: ${name}`); news(s, 'prairie', `Governor ${s.player.name} wins on ${THEME[p.theme]!.name.toLowerCase()}`, `${approachOf(p.theme, p.approach)!.detail} The votes were ${how}.`, ev.id); s.careerLog.push({ day: s.day, text: `As governor, won a state law on ${THEME[p.theme]!.name.toLowerCase()}` }); interrupt(s, 'result', 'Your plan is law', `${name}. ${p.note}`, 'plan');
}

// ---- The state budget
/** What a budget adds to savings in a year, or takes out. */
export function bookNet(s: GameState, levels: Record<ServiceId, number>, tax: number): Money { return bucks((stateMoney(s) / 100) * (0.35 + (s.economy.growth - 0.021) * 45 + ((postSkill(s, 'money') - 50) / 100) * 1.1 + tax * TAX_STEP - SERVICE_IDS.reduce((n, k) => n + levels[k] * SERVICES[k].step, 0)) - worksRun(s)); }
export function badBook(s: GameState, levels: unknown, tax: unknown): string | null {
  const l = levels as Record<ServiceId, number> | null, ok = (x: unknown) => Number.isInteger(x) && (x as number) >= -2 && (x as number) <= 2; if (typeof l !== 'object' || !l || !ok(tax) || SERVICE_IDS.some((k) => !ok(l[k]))) return 'Set every part of the budget.'; return s.gov!.reserve + bookNet(s, l, tax as number) < 0 ? 'This spends more than the state has. The law says the budget must balance.' : null;
}
export function sendBudget(s: GameState, levels: Record<ServiceId, number>, tax: number): string {
  const g = need(s), b = g.book; if (!b || !['draft', 'sent'].includes(b.stage)) throw new EngineError('unavailable', 'The budget is written in January.'); const no = badBook(s, levels, tax); if (no) throw new EngineError('invalid', no);
  const was = b.stage; b.levels = Object.fromEntries(SERVICE_IDS.map((k) => [k, levels[k]])) as StateBook['levels']; b.tax = tax; b.stage = 'sent'; s.interrupts = s.interrupts.filter((i) => i.link !== 'state-book'); if (was === 'draft') { record(s, { kind: 'budget', title: 'You send lawmakers a state budget', detail: `Savings would ${bookNet(s, levels, tax) >= 0 ? 'grow' : 'shrink'} by ${money(Math.abs(bookNet(s, levels, tax)))}.`, importance: 2 }); } return was === 'draft' ? `Sent. Lawmakers vote ${fmtDate(b.day)}.` : 'Budget changed. Check how the groups feel now.';
}
/** What lawmakers write when they turn yours down. */
export const theirBook = (g: Governorship): Pick<StateBook, 'levels' | 'tax'> => { const h = g.majority.house ?? g.majority.senate, same = h === g.majority.senate; return same ? h === 'Democratic' ? { levels: { schools: 1, health: 1, roads: 0, safety: 0 }, tax: 1 } : { levels: { schools: 0, health: -1, roads: 0, safety: 1 }, tax: -1 } : { levels: zero(), tax: 0 }; };
function voteBudget(s: GameState) {
  const g = s.gov!, b = g.book!; s.interrupts = s.interrupts.filter((i) => i.link !== 'state-book'); b.tally = rollBoth(s, askBook(b)); const how = scoreText(b.tally), was = { ...g.levels, tax: g.tax }; if (passed(b.tally)) { b.stage = 'law'; b.note = `Passed ${how}.`; } else { b.stage = 'theirs'; Object.assign(b, theirBook(g)); b.note = `Lawmakers turned yours down, ${how}, and wrote their own.`; }
  let cut = 0; while (g.reserve + bookNet(s, b.levels, b.tax) < 0 && cut++ < 8) { const k = [...SERVICE_IDS].sort((x, y) => b.levels[y] - b.levels[x])[0]!; if (b.levels[k] <= -2) break; b.levels[k]--; }
  g.levels = { ...b.levels }; g.tax = b.tax; const ev = record(s, { kind: 'budget', title: b.stage === 'law' ? 'Your state budget passes' : 'Lawmakers write their own budget', detail: b.note, importance: 3 }), lift = SERVICE_IDS.reduce((n, k) => n + (g.levels[k] - was[k]) * 0.007, 0); shiftOpinion(s, null, b.stage === 'law' ? 0.02 : -0.02, ev.title, ev.id);
  if (lift) shiftOpinion(s, null, lift, 'What the state budget pays for', ev.id, { families: 1.4, renters: 1.4, trades: 0.8, professionals: 0.6, retirees: 0.8 }); const dt = g.tax - was.tax; if (dt) shiftOpinion(s, null, -dt * 0.024, dt > 0 ? 'State taxes went up' : 'State taxes went down', ev.id, { families: 0.9, renters: 0.4, trades: 1.1, professionals: 1.2, retirees: 1.4 });
  note(g, s, b.stage === 'law' ? 'good' : 'bad', b.note); learn(s, 'economics', 2); interrupt(s, 'result', ev.title, b.note, 'state-book');
}

// ---- Bills on your desk
export const overrideNeed = (s: GameState, c: 'house' | 'senate') => { const n = seatsIn(s.gov!, c), o = govInfo(placeOf(s).state)!.override; return o === 0.5 ? Math.floor(n / 2) + 1 : Math.ceil(n * o); };
/** How each group would vote if you sent the bill back. Friends think twice before overriding you, and the other party closes ranks around its own bills. */
const after = (s: GameState, x: DeskBill, b: StateBloc, c: 'house' | 'senate') => { const r = x.tally[c]?.rows.find((z) => z.id === b.id), n = r ? r.yes + r.no : 0; if (!n) return 0; const p = clamp(r!.yes / n, 0.02, 0.98); return share(Math.log(p / (1 - p)) / 11 - 0.02 - (def(b).party === partyOf(s) ? 0.08 : def(b).party === BLOC[x.sponsor]!.party ? -0.08 : 0) - b.tie * 0.3); };
export const overrideCount = (s: GameState, x: DeskBill, c: 'house' | 'senate') => s.gov!.blocs.reduce((n, b) => n + b[c] * after(s, x, b, c), 0);
export const overrideLikely = (s: GameState, x: DeskBill) => chambers(s.gov!).every((c) => overrideCount(s, x, c) >= overrideNeed(s, c));
function sendBill(s: GameState) {
  const g = s.gov!, used = [...g.desk.slice(0, 6).map((v) => v.theme), g.plan?.theme], owed = g.blocs.filter((b) => b.owed && !g.desk.some((v) => v.owed && v.sponsor === b.id && !v.result)), free = stateThemes.filter((t) => !used.includes(t.id)), theme = pick(s.rng, ST, free.length ? free : stateThemes), top = g.blocs.filter((b) => def(b).party === (roll(s.rng, ST) < 0.5 ? g.majority.house ?? g.majority.senate : g.majority.senate));
  const b = pick(s.rng, ST, owed.length ? owed : roll(s.rng, ST) < 0.85 && top.length ? top : g.blocs), a = [...theme.approaches].sort((x, y) => apart(x.position, def(b).position) - apart(y.position, def(b).position))[0]!;
  const at = (z: StateBloc) => 0.24 - apart(def(z).position, a.position) * 0.42 + (def(z).party === def(b).party ? 0.09 : -0.07) + (def(z).cares.includes(theme.issue) ? 0.06 : 0) + (z.id === b.id ? 0.4 : 0), wob = new Map(g.blocs.map((z) => [z.id, normal(s.rng, ST, 0, 0.04)]));
  let up = 0, t = both(g, (z) => share(at(z) + wob.get(z.id)!)); while (!passed(t) && up < 1.5) { up += 0.03; t = both(g, (z) => share(at(z) + wob.get(z.id)! + up)); }
  const x: DeskBill = { id: newId(s, 'desk'), theme: theme.id, approach: a.id, sponsor: b.id, opened: s.day, day: s.day + ANSWER, owed: owed.length > 0, tally: t, call: null, result: null, note: '' }; g.desk.unshift(x); g.desk.length = Math.min(g.desk.length, 14); g.nextBill = s.day + int(s.rng, ST, 14, 21);
  interrupt(s, 'notice', x.owed ? `${b.leader} sends the bill you promised to sign` : `A bill reaches your desk: ${theme.name.toLowerCase()}`, `${a.label}. Passed ${scoreText(t)}. Answer by ${fmtDate(x.day)}.`, `desk:${x.id}`);
}
export function answerBill(s: GameState, id: string, call: 'sign' | 'veto' | 'pass'): string {
  const g = need(s), x = g.desk.find((b) => b.id === id); if (!x || x.result) throw new EngineError('stale', 'That bill is already settled.'); if (!['sign', 'veto', 'pass'].includes(call)) throw new EngineError('invalid', 'Sign it, veto it or let it pass.'); x.call = call; settleBill(s, x); return x.note;
}
function settleBill(s: GameState, x: DeskBill) {
  const g = s.gov!, b = g.blocs.find((z) => z.id === x.sponsor)!, t = THEME[x.theme]!, a = approachOf(x.theme, x.approach)!, late = x.call === null, call = x.call ?? 'pass', tie = (z: StateBloc, n: number) => { z.tie = clamp(z.tie + n, -1, 1); }, against = g.blocs.filter((z) => { const r = [...(x.tally.house?.rows ?? []), ...(x.tally.senate?.rows ?? [])].filter((q) => q.id === z.id); return r.reduce((n, q) => n + q.no, 0) > r.reduce((n, q) => n + q.yes, 0); }); s.interrupts = s.interrupts.filter((i) => i.link !== `desk:${x.id}`);
  if (call === 'veto') {
    g.vetoes++; tie(b, -0.09); for (const z of g.blocs) if (z !== b && !against.includes(z)) tie(z, -0.02); for (const z of against) tie(z, 0.05); const n = chambers(g).map((c) => ({ c, yes: Math.round(clamp(overrideCount(s, x, c) + normal(s.rng, ST, 0, seatsIn(g, c) * 0.03), 0, seatsIn(g, c))) })), beat = n.every(({ c, yes }) => yes >= overrideNeed(s, c));
    x.result = beat ? 'overridden' : 'stopped'; x.note = beat ? `Lawmakers overrode your veto, ${n.map((z) => z.yes).join(' and ')} votes.` : 'Your veto stands.'; const ev = record(s, { kind: 'veto', title: `You veto a bill: ${t.name.toLowerCase()}`, detail: `${a.label}. ${x.note}`, importance: 2 });
    shiftOpinion(s, null, -0.03, `You vetoed: ${a.label.replace(/^./, (z) => z.toLowerCase())}`, ev.id, a.likes); if (s.stances[x.theme] === x.approach) shiftOpinion(s, null, -0.03, `You vetoed your own position on ${t.name.toLowerCase()}`, ev.id); if (beat) { shiftOpinion(s, null, -0.015, 'Lawmakers overrode you', ev.id); g.laws.push({ theme: x.theme, approach: x.approach, day: s.day, mine: false }); interrupt(s, 'result', 'Your veto is overridden', `${t.name}. ${x.note}`, `desk:${x.id}`); } news(s, 'prairie', `Governor vetoes bill on ${t.name.toLowerCase()}`, `${a.detail} ${x.note}`, ev.id); note(g, s, beat ? 'bad' : 'plain', `Veto on ${t.name.toLowerCase()}. ${x.note}`);
  } else {
    x.result = 'law'; x.note = call === 'sign' ? 'You signed it.' : late ? 'You never answered, so it became law without you.' : 'It became law without your name on it.'; const ev = record(s, { kind: 'law', title: `${call === 'sign' ? 'You sign' : 'A bill becomes law'}: ${t.name.toLowerCase()}`, detail: `${a.label}. ${x.note}`, importance: 2 }); g.laws.push({ theme: x.theme, approach: x.approach, day: s.day, mine: call === 'sign' });
    if (call === 'sign') { tie(b, 0.08); for (const z of against) tie(z, -0.03); enact(s, { theme: x.theme, approach: x.approach, extras: [] }, 0.6, ev.id); } else { if (late) shiftOpinion(s, null, -0.015, 'You ducked a bill', ev.id); shiftOpinion(s, null, 0.012, `The new law: ${a.label.replace(/^./, (z) => z.toLowerCase())}`, ev.id, a.likes); } note(g, s, late ? 'bad' : 'plain', `${t.name}: ${x.note.replace(/^./, (c) => c.toLowerCase())}`);
  }
  if (g.laws.length > 120) g.laws.splice(0, g.laws.length - 120);
  if (x.owed) { b.owed = false; if (call === 'sign') { tie(b, 0.06); note(g, s, 'good', `You kept your word to the ${def(b).name.toLowerCase()}`); } else { tie(b, -0.32); for (const z of g.blocs) if (z !== b) tie(z, -0.05); record(s, { kind: 'promise', title: `You broke your word to the ${def(b).name.toLowerCase()}`, detail: 'Every group noticed. Trades will be harder.', importance: 2 }); interrupt(s, 'result', 'A broken promise', `${b.leader} is telling everyone.`, `bloc:${b.id}`); } }
}

// ---- Disasters
export const crewsLeft = (d: Disaster) => d.crews - d.hits.reduce((n, h) => n + h.crews, 0);
const live = (s: GameState): Disaster => { const d = need(s).disaster; if (!d) throw new EngineError('stale', 'That is over.'); return d; };
export function sendCrews(s: GameState, areaId: string, crews: number): string {
  const d = live(s), h = d.hits.find((x) => x.id === areaId); if (!h || d.stage !== 'response') throw new EngineError('stale', 'Nobody is waiting for crews there.'); if (!d.calls.includes('declare')) throw new EngineError('unavailable', 'Declare a state emergency first. Then the Guard is yours to send.'); if (!Number.isInteger(crews) || crews < 0 || crews > h.crews + crewsLeft(d)) throw new EngineError('invalid', 'You do not have that many crews free.'); h.crews = crews; return `${crews} ${crews === 1 ? 'crew' : 'crews'} in ${areaName(s, areaId)}.`;
}
export function disasterCall(s: GameState, k: DisasterCall): string {
  const d = live(s); if (!Object.hasOwn(CALLS, k)) throw new EngineError('invalid', 'Pick one of the listed steps.'); if (d.calls.includes(k)) throw new EngineError('limit', 'You have done that.'); if (d.stage !== 'response' && k !== 'aid') throw new EngineError('stale', 'The emergency has passed.'); if (d.stage === 'rebuild' && d.share !== null) throw new EngineError('stale', 'The money is settled.'); d.calls.push(k); learn(s, 'crisis', 1); s.interrupts = s.interrupts.filter((i) => i.link !== 'disaster');
  if (k === 'declare') { note(s.gov!, s, 'plain', 'You declared a state emergency'); return `The Guard is yours. You have ${d.crews} crews to send.`; } if (k === 'aid') { d.aid = { day: s.day + 7, won: null }; return 'The request is on its way to the White House. Expect an answer in a week.'; }
  for (const h of d.hits) shiftOpinion(s, h.id, 0.015 + skill(s, 'speaking') * 0.02, 'You spoke to the state'); return 'Nearly every station carried it live.';
}
export const aidOdds = (d: Pick<Disaster, 'severity'>) => clamp(0.25 + d.severity * 0.7, 0.1, 0.95);
/** What rebuilding costs the state after any federal help. */
export const rebuildCost = (d: Disaster): Money => Math.round(d.cost * (d.aid?.won ? 0.25 : 1));
export function rebuild(s: GameState, part: number): string {
  const d = live(s), g = s.gov!; if (d.stage !== 'rebuild' || d.share !== null) throw new EngineError('stale', 'There is nothing to decide yet.'); if (![0, 0.5, 1].includes(part)) throw new EngineError('invalid', 'Pick how much to pay for.'); if (d.aid && d.aid.won === null) throw new EngineError('unavailable', 'Wait for the answer from Washington.'); const c = Math.round(rebuildCost(d) * part); if (c > g.reserve) throw new EngineError('funds', `The state has ${money(g.reserve)} in savings.`);
  g.reserve -= c; settleRebuild(s, part); return part === 0 ? 'You left it to towns and insurers.' : `${money(c)} is on its way.`;
}
function settleRebuild(s: GameState, part: number) {
  const g = s.gov!, d = g.disaster!; d.share = part; d.stage = 'closed'; const ev = record(s, { kind: 'disaster', title: part === 1 ? 'You pay to rebuild everything' : part ? 'You pay for half the rebuilding' : 'Rebuilding is left to the towns', detail: `${d.kind}. ${d.note}`, areaIds: d.hits.map((h) => h.id), importance: 2 }); for (const h of d.hits) { shiftOpinion(s, h.id, part * 0.09 - 0.045, ev.title, ev.id); const r = g.regions.find((x) => x.id === h.id)!; r.roads = clamp(r.roads - 5 * (1 - part), 0, 100); r.stormwater = clamp(r.stormwater + 4 * part, 0, 100); }
  g.past.unshift({ kind: d.kind, day: d.day, note: `${d.note} ${ev.title}.` }); g.past.length = Math.min(g.past.length, 12); g.disaster = null; s.interrupts = s.interrupts.filter((i) => i.link !== 'disaster');
}
export function strike(s: GameState, severity = clamp(normal(s.rng, ST, 0.55, 0.2), 0.2, 1)) {
  const g = s.gov!, p = placeOf(s), first = pick(s.rng, ST, stateMap(p.state)!.regions), list = [first.id, ...first.near.filter(() => roll(s.rng, ST) < 0.25 + severity * 0.4)].slice(0, 3), kind = severity > 0.5 ? p.storm.big : p.storm.small, id = newId(s, 'disaster');
  const hits = list.map((r, i) => { const pop = g.regions.find((x) => x.id === r)!.pop; return { id: r, need: Math.round((55 + severity * 45) * (i ? 0.75 : 1) * (1.12 - g.ready / 400)), crews: 0, homes: Math.round(pop * 0.003 * severity * (i ? 0.6 : 1.2) * (1.3 - g.ready / 160)) }; });
  g.disaster = { id, day: s.day, kind, severity, hits, crews: 4 + (postSkill(s, 'safety') > 64 ? 1 : 0) + (g.levels.safety > 0 ? 1 : 0), calls: [], aid: null, cost: bucks(Math.max(4e6, hits.reduce((n, h) => n + h.homes, 0) * 42_000)), share: null, stage: 'response', ends: s.day + 14, note: '' }; const names = list.map((r) => areaName(s, r)).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const ev = record(s, { kind: 'disaster', title: `${kind} hits ${names}`, detail: `About ${hits.reduce((n, h) => n + h.homes, 0).toLocaleString('en-US')} homes are damaged.`, areaIds: list, importance: 3 }); news(s, 'prairie', ev.title, ev.detail, ev.id, list); note(g, s, 'bad', ev.title, first.id); interrupt(s, 'emergency', ev.title, 'Declare an emergency, then send crews where they are needed most.', 'disaster');
}
function dailyDisaster(s: GameState) {
  const g = s.gov!, d = g.disaster; if (!d) return; const declared = d.calls.includes('declare'), hand = 0.75 + (postSkill(s, 'safety') / 100) * 0.5 + (skill(s, 'crisis') - 0.4) * 0.3;
  if (d.aid && d.aid.won === null && s.day >= d.aid.day) { d.aid.won = roll(s.rng, ST) < aidOdds(d); note(g, s, d.aid.won ? 'good' : 'bad', d.aid.won ? 'Washington will help pay' : 'Washington said no'); interrupt(s, 'result', d.aid.won ? 'Washington says yes' : 'Washington says no', d.aid.won ? 'Federal money covers three quarters of the rebuilding.' : 'The damage did not meet the federal mark. The state is on its own.', 'disaster'); }
  if (d.stage === 'response') {
    for (const h of d.hits) { const you = s.field.units.some((u) => u.kind === 'you' && !u.to && u.at === h.id); h.need = Math.max(0, h.need - 1.2 - (declared ? h.crews * 3.4 * hand : 0) - (you ? 1.8 : 0)); if (h.need > 25 && (s.day - d.day) % 3 === 0) shiftOpinion(s, h.id, -0.012 * (h.need / 60), 'People are waiting for help'); }
    if (d.hits.every((h) => h.need <= 2) || s.day >= d.ends) { const left = d.hits.reduce((n, h) => n + h.need, 0) / d.hits.length, days = s.day - d.day, good = left <= 6; d.stage = 'rebuild'; d.ends = s.day + 30; d.note = good ? `Everyone was reached in ${days} days.` : 'Some people waited more than two weeks for help.'; for (const h of d.hits) h.crews = 0; for (const h of d.hits) shiftOpinion(s, h.id, good ? 0.05 + Math.max(0, 14 - days) * 0.006 : -0.05 - left * 0.0012, good ? 'Help came fast after the storm' : 'Help came late after the storm'); shiftOpinion(s, null, good ? 0.018 : -0.02, 'How you handled the disaster'); learn(s, 'crisis', 3); record(s, { kind: 'disaster', title: 'The emergency ends', detail: d.note, areaIds: d.hits.map((h) => h.id), importance: 2 }); interrupt(s, 'urgent', 'The emergency is over. Rebuilding begins', `${d.note} Decide how much the state will pay.`, 'disaster'); }
  } else if (d.stage === 'rebuild' && s.day >= d.ends) { shiftOpinion(s, null, -0.015, 'You never decided on rebuilding'); settleRebuild(s, 0); }
}

// ---- Life in the state
/** What people in a region would think from daily life alone. */
export function livedState(s: GameState, a: AreaState, k: CohortId): number {
  const g = s.gov!, q: Record<IssueId, number> = { roads: (g.marks.roads * 0.6 + a.roads * 0.4 - 54) / 40, housing: (a.affordability - 50) / 45, safety: (g.marks.safety * 0.6 + a.safety * 0.4 - 58) / 40, taxes: -g.tax * 0.2, growth: (s.economy.growth - 0.022) * 14 - (s.economy.unemployment - 0.036) * 8, parks: (g.marks.schools - 50) / 32, storm: (g.ready - 48) / 50, transit: -(a.congestion - 52) / 45 };
  return clamp(0.04 + ((g.marks.health - 50) / 32) * 0.08 + (Object.entries(COHORTS[k].issues) as [IssueId, number][]).reduce((n, [i, v]) => n + q[i] * v, 0) * 0.55 + (partyOf(s) === null ? 0 : (partyOf(s) === 'Democratic' ? 1 : -1) * a.lean.tax * 0.16), -0.7, 0.7);
}
function monthly(s: GameState) {
  const g = s.gov!; for (const k of SERVICE_IDS) g.marks[k] = clamp(g.marks[k] + g.levels[k] * 0.3 + ((postSkill(s, k) - 50) / 100) * 0.4 + (50 - g.marks[k]) * 0.012, 0, 100); g.ready = clamp(g.ready + g.levels.safety * 0.4 + ((postSkill(s, 'safety') - 50) / 100) * 0.7 + (45 - g.ready) * 0.02, 0, 100); s.economy.growth += ((postSkill(s, 'jobs') - 50) / 100) * 0.0004;
  for (const r of g.regions) { r.roads = clamp(r.roads + (g.marks.roads + 7 - r.roads) * 0.04, 0, 100); r.parks = clamp(r.parks + (g.marks.schools + 7 - r.parks) * 0.04, 0, 100); r.safety = clamp(r.safety + (g.marks.safety + 14 - r.safety) * 0.04, 0, 100); r.stormwater = clamp(r.stormwater + (g.ready + 5 - r.stormwater) * 0.03, 0, 100); r.congestion = clamp(r.congestion - g.levels.roads * 0.05 + 0.01, 5, 98); r.pop = Math.round(r.pop * 1.0004); r.households = Math.round(r.pop / 2.6); r.jobs = Math.round(r.jobs * (1 + (s.economy.growth * 0.45) / 12)); }
}
/** Runs once a day. */
export function dailyGov(s: GameState) {
  dailyWorks(s); const g = s.gov; if (!g || !g.seated) return; const { y, m, d } = parts(s.day); if (g.fresh && s.day >= g.opens) { Object.assign(g, seatAll(s, g.blocs), { fresh: false }); note(g, s, 'plain', 'Newly elected lawmakers take their seats'); }
  for (const k of POST_IDS) if (g.posts[k].named && s.day >= g.posts[k].named!.day) hearing(s, k);
  if (s.day === g.opens || (!g.book && s.day > g.opens && s.day < toDay(y, 2, 15))) { g.book = draft(g, y); if (s.day - s.office.since > 5) interrupt(s, 'result', 'The session opens', 'Send lawmakers a budget by February 15, and pick one big plan for the year.', 'state-book'); }
  if (g.book?.stage === 'draft' && s.day >= toDay(g.book.year, 2, 15)) { const keep = badBook(s, g.levels, g.tax) ? theirBook(g) : { levels: g.levels, tax: g.tax }; Object.assign(g.book, { levels: { ...keep.levels }, tax: keep.tax, stage: 'sent' }); interrupt(s, 'notice', 'Your staff sent last year’s budget again', `You ran out of time. You can still change it until ${fmtDate(g.book.day)}.`, 'state-book'); }
  if (g.book?.stage === 'sent' && s.day >= g.book.day) voteBudget(s); if (g.plan?.stage === 'talks' && s.day >= g.plan.day) votePlan(s);
  for (const b of g.desk) if (!b.result && s.day >= b.day) settleBill(s, b); if (s.day >= g.nextBill && s.day >= g.opens && s.day <= g.closes + 8) sendBill(s);
  if (s.day > g.closes + 22 && y === parts(g.opens).y) wrapYear(s, y);
  if (d === 1 && m === 7) { const n = bookNet(s, g.levels, g.tax); g.reserve += n; if (g.reserve < 0) { g.reserve = 0; for (const k of SERVICE_IDS) g.levels[k] = Math.max(-2, g.levels[k] - 1); shiftOpinion(s, null, -0.035, 'Emergency cuts to the state budget'); interrupt(s, 'urgent', 'The state runs out of money', 'Savings are gone, so every service takes a cut.', 'state-book'); } post(s, 'office', Math.max(0, 420_000 - s.finance.balances.office), 'Governor’s office budget'); }
  if (d === 1) { monthly(s); const st = placeOf(s).storm, year = s.day - s.office.since; if (!g.disaster && st.months.includes(m) && year > 60) { const calm = !g.past.length || s.day - g.past[0]!.day > 300, first = !g.past.length && year < 420 && m === st.sure; if (first || (calm && roll(s.rng, ST) < 0.17)) strike(s); } }
  dailyDisaster(s);
}
function wrapYear(s: GameState, y: number) {
  const g = s.gov!, laws = g.laws.filter((l) => l.day >= g.opens), text = `${g.plan?.stage === 'law' ? 'Your plan passed' : g.plan ? 'Your plan failed' : 'You offered no big plan'}. ${laws.length} new ${laws.length === 1 ? 'law' : 'laws'} this year, and ${money(g.reserve)} in savings.`; record(s, { kind: 'plan', title: 'Lawmakers go home', detail: text, importance: 2 }); interrupt(s, 'result', 'Lawmakers go home', text, 'government'); if (!g.plan) shiftOpinion(s, null, -0.015, 'You offered no big plan this year');
  Object.assign(g, session(y + 1), { plans: 0 }); g.nextBill = g.opens + 24; for (const b of g.blocs) b.tie *= 0.94; const k = chamber(s, 'state-house')!; if (y % 2 === 0 || y % k.every === k.rem) g.fresh = true;
}
export { KINDS };
export type { Ask };
export const regionApproval = (s: GameState, id: string) => { const r = s.gov?.regions.find((x) => x.id === id); return r ? areaApproval(r) : 0; };
export const blocName = (id: string) => BLOC[id]!.name;
