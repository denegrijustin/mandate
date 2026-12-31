import type { GameState, IssueId, Payload, Proposal } from './types.ts';
import { FED_YEAR, president, usDesk, up, yearMoney } from './congress.ts';
import { isCongress, isHigh, isState } from './calendar.ts';
import { isQuiet } from './pace.ts';
import { areaName, cash, heads, payCash, placeOf } from './place.ts';
import { EVENTS, type Condition, type Effect, type EventTemplate } from './content/events.ts';
import { area, turf, money, news, post, record, shiftOpinion } from './core.ts';
import { clamp, roll } from './rng.ts';
import { overallApproval } from './opinion.ts';
import { submit } from './proposals.ts';
import { subject, THEME } from './content/themes.ts';
import { itemOf, settleStance } from './agenda.ts';
import { stateMoney } from './governor.ts';
import { dealTemplate, lapseDecision, settleDecision } from './backers.ts';
type Decision = Extract<Payload, { kind: 'decision' }>;
const byId = new Map(EVENTS.map((e) => [e.id, e])), local = new WeakMap<object, Map<string, EventTemplate>>();
/** Fits a shared story to the town: its size, its neighbors and its weather. */
export function localize(s: GameState, t: EventTemplate, tag = ''): EventTemplate {
  const p = placeOf(s), key = `${t.id}|${tag}`; let m = local.get(p); if (!m) local.set(p, (m = new Map())); const old = tag ? undefined : m.get(key); if (old) return old;
  const tx = (x: string) => x.replace(/\{n:(\d+)\}/g, (_, n: string) => heads(s, Number(n)).toLocaleString('en-US')).replaceAll('{near}', p.near.at(-1)!).replaceAll('{state}', p.stateName).replaceAll('{town}', p.name).replaceAll('{opens}', p.storm.opens);
  const fx = (e: Effect): Effect => (e.type === 'area' && (e.key === 'jobs' || e.key === 'housing') ? { ...e, delta: heads(s, e.delta) } : e);
  const out: EventTemplate = { ...t, title: tx(t.title), text: tx(t.text), ifNothing: tx(t.ifNothing), evidence: tx(t.evidence), dissent: tx(t.dissent), lapse: t.lapse.map(fx), options: t.options.map((o) => ({ ...o, label: tx(o.label), detail: tx(o.detail), upside: tx(o.upside), downside: tx(o.downside), ...(o.general ? { general: cash(s, o.general) } : {}), ...(o.office ? { office: payCash(s, o.office) } : {}), effects: o.effects.map(fx) })) };
  if (!tag) m.set(key, out); return out;
}
export const templateOf = (id: string, s: GameState): EventTemplate | undefined => { if (id.startsWith('issue:')) return themeTemplate(s, id.slice(6)); if (/^(deal|story):/.test(id)) return dealTemplate(s, id); const t = byId.get(id); return t && localize(s, t); };
const WORST: Partial<Record<IssueId, EventTemplate['areaBy']>> = { roads: { metric: 'roads', order: 'lowest' }, housing: { metric: 'affordability', order: 'lowest' }, safety: { metric: 'safety', order: 'lowest' }, parks: { metric: 'parks', order: 'lowest' }, storm: { metric: 'stormwater', order: 'lowest' }, transit: { metric: 'congestion', order: 'highest' }, growth: { metric: 'affordability', order: 'highest' }, taxes: { metric: 'parks', order: 'lowest' } };
/** A decision built from what people are raising. The same three answers appear on the campaign trail and in office. */
export function themeTemplate(s: GameState, id: string): EventTemplate | undefined {
  const t = Object.hasOwn(THEME, id) ? THEME[id] : undefined; if (!t) return undefined; const x = itemOf(s, id), at = placeOf(s), office = s.office.id, mayor = office === 'mayor', local = t.level === 'local', floor = (t.level === 'state' && isState(office)) || (t.level === 'federal' && isCongress(office));
  const lead = floor ? 'Floor vote' : local ? (mayor ? 'Residents want action' : 'Council vote') : t.level === 'state' ? `${at.stateName} debate` : 'National debate', where = x?.live && x.sources[0] ? `When your career began, headlines here included “${x.sources[0].title}” (${x.sources[0].site}). ` : '';
  const reach = local ? 1 : floor ? 1 : 0.6, options = t.approaches.map((a) => { const said = s.stances[id] === a.id, fx: Effect[] = [{ type: 'opinion', delta: 0.045 * reach, on: 'city', cohorts: a.likes }]; if (local) fx.push(...a.effects.map((e) => (e.type === 'area' && !mayor ? { ...e, delta: e.delta * 0.5 } : e))); else if (floor) fx.push({ type: 'opinion', delta: 0.02, on: 'city', cohorts: a.likes, delay: 120 });
    return { id: a.id, label: `${a.label}${said ? ' (your position)' : ''}`, detail: a.detail, ...(local && mayor && a.cost ? { general: a.cost } : {}), stance: a.position, effects: fx, upside: a.upside, downside: a.downside }; });
  return localize(s, { id: `issue:${id}`, version: 1, offices: ['mayor', 'council', 'state-house', 'state-senate', 'governor', 'us-house', 'us-senate'], title: `${lead}: ${subject(t.id)}`, text: `${t.ask} ${local ? t.can : floor ? '' : 'You do not decide this, but people want to know where you stand.'}`.trim(), issue: t.issue, when: [], ...(local ? { areaBy: WORST[t.issue]! } : {}), weight: 2, cooldown: local ? 400 : 330, days: 28, urgent: false, options, ifNothing: 'People notice that you did not answer.', lapse: [{ type: 'opinion', delta: -0.03, on: 'city' }], evidence: `${where}${t.limit}`, dissent: options[2]!.downside, testSeed: `thm-${id}` }, `${office}/${s.stances[id] ?? ''}`);
}
const option = (s: GameState, pay: Decision) => templateOf(pay.templateId, s)?.options.find((o) => o.id === pay.choice);
export const decisionCost = (s: GameState, pay: Decision) => ({ office: option(s, pay)?.office ?? 0, general: option(s, pay)?.general ?? 0 });
/** General fund spending always needs a council vote. */
export const decisionNeedsCouncil = (s: GameState, pay: Decision) => decisionCost(s, pay).general > 0;
export const eventText = (s: GameState, t: string, areaId: string | null) => t.replaceAll('{area}', areaId ? areaName(s, areaId) : s.office.id === 'governor' || isCongress(s.office.id) ? 'the state' : s.office.id === 'president' ? 'the country' : 'the city').replaceAll('{mayor}', s.mayorName).replace(/^\{governor\}/, s.capitol ? 'Governor {governor}' : 'The governor').replaceAll('{governor}', s.capitol ? s.capitol.governor.name : 'the governor').replaceAll('{president}', president(s, s.day).name.split(' ').at(-1)!);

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
  const { metric: m, order } = t.areaBy, sorted = [...turf(s)].sort((a, b) => (order === 'lowest' ? a[m] - b[m] : b[m] - a[m]));
  return sorted[Math.min(2, Math.floor(roll(s.rng, 'events') * 3))]!.id;
}
export function weeklyEvents(s: GameState) {
  if (s.office.id === 'resident') return;
  if (Object.values(s.proposals).filter((p) => p.kind === 'decision' && ['pending', 'deferred'].includes(p.status)).length >= 3) return;
  if (roll(s.rng, 'events') > (s.office.id === 'mayor' ? (isQuiet(s) ? 0.2 : 0.3) : isState(s.office.id) ? 0.05 : s.office.id === 'governor' ? 0.1 : isCongress(s.office.id) || s.office.id === 'president' ? 0.085 : 0.16)) return;
  const asked = (s.agenda?.items ?? []).filter((x) => s.agenda!.surfaced.includes(x.theme) && !(isHigh(s.office.id) && x.level !== 'federal') && !isCongress(s.office.id) && s.office.id !== 'president').map((x) => ({ ...themeTemplate(s, x.theme)!, weight: x.weight * (x.level === 'local' ? 3 : 1.2) }));
  const live = [...EVENTS, ...asked].filter((t) => !t.onlyFollowUp && (t.id !== 'siren' || placeOf(s).info.storm === 'thunder') && t.offices.includes(s.office.id) && (s.cooldowns[`event/${t.id}`] ?? 0) <= s.day).map((t) => ({ t, areaId: pickArea(s, t) })).filter(({ t, areaId }) => t.when.every((c) => (c.op === '<' ? metric(s, c, areaId) < c.value : metric(s, c, areaId) > c.value)));
  const total = live.reduce((n, x) => n + x.t.weight, 0); if (!total) return;
  let r = roll(s.rng, 'events') * total;
  for (const x of live) { r -= x.t.weight; if (r <= 0) { raise(s, templateOf(x.t.id, s)!, x.areaId, null); return; } }
}
export function raise(s: GameState, t: EventTemplate, areaId: string | null, causeId: string | null) {
  s.cooldowns[`event/${t.id}`] = s.day + t.cooldown;
  const ev = record(s, { kind: 'event', title: eventText(s, t.title, areaId), detail: eventText(s, t.text, areaId), causes: [causeId], areaIds: areaId ? [areaId] : [] });
  submit(s, { title: eventText(s, t.title, areaId), summary: eventText(s, t.text, areaId), ownerId: 'staff', payload: { kind: 'decision', templateId: t.id, choice: null, areaId }, areaIds: areaId ? [areaId] : [], due: s.day + t.days, urgent: t.urgent, causeId: ev.id, recommendation: 'Staff compared the options below. None is free of tradeoffs.', dissent: [t.dissent], evidence: [t.evidence], risks: ['Outcomes depend on the economy, the weather and how well the work is done.'], ifNothing: eventText(s, t.ifNothing, areaId) });
}
function apply(s: GameState, e: Effect, areaId: string | null, label: string, causeId: string | null) {
  if (e.type === 'event') { s.pendingEffects.push({ day: s.day + e.delay, type: 'event', areaId, amount: 0, label: e.id, causeId }); return; }
  if (e.type === 'council') { for (const m of s.council) m.relationship = clamp(m.relationship + e.delta, -1, 1); return; }
  if (e.type === 'state') { const g = s.gov; if (!g?.seated) return; if (e.key === 'reserve') g.reserve = Math.max(0, g.reserve + Math.round((stateMoney(s) * e.delta) / 1e8) * 1e6); else if (e.key === 'ready') g.ready = clamp(g.ready + e.delta, 0, 100); else if (e.key === 'ties') for (const b of g.blocs) b.tie = clamp(b.tie + e.delta, -1, 1); else g.marks[e.key] = clamp(g.marks[e.key] + e.delta, 0, 100); return; }
  if (e.type === 'pres') { const w = s.pres; if (!w?.seated) return; if (e.key === 'ties') for (const b of w.blocs) b.tie = clamp(b.tie + e.delta, -1, 1); else if (e.key === 'vice') w.vice.tie = clamp(w.vice.tie + e.delta, -1, 1); else if (e.key === 'standing') w.world.standing = clamp(w.world.standing + e.delta, 0, 100); else if (e.key === 'debt') w.debt += Math.round(e.delta * 1e9); else w.marks[e.key] = clamp(w.marks[e.key] + e.delta, 0, 100); return; }
  if (e.type === 'us') { const c = usDesk(s); if (!c) return; if (e.key === 'ties') for (const b of c.blocs) b.tie = clamp(b.tie + e.delta, -1, 1); else if (e.key === 'president') c.president.tie = clamp(c.president.tie + e.delta, -1, 1); else if (e.key === 'money') c.works.left = Math.max(0, c.works.left + Math.round(((yearMoney(s) / FED_YEAR) * e.delta) / 1e5) * 1e5); else up(c, e.key, e.delta); return; }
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
  const t = templateOf(pay.templateId, s), o = option(s, pay); if (!t || !o) return;
  if (o.office) post(s, 'office', -o.office, p.title, p.id);
  if (o.general) { post(s, 'general', -o.general, p.title, p.id); s.finance.ytd.expense += o.general; }
  const ev = record(s, { kind: 'decision', title: `${p.title}: ${plain(o.label)}`, detail: o.detail, causes: [p.causeId], areaIds: p.areaIds, money: -(o.office ?? 0) - (o.general ?? 0), importance: 2 });
  for (const e of o.effects) apply(s, e, pay.areaId, `${plain(o.label)} (${pay.areaId ? areaName(s, pay.areaId) : s.office.id === 'governor' ? 'statewide' : isCongress(s.office.id) ? 'at home' : s.office.id === 'president' ? 'nationwide' : 'citywide'})`, ev.id);
  if (t.id.startsWith('issue:')) settleStance(s, t.id.slice(6), o.id, ev.id);
  if (t.id === 'siren') s.readiness = clamp(s.readiness + (o.id === 'network' ? 9 : 3), 0, 100);
  news(s, t.issue === 'growth' ? 'watch' : 'ledger', headline(s, plain(o.label), pay.areaId), `${o.detail} ${o.general ? `Cost: ${money(o.general)}. ` : ''}${o.downside}`, ev.id, p.areaIds);
  settleDecision(s, t.id, o.id, ev.id);
}
const plain = (x: string) => x.replace(' (your position)', '');
const headline = (s: GameState, label: string, areaId: string | null) => `${s.office.id === 'mayor' ? 'City' : s.office.id === 'governor' ? 'Governor' : s.player.name} chooses: ${label.toLowerCase()}${areaId ? ` in ${areaName(s, areaId)}` : ''}`;
/** Nothing was authorized. The world simply moves on without a decision. */
export function onDecisionLapse(s: GameState, p: Proposal, pay: Decision) {
  const t = templateOf(pay.templateId, s); if (!t) return;
  const ev = record(s, { kind: 'decision', title: `No action: ${p.title}`, detail: eventText(s, t.ifNothing, p.areaIds[0] ?? null), causes: [p.causeId], areaIds: p.areaIds });
  for (const e of t.lapse) apply(s, e, pay.areaId, `No action on ${p.title.toLowerCase()}`, ev.id); lapseDecision(s, t.id, ev.id);
}
export function dailyEffects(s: GameState) {
  const due = s.pendingEffects.filter((e) => e.day <= s.day); if (!due.length) return;
  s.pendingEffects = s.pendingEffects.filter((e) => e.day > s.day);
  for (const e of due) {
    if (e.type === 'opinion') shiftOpinion(s, e.areaId, e.amount, e.label, e.causeId, e.cohorts);
    else if (e.type === 'area' && e.areaId && e.key) { bump(s, e.areaId, e.key, e.amount); record(s, { kind: 'effect', title: `${e.label} shows results`, detail: `${KEY_TEXT[e.key] ?? e.key} in ${areaName(s, e.areaId)} ${e.amount > 0 ? 'rose' : 'fell'}.`, causes: [e.causeId], areaIds: [e.areaId] }); }
    else if (e.type === 'news') news(s, 'ledger', e.label, 'Growth brings new customers and new pressure on local services.', e.causeId, e.areaId ? [e.areaId] : []);
    else if (e.type === 'event') { const t = templateOf(e.label, s); if (t && t.offices.includes(s.office.id)) raise(s, t, e.areaId, e.causeId); }
  }
}
const KEY_TEXT: Record<string, string> = { roads: 'Street condition', stormwater: 'Drainage', parks: 'Park quality', congestion: 'Traffic', affordability: 'Housing affordability', safety: 'Safety', jobs: 'Jobs', housing: 'Housing supply' };
