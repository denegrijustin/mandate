import type { Bill, Bloc, Capitol, ExtraId, FloorVote, GameState, PressId, StateOffice, Tally, AskId, CommitteeId, IssueId, Position } from './types.ts';
import { EngineError } from './types.ts';
import { ASKS, BLOC, BLOCS, chamberOf, COMMITTEES, EXTRAS, PRESSES, type BlocDef, type ChamberInfo } from './content/capitol.ts';
import { STATES } from './content/states.ts';
import { THEME, THEMES, type Approach, type Theme } from './content/themes.ts';
import { isState, parts, termStart, toDay, fmtDate } from './calendar.ts';
import { clamp, int, normal, pick, roll } from './rng.ts';
import { cash, areaName, placeOf } from './place.ts';
import { interrupt, learn, money, newId, news, post, record, shiftOpinion, skill } from './core.ts';
import { personName } from './people.ts';
import { approachOf, settleStance } from './agenda.ts';
import { overallApproval } from './opinion.ts';
import { raise, templateOf } from './events.ts';

/** The statehouse. Session dates, committees and the path of a bill are simplified and the same in every state.
 *  Lawmakers, groups and governors are fictional. */
export const MAX_BILLS = 2, STEP = 21, FILE_BY = 45, OVERRIDE = 2 / 3;
export const bench = (s: GameState): Capitol | null => (isState(s.office.id) && s.capitol?.seated ? s.capitol : null);
export const inSession = (s: GameState) => { const c = bench(s); return !!c && s.day >= c.opens && s.day <= c.closes; };
export const chamber = (s: GameState, office: StateOffice): ChamberInfo | null => chamberOf(placeOf(s).state, office, placeOf(s).id);
export const myChamber = (s: GameState): ChamberInfo => chamber(s, s.capitol!.chamber)!;
/** Nebraska has one chamber, so a bill there skips the second one. */
export const twoHouses = (s: GameState) => !!chamber(s, 'state-senate');
const other = (c: StateOffice): StateOffice => (c === 'state-house' ? 'state-senate' : 'state-house');
export const otherName = (s: GameState) => chamber(s, other(s.capitol!.chamber))?.short ?? '';
export const stateThemes = THEMES.filter((t) => t.level === 'state');
export const partyOf = (s: GameState): 'Democratic' | 'Republican' | null => (s.player.party === 'Democratic' || s.player.party === 'Republican' ? s.player.party : null);
export const def = (b: Pick<Bloc, 'id'>): BlocDef => BLOC[b.id]!;
export const leaders = (c: Capitol) => c.blocs.find((b) => b.id === (c.majority === 'Democratic' ? 'd-lead' : 'r-lead'))!;
export const seatsOf = (c: Capitol, party: 'Democratic' | 'Republican') => c.blocs.filter((b) => def(b).party === party).reduce((n, b) => n + b.seats, 0);

