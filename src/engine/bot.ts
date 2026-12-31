import { freeSites, workTip } from './works.ts';
import type { Command, GameState, NewCareerOptions } from './bot-types.ts';
import { placeOf } from './place.ts';
import { run } from './engine.ts';
import { batchable, isOpen, problem } from './proposals.ts';
import { templateOf } from './events.ts';
import { openings } from './campaign.ts';
import { quote } from './projects.ts';
import { canAct, chance, offerCap, openMeasures, stance } from './metro.ts';
import type { Offer, OrderId } from './types.ts';
import { freeSlots, tip, whyNotAdd } from './town.ts';
import { fieldAreas, ground, momentView, openMoment, racing } from './field.ts';
import { readyPowers, targets } from './powers.ts';
import { bargain, bench, expected, inSession, live, needed, stateThemes, view, whyNotFile } from './capitol.ts';
import { THEME } from './content/themes.ts';
import { partyOf } from './capitol.ts';
import { billAsk, fedSites, fedTip, feelUs, homeFeel, partyLine, usDesk, usExpected, usLive, usNeeded, usThemes, whyNoBill, whyNoHold } from './congress.ts';
import { TELLS } from './content/congress.ts';
import { area } from './core.ts';
import { bestStates, callBlock, callOdds, canSpeak, debateNow, onRun, openJobs } from './run.ts';
import { MATES, OPENINGS } from './content/run.ts';
import { codeOf } from './nation.ts';
import { askBook, askPlan, badBook, canName, chambers, countVotes, crewsLeft, desk, feel, majorityOf, overrideLikely, planCost, rebuildCost, whyNoPlan } from './governor.ts';
import { POST_IDS } from './content/governor.ts';
import { alive, askOf, countPres, courtRisk, crewsFree, feelPres, HOUSE_NEEDS, mailOwed, overrideOdds, pres, SENATE_NEEDS, whyNoPres, workCost, whyNoWork, workTip as homeTip, SITES } from './president.ts';
import { MAX_ORDERS, POST_US_IDS, US_ORDERS } from './content/president.ts';
import { canSettle, effect, missionCount, suspects, waysNow, whyNoCall, whyNoTalks, whyNoWay } from './world-stage.ts';
import { DEALS_W, NATIONS } from './content/world.ts';
import { apart } from './capitol.ts';
import { areaApproval } from './opinion.ts';

/** A plain autopilot used by tests, balancing and demonstration saves. It has no special powers:
 *  every step goes through the same commands a player uses. */
