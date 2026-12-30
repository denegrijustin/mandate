import type { Assist, AssistId, CampaignAction, Funding, GameState, Money, RoutineCategory } from './types.ts';
import { EngineError } from './types.ts';
import { BACKGROUNDS } from './content/scenario.ts';
import { campCash, cash, payCash, placeOf } from './place.ts';
import { interrupt, newId, record, skill } from './core.ts';
import { rolesFor } from './content/roles.ts';
import { staffingOffice } from './authority.ts';
import { leaning, meet } from './council.ts';
import { autofill, openSeats, payroll } from './staffing.ts';
import { act, STORM_ACTIONS } from './storm.ts';
import { adCap, debate, poll, pollCost, SLOTS } from './campaign.ts';

/** Standing help the player switches on. It uses the same actions a player has, with no bonus. It never hires,
 *  signs a budget, starts a project, answers a decision or spends emergency money. Those stay with the player. */
export const ASSISTS: Record<AssistId, { name: string; about: string; group: 'campaign' | 'office' }> = {
  week: { name: 'Plan my campaign week', about: 'Picks doors, town halls, calls and rest each Monday, based on where you are weakest.', group: 'campaign' },
  ads: { name: 'Run ads and polls', about: 'Spreads campaign money over the weeks left and orders a small poll about once a month.', group: 'campaign' },
  debates: { name: 'Handle debates', about: 'Takes the stage for you with the approach that suits your skills.', group: 'campaign' },
  hiring: { name: 'Suggest people for open jobs', about: 'Puts a recommendation in your inbox. Nobody is hired until you approve.', group: 'office' },
  spending: { name: 'Approve small routine spending', about: 'Your staff may approve low-risk grants, studies and events inside a limit, once the right adviser is hired.', group: 'office' },
  council: { name: 'Line up council votes', about: 'Uses your spare meetings to win support for items you already approved. Never trades favors.', group: 'office' },
  storms: { name: 'Start the storm response', about: 'Declares an emergency, opens shelters, asks neighbors for crews and speaks to residents. Repair money still needs you.', group: 'office' },
};
export const ASSIST_IDS = Object.keys(ASSISTS) as AssistId[];
export const assistAll = (on: boolean): Assist => Object.fromEntries(ASSIST_IDS.map((k) => [k, on])) as Assist;
export const FUNDING: Record<Funding, { name: string; about: string; share: number; extra: Money }> = {
  shoestring: { name: 'Shoestring', about: 'You start almost broke and raise it yourself.', share: 0.4, extra: 0 },
  standard: { name: 'Grassroots', about: 'What someone with your background would usually have.', share: 1, extra: 0 },
  backed: { name: 'Well funded', about: 'Early donors give you room for staff and ads.', share: 1, extra: 30_000 },
  warchest: { name: 'War chest', about: 'You can outspend everyone from the first week.', share: 1, extra: 90_000 },
};
/** Campaign money on the first day. Later races use the same level, and people in office raise more. */
export function startingFunds(s: Pick<GameState, 'place'>, funding: Funding, background: keyof typeof BACKGROUNDS, sitting = false): Money {
  const f = FUNDING[funding]; return Math.round(campCash(s, BACKGROUNDS[background].funds * f.share + f.extra) * (sitting ? 1.8 : 1));
}
export const spendingLimits = (s: GameState) => ({ perItem: payCash(s, 15_000), per90Days: payCash(s, 45_000), maxRisk: 30 });