/** Splits the chamber between the parties and their groups. Your own seat is counted apart. */
export function seat(s: GameState, office: StateOffice, was: Bloc[], all = false): Bloc[] {
  const total = chamber(s, office)!.seats - (all ? 0 : 1), dem = Math.round(total * clamp(0.5 + STATES[placeOf(s).state]!.tilt * 1.1 + normal(s.rng, 'capitol', 0, 0.025), 0.12, 0.88)), out: Bloc[] = [];
  for (const [party, n] of [['Democratic', dem], ['Republican', total - dem]] as const) {
    const list = BLOCS.filter((x) => x.party === party), raw = list.map((x) => ({ x, v: n * x.share * (0.85 + roll(s.rng, 'capitol') * 0.3) })), sum = raw.reduce((a, r) => a + r.v, 0), seats = raw.map((r) => ({ ...r, v: (r.v / sum) * n, k: Math.floor((r.v / sum) * n) }));
    const lead = seats[0]!; if (!lead.k && n) lead.k = 1; let left = n - seats.reduce((a, r) => a + r.k, 0); for (const r of [...seats].sort((a, b) => b.v - Math.floor(b.v) - (a.v - Math.floor(a.v)))) if (left > 0) { r.k++; left--; } if (left < 0) { const r = [...seats].sort((a, b) => b.k - a.k)[0]!; r.k += left; }
    for (const { x, k } of seats) { if (!k) continue; const old = was.find((b) => b.id === x.id); out.push(old ? { ...old, seats: k } : { id: x.id, seats: k, leader: personName(s), portrait: int(s.rng, 'capitol', 0, 11), tie: clamp(normal(s.rng, 'capitol', partyOf(s) === null ? 0 : partyOf(s) === party ? 0.12 : -0.06, 0.08), -1, 1), owed: false }); }
  }
  return out;
}
export const major = (blocs: Bloc[]) => { const d = blocs.filter((b) => def(b).party === 'Democratic').reduce((n, b) => n + b.seats, 0), all = blocs.reduce((n, b) => n + b.seats, 0); return d * 2 >= all ? ('Democratic' as const) : ('Republican' as const); };
const session = (y: number) => ({ opens: termStart(y), closes: toDay(y, 5, 10) });
/** Your first day at the statehouse, or in its other chamber. */
export function takeSeat(s: GameState, office: StateOffice) {
  const old = s.capitol, y = parts(s.day).y, d = session(y), again = old?.chamber === office, blocs = seat(s, office, again ? old!.blocs : []);
  const tilt = STATES[placeOf(s).state]!.tilt, gp = roll(s.rng, 'capitol') < clamp(0.5 + tilt * 1.6, 0.08, 0.92) ? ('Democratic' as const) : ('Republican' as const), side = gp === 'Democratic' ? 1 : -1;
  if (!again && old) for (const b of blocs) { const o = old.blocs.find((x) => x.id === b.id); if (o) b.tie = clamp(b.tie + o.tie * 0.5, -1, 1); }
  s.capitol = {
    chamber: office, seated: true, majority: major(blocs), blocs, governor: old?.governor ?? { name: personName(s), portrait: int(s.rng, 'capitol', 0, 11), party: gp, position: { tax: clamp(normal(s.rng, 'capitol', side * 0.35, 0.15), -1, 1), growth: clamp(normal(s.rng, 'capitol', 0.2, 0.2), -1, 1) }, tie: partyOf(s) === gp ? 0.15 : -0.05 },
    ...(s.day <= d.closes ? d : session(y + 1)), committee: null, terms: (again ? old!.terms : 0) + 1, filed: 0, bills: old?.bills ?? [], votes: [], nextVote: 0, budget: null, laws: old?.laws ?? [], served: old?.served ?? { 'state-house': 0, 'state-senate': 0 }, heir: null, log: [],
  };
  s.capitol.nextVote = s.capitol.opens + 14;
}
/** The record stays with you. Unfinished bills do not. */
export function leaveSeat(s: GameState) {
  const c = s.capitol; if (!c?.seated) return; c.seated = false; for (const b of c.bills) if (live(b)) end(s, b, 'You left before it finished.'); c.votes = c.votes.filter((v) => v.tally); c.budget = null; for (const b of c.blocs) b.owed = false; s.interrupts = s.interrupts.filter((i) => !/^(bill|floor|capitol)/.test(i.link ?? ''));
}
export const live = (b: Bill) => b.stage !== 'law' && b.stage !== 'dead';
const note = (s: GameState, tone: 'good' | 'bad' | 'plain', text: string) => { const l = s.capitol!.log; l.unshift({ id: newId(s, 'pulse'), day: s.day, areaId: '', tone, text }); l.length = Math.min(l.length, 14); };
export const apart = (p: Position, q: Position) => Math.hypot(p.tax - q.tax, p.growth - q.growth);
export const lean = (e: ExtraId, d: BlocDef, far: number) => (e === 'phase' ? (d.position.tax < 0 ? 0.06 : 0.02) : e === 'sunset' ? (far > 0.75 ? 0.08 : far < 0.35 ? -0.03 : 0.02) : e === 'towns' ? (['d-rural', 'r-rural', 'r-tax'].includes(d.id) ? 0.12 : ['d-city', 'd-prog'].includes(d.id) ? -0.05 : 0.02) : d.position.tax < -0.25 ? 0.1 : d.position.tax > 0.4 ? -0.05 : 0.02);
export interface Reason { text: string; by: number }
/** Why a group leans the way it does. Bills of yours count your bargaining. Others count party and substance. */
export function view(s: GameState, b: Bloc, x: { theme: string; approach: string; extras?: ExtraId[]; partner?: string | null; moved?: Record<string, number>; sponsor?: string }): { yes: number; reasons: Reason[] } {
  const c = s.capitol!, d = def(b), t = THEME[x.theme]!, a = approachOf(x.theme, x.approach)!, far = apart(d.position, a.position), by = x.sponsor ? BLOC[x.sponsor]!.party : partyOf(s), r: Reason[] = [{ text: far < 0.4 ? 'Close to their own views' : far < 0.85 ? 'Some distance from their views' : 'Far from their views', by: (x.sponsor ? 0.3 : 0.15) - far * 0.44 }];
  if (d.cares.includes(t.issue)) r.push({ text: 'It is a subject they care about', by: 0.07 });
  if (by) r.push(by === d.party ? { text: 'It comes from their own party', by: 0.08 } : { text: 'It comes from the other party', by: x.partner ? -0.02 : -0.08 });
  if (!x.sponsor && by === d.party) { const n = clamp((0.5 - seatsOf(c, by) / (myChamber(s).seats - 1)) * 0.45, -0.14, 0.14); r.push({ text: n < 0 ? 'A big majority argues with itself' : 'A small party sticks together', by: n }); }
  if (x.partner === b.id) r.push({ text: 'They share the credit', by: 0.2 });
  for (const e of x.extras ?? []) { const n = lean(e, d, far); if (Math.abs(n) > 0.025) r.push({ text: EXTRAS[e].name, by: n }); else r.push({ text: 'A softer bill', by: n }); }
  if (x.sponsor) { if (x.sponsor === b.id) r.push({ text: 'It is their own bill', by: 0.4 }); }
  else { r.push({ text: b.tie > 0.05 ? 'They trust you' : b.tie < -0.05 ? 'They do not trust you' : 'They hardly know you', by: b.tie * 0.32 }); if (c.committee && COMMITTEES[c.committee].issues.includes(t.issue)) r.push({ text: 'You sit on the committee', by: 0.04 }); const m = x.moved?.[b.id] ?? 0; if (m) r.push({ text: 'Your talks with them', by: m }); }
  return { yes: r.reduce((n, z) => n + z.by, 0), reasons: r.sort((p, q) => Math.abs(q.by) - Math.abs(p.by)) };
}
/** Share of a group expected to vote yes. */
export const share = (score: number) => 1 / (1 + Math.exp(-score * 11));
export const expected = (s: GameState, x: Parameters<typeof view>[2], mine: boolean) => s.capitol!.blocs.reduce((n, b) => n + b.seats * share(view(s, b, x).yes), mine ? 1 : 0);
export const needed = (s: GameState) => Math.floor(myChamber(s).seats / 2) + 1;
export const mood = (score: number): 'yes' | 'lean' | 'split' | 'no' => (score > 0.16 ? 'yes' : score > 0.04 ? 'lean' : score > -0.09 ? 'split' : 'no');
export const MOOD = { yes: 'Mostly yes', lean: 'Leaning yes', split: 'Split', no: 'Mostly no' } as const;
function rollCall(s: GameState, x: Parameters<typeof view>[2], mine: boolean): Tally {
  const rows = s.capitol!.blocs.map((b) => { const yes = Math.round(b.seats * share(view(s, b, x).yes + normal(s.rng, 'capitol', 0, 0.05))); return { id: b.id, yes, no: b.seats - yes }; }), yes = rows.reduce((n, r) => n + r.yes, mine ? 1 : 0), n = needed(s);
  return { yes, no: myChamber(s).seats - yes, needed: n, passed: yes >= n, rows };
}
const billOf = (s: GameState, id: string): Bill => { const b = bench(s)?.bills.find((x) => x.id === id); if (!b) throw new EngineError('not-found', 'That bill is no longer active.'); return b; };
const seated = (s: GameState): Capitol => { const c = bench(s); if (!c) throw new EngineError('unauthorized', 'You need a seat in the legislature for that.'); return c; };
export const clean = (x: unknown): ExtraId[] => { if (!Array.isArray(x) || x.length > 2 || new Set(x).size !== x.length || x.some((e) => typeof e !== 'string' || !Object.hasOwn(EXTRAS, e))) throw new EngineError('invalid', 'Pick up to two changes to the bill.'); return x as ExtraId[]; };
export const billName = (b: Pick<Bill, 'theme' | 'approach'>) => `${THEME[b.theme]!.name}: ${approachOf(b.theme, b.approach)!.label.replace(/^./, (z) => z.toLowerCase())}`;
/** How much of the full effect is left after changes that win votes. */
export const strength = (extras: ExtraId[], partner: string | null) => Math.round((1 - extras.length * 0.15 - (partner ? 0.1 : 0)) * 100) / 100;

