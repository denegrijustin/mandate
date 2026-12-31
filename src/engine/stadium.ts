import type { GameState, Proposal, Stadium, StadiumTerms } from './types.ts';
import { EngineError } from './types.ts';
import { cash, placeOf } from './place.ts';
import { clamp, int, normal, pick } from './rng.ts';
import { interrupt, learn, money, newId, news, post, record, round, shiftOpinion, skill, totalPop } from './core.ts';
import { fmtDate, toDay } from './calendar.ts';
import { TEAMS } from './content/metro.ts';
import { activeCompact, bond, city, cityName, HOME, metroName, metroPop, railOpen, say } from './metro.ts';
import { close, isOpen, revise, submit } from './proposals.ts';

/** One big decision for a big-league metro: a fictional football team whose lease is running out. The regional sports
 *  authority carries most of the public debt. The host city pays for roads, pipes and police. */
const BIG = 900_000, COST = 3_200_000_000, TALKS = 270;
export function seedStadium(s: GameState): Stadium | null {
  if (metroPop(s) < BIG) return null; const big = [...s.metro.cities].sort((a, b) => b.pop - a.pop), home = big[0]!.pop > totalPop(s) ? big[0]!.id : HOME, talks = s.day + int(s.rng, 'metro', 330, 420) + (s.office.id === 'mayor' ? 0 : 240);
  const hosts = [...(placeOf(s).scale >= 0.35 ? [HOME] : []), ...big.filter((c) => c.id !== home).slice(0, 2).map((c) => c.id)];
  return { team: pick(s.rng, 'metro', TEAMS), home, cost: COST, leaseEnds: toDay(2034, 1, 31), talks, decides: talks + TALKS, stage: 'quiet', hosts, rivalShare: 0.24, terms: null, agreed: false, counter: null, patience: 5, reply: '', proposalId: null, authorized: false, visits: 0, winner: null, progress: 0, note: '' };
}
/** What the sports authority can borrow against a sales tax of about $55 a person each year. */
export const authorityCap = (s: GameState) => round(metroPop(s) * 55 * 12.5, 1_000_000);
/** The host city's own bill. If you back another host you only help with the approach roads. */
export const cityBill = (s: GameState, t: StadiumTerms) => (t.host === HOME ? round(Math.min(COST * 0.03 * (t.publicShare / 0.35 + 0.15), 130_000_000 * placeOf(s).scale), 100_000) : cash(s, 4_000_000));
export const publicBill = (s: GameState, t: StadiumTerms) => Math.max(0, Math.round(s.metro.stadium!.cost * t.publicShare) - (t.host === HOME ? cityBill(s, t) : 0));
/** How the owners feel. Zero or more means they accept. */
export function teamView(s: GameState, t: StadiumTerms): number {
  const st = s.metro.stadium!, m = t.host === HOME ? null : city(s, t.host).marks; return (t.publicShare - 0.32) * 3.1 + (28 - t.years) * 0.018 + (t.upkeep === 'public' ? 0.15 : 0) + (t.rights === 'team' ? 0.17 : 0) + (m ? (m.roads + m.workers - 105) / 260 : 0.02) + (railOpen(s) ? 0.1 : 0) + (t.host === st.home ? 0.08 : 0) + (skill(s, 'negotiation') - 0.45) * 0.4;
}
function check(s: GameState, t: StadiumTerms) {
  const st = s.metro.stadium; if (!st || !t || !st.hosts.includes(t.host)) throw new EngineError('invalid', 'Pick one of the listed sites.'); if (typeof t.publicShare !== 'number' || !(t.publicShare >= 0 && t.publicShare <= 0.6)) throw new EngineError('invalid', 'The public share can be up to 60%.');
  if (!Number.isInteger(t.years) || t.years < 15 || t.years > 40) throw new EngineError('invalid', 'A lease runs 15 to 40 years.'); if (!['team', 'public'].includes(t.upkeep) || !['team', 'city'].includes(t.rights)) throw new EngineError('invalid', 'Those terms are incomplete.'); return st;
}
const mayor = (s: GameState) => { if (s.office.id !== 'mayor') throw new EngineError('unauthorized', 'Only the mayor can negotiate for the city.'); };
export function offerStadium(s: GameState, t: StadiumTerms): string {
  mayor(s); const st = check(s, t); if (st.stage !== 'talks') throw new EngineError('invalid', 'The team is not in talks right now.'); if (st.authorized) throw new EngineError('invalid', 'Your council has approved final terms.'); if (st.patience <= 0) throw new EngineError('limit', `The ${st.team} have stopped taking your calls.`);
  const old = st.proposalId ? s.proposals[st.proposalId] : undefined; if (old && ['approved', 'scheduled'].includes(old.status)) throw new EngineError('invalid', 'Your council has just approved these terms.');
  const v = teamView(s, t); st.terms = { ...t }; st.counter = null; learn(s, 'negotiation', 1.2); st.agreed = v >= 0;
  if (st.agreed) st.reply = `The ${st.team} would sign this.`; else { st.patience--; const c = { ...t }; for (let i = 0; i < 80 && teamView(s, c) < 0.02; i++) { if (c.rights === 'city' && i === 6) c.rights = 'team'; else if (c.publicShare < 0.5) c.publicShare = Math.round((c.publicShare + 0.01) * 100) / 100; else if (c.years > 20) c.years--; else break; } st.counter = teamView(s, c) >= 0 ? c : null; st.reply = st.patience <= 0 ? `The ${st.team} have stopped taking your calls.` : st.counter ? `The ${st.team} want ${Math.round(c.publicShare * 100)}% public money${c.rights !== t.rights ? ', the land around the stadium' : ''} and a ${c.years}-year lease.` : `The ${st.team} say this cannot work.`; }
  if (old && ['pending', 'deferred', 'returned', 'external', 'blocked'].includes(old.status)) { if (st.agreed) revise(s, old, { kind: 'metro', act: 'stadium', terms: { ...t } }, { oneTime: cityBill(s, t), annual: 0, summary: words(s, t) }, 'Stadium terms changed'); else { close(s, old, 'withdrawn', 'player', 'You reopened the talks.'); st.proposalId = null; } }
  return st.reply;
}
const words = (s: GameState, t: StadiumTerms) => { const st = s.metro.stadium!; return `A ${money(st.cost)} stadium in ${cityName(s, t.host)}. The public pays ${Math.round(t.publicShare * 100)}%, mostly through the sports authority. ${t.years}-year lease. The ${t.upkeep === 'team' ? 'team' : 'public'} pays for upkeep, and the ${t.rights === 'team' ? 'team' : 'city'} controls the land around it.`; };
export function submitStadium(s: GameState): string {
  mayor(s); const st = s.metro.stadium, t = st?.terms; if (!st || st.stage !== 'talks' || !t || !st.agreed) throw new EngineError('invalid', 'The team has not agreed to your terms.'); if (st.authorized) throw new EngineError('invalid', 'Your council has already approved this.'); const old = st.proposalId ? s.proposals[st.proposalId] : undefined; if (old && !['rejected', 'expired', 'withdrawn'].includes(old.status)) throw new EngineError('invalid', 'These terms are already in your inbox.');
  const p = submit(s, { title: `${st.team} stadium offer`, summary: words(s, t), ownerId: 'player', payload: { kind: 'metro', act: 'stadium', terms: { ...t } }, oneTime: cityBill(s, t), source: t.host === HOME ? 'City bonds, 20 years, only if you win' : 'General fund reserves, only if you win', due: st.decides, areaIds: [], recommendation: 'The chamber of commerce calls it a once-in-a-lifetime chance.', dissent: ['The finance director warns that much of the spending on game days would have happened elsewhere in the metro.', t.upkeep === 'public' ? 'Public upkeep is an open-ended bill. It grows as the building ages.' : 'The team could ask to reopen the upkeep terms later.'],
    evidence: [`The sports authority would borrow ${money(publicBill(s, t))}. It can carry about ${money(authorityCap(s))}.`, `The team’s lease ends ${fmtDate(st.leaseEnds)}.`], risks: ['Construction can run over budget.', 'The team may still choose the other side.'], ifNothing: `The ${st.team} decide without an offer from you.` }); st.proposalId = p.id; return 'The offer is ready for your signature.';
}
export function stadiumProblem(s: GameState, p: Proposal, t: StadiumTerms): string | null {
  const st = s.metro.stadium; if (!st || st.stage !== 'talks' || st.proposalId !== p.id) return 'The team has already decided.'; if (!st.agreed) return 'The team has not agreed to these terms.';
  if (publicBill(s, t) > 0 && !activeCompact(s, 'sports')) return 'This needs a regional sports authority. Bring it to the regional council first.'; if (publicBill(s, t) > authorityCap(s)) return `The sports authority can only carry about ${money(authorityCap(s))}. Lower the public share.`;
  const debt = s.finance.debts.reduce((n, d) => n + d.principal, 0); if (t.host === HOME && debt + p.oneTime > 260_000_000 * placeOf(s).scale) return 'The city would pass its borrowing limit in this game.'; if (t.host !== HOME && s.finance.balances.general - p.oneTime < 12_000_000 * placeOf(s).scale) return 'Not enough money: reserves would fall too low.'; return null;
}
export function leaveStadium(s: GameState) { const st = s.metro.stadium; if (st?.stage === 'talks') { st.terms = null; st.agreed = false; st.authorized = false; st.counter = null; st.proposalId = null; } }
export function dailyStadium(s: GameState) {
  const st = s.metro.stadium; if (!st) return;
  if (st.stage === 'quiet' && s.day >= st.talks) { st.stage = 'talks'; st.note = 'Looking for a better deal'; const ev = record(s, { kind: 'metro', title: `The ${st.team} want a new stadium`, detail: `The football team’s lease ends ${fmtDate(st.leaseEnds)}. The owners want a ${money(st.cost)} enclosed stadium and will pick a home by ${fmtDate(st.decides)}.`, importance: 3 }); news(s, 'prairie', ev.title, ev.detail, ev.id); if (s.office.id === 'mayor') interrupt(s, 'notice', ev.title, 'Every city in the metro is making calls. You can bid, back a neighbor or stay out.', 'stadium'); }
  if (st.stage === 'talks' && s.day >= st.decides) settle(s, st);
}
function settle(s: GameState, st: Stadium) {
  const p = st.proposalId ? s.proposals[st.proposalId] : undefined; if (p && (isOpen(p) || ['external', 'approved', 'scheduled', 'blocked'].includes(p.status))) close(s, p, 'expired', 'system', 'The team decided before your offer was approved.');
  const t = st.authorized ? st.terms : null, mine = t ? teamView(s, t) + 0.12 + normal(s.rng, 'metro', 0, 0.1) : -9, theirs = (st.rivalShare - 0.32) * 3.1 + 0.17 + normal(s.rng, 'metro', 0, 0.1);
  if (t && mine >= theirs) {
    st.stage = 'building'; st.winner = t.host; const bill = cityBill(s, t), own = t.host === HOME, ev = record(s, { kind: 'metro', title: `The ${st.team} choose ${cityName(s, t.host)}`, detail: words(s, t), causes: [p?.causeId], money: -bill, importance: 3 });
    if (own) { const rate = s.economy.interest + 0.004; s.finance.debts.push({ id: newId(s, 'debt'), label: `${st.team} stadium roads and pipes`, principal: bill, original: bill, rate, annualPayment: Math.round((bill * rate) / (1 - (1 + rate) ** -20)), issued: s.day, causeId: st.proposalId! }); post(s, 'capital', bill, `Bond proceeds: ${st.team} stadium`, st.proposalId); post(s, 'capital', -bill, `Stadium roads and pipes`, st.proposalId); } else { post(s, 'general', -bill, `Approach roads for the ${st.team} stadium`, st.proposalId); s.finance.ytd.expense += bill; bond(city(s, t.host), 0.35); }
    if (st.home !== HOME && st.home !== t.host) bond(city(s, st.home), -0.35); shiftOpinion(s, null, own ? 0.05 : 0.02, `The ${st.team} deal`, ev.id, { trades: 1.8, professionals: 1.2, renters: 1, families: 0.8, retirees: -0.4 }); if (t.publicShare > 0.36) shiftOpinion(s, null, -0.03, `Public money for the ${st.team}`, ev.id, { retirees: 2, families: 1.2, renters: 1, trades: 0.4, professionals: 0.6 });
    learn(s, 'negotiation', 4); news(s, 'ledger', ev.title, ev.detail, ev.id); say(s, t.host, 'good', ev.title); interrupt(s, 'result', ev.title, own ? 'Crews break ground this season.' : 'Your neighbor hosts, and you share in the jobs.', 'stadium'); return;
  }
  st.stage = 'settled'; st.winner = theirs > -0.08 ? st.home : null; const title = st.winner ? `The ${st.team} stay in ${cityName(s, st.winner)}` : `The ${st.team} are leaving the ${metroName(s)}`, ev = record(s, { kind: 'metro', title, detail: st.winner ? `The city offered to pay ${Math.round(st.rivalShare * 100)}% of the cost.` : 'No offer came close enough. Moving trucks are booked.', importance: 3 }); shiftOpinion(s, null, st.winner ? (t ? -0.01 : 0) : -0.03, title, ev.id); news(s, 'ledger', title, ev.detail, ev.id); say(s, st.winner ?? st.home, st.winner ? 'plain' : 'bad', title); if (s.office.id === 'mayor') interrupt(s, 'result', title, ev.detail, 'stadium');
}
export function monthlyStadium(s: GameState) {
  const st = s.metro.stadium; if (!st) return; if (st.stage === 'talks') st.rivalShare = clamp(st.rivalShare + 0.008 + (st.agreed ? 0.006 : 0), 0, 0.42); if (st.stage !== 'building' && st.stage !== 'open') return; const own = st.winner === HOME;
  if (st.stage === 'building') { st.progress = Math.min(1, st.progress + 1 / 34); if (st.progress < 1) return; st.stage = 'open'; const ev = record(s, { kind: 'metro', title: `The ${st.team} open their new stadium`, detail: `Sixty thousand people filled it on the first night in ${cityName(s, st.winner!)}.`, importance: 3 }), a = [...s.areas].sort((x, y) => y.jobs - x.jobs)[0]!; a.jobs += own ? 900 : 200; if (own) for (const x of s.areas) x.congestion = clamp(x.congestion + 3, 0, 100); s.finance.revenueBase.sales += own ? cash(s, 4_200_000) : cash(s, 500_000); shiftOpinion(s, null, own ? 0.05 : 0.015, ev.title, ev.id); news(s, 'ledger', ev.title, ev.detail, ev.id); interrupt(s, 'notice', ev.title, ev.detail, 'stadium'); return; }
  if (own && st.terms?.upkeep === 'public') { const n = Math.round(cash(s, 2_400_000) / 12); post(s, 'general', -n, 'Stadium upkeep', st.proposalId); s.finance.ytd.expense += n; }
}