export function suggestPlan(s: GameState): CampaignAction[] {
  const r = s.race; if (!r) return [];
  const me = r.candidates[0]!, pop = (id: string) => s.areas.find((a) => a.id === id)!.pop, need = (id: string) => pop(id) * (1.6 - (me.known[id] ?? 0) - (me.persuasion[id] ?? 0)), by = [...r.areaIds].sort((a, b) => need(b) - need(a)), at = (i: number) => by[i % by.length]!;
  const org = r.orgs.filter((o) => !o.choice).sort((a, b) => (b.relations.player ?? 0) - (a.relations.player ?? 0))[0], next = r.debates.find((d) => !d.done), soon = !!next && next.day - s.day <= 14, week = Math.floor(s.day / 7), poor = s.finance.balances.campaign < campCash(s, 12_000);
  const third: CampaignAction = soon && r.prep < 2 ? { type: 'debate-prep' } : poor || week % 2 ? { type: 'calls' } : { type: 'volunteers' };
  const fourth: CampaignAction = org && week % 3 === 1 ? { type: 'endorsement', orgId: org.id } : { type: 'press' };
  const last: CampaignAction = s.player.energy < 60 ? { type: 'rest' } : { type: 'doors', areaId: at(2) };
  const plan: CampaignAction[] = [{ type: 'doors', areaId: at(0) }, { type: 'townhall', areaId: at(1) }, third, fourth, last];
  return SLOTS(s) >= 5 ? plan : [plan[0]!, week % 2 ? third : plan[1]!, s.player.energy < 50 ? { type: 'rest' } : fourth];
}
/** Spreads most of what is left over the weeks to November, after holding back two months of pay. */
export function suggestAds(s: GameState): Money {
  const r = s.race; if (!r) return 0; const weeks = Math.max(1, Math.ceil((r.general - s.day) / 7)), free = Math.max(0, s.finance.balances.campaign - (payroll(s, 'campaign') / 12) * Math.min(2, weeks / 4)), step = placeOf(s).camp < 0.5 ? 10 : 100;
  return Math.min(adCap(s), Math.floor((free * 0.7) / weeks / step) * step);
}
const running = (s: GameState) => !!s.race && !s.race.candidates[0]!.eliminated && s.day < s.race.general;
/** Plans the week ahead. Runs before Monday's activity, when a race begins and when the player turns help on. */
export function campaignHelp(s: GameState) {
  const r = s.race; if (!r || !running(s)) return;
  if (s.assist.week) r.plan = suggestPlan(s);
  if (s.assist.ads) {
    r.adSpend = { areaId: 'all', weekly: suggestAds(s) };
    const last = r.polls.at(-1), left = (r.phase === 'primary' ? r.primary! : r.general) - s.day; if (left > 0 && (!last || s.day - last.day >= 28) && pollCost(s, 300) <= s.finance.balances.campaign * 0.15) poll(s, 300);
  }
}
/** Takes the debate stage with the player's stronger safe approach. Returns false when the player does it. */
export function debateHelp(s: GameState): boolean {
  if (!s.assist.debates) return false; const plans = skill(s, 'economics') + skill(s, 'administration'), story = skill(s, 'charisma') + skill(s, 'trust'), said = debate(s, story > plans ? 'personal' : 'policy');
  interrupt(s, 'notice', 'The debate is over', said, 'race'); return true;
}
/** Leaves a job alone for 60 days after the player says no or lets a recommendation lapse. */
function recommend(s: GameState) {
  if (!running(s) && staffingOffice(s) !== 'mayor') return; openSeats(s);
  const rested = new Set(Object.values(s.proposals).filter((p) => ['rejected', 'withdrawn', 'expired'].includes(p.status) && p.log.at(-1)!.day > s.day - 60).map((p) => (p.payload.kind === 'appointment' ? p.payload.roleId : '')));
  const ids = rolesFor(staffingOffice(s), running(s)).filter((r) => r.appointer !== 'manager' && !s.seats[r.id]?.personId && !rested.has(r.id)).map((r) => r.id); if (!ids.length) return;
  const { made } = autofill(s, ids); if (made) interrupt(s, 'notice', made === 1 ? 'A new hiring recommendation' : `${made} hiring recommendations`, 'They are in your inbox. Nobody is hired until you approve.', 'inbox');
}
/** Turns the player's standing choice into ordinary delegation limits for this term. */
function spendingHelp(s: GameState) {
  if (s.office.id !== 'mayor') return; const until = s.office.until ?? s.day + 365;
  for (const category of ['grants', 'studies', 'events'] as RoutineCategory[]) {
    const old = s.policies.find((p) => p.category === category); if (old && s.day <= old.expires) continue;
    s.policies = s.policies.filter((p) => p !== old); s.policies.push({ id: newId(s, 'policy'), category, mode: 'delegate', ...spendingLimits(s), expires: until, createdBy: 'player' });
  }
}
function councilHelp(s: GameState) {
  if (s.office.id !== 'mayor') return;
  for (const p of Object.values(s.proposals)) {
    if (p.status !== 'external' || !p.external || p.external.vote) continue;
    // The nearest to undecided first. One meeting a week is always left for the player.
    const list = s.council.filter((m) => !(m.commitments[p.id] ?? 0)).map((m) => ({ m, v: leaning(s, m, p).score })).filter((x) => x.v < 0.32).sort((a, b) => Math.abs(a.v) - Math.abs(b.v));
    for (const { m } of list) { if (s.player.attention < 2) return; meet(s, m.id, p, 'persuade'); }
  }
}
export function weeklyHelp(s: GameState) { if (s.retired) return; if (s.assist.hiring) recommend(s); if (s.assist.spending) spendingHelp(s); if (s.assist.council) councilHelp(s); }
/** First steps the player authorized in advance. Repair funding is a separate request that waits for a signature. */
export function stormHelp(s: GameState) {
  if (!s.assist.storms || s.office.id !== 'mayor') return;
  for (const st of s.storms) {
    if (st.stage !== 'response' || st.actions.length) continue;
    for (const a of ['declare', 'public-briefing', 'mutual-aid', 'shelters'] as const) { const cost = cash(s, STORM_ACTIONS[a].cost); if (cost && s.finance.balances.general - cost < 5_000_000 * placeOf(s).scale) continue; act(s, st.id, a); }
    record(s, { kind: 'storm', title: 'Your standing storm plan begins', detail: 'You set this up in advance. Repair money still needs your approval.', causes: [s.history.find((e) => e.kind === 'storm' && e.day === st.day)?.id], areaIds: st.areas.map((a) => a.id), importance: 2 });
  }
}
export function setAssist(s: GameState, next: Assist): string {
  if (typeof next !== 'object' || !next || ASSIST_IDS.some((k) => typeof next[k] !== 'boolean')) throw new EngineError('invalid', 'Those settings are incomplete.');
  const was = s.assist; s.assist = Object.fromEntries(ASSIST_IDS.map((k) => [k, next[k]])) as Assist;
  // Taking spending back ends the staff's authority the same day.
  if (was.spending && !next.spending) s.policies = s.policies.filter((p) => p.mode !== 'delegate');
  if (!was.spending && next.spending) { s.policies = s.policies.filter((p) => p.mode === 'delegate'); spendingHelp(s); }
  if ((!was.week && next.week) || (!was.ads && next.ads)) campaignHelp(s);
  if (!was.hiring && next.hiring) recommend(s);
  if (!was.storms && next.storms) stormHelp(s);
  const on = ASSIST_IDS.filter((k) => s.assist[k]).length; return on ? `The game now handles ${on} of ${ASSIST_IDS.length} tasks for you.` : 'You are running everything yourself.';
}