export function chooseCommittee(s: GameState, id: CommitteeId): string {
  const c = seated(s); if (!Object.hasOwn(COMMITTEES, id)) throw new EngineError('invalid', 'Pick one of the listed committees.'); if (c.committee) throw new EngineError('limit', 'You already have a committee this session.');
  c.committee = id; note(s, 'plain', `You joined the committee on ${COMMITTEES[id].name.toLowerCase()}`); s.interrupts = s.interrupts.filter((i) => i.link !== 'capitol'); return `You sit on ${COMMITTEES[id].name.toLowerCase()} this session. ${COMMITTEES[id].perk}`;
}
export function whyNotFile(s: GameState): string | null {
  const c = bench(s); if (!c) return 'You need a seat in the legislature.'; if (s.day < c.opens) return `The session opens ${fmtDate(c.opens)}.`; if (s.day > c.opens + FILE_BY) return `Filing for this session has closed. The next session opens in January.`;
  return c.filed >= MAX_BILLS ? `You can carry ${MAX_BILLS} bills a session.` : null;
}
export function fileBill(s: GameState, theme: string, approach: string, extras: ExtraId[]): string {
  const c = seated(s), no = whyNotFile(s); if (no) throw new EngineError('limit', no); if (typeof theme !== 'string' || !stateThemes.some((t) => t.id === theme) || !approachOf(theme, approach)) throw new EngineError('invalid', 'Pick a subject and an answer.');
  if (c.bills.some((b) => live(b) && b.theme === theme)) throw new EngineError('invalid', 'You already carry a bill on that subject.'); if (c.laws.some((l) => l.theme === theme && l.approach === approach)) throw new EngineError('invalid', 'You already made that law.');
  const b: Bill = { id: newId(s, 'bill'), theme, approach, extras: [...clean(extras)], partner: null, filed: s.day, stage: 'committee', day: s.day + STEP, moved: {}, met: {}, push: { other: 0, governor: 0 }, tally: null, note: '' };
  c.bills.unshift(b); trim(c); c.filed++; record(s, { kind: 'bill', title: `You file a bill. ${billName(b)}`, detail: THEME[theme]!.ask, importance: 2 }); note(s, 'plain', `You filed: ${billName(b)}`); return `Filed. The committee votes ${fmtDate(b.day)}.`;
}
const trim = (c: Capitol) => { while (c.bills.length > 24) { const i = c.bills.findLastIndex((b) => !live(b)); if (i < 0) break; c.bills.splice(i, 1); } };
export function amend(s: GameState, id: string, extras: ExtraId[]): string { const b = billOf(s, id); if (!['committee', 'floor'].includes(b.stage)) throw new EngineError('stale', 'It is too late to change this bill.'); b.extras = [...clean(extras)]; return extras.length ? 'Bill changed. Check how the groups feel now.' : 'Back to your original bill.'; }
export function shareCredit(s: GameState, id: string, blocId: string): string {
  const c = seated(s), b = billOf(s, id), g = c.blocs.find((x) => x.id === blocId); if (!g) throw new EngineError('not-found', 'That group is not in this chamber.'); if (!['committee', 'floor'].includes(b.stage)) throw new EngineError('stale', 'It is too late to change this bill.');
  if (b.partner) throw new EngineError('limit', 'You already share this bill.'); if (partyOf(s) && def(g).party === partyOf(s)) throw new EngineError('invalid', 'Pick a group from the other party.'); spend(s, 1);
  if (view(s, g, bargain(b)).yes < -0.32) return `${g.leader} will not put their name on this. They are too far from it.`; b.partner = g.id; g.tie = clamp(g.tie + 0.08, -1, 1); note(s, 'good', `${g.leader} will carry the bill with you`); return `${g.leader} and the ${def(g).name.toLowerCase()} will carry it with you.`;
}
export const bargain = (b: Bill) => ({ theme: b.theme, approach: b.approach, extras: b.extras, partner: b.partner, moved: b.moved });
function spend(s: GameState, n: number) { if (s.player.attention < n) throw new EngineError('limit', 'You have no meetings left this week. They reset on Monday.'); s.player.attention -= n; }
/** How many of a group's votes a bill has now, and would have after a trade. */
export const votesFrom = (s: GameState, g: Bloc, b: Bill, traded = false): number => Math.round(g.seats * share(view(s, g, bargain(traded ? { ...b, moved: { ...b.moved, [g.id]: (b.moved[g.id] ?? 0) + TRADE } } : b)).yes));
const TRADE = 0.26;
export function meetBloc(s: GameState, blocId: string, billId: string | null, how: 'listen' | 'persuade' | 'trade'): string {
  const c = seated(s), g = c.blocs.find((x) => x.id === blocId); if (!g) throw new EngineError('not-found', 'That group is not in this chamber.'); if (!['listen', 'persuade', 'trade'].includes(how)) throw new EngineError('invalid', 'Pick an approach.');
  if (how === 'listen') { spend(s, 1); const n = 0.05 + skill(s, 'negotiation') * 0.05; g.tie = clamp(g.tie + n * (1 - Math.max(0, g.tie)), -1, 1); learn(s, 'negotiation', 0.4); return `${g.leader} told you what matters: ${def(g).wants.replace(/^./, (x) => x.toLowerCase())}. They trust you a little more.`; }
  const b = billOf(s, billId ?? ''); if (!['committee', 'floor'].includes(b.stage)) throw new EngineError('stale', 'This chamber is done with that bill.');
  const n = b.met[g.id] ?? 0;
  if (how === 'persuade') { if (n >= 2) throw new EngineError('limit', `${g.leader} has heard your case twice. Trade or change the bill.`); spend(s, 1); const by = clamp((0.035 + skill(s, 'negotiation') * 0.075 + g.tie * 0.05) * (0.7 + roll(s.rng, 'capitol') * 0.6) * (n ? 0.6 : 1), 0.02, 0.16); b.moved[g.id] = (b.moved[g.id] ?? 0) + by; b.met[g.id] = n + 1; learn(s, 'negotiation', 0.6); return by > 0.07 ? `${g.leader} came a long way toward you.` : `${g.leader} moved a little.`; }
  if (g.owed) throw new EngineError('limit', `You already owe the ${def(g).name.toLowerCase()} a vote.`); spend(s, 1); g.owed = true; b.moved[g.id] = (b.moved[g.id] ?? 0) + TRADE; note(s, 'plain', `You promised the ${def(g).name.toLowerCase()} a vote`); return `Deal. ${g.leader} brings about ${votesFrom(s, g, b)} of ${g.seats} ${g.seats === 1 ? 'vote' : 'votes'}. You owe them yours on the next bill they bring.`;
}
export function pushOn(s: GameState, id: string, to: 'other' | 'governor'): string {
  seated(s); const b = billOf(s, id), max = to === 'other' ? 3 : 2; if (!['other', 'governor'].includes(to)) throw new EngineError('invalid', 'Pick who to talk to.'); if (!live(b) || (to === 'other' && (b.stage === 'governor' || !twoHouses(s)))) throw new EngineError('stale', 'That step has passed.');
  if (b.push[to] >= max) throw new EngineError('limit', 'You have made your case there as often as they will listen.'); spend(s, 1); b.push[to]++; learn(s, 'negotiation', 0.4); return to === 'other' ? `You walked the halls of the ${otherName(s)}. A few more members know the bill now.` : `${s.capitol!.governor.name} heard you out.`;
}
export function dropBill(s: GameState, id: string): string { const b = billOf(s, id); if (!live(b)) throw new EngineError('stale', 'That bill is already finished.'); end(s, b, 'You withdrew it.'); return 'Bill withdrawn.'; }
function end(s: GameState, b: Bill, why: string) { b.stage = 'dead'; b.note = why; note(s, 'bad', `${billName(b)} is dead. ${why}`); s.interrupts = s.interrupts.filter((i) => i.link !== `bill:${b.id}`); }
/** The game's own odds for the steps you cannot count vote by vote. */
export function odds(s: GameState, b: Bill, step: 'committee' | 'other' | 'governor'): number {
  const c = s.capitol!, all = myChamber(s).seats, x = bargain(b), base = expected(s, x, true) / all, mine = COMMITTEES[c.committee ?? 'money'].issues.includes(THEME[b.theme]!.issue) && !!c.committee;
  if (step === 'committee') return clamp((base - 0.42) * 6 + 0.45 + (mine ? 0.2 : 0) + leaders(c).tie * 0.35, 0.04, 0.97);
  if (step === 'other') { const half = { ...x, moved: Object.fromEntries(Object.entries(b.moved).map(([k, v]) => [k, v * 0.6])) }; return clamp((expected(s, half, true) / all - 0.5) * 5 + 0.48 + b.push.other * 0.09, 0.05, 0.96); }
  const g = c.governor, a = approachOf(b.theme, b.approach)!; return clamp(0.84 - apart(g.position, a.position) * 0.42 + (partyOf(s) === g.party ? 0.12 : b.partner ? 0 : -0.08) + g.tie * 0.4 + b.push.governor * 0.08 + b.extras.length * 0.04, 0.05, 0.97);
}
const HOME_KEY: Partial<Record<IssueId, { key: 'roads' | 'stormwater' | 'parks' | 'congestion' | 'affordability' | 'safety'; by: number }>> = { roads: { key: 'roads', by: 3 }, housing: { key: 'affordability', by: 2.5 }, storm: { key: 'stormwater', by: 3 }, safety: { key: 'safety', by: 2.5 }, transit: { key: 'congestion', by: -2.5 }, parks: { key: 'parks', by: 3 } };
const worst = (s: GameState, key: NonNullable<(typeof HOME_KEY)['roads']>['key']) => [...s.areas].sort((a, b) => (key === 'congestion' ? b[key] - a[key] : a[key] - b[key]));
function becomeLaw(s: GameState, b: Bill, how: string) {
  const c = s.capitol!, a = approachOf(b.theme, b.approach)!, t = THEME[b.theme]!, k = strength(b.extras, b.partner), ev = record(s, { kind: 'law', title: `Your bill is now law. ${billName(b)}`, detail: `${how} ${a.upside} ${a.downside}`, importance: 3 }); b.stage = 'law'; b.note = how; c.laws.push({ theme: b.theme, approach: b.approach, day: s.day, chamber: c.chamber });
  shiftOpinion(s, null, 0.03 * k, `You passed a law on ${t.name.toLowerCase()}`, ev.id); shiftOpinion(s, null, 0.05 * k, `The new law: ${a.label.replace(/^./, (z) => z.toLowerCase())}`, ev.id, a.likes); settleStance(s, b.theme, b.approach, ev.id);
  const h = HOME_KEY[t.issue]; if (h) for (const x of worst(s, h.key).slice(0, 2)) s.pendingEffects.push({ day: s.day + 180, type: 'area', key: h.key, areaId: x.id, amount: h.by * k, label: `Your law on ${t.name.toLowerCase()}`, causeId: ev.id }); else if (t.issue === 'growth') s.economy.growth += 0.002 * k; else s.economy.confidence = clamp(s.economy.confidence + 3 * k, 0, 100);
  learn(s, 'negotiation', 2.5); learn(s, 'administration', 1.5); note(s, 'good', `Signed into law: ${billName(b)}`); news(s, 'prairie', `${s.player.name}’s bill becomes law`, `${a.detail} ${a.downside}`, ev.id); s.careerLog.push({ day: s.day, text: `Passed a state law on ${t.name.toLowerCase()}` }); interrupt(s, 'result', 'Your bill is now law', `${billName(b)}. ${how}`, `bill:${b.id}`);
}
function stepBill(s: GameState, b: Bill) {
  const lost = (why: string) => { end(s, b, why); record(s, { kind: 'bill', title: `Your bill fails. ${billName(b)}`, detail: why, importance: 2 }); interrupt(s, 'result', 'Your bill has died', `${billName(b)}. ${why}`, `bill:${b.id}`); };
  const on = (stage: Bill['stage'], days: number, title: string, text: string) => { b.stage = stage; b.day = s.day + days; note(s, 'good', title); interrupt(s, 'result', title, `${billName(b)}. ${text}`, `bill:${b.id}`); };
  if (b.stage === 'committee') { if (roll(s.rng, 'capitol') < odds(s, b, 'committee')) on('floor', STEP, 'Your bill leaves committee', `The full ${myChamber(s).short} votes ${fmtDate(s.day + STEP)}. Count your votes.`); else lost('The committee never brought it to a vote.'); }
  else if (b.stage === 'floor') {
    b.tally = rollCall(s, bargain(b), true); const v = b.tally, how = `${v.yes} to ${v.no}`; if (!v.passed) { lost(`It lost on the floor, ${how}. It needed ${v.needed}.`); return; }
    if (twoHouses(s)) on('other', STEP, `Your bill passes the ${myChamber(s).short}, ${how}`, `The ${otherName(s)} takes it up next.`); else on('governor', 10, `Your bill passes, ${how}`, 'The governor decides next.');
  } else if (b.stage === 'other') { if (roll(s.rng, 'capitol') < odds(s, b, 'other')) on('governor', 10, `The ${otherName(s)} passes your bill`, 'The governor decides next.'); else lost(`It never got a vote in the ${otherName(s)}.`); }
  else if (b.stage === 'governor') { const g = s.capitol!.governor; if (roll(s.rng, 'capitol') < odds(s, b, 'governor')) becomeLaw(s, b, `Governor ${g.name} signed it.`); else if (b.tally && b.tally.yes / myChamber(s).seats >= OVERRIDE) { g.tie = clamp(g.tie - 0.1, -1, 1); becomeLaw(s, b, `Governor ${g.name} vetoed it and lawmakers overrode the veto.`); } else lost(`Governor ${g.name} vetoed it.`); }
}
/** Someone else's bill comes to the floor. A group you owe comes to collect. */
function callVote(s: GameState) {
  const c = s.capitol!, used = [...c.votes.slice(0, 6).map((v) => v.theme), ...c.bills.filter(live).map((b) => b.theme)], owed = c.blocs.filter((b) => b.owed && !c.votes.some((v) => v.owed && v.sponsor === b.id && !v.tally)), theme = pick(s.rng, 'capitol', stateThemes.filter((t) => !used.includes(t.id)).length ? stateThemes.filter((t) => !used.includes(t.id)) : stateThemes);
  const strong = c.blocs.filter((b) => def(b).party === c.majority), g = owed.length ? pick(s.rng, 'capitol', owed) : pick(s.rng, 'capitol', roll(s.rng, 'capitol') < 0.75 && strong.length ? strong : c.blocs), a = [...theme.approaches].sort((x, y) => apart(x.position, def(g).position) - apart(y.position, def(g).position))[0]!;
  const v: FloorVote = { id: newId(s, 'floor'), theme: theme.id, approach: a.id, sponsor: g.id, opened: s.day, day: s.day + 10, aye: null, owed: owed.length > 0, tally: null }; c.votes.unshift(v); c.votes.length = Math.min(c.votes.length, 14); c.nextVote = s.day + 17;
  interrupt(s, 'notice', v.owed ? `${g.leader} asks for the vote you promised` : `Floor vote ahead: ${theme.name.toLowerCase()}`, `${a.label}. The ${myChamber(s).short} votes ${fmtDate(v.day)}.`, `floor:${v.id}`);
}
export function castVote(s: GameState, id: string, aye: boolean): string {
  const c = seated(s), v = c.votes.find((x) => x.id === id); if (!v || v.tally) throw new EngineError('stale', 'That vote is over.'); if (typeof aye !== 'boolean') throw new EngineError('invalid', 'Vote yes or no.');
  v.aye = aye; s.interrupts = s.interrupts.filter((i) => i.link !== `floor:${id}`); return `You will vote ${aye ? 'yes' : 'no'} on ${fmtDate(v.day)}. You can change your mind until then.`;
}
function settleVote(s: GameState, v: FloorVote) {
  const c = s.capitol!, g = c.blocs.find((b) => b.id === v.sponsor)!, a = approachOf(v.theme, v.approach)!, t = THEME[v.theme]!, x = { theme: v.theme, approach: v.approach, sponsor: v.sponsor }; v.tally = rollCall(s, x, v.aye === true); s.interrupts = s.interrupts.filter((i) => i.link !== `floor:${v.id}`); const sum = `${v.tally.passed ? 'Passed' : 'Failed'}, ${v.tally.yes} to ${v.tally.no}.`;
  const ev = record(s, { kind: 'vote', title: `${v.aye === null ? 'You missed the vote' : v.aye ? 'You vote yes' : 'You vote no'}: ${t.name.toLowerCase()}`, detail: `${a.label}. ${sum}`, importance: 2 }); note(s, v.aye === null ? 'bad' : 'plain', `${t.name}: ${sum}`);
  if (v.aye === null) shiftOpinion(s, null, -0.02, 'You missed a vote', ev.id); else { shiftOpinion(s, null, v.aye ? 0.026 : -0.016, `Your vote on ${t.name.toLowerCase()}`, ev.id, a.likes); if (v.aye) { settleStance(s, v.theme, v.approach, ev.id); learn(s, 'administration', 0.3); } else if (s.stances[v.theme] === v.approach) { shiftOpinion(s, null, -0.04, `You voted against your own position on ${t.name.toLowerCase()}`, ev.id); s.player.skills.trust = clamp(s.player.skills.trust - 2, 0, 100); } }
  if (v.owed) { g.owed = false; if (v.aye) { g.tie = clamp(g.tie + 0.1, -1, 1); note(s, 'good', `You kept your word to the ${def(g).name.toLowerCase()}`); } else { g.tie = clamp(g.tie - 0.35, -1, 1); for (const b of c.blocs) if (b !== g) b.tie = clamp(b.tie - 0.05, -1, 1); record(s, { kind: 'promise', title: `You broke your word to the ${def(g).name.toLowerCase()}`, detail: 'Every group noticed. Trades will be harder.', causes: [ev.id], importance: 2 }); note(s, 'bad', `You broke your word to the ${def(g).name.toLowerCase()}`); interrupt(s, 'result', 'A broken promise', `${g.leader} is telling everyone.`, `bloc:${g.id}`); } }
  else if (v.aye !== null) g.tie = clamp(g.tie + (v.aye ? 0.04 : -0.025), -1, 1);
}
const ASK_KEY: Record<Exclude<AskId, 'cash'>, { key: 'roads' | 'stormwater' | 'parks' | 'congestion' | 'safety'; by: number }> = { roads: { key: 'roads', by: 9 }, schools: { key: 'parks', by: 9 }, drains: { key: 'stormwater', by: 10 }, safety: { key: 'safety', by: 7 }, buses: { key: 'congestion', by: -7 } };
export const askArea = (s: GameState, ask: AskId) => (ask === 'cash' ? null : worst(s, ASK_KEY[ask].key)[0]!.id);
export function askOdds(s: GameState, press: PressId): number { const c = s.capitol!, inside = partyOf(s) === c.majority; return clamp(0.24 + (inside ? 0.16 : 0) + leaders(c).tie * 0.45 + c.governor.tie * 0.2 + (c.committee === 'money' ? 0.15 : 0) + (press === 'trade' ? 0.24 : press === 'public' ? clamp((overallApproval(s)) * 0.7, -0.15, 0.25) + 0.05 : 0), 0.05, 0.93); }
export function askFor(s: GameState, ask: AskId, press: PressId): string {
  const c = seated(s), b = c.budget; if (!b || b.won !== null) throw new EngineError('unavailable', 'The state budget is not being written right now.'); if (b.ask) throw new EngineError('limit', 'You have already made your request.'); if (!Object.hasOwn(ASKS, ask) || !Object.hasOwn(PRESSES, press)) throw new EngineError('invalid', 'Pick what to ask for and how.');
  if (press === 'trade' && leaders(c).owed) throw new EngineError('limit', 'You already owe the leaders a vote.'); b.ask = ask; b.press = press; b.areaId = askArea(s, ask); if (press === 'trade') leaders(c).owed = true; if (press === 'public') { leaders(c).tie = clamp(leaders(c).tie - 0.1, -1, 1); learn(s, 'speaking', 0.8); }
  s.interrupts = s.interrupts.filter((i) => i.link !== 'state-budget'); return `Your request is in: ${ASKS[ask].name.toLowerCase()}. The budget is settled ${fmtDate(b.day)}.`;
}
function settleBudget(s: GameState) {
  const c = s.capitol!, b = c.budget!; if (!b.ask) { b.won = false; b.note = 'You asked for nothing, so home got nothing.'; shiftOpinion(s, null, -0.015, 'Nothing for home in the state budget'); return; }
  b.won = roll(s.rng, 'capitol') < askOdds(s, b.press!); const name = ASKS[b.ask].name, at = b.areaId ? areaName(s, b.areaId) : placeOf(s).name; if (!b.won) { b.note = `${name} for ${at} was cut in the last week.`; note(s, 'bad', b.note); interrupt(s, 'result', 'The state budget is final', b.note, 'state-budget'); return; }
  const ev = record(s, { kind: 'law', title: `State budget: ${name.toLowerCase()} for ${at}`, detail: 'You fought for it and it stayed in.', areaIds: b.areaId ? [b.areaId] : [], importance: 2 }); b.paid = true;
  if (b.ask === 'cash') { const sum = cash(s, 1_400_000); post(s, 'general', sum, 'State money you won', ev.id); b.note = `${placeOf(s).name} receives ${money(sum)}.`; shiftOpinion(s, null, 0.03, 'You brought home state money', ev.id); }
  else { const k = ASK_KEY[b.ask]; s.pendingEffects.push({ day: s.day + 150, type: 'area', key: k.key, areaId: b.areaId!, amount: k.by, label: name, causeId: ev.id }); b.note = `${name} for ${at} is in the final budget. People will see it by fall.`; shiftOpinion(s, b.areaId, 0.07, `State money for ${at}`, ev.id); shiftOpinion(s, null, 0.012, `State money for ${at}`, ev.id); }
  note(s, 'good', b.note); interrupt(s, 'result', 'You won money for home', b.note, 'state-budget');
}
const CALLS = ['home-streets', 'home-money', 'home-credit', 'home-permit', 'home-storm', 'home-visit'];
/** Runs once a day. */
export function dailyCapitol(s: GameState) {
  if (!isState(s.office.id)) { if (s.capitol?.seated) leaveSeat(s); return; } if (!s.capitol?.seated || s.capitol.chamber !== s.office.id) { if (s.capitol?.seated) leaveSeat(s); takeSeat(s, s.office.id); }
  const c = s.capitol!, { y, m, d } = parts(s.day); c.served[c.chamber]++;
  if (s.day === c.opens) { interrupt(s, 'result', 'The session opens', `Pick a committee and file your bills by ${fmtDate(c.opens + FILE_BY)}.`, 'capitol'); }
  if (s.day === c.opens + 14 && !c.committee) { c.committee = pick(s.rng, 'capitol', Object.keys(COMMITTEES) as CommitteeId[]); note(s, 'plain', `The leaders put you on ${COMMITTEES[c.committee].name.toLowerCase()}`); }
  for (const b of c.bills) if (live(b) && s.day >= b.day) stepBill(s, b);
  for (const v of c.votes) if (!v.tally && s.day >= v.day) settleVote(s, v);
  if (s.day >= c.opens && s.day <= c.closes - 10 && s.day >= c.nextVote) callVote(s);
  if (s.day === toDay(y, 3, 25) && s.day >= c.opens && s.day <= c.closes) { c.budget = { year: y, day: toDay(y, 5, 1), ask: null, press: null, areaId: null, won: null, paid: false, note: '' }; interrupt(s, 'notice', 'The state budget is being written', 'Ask for one thing for home, and choose how hard to push.', 'state-budget'); }
  if (c.budget && c.budget.won === null && s.day >= c.budget.day) settleBudget(s);
  if (s.day > c.closes + 14) { for (const b of c.bills) if (live(b)) end(s, b, 'Time ran out.'); wrap(s); }
  // One call from home each season.
  if (d === 1 && m % 3 === 2 && s.day - s.office.since > 20) { const t = CALLS.filter((x) => (s.cooldowns[`event/${x}`] ?? 0) <= s.day).map((x) => templateOf(x, s)).filter((x) => !!x); if (t.length) { const k = pick(s.rng, 'capitol', t); raise(s, k, k.areaBy ? [...s.areas].sort((a, b) => a[k.areaBy!.metric] - b[k.areaBy!.metric])[0]!.id : null, null); } }
}
/** Closes the books on one session and sets the date of the next. */
function wrap(s: GameState) {
  const c = s.capitol!, y = parts(c.opens).y, laws = c.laws.filter((l) => l.day >= c.opens).length, votes = c.votes.filter((v) => v.day >= c.opens), text = `You passed ${laws} ${laws === 1 ? 'law' : 'laws'} from ${c.filed} ${c.filed === 1 ? 'bill' : 'bills'} and cast ${votes.filter((v) => v.aye !== null).length} of ${votes.length} floor votes.`;
  record(s, { kind: 'bill', title: 'The session ends', detail: text, importance: 2 }); interrupt(s, 'result', 'The session is over', text, 'capitol'); if (!c.filed) shiftOpinion(s, null, -0.02, 'You filed no bills this session');
  const n = session(y + 1), k = myChamber(s); Object.assign(c, n, { committee: null, filed: 0, nextVote: n.opens + 14 }); for (const b of c.blocs) b.tie *= 0.92;
  // New members arrive after an election.
  if (y % 2 === 0 || y % k.every === k.rem) c.blocs = seat(s, c.chamber, c.blocs); c.majority = major(c.blocs);
}
/** Years served that count toward a term limit. */
export const yearsServed = (s: GameState, office: StateOffice, both: boolean) => { const v = s.capitol?.served; return v ? Math.round((both ? v['state-house'] + v['state-senate'] : v[office]) / 365.25) : 0; };
export type { Approach, Theme };