export const attempt = (s: GameState, c: Command): GameState => { const r = run(s, c); return r.ok ? r.state : s; };
export const must = (s: GameState, c: Command): GameState => { const r = run(s, c); if (!r.ok) throw new Error(`${c.type}: ${r.error}`); return r.state; };
export type Style = 'steady' | 'idle' | 'ads' | 'fundraise';
export function campaignWeek(s: GameState, style: Style = 'steady'): GameState {
  const r = s.race; if (!r || r.candidates[0]!.eliminated) return s;
  const n = s.office.id === 'resident' ? 5 : 3, w = Math.floor((s.day - s.startDay) / 7), big = [...r.areaIds].sort((a, b) => area(s, b).pop - area(s, a).pop), me = r.candidates[0]!, weak = [...big].sort((a, b) => me.known[a]! + me.persuasion[a]! - me.known[b]! - me.persuasion[b]!)[0]!;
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
/** Plays the statehouse with care: a committee, two bills that groups can live with, talks with the undecided, and every floor vote. */
export function capitolWeek(s: GameState): GameState {
  let c = bench(s); if (!c) return s; if (inSession(s) && !c.committee) s = attempt(s, { type: 'capitol.committee', id: 'money' });
  for (let i = 0; i < 2 && !whyNotFile(s); i++) { const best = stateThemes.flatMap((t) => t.approaches.map((a) => ({ theme: t.id, approach: a.id }))).filter((x) => !s.capitol!.laws.some((l) => l.theme === x.theme) && !s.capitol!.bills.some((b) => live(b) && b.theme === x.theme)).map((x) => ({ x, n: expected(s, x, true) - Math.hypot(THEME[x.theme]!.approaches.find((a) => a.id === x.approach)!.position.tax - s.player.position.tax, 0) * needed(s) * 0.4 })).sort((a, b) => b.n - a.n)[0]; if (!best) break; const before = s.capitol!.filed; s = attempt(s, { type: 'capitol.file', ...best.x, extras: [] }); if (s.capitol!.filed === before) break; }
  c = s.capitol!; for (const v of c.votes) if (!v.tally && v.aye === null) { const a = THEME[v.theme]!.approaches.find((x) => x.id === v.approach)!; s = attempt(s, { type: 'capitol.vote', voteId: v.id, aye: v.owed || Object.values(a.likes).reduce((n, x) => n + x, 0) > 0 }); }
  if (c.budget && c.budget.won === null && !c.budget.ask) s = attempt(s, { type: 'capitol.ask', ask: 'roads', press: 'quiet' });
  for (const b of s.capitol!.bills.filter((x) => x.stage === 'committee' || x.stage === 'floor')) {
    if (expected(s, bargain(b), true) < needed(s) * 1.05 && b.extras.length < 2) { const opt = (['phase', 'cap', 'towns', 'sunset'] as const).filter((e) => !b.extras.includes(e)).map((e) => ({ e, n: expected(s, { ...bargain(b), extras: [...b.extras, e] }, true) })).sort((x, y) => y.n - x.n)[0]!; s = attempt(s, { type: 'capitol.amend', billId: b.id, extras: [...b.extras, opt.e] }); }
    const near = [...s.capitol!.blocs].sort((x, y) => Math.abs(view(s, x, bargain(b)).yes) / x.seats - Math.abs(view(s, y, bargain(b)).yes) / y.seats); for (const g of near) if (s.player.attention > 1) s = attempt(s, { type: 'capitol.meet', blocId: g.id, billId: b.id, approach: 'persuade' });
  }
  for (const b of s.capitol!.bills.filter((x) => x.stage === 'other' || x.stage === 'governor')) for (let i = 0; i < 3 && s.player.attention > 0; i++) s = attempt(s, { type: 'capitol.push', billId: b.id, to: b.stage === 'other' ? 'other' : 'governor' });
  const cold = [...s.capitol!.blocs].sort((x, y) => x.tie * x.seats - y.tie * y.seats); for (const g of cold.slice(0, 2)) if (!inSession(s) && s.player.attention > 2) s = attempt(s, { type: 'capitol.meet', blocId: g.id, billId: null, approach: 'listen' }); return s;
}
/** Governs with care: a full cabinet, a budget that can pass, one plan with enough votes, and an answer for every bill. */
export function governorWeek(s: GameState): GameState {
  if (!canName(s) || !s.gov) return s; for (const k of POST_IDS) { const p = s.gov!.posts[k]; if (!p.holder && !p.named && p.slate.length) s = attempt(s, { type: 'gov.name', post: k, id: [...p.slate].sort((a, b) => b.skill - a.skill)[0]!.id }); }
  let g = desk(s); if (!g) return s;
  for (let i = 0; i < 4; i++) { const x = workTip(s), rib = s.gov!.works.built.find((b) => b.open && !b.named); if (rib) s = attempt(s, { type: 'gov.ribbon', id: rib.id, name: 'local' }); else if (x?.kind && x.areaId) s = attempt(s, { type: 'gov.build', kind: x.kind, areaId: x.areaId, slot: freeSites(s.gov!, x.areaId)[0]! }); else break; }
  if (g.book?.stage === 'draft') for (const levels of [{ schools: 1, health: 0, roads: 0, safety: 1 }, { schools: 0, health: 0, roads: 0, safety: 0 }]) if (s.gov!.book!.stage === 'draft' && !badBook(s, levels, 0)) s = attempt(s, { type: 'gov.budget', levels, tax: 0 });
  if (!whyNoPlan(s)) { const best = stateThemes.flatMap((t) => t.approaches.map((a) => ({ theme: t.id, approach: a.id, extras: [], moved: {}, toured: [] }))).filter((x) => planCost(s, x.theme, x.approach, []) <= g!.reserve && !g!.laws.some((l) => l.theme === x.theme)).map((x) => ({ x, n: chambers(g!).reduce((n, c) => n + countVotes(s, askPlan(x), c) / majorityOf(g!, c), 0) })).sort((a, b) => b.n - a.n)[0]; if (best) s = attempt(s, { type: 'gov.plan', theme: best.x.theme, approach: best.x.approach, extras: [] }); }
  for (const x of s.gov!.desk.filter((b) => !b.result)) { const a = THEME[x.theme]!.approaches.find((z) => z.id === x.approach)!, like = Object.values(a.likes).reduce((n, z) => n + z, 0); s = attempt(s, { type: 'gov.bill', billId: x.id, call: x.owed || like > 0 || overrideLikely(s, x) ? 'sign' : 'veto' }); }
  const d = s.gov!.disaster; if (d?.stage === 'response') { for (const call of ['declare', 'aid', 'speak'] as const) s = attempt(s, { type: 'gov.call', call }); for (let i = 0; i < 8 && s.gov!.disaster && crewsLeft(s.gov!.disaster) > 0; i++) { const h = [...s.gov!.disaster.hits].sort((a, b) => b.need / (b.crews + 1) - a.need / (a.crews + 1))[0]!; s = attempt(s, { type: 'gov.crews', areaId: h.id, crews: h.crews + 1 }); } }
  else if (d?.stage === 'rebuild' && !(d.aid && d.aid.won === null)) s = attempt(s, { type: 'gov.rebuild', share: rebuildCost(d) <= s.gov!.reserve ? 1 : rebuildCost(d) / 2 <= s.gov!.reserve ? 0.5 : 0 });
  g = s.gov!; if (g.plan?.stage === 'talks') { const p = g.plan, short = () => chambers(g!).some((c) => countVotes(s, askPlan(s.gov!.plan!), c) < majorityOf(g!, c) * 1.06); if (short() && !p.extras.length) s = attempt(s, { type: 'gov.amend', extras: ['phase', 'cap'] }); if (short() && s.player.energy > 45) { const r = g.regions.find((x) => !p.toured.includes(x.id)); if (r) s = attempt(s, { type: 'gov.tour', areaId: r.id }); } const near = [...g.blocs].sort((a, b) => Math.abs(feel(s, a, askPlan(p)).yes) / a.seats - Math.abs(feel(s, b, askPlan(p)).yes) / b.seats); for (const b of near) if (s.player.attention > 1 && short()) s = attempt(s, { type: 'gov.meet', blocId: b.id, on: 'plan', approach: 'persuade' }); }
  if (g.book?.stage === 'sent') for (const b of [...g.blocs].sort((x, y) => y.seats - x.seats)) if (s.player.attention > 1 && chambers(g).some((c) => countVotes(s, askBook(s.gov!.book!), c) < majorityOf(g!, c) * 1.05)) s = attempt(s, { type: 'gov.meet', blocId: b.id, on: 'budget', approach: 'persuade' });
  for (const b of [...g.blocs].sort((x, y) => x.tie * x.seats - y.tie * y.seats).slice(0, 2)) if (s.player.attention > 3) s = attempt(s, { type: 'gov.meet', blocId: b.id, on: null, approach: 'listen' }); return s;
}
/** Builds, signs and answers the way someone following the aide's advice would. */
export function townWeek(s: GameState): GameState {
  for (let i = 0; i < 6; i++) { const t = s.town, x = tip(s); if (!t) return s; if (t.ask && t.ask.want !== 'build' && !t.ask.promised) { const n = s; s = attempt(s, { type: 'town.order', order: t.ask.ref as OrderId, on: t.ask.want === 'sign' }); if (s === n) s = attempt(s, { type: 'town.answer', promise: false }); continue; }
    const rib = t.built.find((b) => b.open && !b.named); if (rib) { s = attempt(s, { type: 'town.name', id: rib.id, name: 'local' }); continue; } if (!x?.kind || !x.areaId) break; const was = s; s = racing(s) && s.office.id === 'resident' ? attempt(s, { type: 'town.pledge', kind: x.kind, areaId: x.areaId }) : attempt(s, { type: 'town.build', kind: x.kind, areaId: x.areaId, slot: freeSlots(s, x.areaId)[0] ?? 0 }); if (s === was) break; }
  const big = s.town?.built.find((b) => !whyNotAdd(s, b)); return big && s.town!.built.length > 12 ? attempt(s, { type: 'town.add', id: big.id }) : s;
}
export function dealWeek(s: GameState, how: 'keep' | 'cross'): GameState {
  for (const o of s.backers.offers) s = attempt(s, { type: 'backer.accept', id: o.id, style: 'quiet' });
  for (const p of Object.values(s.proposals)) if (isOpen(p) && p.payload.kind === 'decision' && p.payload.templateId.startsWith('deal:')) { s = attempt(s, { type: 'proposal.modify', id: p.id, payload: { ...p.payload, choice: how } }); s = attempt(s, { type: 'proposal.approve', id: p.id, rev: s.proposals[p.id]!.rev }); }
  return s;
}
export function electionNight(s: GameState): GameState { while (s.night && !s.night.finished) s = must(s, { type: 'night.advance', minutes: 60 }); return attempt(s, { type: 'night.speech' }); }
/** Serves in Congress with care: a committee, two bills with a partner across the aisle, every vote, hearings, and projects at home. */
export function congressWeek(s: GameState, spend = true): GameState {
  let c = usDesk(s); if (!c) return s; if (!c.panel) s = attempt(s, { type: 'us.panel', id: 'money' }); const race = !!s.race, want = race || c.touch < 45 ? 'home' : c.touch > 62 ? 'washington' : c.rhythm; if (want !== c.rhythm) s = attempt(s, { type: 'us.rhythm', id: want });
  for (let i = 0; i < 6; i++) { const x = fedTip(s), rib = s.congress!.works.built.find((b) => b.open && !b.named); if (rib) s = attempt(s, { type: 'us.ribbon', id: rib.id, name: 'local' }); else if (spend && x?.kind && x.areaId) s = attempt(s, { type: 'us.build', kind: x.kind, areaId: x.areaId, slot: fedSites(s.congress!, x.areaId)[0]! }); else break; }
  while (s.congress!.hearing) { const h = s.congress!.hearing, r = h.rounds.find((x) => x.way === null)!, was = s; s = attempt(s, { type: 'us.ask', way: TELLS[r.tell]!.way }); if (s === was) break; }
  if (s.congress!.spending?.stage === 'open' && !s.congress!.spending.press) s = attempt(s, { type: 'us.spend', press: 'public' }); if (s.congress!.spending?.stage === 'shut') s = attempt(s, { type: 'us.stand', stand: 'deal' });
  for (const v of s.congress!.votes.filter((x) => !x.tally && x.aye === null)) { const home = homeFeel(s, v.theme, v.approach), line = partyLine(s, v); if (!whyNoHold(s, v) && home > -0.05) s = attempt(s, { type: 'us.hold', voteId: v.id }); if (s.congress!.votes.find((x) => x.id === v.id)!.held !== 'won') s = attempt(s, { type: 'us.vote', voteId: v.id, aye: v.owed || home + (line === null ? 0 : line ? 0.12 : -0.12) > 0 }); s = attempt(s, { type: 'us.there', voteId: v.id }); }
  if ((spend || !s.congress!.filed) && !whyNoBill(s)) { const best = usThemes.flatMap((t) => t.approaches.map((a) => ({ theme: t.id, approach: a.id }))).filter((x) => !s.congress!.laws.some((l) => l.theme === x.theme && l.approach === x.approach) && !s.congress!.bills.some((b) => usLive(b) && b.theme === x.theme)).map((x) => ({ x, n: usExpected(s, x) / usNeeded(s.congress!) + homeFeel(s, x.theme, x.approach) * 0.4 })).sort((a, b) => b.n - a.n)[0]; if (best) s = attempt(s, { type: 'us.file', ...best.x, extras: ['phase', 'cap'] }); }
  c = s.congress!; const across = c.blocs.find((b) => b.id === (partyOf(s) === 'Democratic' ? 'r-us-mid' : 'd-us-mid'));
  for (const id of c.bills.filter((x) => x.stage === 'committee' || x.stage === 'floor').map((x) => x.id)) { const bill = () => s.congress!.bills.find((x) => x.id === id)!, short = () => usExpected(s, billAsk(bill())) < usNeeded(s.congress!) * 1.05; if (!bill().partner && across) s = attempt(s, { type: 'us.share', billId: id, blocId: across.id }); const near = [...c.blocs].sort((x, y) => Math.abs(feelUs(s, x, billAsk(bill())).yes) - Math.abs(feelUs(s, y, billAsk(bill())).yes)); for (const g of near) if (s.player.attention > 1 && short()) s = attempt(s, { type: 'us.meet', blocId: g.id, billId: id, approach: 'persuade' }); if (short() && bill().stage === 'floor' && near[0]) s = attempt(s, { type: 'us.meet', blocId: near[0].id, billId: id, approach: 'trade' }); }
  for (const b of s.congress!.bills.filter((x) => x.stage === 'other' || x.stage === 'president')) for (let i = 0; i < 3 && s.player.attention > 0; i++) s = attempt(s, { type: 'us.push', billId: b.id, to: b.stage === 'other' ? 'other' : 'president' });
  if (s.player.attention > 1) s = attempt(s, { type: 'us.party' }); const cold = [...s.congress!.blocs].sort((a, b) => a.tie * a.seats - b.tie * b.seats)[0]!; if (s.player.attention > 1) s = attempt(s, { type: 'us.meet', blocId: cold.id, billId: null, approach: 'listen' }); return s;
}
/** A week of running for president: meetings where they count, your own piece on the road, and an answer for whatever comes up. The helpers plan ads and offices. */
export function runWeek(s: GameState): GameState {
  const on = () => onRun(s) && s.day < s.race!.general, q = () => s.run!; if (!on()) { if (s.run?.stage === 'house') for (const g of [...q().groups].sort((a, b) => Math.abs(a.tie - 0.5) - Math.abs(b.tie - 0.5))) s = attempt(s, { type: 'run.group', id: g.id, job: g.promised ? null : openJobs(s)[0] ?? null }); return s; }
  if (!s.assist.week || !s.assist.ads || !s.assist.field) s = attempt(s, { type: 'assist.set', assist: { ...s.assist, week: true, ads: true, field: true } });
  for (const m of [...q().mates]) if (!q().mate && !m.checks) s = attempt(s, { type: 'run.check', id: m.id });
  if (q().mates.length && !q().mate && q().mates.every((m) => m.checks)) s = attempt(s, { type: 'run.mate', id: [...q().mates].sort((a, b) => a.risk + (a.risk < 0.6 ? 0 : 1) - MATES[a.kind]!.lift * 6 - (b.risk + (b.risk < 0.6 ? 0 : 1) - MATES[b.kind]!.lift * 6))[0]!.id });
  for (const g of q().gone) if (on() && s.race!.phase === 'primary' && !callBlock(s, g.id)) s = attempt(s, { type: 'run.call', id: g.id, job: callOdds(s, g.id, false) < 0.4 ? openJobs(s)[0] ?? null : null });
  if (on() && q().stage === 'floor') for (const g of [...q().groups].sort((a, b) => b.votes - a.votes)) s = attempt(s, { type: 'run.group', id: g.id, job: g.promised ? null : openJobs(s)[0] ?? null });
  if (on()) s = attempt(s, { type: 'run.dinner' }); if (!on()) return s; const best = bestStates(s, 8); for (const id of best) if (s.player.attention > 0 && !q().leaders[codeOf(id)]?.by) for (let i = 0; i < 2; i++) s = attempt(s, { type: 'run.leader', areaId: id });
  const you = s.field.units.find((u) => u.kind === 'you'); if (you && !you.order && s.player.energy > 35 && best.length) s = attempt(s, { type: 'field.order', unitId: 'you', areaId: best[Math.floor(s.day / 7) % Math.min(3, best.length)]!, order: s.finance.balances.campaign > 3e6 ? 'rally' : 'canvass' }); return s;
}
/** Things in a race for president that will not wait for Monday. A good player reads most debate rounds right. */
function runToday(s: GameState): GameState {
  if (!onRun(s)) return s; const m = openMoment(s); if (m) { const o = momentView(s, m).options.filter((x) => !x.blocked).sort((a, b) => b.chance - a.chance)[0]; if (o) s = attempt(s, { type: 'moment.answer', id: m.id, choice: o.id }); }
  for (let i = 0, d = debateNow(s); d && i < 3; i++, d = debateNow(s)) { const x = d.rounds.find((y) => y.way === null); s = attempt(s, { type: 'run.debate', way: x && (s.day * 7 + i * 3) % 4 ? OPENINGS[x.opening]!.way : 'calm' }); }
  if (canSpeak(s)) s = attempt(s, { type: 'run.speech', id: 'home' }); return s;
}
/** What a president cannot leave until Monday: a disaster, and a crisis abroad. */
function presToday(s: GameState): GameState {
  let p = pres(s); if (!p) return s; const m = openMoment(s); if (m) { const o = momentView(s, m).options.filter((x) => !x.blocked).sort((a, b) => b.chance - a.chance)[0]; if (o) s = attempt(s, { type: 'moment.answer', id: m.id, choice: o.id }); }
  if (p.storm?.stage === 'response') { for (const call of ['declare', 'guard', 'rules', 'go']) if (!p.storm.calls.includes(call)) s = attempt(s, { type: 'pres.storm', call }); for (let i = 0; i < 30 && s.pres!.storm && crewsFree(s.pres!.storm) > 0; i++) { const h = [...s.pres!.storm.hits].sort((a, b) => (b.need - b.crews) - (a.need - a.crews))[0]!; if (h.crews >= h.need) break; s = attempt(s, { type: 'pres.crews', areaId: h.id, crews: h.crews + 1 }); } }
  p = s.pres!; for (const x of p.mail) if (!x.call) { const a = THEME[x.theme]!.approaches.find((z) => z.id === x.approach)!, like = Object.values(a.likes).reduce((n, z) => n + z, 0); s = attempt(s, { type: 'pres.mail', id: x.id, call: mailOwed(s, x) || like > -0.6 || overrideOdds(s, x) > 0.5 ? 'sign' : 'veto' }); }
  if (s.pres!.shut !== null) s = attempt(s, { type: 'pres.shut', way: 'deal' }); return s;
}
/** Serves as president with care: people first, then votes, then the world, never with force. */
export function presidentWeek(s: GameState): GameState {
  let p = pres(s); if (!p) return s;
  for (const k of POST_US_IDS) { const q = s.pres!.posts[k]; if (q.trouble) s = attempt(s, { type: 'pres.fire', post: k }); if (!s.pres!.posts[k].holder && !s.pres!.posts[k].named) { const a = [...s.pres!.posts[k].slate].sort((x, y) => y.skill - x.skill)[0]; if (a) s = attempt(s, { type: 'pres.name', post: k, id: a.id }); } }
  if (s.pres!.seat && !s.pres!.seat.named) s = attempt(s, { type: 'pres.judge', id: [...s.pres!.seat.slate].sort((a, b) => apart(a.position, s.player.position) - apart(b.position, s.player.position))[0]!.id }); if (s.pres!.bank.slate.length) s = attempt(s, { type: 'pres.chair', id: [...s.pres!.bank.slate].sort((a, b) => b.skill - a.skill)[0]!.id });
  if (s.pres!.book?.stage === 'draft') s = attempt(s, { type: 'pres.budget', levels: { health: 0, schools: 1, defense: 0, justice: 0, science: 0 }, tax: 0 });
  if (p.rhythm !== (s.race ? 'road' : 'hill')) s = attempt(s, { type: 'pres.rhythm', id: s.race ? 'road' : 'hill' });
  for (let i = 0; i < 6; i++) { const rib = s.pres!.works.built.find((b) => b.open && !b.named), x = homeTip(s); if (rib) s = attempt(s, { type: 'pres.ribbon', id: rib.id, name: 'local' }); else if (x) { const slot = Array.from({ length: SITES }, (_, k) => k).find((k) => !s.pres!.works.built.some((b) => b.areaId === x.areaId && b.slot === k)) ?? 0; if (whyNoWork(s, x.kind, x.areaId) || workCost(s, x.kind) > s.pres!.works.left) break; s = attempt(s, { type: 'pres.build', kind: x.kind, areaId: x.areaId, slot }); } else break; }
  const live = s.pres!.orders.filter((o) => o.status === 'live' || o.status === 'safe').length, order = US_ORDERS.find((o) => !s.pres!.orders.some((x) => x.id === o.id) && courtRisk(s, o.id) < 0.3 && apart(o.position, s.player.position) < 0.7); if (order && live < Math.min(3, MAX_ORDERS)) s = attempt(s, { type: 'pres.order', id: order.id, on: true });
  const crisis = () => (s.pres!.world.crisis?.stage === 'open' ? s.pres!.world.crisis : null);
  for (let i = 0; i < 3 && crisis(); i++) { const c = crisis()!; if (canSettle(c) && (c.heat > 60 || c.will < 25)) { s = attempt(s, { type: 'world.act', way: 'settle', target: null, sure: false }); break; } if (c.proof > 70) { const l = [...suspects(s, c)].sort((a, b) => b.share - a.share)[0]!, was = s; s = attempt(s, { type: 'world.act', way: 'blame', target: l.id, sure: false }); if (s !== was) continue; } const w = waysNow(c).filter((x) => !x.force && x.id !== 'blame' && x.id !== 'sanction' && !whyNoWay(s, c, x)).map((x) => ({ x, v: x.id === 'proof' ? 40 : -effect(s, c, x).will - effect(s, c, x).heat * (c.heat > 60 ? 1.5 : 0.6) })).sort((a, b) => b.v - a.v)[0]; if (!w) break; s = attempt(s, { type: 'world.act', way: w.x.id, target: null, sure: false }); }
  if (s.pres!.world.mission?.vote === 'none') s = attempt(s, { type: 'world.mission', way: missionCount(s).house > HOUSE_NEEDS ? 'congress' : 'home', sure: false }); if (s.pres!.world.ask) s = attempt(s, { type: 'world.answer', yes: true });
  if (!whyNoPres(s)) { const best = usThemes.flatMap((t) => t.approaches.map((a) => ({ theme: t.id, approach: a.id, a }))).filter((x) => !s.pres!.laws.some((l) => l.theme === x.theme) && !s.pres!.bills.some((b) => alive(b) && b.theme === x.theme)).map((x) => { const q = askOf({ theme: x.theme, approach: x.approach, extras: ['phase', 'cap'], partner: null, moved: {} }); return { x, n: countPres(s, q, 'house') / HOUSE_NEEDS + countPres(s, q, 'senate') / SENATE_NEEDS + Object.values(x.a.likes).reduce((n, z) => n + z, 0) * 0.08 }; }).sort((a, b) => b.n - a.n)[0]; if (best) s = attempt(s, { type: 'pres.file', theme: best.x.theme, approach: best.x.approach, extras: ['phase', 'cap'] }); }
  p = s.pres!; const across = p.blocs.find((b) => b.id === (partyOf(s) === 'Democratic' ? 'r-us-mid' : 'd-us-mid'));
  for (const id of p.bills.filter(alive).map((b) => b.id)) { const bill = () => s.pres!.bills.find((b) => b.id === id)!, k = () => bill().stage as 'house' | 'senate', short = () => countPres(s, askOf(bill()), k()) < (k() === 'house' ? HOUSE_NEEDS : SENATE_NEEDS) * 1.06; if (!bill().partner && across) s = attempt(s, { type: 'pres.share', billId: id, blocId: across.id }); if (short() && s.player.energy > 45) { const a = [...s.pres!.states].filter((x) => !bill().toured.includes(x.id)).sort((x, y) => areaApproval(y) * Math.sqrt(y.pop) - areaApproval(x) * Math.sqrt(x.pop))[0]; if (a) s = attempt(s, { type: 'pres.tour', billId: id, areaId: a.id }); }
    const near = [...s.pres!.blocs].sort((a, b) => Math.abs(feelPres(s, a, askOf(bill())).yes) - Math.abs(feelPres(s, b, askOf(bill())).yes)); for (const g of near) if (s.player.attention > 0 && short()) s = attempt(s, { type: 'pres.meet', blocId: g.id, on: id, approach: 'persuade' }); }
  if (s.pres!.book?.stage === 'sent' && s.player.attention > 1) { const g = [...s.pres!.blocs].sort((a, b) => b.seats - a.seats).find((b) => (s.pres!.book!.met[b.id] ?? 0) < 1); if (g) s = attempt(s, { type: 'pres.meet', blocId: g.id, on: 'budget', approach: 'persuade' }); }
  for (const n of NATIONS) { const x = () => s.pres!.world.nations[n.id]!; if (x().talk && x().talk!.at >= 100) s = attempt(s, { type: 'world.sign', nation: n.id }); else if (x().talk && s.player.attention > 0) s = attempt(s, { type: 'world.press', nation: n.id }); }
  if (s.player.attention > 0) { const n = NATIONS.find((x) => DEALS_W.some((d) => !whyNoTalks(s, x.id, d))); if (n) s = attempt(s, { type: 'world.talks', nation: n.id, deal: DEALS_W.find((d) => !whyNoTalks(s, n.id, d))! }); }
  if (s.player.attention > 0) { const n = [...NATIONS].filter((x) => !whyNoCall(s, x.id)).sort((a, b) => b.trade - a.trade)[0]; if (n) s = attempt(s, { type: 'world.call', nation: n.id }); }
  const cold = [...s.pres!.blocs].sort((a, b) => a.tie * a.seats - b.tie * b.seats)[0]!; if (s.player.attention > 0) s = attempt(s, { type: 'pres.meet', blocId: cold.id, on: null, approach: 'listen' }); return s;
}
export function playDays(s: GameState, days: number, opt: NewCareerOptions = {}): GameState {
  const end = s.day + days; let week = -1;
  while (s.day < end) {
    s = runToday(s); if (opt.capitol !== false) s = presToday(s);
    if (s.night && !s.night.finished) { s = electionNight(s); if (opt.stopAtResult) return s; continue; }
    if (s.race?.debates.some((d) => !d.done && s.day >= d.day)) s = attempt(s, { type: 'race.debate', approach: 'policy' });
    const w = Math.floor(s.day / 7);
    if (w !== week) {
      week = w; const y = new Date(s.day * 86400000).getUTCFullYear();
      if (s.race?.office === 'president') s = runWeek(s); else if (s.race) s = campaignWeek(s, opt.style); else if (opt.run !== false) { const o = openings(s).find((x) => x.eligible && x.office === (s.office.id === 'president' ? 'president' : opt.office ?? 'mayor')); if (o) s = attempt(s, { type: 'race.file', office: o.office }); }
      if (s.office.id === 'mayor' || s.elected?.office === 'mayor' || (s.race && opt.staff !== false)) s = attempt(s, { type: 'staff.autofill' });
      if (opt.metro) s = metroWeek(s); if (opt.capitol !== false) { s = capitolWeek(s); s = governorWeek(s); s = congressWeek(s); s = presidentWeek(s); } if (opt.deals) s = dealWeek(s, opt.deals); if (opt.town) s = townWeek(s);
      if (s.office.id !== 'resident' || opt.staff !== false) s = officeWeek(s);
      for (const st of s.storms) if (st.stage === 'response') for (const a of ['declare', 'shelters', 'mutual-aid', 'public-briefing'] as const) s = attempt(s, { type: 'storm.act', stormId: st.id, action: a });
      if (s.office.id === 'mayor' && opt.projects !== false && w % 40 === 0) s = pushProject(s, ['stormworks', 'mixed-use', 'rapid-bus'][y % 3]!, ['mill-creek', 'downtown', 'santa-fe'][y % 3]!);
    }
    s = must(s, { type: 'time.advance', days: onRun(s) ? 1 : Math.min(7 - (s.day % 7), end - s.day), untilInterrupt: false });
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
