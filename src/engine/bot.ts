import type { Command, GameState, NewCareerOptions } from './bot-types.ts';
import { placeOf } from './place.ts';
import { run } from './engine.ts';
import { batchable, isOpen, problem } from './proposals.ts';
import { templateOf } from './events.ts';
import { openings } from './campaign.ts';
import { quote } from './projects.ts';
import { canAct, chance, offerCap, openMeasures, stance } from './metro.ts';
import type { Offer } from './types.ts';
import { fieldAreas, ground, momentView, openMoment } from './field.ts';
import { readyPowers, targets } from './powers.ts';

/** A plain autopilot used by tests, balancing and demonstration saves. It has no special powers:
 *  every step goes through the same commands a player uses. */
export const attempt = (s: GameState, c: Command): GameState => { const r = run(s, c); return r.ok ? r.state : s; };
export const must = (s: GameState, c: Command): GameState => { const r = run(s, c); if (!r.ok) throw new Error(`${c.type}: ${r.error}`); return r.state; };
export type Style = 'steady' | 'idle' | 'ads' | 'fundraise';
export function campaignWeek(s: GameState, style: Style = 'steady'): GameState {
  const r = s.race; if (!r || r.candidates[0]!.eliminated) return s;
  const n = s.office.id === 'resident' ? 5 : 3, w = Math.floor((s.day - s.startDay) / 7), big = [...r.areaIds].sort((a, b) => s.areas.find((x) => x.id === b)!.pop - s.areas.find((x) => x.id === a)!.pop), me = r.candidates[0]!, weak = [...big].sort((a, b) => me.known[a]! + me.persuasion[a]! - me.known[b]! - me.persuasion[b]!)[0]!;
  if (style === 'idle') return attempt(s, { type: 'race.plan', plan: [] });
  const org = r.orgs.filter((o) => !o.choice).sort((a, b) => (b.relations.player ?? 0) - (a.relations.player ?? 0))[0]?.id;
  const plan = style === 'fundraise' || style === 'ads' ? [{ type: 'calls' as const }, { type: 'calls' as const }, { type: 'press' as const }, { type: 'calls' as const }, { type: 'rest' as const }]
    : [{ type: 'doors' as const, areaId: weak }, { type: 'townhall' as const, areaId: big[w % big.length]! }, { type: 'calls' as const }, w % 3 === 1 && org ? { type: 'endorsement' as const, orgId: org } : w % 3 === 2 ? { type: 'volunteers' as const } : { type: 'press' as const }, s.player.energy < 45 ? { type: 'rest' as const } : { type: 'doors' as const, areaId: big[(w + 2) % big.length]! }];
  s = attempt(s, { type: 'race.plan', plan: plan.slice(0, n) });
  return attempt(s, { type: 'race.ads', areaId: 'all', weekly: style === 'fundraise' ? 0 : Math.max(0, Math.round(s.finance.balances.campaign * (style === 'ads' ? 0.35 : 0.14) / 100) * 100) });
}
export function officeWeek(s: GameState): GameState {
  for (const p of Object.values(s.proposals).filter(isOpen)) {
    if (p.payload.kind === 'decision' && !p.payload.choice) { const t = templateOf(p.payload.templateId, s)!; s = attempt(s, { type: 'proposal.modify', id: p.id, payload: { ...p.payload, choice: t.options[0]!.id } }); }
    if (p.kind === 'budget' && p.status === 'pending' && p.rev === 1 && p.payload.kind === 'budget' && problem(s, p)) s = attempt(s, { type: 'budget.revise', draft: { ...p.payload.draft, mill: Math.min(32, Math.round((p.payload.draft.mill + 0.75) * 100) / 100) } });
    const q = s.proposals[p.id]!; if (isOpen(q) && !(batchable(q) && q.kind === 'appointment' && s.day % 2)) s = attempt(s, { type: 'proposal.approve', id: q.id, rev: q.rev });
  }
  for (const p of Object.values(s.proposals)) if (p.status === 'external' && p.external && !p.external.vote && p.kind === 'project') for (const m of s.council) if (s.player.attention > 0) s = attempt(s, { type: 'council.meet', memberId: m.id, proposalId: p.id, approach: 'persuade' });
  return s;
}
export function pushProject(s: GameState, template: string, site: string): GameState {
  const d = placeOf(s).project[template]!, terms = { template, site: d.sites.some((x) => x.id === site) ? site : d.sites[0]!.id, scope: d.defaultScope, cityShare: Math.min(d.maxCityShare, d.minCityShare + 0.12), financing: d.financing[0]!, community: 0.1 };
  if (quote(s, terms).city > s.finance.balances.general) terms.cityShare = d.minCityShare;
  s = attempt(s, { type: 'project.open', terms });
  let p = Object.values(s.projects).at(-1); if (!p || p.stage !== 'negotiation') return s;
  if (!p.agreed && p.counter) { s = attempt(s, { type: 'project.offer', projectId: p.id, terms: p.counter }); p = s.projects[p.id]!; }
  return p.agreed ? attempt(s, { type: 'project.submit', projectId: p.id }) : s;
}
/** Plays the metro the way a careful mayor would: visit, scout, bid on good fits, bring one idea to each council. */
export function metroWeek(s: GameState): GameState {
  if (!canAct(s)) return s; const m = s.metro, free = (kind: string) => s.field.units.find((u) => u.kind === kind && !['away', 'answer'].includes(u.order ?? ''));
  for (const p of m.prizes.filter((x) => x.status === 'open' && !x.passed)) {
    if (!p.offer && !p.proposalId) { const base: Offer = { amount: 0, clawback: false, areaId: s.areas[0]!.id, partner: null }, cap = offerCap(s, p), best = [0, 0.4, 0.7, 1, 1.25].map((x) => ({ ...base, amount: Math.min(cap, Math.round((p.ask * x) / 1000) * 1000) })).find((o) => chance(s, p, o) > 0.5); if (best) { s = attempt(s, { type: 'metro.bid', prizeId: p.id, offer: best }); const q = s.metro.prizes.find((x) => x.id === p.id)!.proposalId; if (q && isOpen(s.proposals[q]!)) s = attempt(s, { type: 'proposal.approve', id: q, rev: s.proposals[q]!.rev }); } }
    const u = free('aide') ?? (s.player.attention > 1 ? free('you') : undefined); if (u && p.visits < 1.6) s = attempt(s, { type: 'metro.send', unitId: u.id, cityId: p.at, task: 'court' });
  }
  if (!m.table && openMeasures(s).length && m.meets - s.day > 40) s = attempt(s, { type: 'metro.table', measure: openMeasures(s).sort((a, b) => b.like.dealmaker - a.like.dealmaker)[0]!.id });
  const t = s.metro.table; if (t) { if (t.vote === null) s = attempt(s, { type: 'metro.vote', aye: true }); for (const c of s.metro.cities) if (s.player.attention > 1 && t.lobby[c.id] === undefined && Math.abs(stance(s, c, t.measure, t.sponsor).score) < 0.2) s = attempt(s, { type: 'metro.lobby', cityId: c.id, approach: 'persuade' }); }
  const u = free('aide'), cold = [...s.metro.cities].sort((a, b) => a.tie - b.tie)[0]; if (u && cold) s = attempt(s, { type: 'metro.send', unitId: u.id, cityId: cold.id, task: 'visit' });
  if (!s.metro.running) s = attempt(s, { type: 'metro.run', running: true }); return s;
}
export function dealWeek(s: GameState, how: 'keep' | 'cross'): GameState {
  for (const o of s.backers.offers) s = attempt(s, { type: 'backer.accept', id: o.id, style: 'quiet' });
  for (const p of Object.values(s.proposals)) if (isOpen(p) && p.payload.kind === 'decision' && p.payload.templateId.startsWith('deal:')) { s = attempt(s, { type: 'proposal.modify', id: p.id, payload: { ...p.payload, choice: how } }); s = attempt(s, { type: 'proposal.approve', id: p.id, rev: s.proposals[p.id]!.rev }); }
  return s;
}
export function electionNight(s: GameState): GameState { while (s.night && !s.night.finished) s = must(s, { type: 'night.advance', minutes: 60 }); return attempt(s, { type: 'night.speech' }); }
export function playDays(s: GameState, days: number, opt: NewCareerOptions = {}): GameState {
  const end = s.day + days; let week = -1;
  while (s.day < end) {
    if (s.night && !s.night.finished) { s = electionNight(s); if (opt.stopAtResult) return s; continue; }
    if (s.race?.debates.some((d) => !d.done && s.day >= d.day)) s = attempt(s, { type: 'race.debate', approach: 'policy' });
    const w = Math.floor(s.day / 7);
    if (w !== week) {
      week = w; const y = new Date(s.day * 86400000).getUTCFullYear();
      if (s.race) s = campaignWeek(s, opt.style); else if (opt.run !== false) { const o = openings(s).find((x) => x.eligible && x.office === (opt.office ?? 'mayor')); if (o) s = attempt(s, { type: 'race.file', office: o.office }); }
      if (s.office.id === 'mayor' || s.elected?.office === 'mayor' || (s.race && opt.staff !== false)) s = attempt(s, { type: 'staff.autofill' });
      if (opt.metro) s = metroWeek(s); if (opt.deals) s = dealWeek(s, opt.deals);
      if (s.office.id !== 'resident' || opt.staff !== false) s = officeWeek(s);
      for (const st of s.storms) if (st.stage === 'response') for (const a of ['declare', 'shelters', 'mutual-aid', 'public-briefing'] as const) s = attempt(s, { type: 'storm.act', stormId: st.id, action: a });
      if (s.office.id === 'mayor' && opt.projects !== false && w % 40 === 0) s = pushProject(s, ['stormworks', 'mixed-use', 'rapid-bus'][y % 3]!, ['mill-creek', 'downtown', 'santa-fe'][y % 3]!);
    }
    s = must(s, { type: 'time.advance', days: Math.min(7 - (s.day % 7), end - s.day), untilInterrupt: false });
    if (opt.check) opt.check(s);
  }
  return s;
}
/** Goes after this month's goals the way an attentive player would, then spends clout on whatever is ready. */
export function chaseGoals(s: GameState): GameState {
  const open = s.goals.items.filter((g) => g.status === 'open'), idle = () => s.field.units.find((u) => u.kind !== 'you' && !u.order), you = s.field.units.find((u) => u.kind === 'you'), areas = fieldAreas(s);
  const send = (areaId: string, order: 'canvass' | 'scout') => { const u = idle() ?? s.field.units.find((x) => x.kind === 'crew' && x.order === 'canvass' && !x.to && x.at !== areaId && !open.some((g) => g.ref === x.at)); if (u) s = attempt(s, { type: 'field.order', unitId: u.id, areaId, order }); };
  for (const g of open) {
    if (g.template === 'scout' && s.field.scouted < s.goals.opened + 21 && !s.field.units.some((u) => u.order === 'scout')) { const u = s.field.units.find((x) => x.kind !== 'you' && !['away', 'answer'].includes(x.order ?? '')); if (u) s = attempt(s, { type: 'field.order', unitId: u.id, areaId: u.at, order: 'scout' }); }
    if (g.template === 'gain') { if (!s.field.units.some((u) => (u.to ?? u.at) === g.ref && u.order === 'canvass')) send(g.ref!, 'canvass'); if (you && !you.order && s.player.energy > 60) s = attempt(s, { type: 'field.order', unitId: 'you', areaId: g.ref!, order: 'canvass' }); }
    if (g.template === 'lead') { const next = areas.filter((a) => ground(s, a) <= 0.07 && !s.field.units.some((u) => (u.to ?? u.at) === a)).sort((a, b) => ground(s, b) - ground(s, a))[0]; if (next) send(next, 'canvass'); }
    if (g.template === 'crowds' && you && !you.order && s.player.energy > 40) s = attempt(s, { type: 'field.order', unitId: 'you', areaId: areas[s.day % areas.length]!, order: 'rally' });
    if (g.template === 'friend' && s.player.attention > 1) s = attempt(s, { type: 'council.meet', memberId: g.ref!, proposalId: null, approach: 'listen' });
    if (g.template === 'neighbor' && !s.field.units.some((u) => u.order === 'away')) for (const id of ['you', 'aide']) if (!s.field.units.some((u) => u.order === 'away')) s = attempt(s, { type: 'metro.send', unitId: id, cityId: g.ref!, task: 'visit' });
    if (g.template === 'build' && s.day % 7 === 0) s = pushProject(s, 'stormworks', 'mill-creek');
    if (g.template === 'crew' && s.race && !s.assist.week) s = attempt(s, { type: 'race.plan', plan: s.race.plan.map((a, i) => (i === 3 ? { type: 'volunteers' as const } : a)) });
  }
  const m = openMoment(s); if (m) { const o = momentView(s, m).options.filter((x) => !x.blocked).sort((a, b) => b.chance - a.chance)[0]; if (o) s = attempt(s, { type: 'moment.answer', id: m.id, choice: o.id }); }
  for (const p of readyPowers(s)) { const t = targets(s, p).sort((a, b) => ground(s, a.id) - ground(s, b.id))[0]; if (p.target === 'none' || t) s = attempt(s, { type: 'power.use', id: p.id, target: t?.id ?? null }); }
  return s;
}
