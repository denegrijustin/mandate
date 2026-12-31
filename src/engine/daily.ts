import type { Challenge, ChallengeKind, GameState, MetroTown, TwistId } from './types.ts';
import { groundOverall } from './field.ts';
import { groups, overallApproval } from './opinion.ts';
import { assistAll } from './assist.ts';
import { makeAgenda } from './agenda.ts';
import { clamp, hash32, peek } from './rng.ts';
import { FIRST, LAST } from './content/names.ts';
import { STATES } from './content/states.ts';
import type { PlaceSeed } from './place.ts';
import { dailyGoals, emptyGoals } from './goals.ts';
import { strike } from './storm.ts';
import { createCareer } from './world.ts';
import type { BackgroundId, IssueId } from './types.ts';

/** One short game a day. The date alone decides the town, the person and the twist, so everyone who plays that day
 *  starts from the same place without the game contacting anything. The engine is told the date. It never reads a clock. */
export const KINDS: Record<ChallengeKind, { title: string; about: string; length: string }> = {
  primary: { title: 'Win the primary', about: 'Nine weeks, three rivals. Finish first in August.', length: 'June 1 to the August primary' },
  hundred: { title: 'Your first 100 days', about: 'You just became mayor. Make the city glad it picked you.', length: '100 days at city hall' },
};
export const TWISTS: Record<TwistId, { name: string; about: string; kind: ChallengeKind }> = {
  broke: { name: 'Running on fumes', about: 'You start with very little money.', kind: 'primary' }, tough: { name: 'Tough crowd', about: 'Your rivals are stronger than usual.', kind: 'primary' }, late: { name: 'Late start', about: 'Your rivals already own the street.', kind: 'primary' }, tired: { name: 'Worn out', about: 'You start the race exhausted.', kind: 'primary' },
  cold: { name: 'Cold council', about: 'No one on the council trusts you yet.', kind: 'hundred' }, doubt: { name: 'Doubters', about: 'Most of the city voted for someone else.', kind: 'hundred' }, storm: { name: 'Storm clouds', about: 'A storm will hit within your first month.', kind: 'hundred' }, rival: { name: 'Sore loser', about: 'Your rival never stopped campaigning.', kind: 'hundred' },
};
export const HUNDRED = 100;
export const goodDate = (x: unknown): x is string => typeof x === 'string' && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x);
export interface DailySpec { date: string; kind: ChallengeKind; twist: TwistId; name: string; background: BackgroundId }
const from = <T,>(date: string, what: string, list: readonly T[]): T => list[Math.floor(peek('mandate-daily', `${date}/${what}`) * list.length)]!;
export function dailySpec(date: string): DailySpec {
  const kind = from(date, 'kind', ['primary', 'hundred'] as const);
  return { date, kind, twist: from(date, 'twist', (Object.keys(TWISTS) as TwistId[]).filter((t) => TWISTS[t].kind === kind)), name: `${from(date, 'first', FIRST)} ${from(date, 'last', LAST)}`, background: from(date, 'job', ['business', 'healthcare', 'teacher', 'attorney', 'veteran', 'organizer'] as const) };
}
/** Picks the size of town first, so small towns do not crowd out cities. Olathe has its own scenario and is left out. */
export function dailyTown<T extends { name: string; state: string; county: string; pop: number }>(date: string, towns: readonly T[]): T {
  const [lo, hi] = from(date, 'size', [[5_000, 25_000], [25_000, 100_000], [100_000, 1e9]] as const), key = (t: T) => `${t.state}/${t.name}/${t.county}`;
  // The lowest number wins, so adding or removing other towns in a later version rarely changes a day.
  let best: T | null = null, low = Infinity; for (const t of towns) { if (t.pop < lo || t.pop >= hi || (t.name === 'Olathe' && t.state === 'KS')) continue; const n = hash32(`mandate-daily|${date}|${key(t)}`); if (n < low) { low = n; best = t; } } return best!;
}
export function createDaily(date: string, place: PlaceSeed, metro: { towns: MetroTown[]; lines: string[] }): GameState {
  const d = dailySpec(date), issues: IssueId[] = ['roads', 'housing', 'safety', 'growth', 'parks', 'storm'], pri: IssueId[] = []; for (let i = 0; pri.length < 3; i++) { const x = from(date, `issue/${i}`, issues); if (!pri.includes(x)) pri.push(x); }
  const s = createCareer({ solo: true,
    seed: `daily-${date}`, start: d.kind === 'primary' ? 'campaign' : 'office', name: d.name, age: 32 + Math.floor(peek('mandate-daily', `${date}/age`) * 30), hometown: `${place.name}, ${STATES[place.state]!.name}`, portrait: Math.floor(peek('mandate-daily', `${date}/face`) * 12), education: 'College degree', profession: d.background, family: 'Prefer not to say', party: 'Independent', position: { tax: 0, growth: 0 }, priorities: pri,
    style: 'collaborative', ambition: 'local', ethics: 'strict', difficulty: d.twist === 'tough' ? 'statesman' : 'politician', ironman: true, funding: d.twist === 'broke' ? 'shoestring' : 'standard', assist: { ...assistAll(true), field: false }, place, metro, agenda: makeAgenda(place, null), stances: {},
  });
  if (d.twist === 'late') for (const a of s.areas) s.field.ground[a.id] = -0.25;
  if (d.twist === 'tired') s.player.energy = 35;
  if (d.twist === 'cold') for (const m of s.council) m.relationship = clamp(m.relationship - 0.35, -1, 1);
  if (d.twist === 'doubt') for (const a of s.areas) for (const k of Object.keys(a.approval) as (keyof typeof a.approval)[]) a.approval[k] -= 0.2;
  if (d.twist === 'rival') for (const a of s.areas) s.field.ground[a.id] = -0.35;
  s.challenge = { date, kind: d.kind, twist: d.twist, end: d.kind === 'primary' ? s.race!.primary! : s.day + HUNDRED, result: null };
  // Drawn again, so the goals fit the streets and the council as the twist left them.
  s.goals = emptyGoals(); s.rng.counters.goals = 0; dailyGoals(s); return s;
}
/** The storm twist strikes on a day set by the date. */
export function dailyTwist(s: GameState) { const c = s.challenge; if (c?.twist === 'storm' && !c.result && s.day === s.startDay + 14 + Math.floor(peek('mandate-daily', `${c.date}/storm`) * 14)) strike(s); }

