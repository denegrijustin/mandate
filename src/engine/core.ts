import type { AccountId, AreaState, CohortId, GameState, HistoryEvent, Interrupt, Money, TraitId, Person } from './types.ts';
import { placeOf } from './place.ts';
import { EngineError } from './types.ts';
import { clamp, peekNormal } from './rng.ts';
import { freshRegions } from './statemap.ts';
import { freshNation, isUs } from './nation.ts';
import { canWait, HOLD } from './pace.ts';
import type { OUTLETS } from './content/names.ts';

export const newId = (s: GameState, prefix: string) => `${prefix}-${s.nextId++}`;
export const round = (x: number, step = 1) => Math.round(x / step) * step;
export const money = (x: Money) => {
  const a = Math.abs(x), sign = x < 0 ? '−' : '';
  if (a >= 1e12) return `${sign}$${(a / 1e12).toFixed(2)} trillion`;
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)} billion`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(1)} million`;
  return `${sign}$${Math.round(a).toLocaleString('en-US')}`;
};
export const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;

/** Records a cause-linked event. Every later effect should pass this ID as its cause. */
export function record(s: GameState, e: { kind: string; title: string; detail?: string; causes?: (string | null | undefined)[]; areaIds?: string[]; money?: Money; importance?: 1 | 2 | 3 }): HistoryEvent {
  const ev: HistoryEvent = { id: newId(s, 'ev'), day: s.day, kind: e.kind, title: e.title, detail: e.detail ?? '', causes: (e.causes ?? []).filter((c): c is string => !!c), areaIds: e.areaIds ?? [], money: (e.money ?? 0) + 0, importance: e.importance ?? 1 };
  s.history.push(ev);
  return ev;
}
export function news(s: GameState, outlet: keyof typeof OUTLETS, headline: string, body: string, causeId: string | null = null, areaIds: string[] = []) {
  s.news.push({ id: newId(s, 'news'), day: s.day, outlet: placeOf(s).outlets[outlet], headline, body, causeId, areaIds });
  if (s.news.length > 240) s.news.splice(0, s.news.length - 200);
}
export function interrupt(s: GameState, level: Interrupt['level'], title: string, detail: string, link: string | null = null) {
  if (s.interrupts.some((i) => i.title === title && i.link === link)) return;
  if (canWait(s, level, title, link)) { if (!s.pace.held.some((i) => i.title === title && i.link === link)) s.pace.held.push({ id: newId(s, 'int'), day: s.day, level, title, detail, link }); if (s.pace.held.length > HOLD) s.pace.held.shift(); return; }
  s.interrupts.push({ id: newId(s, 'int'), day: s.day, level, title, detail, link });
  if (s.interrupts.length > 40) s.interrupts.splice(0, s.interrupts.length - 40);
}
/** The only way money moves. Balances always equal opening + the sum of ledger entries. */
export function post(s: GameState, account: AccountId, amount: Money, label: string, causeId: string | null = null) {
  const a = Math.round(amount);
  if (!Number.isSafeInteger(a)) throw new EngineError('invalid', 'That amount is not a valid number of dollars.');
  if (a === 0) return;
  s.finance.balances[account] += a;
  s.finance.ledger.push({ id: newId(s, 'led'), day: s.day, account, amount: a, label, causeId });
}
/** Difference between each balance and its ledger. Every value should be zero. */
export function reconcile(s: GameState): Record<AccountId, Money> {
  const sum = { ...s.finance.opening };
  for (const e of s.finance.ledger) sum[e.account] += e.amount;
  for (const k of Object.keys(sum) as AccountId[]) sum[k] = s.finance.balances[k] - sum[k];
  return sum;
}
export function shiftOpinion(s: GameState, areaId: string | null, delta: number, label: string, causeId: string | null = null, cohorts?: Partial<Record<CohortId, number>>) {
  if (areaId && isUs(areaId) && !white(s)) return; // Other states never approve of you, they only vote.
  if (s.office.id === 'resident') delta *= 0.4;
  const list = areaId ? [area(s, areaId)] : turf(s);
  // What your own town hears about you travels, faintly, once you run statewide.
  if (!areaId && s.gov && ['governor', 'us-house', 'us-senate'].includes(s.race?.office ?? '')) for (const a of s.gov.regions) if (!list.includes(a)) for (const k of Object.keys(a.approval) as CohortId[]) a.approval[k] = clamp(a.approval[k] + delta * 0.25 * (cohorts ? (cohorts[k] ?? 0) : 1), -1, 1);
  for (const a of list) for (const k of Object.keys(a.approval) as CohortId[]) {
    const m = cohorts ? (cohorts[k] ?? 0) : 1;
    a.approval[k] = clamp(a.approval[k] + delta * m, -1, 1);
  }
  const reach = cohorts ? Object.values(cohorts).reduce((x, y) => x + y, 0) / 5 : 1;
  s.opinionShifts.push({ day: s.day, label, delta: delta * reach * (areaId ? popShare(s, areaId) : 1), areaId, causeId });
  if (s.opinionShifts.length > 400) s.opinionShifts.splice(0, 100);
}
export const totalPop = (s: GameState) => s.areas.reduce((n, a) => n + a.pop, 0);
const desk = (s: GameState) => s.office.id === 'governor' && !!s.gov?.seated, white = (s: GameState) => s.office.id === 'president' && !!s.pres?.seated;
/** The people you answer to: neighborhoods for a city or statehouse office, regions of the state for a governor or a member of Congress, and every state for a president. */
export const turf = (s: GameState): AreaState[] => (white(s) ? s.pres!.states : desk(s) ? s.gov!.regions : (s.office.id === 'us-house' || s.office.id === 'us-senate') && s.congress?.seated && s.gov ? s.gov.regions.filter((r) => s.congress!.district.includes(r.id)) : s.areas);
/** Statewide regions, also before you have ever run. */
export const regionsNow = (s: GameState): AreaState[] => s.gov?.regions ?? freshRegions(placeOf(s).state);
export const popShare = (s: GameState, id: string) => { const list = s.areas.some((a) => a.id === id) ? s.areas : isUs(id) ? freshNation() : regionsNow(s); return area(s, id).pop / list.reduce((n, a) => n + a.pop, 0); };
export const area = (s: GameState, id: string) => {
  const a = s.areas.find((x) => x.id === id) ?? (id.startsWith('rg-') ? regionsNow(s) : isUs(id) ? (white(s) ? s.pres!.states : freshNation()) : []).find((x) => x.id === id);
  if (!a) throw new EngineError('not-found', 'That area is not on the map.');
  return a;
};
export const skill = (s: GameState, id: keyof GameState['player']['skills']) => s.player.skills[id] / 100;
export function learn(s: GameState, id: keyof GameState['player']['skills'], amount: number) {
  s.player.skills[id] = clamp(s.player.skills[id] + amount * (1 - s.player.skills[id] / 110), 0, 100);
}
/** The person working in a role today, or null. */
export const holder = (s: GameState, roleId: string): Person | null => {
  const id = s.seats[roleId]?.personId;
  return id ? (s.people[id] ?? null) : null;
};
/** Effect of a role on outcomes, 0 when vacant to about 1. Uses true ability, which the player never sees directly. */
export function staffEffect(s: GameState, roleId: string, trait: TraitId = 'competence'): number {
  const p = holder(s, roleId);
  if (!p) return 0;
  return clamp((p.traits[trait] / 100) * (0.6 + 0.4 * (p.morale / 100)) * (s.seats[roleId]!.interim ? 0.7 : 1));
}
/** What the player reasonably believes about a person. Error shrinks as confidence grows. */
export function estimate(s: GameState, p: Person, t: TraitId): { value: number; low: number; high: number } {
  const spread = (1 - p.confidence) * 22;
  const v = clamp(p.traits[t] + peekNormal(s.seed, `est/${p.id}/${t}`) * spread, 3, 98);
  return { value: Math.round(v), low: Math.round(clamp(v - spread * 1.3, 0, 100)), high: Math.round(clamp(v + spread * 1.3, 0, 100)) };
}
export const reputation = (p: Person) => Math.round((p.traits.competence + p.traits.integrity + p.traits.experience) / 3);
export const DIFF = { civic: { rival: 0.78, error: 0.6 }, politician: { rival: 0.95, error: 1 }, statesman: { rival: 1.12, error: 1.25 }, realism: { rival: 1.2, error: 1.5 } } as const;
