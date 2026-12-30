import type { GameState, Payload, Proposal } from './types.ts';
import { EVENTS, type Condition, type Effect, type EventTemplate } from './content/events.ts';
import { AREA_NAME } from './content/geo.ts';
import { area, money, news, post, record, shiftOpinion, interrupt } from './core.ts';
import { clamp, roll } from './rng.ts';
import { overallApproval } from './opinion.ts';
import { submit } from './proposals.ts';
type Decision = Extract<Payload, { kind: 'decision' }>;
const byId = new Map(EVENTS.map((e) => [e.id, e]));
export const templateOf = (id: string): EventTemplate | undefined => byId.get(id);
const option = (pay: Decision) => templateOf(pay.templateId)?.options.find((o) => o.id === pay.choice);
export const decisionCost = (pay: Decision) => ({ office: option(pay)?.office ?? 0, general: option(pay)?.general ?? 0 });
/** General fund spending always needs a council vote. */
export const decisionNeedsCouncil = (pay: Decision) => decisionCost(pay).general > 0;
export const eventText = (t: string, areaId: string | null) => t.replaceAll('{area}', areaId ? AREA_NAME[areaId]! : 'the city');

function metric(s: GameState, c: Condition, areaId: string | null): number {
  switch (c.metric) {
    case 'growth': return s.economy.growth;
    case 'unemployment': return s.economy.unemployment;
    case 'interest': return s.economy.interest;
    case 'readiness': return s.readiness;
    case 'approval': return overallApproval(s);
    case 'reserves': return s.finance.balances.general;
    case 'openProjects': return Object.values(s.projects).filter((p) => p.stage === 'construction').length;
    case 'yearsInOffice': return (s.day - s.office.since) / 365;
    default: return areaId ? area(s, areaId)[c.metric] : 0;
  }
}
function pickArea(s: GameState, t: EventTemplate): string | null {
  if (!t.areaBy) return null;
  const { metric: m, order } = t.areaBy, sorted = [...s.areas].sort((a, b) => (order === 'lowest' ? a[m] - b[m] : b[m] - a[m]));
  return sorted[Math.min(2, Math.floor(roll(s.rng, 'events') * 3))]!.id;
}
export function weeklyEvents(s: GameState) {
  if (s.office.id === 'resident') return;
  if (Object.values(s.proposals).filter((p) => p.kind === 'decision' && ['pending', 'deferred'].includes(p.status)).length >= 3) return;
  if (roll(s.rng, 'events') > (s.office.id === 'mayor' ? 0.3 : 0.16)) return;
  const live = EVENTS.filter((t) => !t.onlyFollowUp && t.offices.includes(s.office.id) && (s.cooldowns[`event/${t.id}`] ?? 0) <= s.day).map((t) => ({ t, areaId: pickArea(s, t) })).filter(({ t, areaId }) => t.when.every((c) => (c.op === '<' ? metric(s, c, areaId) < c.value : metric(s, c, areaId) > c.value)));
  const total = live.reduce((n, x) => n + x.t.weight, 0); if (!total) return;
  let r = roll(s.rng, 'events') * total;
  for (const x of live) { r -= x.t.weight; if (r <= 0) { raise(s, x.t, x.areaId, null); return; } }
}
export function raise(s: GameState, t: EventTemplate, areaId: string | null, causeId: string | null) {
  s.cooldowns[`event/${t.id}`] = s.day + t.cooldown;
  const ev = record(s, { kind: 'event', title: eventText(t.title, areaId), detail: eventText(t.text, areaId), causes: [causeId], areaIds: areaId ? [areaId] : [] });
  submit(s, { title: eventText(t.title, areaId), summary: eventText(t.text, areaId), ownerId: 'staff', payload: { kind: 'decision', templateId: t.id, choice: null, areaId }, areaIds: areaId ? [areaId] : [], due: s.day + t.days, urgent: t.urgent, causeId: ev.id, recommendation: 'Staff compared the options below. None is free of tradeoffs.', dissent: [t.dissent], evidence: [t.evidence], risks: ['Outcomes depend on the economy, the weather and how well the work is done.'], ifNothing: t.ifNothing });
}
function apply(s: GameState, e: Effect, areaId: string | null, label: string, causeId: string | null) {
  if (e.type === 'event') { s.pendingEffects.push({ day: s.day + e.delay, type: 'event', areaId, amount: 0, label: e.id, causeId }); return; }
  if (e.type === 'council') { for (const m of s.council) m.relationship = clamp(m.relationship + e.delta, -1, 1); return; }
  // Results vary by up to a quarter either way, so forecasts are never a promise.
  const amount = e.delta * (0.75 + roll(s.rng, 'events') * 0.5);
  if (e.delay) { s.pendingEffects.push({ day: s.day + e.delay, type: e.type, areaId: e.type === 'opinion' && e.on === 'city' ? null : areaId, amount, label, causeId, ...(e.type === 'area' ? { key: e.key } : { cohorts: e.cohorts }) }); return; }
  if (e.type === 'opinion') shiftOpinion(s, e.on === 'area' ? areaId : null, amount, label, causeId, e.cohorts); else if (areaId) bump(s, areaId, e.key, amount);
}
function bump(s: GameState, areaId: string, key: string, amount: number) {
  const a = area(s, areaId);
  if (key === 'jobs') a.jobs = Math.max(0, Math.round(a.jobs + amount)); else if (key === 'housing') a.housing = Math.max(0, Math.round(a.housing + amount));
  else { const k = key as 'roads'; a[k] = clamp(a[k] + amount, 0, 100); }
}
export function executeDecision(s: GameState, p: Proposal, pay: Decision) {
  const t = templateOf(pay.templateId), o = option(pay); if (!t || !o) return;
  if (o.office) post(s, 'office', -o.office, p.title, p.id);
  if (o.general) { post(s, 'general', -o.general, p.title, p.id); s.finance.ytd.expense += o.general; }
  const ev = record(s, { kind: 'decision', title: `${p.title}: ${o.label}`, detail: o.detail, causes: [p.causeId], areaIds: p.areaIds, money: -(o.office ?? 0) - (o.general ?? 0), importance: 2 });
  for (const e of o.effects) apply(s, e, pay.areaId, `${o.label} (${pay.areaId ? AREA_NAME[pay.areaId] : 'citywide'})`, ev.id);
  if (t.id === 'siren') s.readiness = clamp(s.readiness + (o.id === 'network' ? 9 : 3), 0, 100);
  news(s, t.issue === 'growth' ? 'watch' : 'ledger', headline(s, o.label, pay.areaId), `${o.detail} ${o.general ? `Cost: ${money(o.general)}. ` : ''}${o.downside}`, ev.id, p.areaIds);
}
const headline = (s: GameState, label: string, areaId: string | null) => `${s.office.id === 'mayor' ? 'City' : s.player.name} chooses: ${label.toLowerCase()}${areaId ? ` in ${AREA_NAME[areaId]}` : ''}`;
/** Nothing was authorized. The world simply moves on without a decision. */
export function onDecisionLapse(s: GameState, p: Proposal, pay: Decision) {
  const t = templateOf(pay.templateId); if (!t) return;
  const ev = record(s, { kind: 'decision', title: `No action: ${p.title}`, detail: t.ifNothing, causes: [p.causeId], areaIds: p.areaIds });
  for (const e of t.lapse) apply(s, e, pay.areaId, `No action on ${p.title.toLowerCase()}`, ev.id);
}
export function dailyEffects(s: GameState) {
  const due = s.pendingEffects.filter((e) => e.day <= s.day); if (!due.length) return;
  s.pendingEffects = s.pendingEffects.filter((e) => e.day > s.day);
  for (const e of due) {
    if (e.type === 'opinion') shiftOpinion(s, e.areaId, e.amount, e.label, e.causeId, e.cohorts);
    else if (e.type === 'area' && e.areaId && e.key) { bump(s, e.areaId, e.key, e.amount); record(s, { kind: 'effect', title: `${e.label} shows results`, detail: `${KEY_TEXT[e.key] ?? e.key} in ${AREA_NAME[e.areaId]} ${e.amount > 0 ? 'rose' : 'fell'}.`, causes: [e.causeId], areaIds: [e.areaId] }); }
    else if (e.type === 'news') news(s, 'ledger', e.label, 'Growth brings new customers and new pressure on local services.', e.causeId, e.areaId ? [e.areaId] : []);
    else if (e.type === 'event') { const t = templateOf(e.label); if (t && t.offices.includes(s.office.id)) { raise(s, t, e.areaId, e.causeId); interrupt(s, 'notice', eventText(t.title, e.areaId), 'An earlier decision has a new consequence.', 'inbox'); } }
  }
}
const KEY_TEXT: Record<string, string> = { roads: 'Street condition', stormwater: 'Drainage', parks: 'Park quality', congestion: 'Traffic', affordability: 'Housing affordability', safety: 'Safety', jobs: 'Jobs', housing: 'Housing supply' };