/** How the points are split. Each part is worth `of` points and they always add to 1,000. */
export const PARTS: Record<ChallengeKind, { id: 'votes' | 'place' | 'street' | 'goals' | 'approval'; label: string; of: number }[]> = {
  primary: [{ id: 'votes', label: 'Share of the vote', of: 400 }, { id: 'place', label: 'Where you finished', of: 200 }, { id: 'street', label: 'Your hold on the street', of: 150 }, { id: 'goals', label: 'Monthly goals met', of: 250 }],
  hundred: [{ id: 'approval', label: 'Approval', of: 400 }, { id: 'street', label: 'Your hold on the street', of: 250 }, { id: 'goals', label: 'Monthly goals met', of: 350 }],
};
/** The number of goals that earns every goal point. */
export const GOALS_FOR_ALL: Record<ChallengeKind, number> = { primary: 5, hundred: 7 };
function grade(s: GameState, c: Challenge): { label: string; points: number; of: number }[] {
  const e = s.elections.findLast((x) => x.kind === 'primary' && x.playerRan), i = e ? e.totals.findIndex((t) => t.id === 'player') : -1, v: Record<string, number> = {
    votes: e && i >= 0 ? e.totals[i]!.votes / Math.max(1, e.ballots) / 0.55 : 0, place: [1, 0.5, 0.15, 0][i] ?? 0, street: (groundOverall(s) + 0.4) / 0.8, goals: s.goals.met / GOALS_FOR_ALL[c.kind], approval: (() => { const g = groups(overallApproval(s)); return (g.weakApp + g.strongApp - 0.25) / 0.5; })(),
  };
  return PARTS[c.kind].map((p) => ({ label: p.label, of: p.of, points: Math.round(clamp(v[p.id]!) * p.of) }));
}
/** Closes the challenge once its time is up, or once you leave the race. */
export function settleDaily(s: GameState) {
  const c = s.challenge; if (!c || c.result) return; const out = c.kind === 'primary' && (!s.race || (s.race.candidates[0]!.eliminated && !s.night)), voted = !!s.night?.finished && (s.night.speech !== 'none' || s.day > c.end);
  if (!(c.kind === 'primary' ? voted || out : s.day >= c.end)) return;
  const parts = grade(s, c); c.result = { score: parts.reduce((n, p) => n + p.points, 0), parts };
}
export const stars = (score: number) => (score >= 700 ? 3 : score >= 500 ? 2 : score >= 300 ? 1 : 0);
export const starText = (score: number) => '★★★'.slice(0, stars(score)) + '☆☆☆'.slice(stars(score));
