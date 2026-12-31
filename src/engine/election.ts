import type { CohortId, ElectionNight, ElectionRecord, GameState, PrecinctResult, Race } from './types.ts';
import { partyOf } from './capitol.ts';
import { placeOf } from './place.ts';
import { PULL, stateMap } from './statemap.ts';
import { readySlates, wide } from './governor.ts';
import { EngineError } from './types.ts';
import { clamp, normal, peekNormal, roll } from './rng.ts';
import { area, interrupt, learn, news, pct, post, record, shiftOpinion } from './core.ts';
import { registered, shares, turnoutRate } from './campaign.ts';
import { endCampaignStaff, rememberInnerCircle } from './staffing.ts';
import { isCongress, startDay } from './calendar.ts';
import { slice } from './congress.ts';
import { callRun, certifyRun, finishRunNight, openRunNight, speakRun } from './run.ts';
import { CLOSES } from './content/run.ts';

/** Splits a whole number by weights and keeps the exact total. */
export function apportion(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1, raw = weights.map((w) => (w / sum) * total), out = raw.map(Math.floor); let left = total - out.reduce((a, b) => a + b, 0);
  for (const i of raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i)) { if (left-- <= 0) break; out[i.i]!++; }
  return out;
}
/** Casts every ballot. Polls and forecasts play no part in this. */
export function castVotes(s: GameState, r: Race): PrecinctResult[] {
  const live = r.candidates.filter((c) => !c.eliminated), st = 'votes', city = Object.fromEntries(live.map((c) => [c.id, normal(s.rng, st, 0, 0.1)]));
  const areaShock = Object.fromEntries(r.areaIds.map((a) => [a, Object.fromEntries(live.map((c) => [c.id, normal(s.rng, st, 0, 0.08)]))])), mood = clamp(normal(s.rng, st, 1, 0.07), 0.8, 1.25);
  // A statewide race is counted county by county. Each county keeps some of its real lean within its region.
  const at = placeOf(s), big = wide(r.office), map = big ? stateMap(at.state)! : null, ballotScale = at.ballotScale, part = slice(s, r.office), PRECINCTS: { id: string; area: string; popShare: number; tilt?: number }[] = map ? map.counties.map((c) => ({ id: c.id, area: c.region, popShare: c.pop, tilt: (c.lean - map.regions.find((x) => x.id === c.region)!.lean) * PULL * (isCongress(r.office) ? 1.05 : 0.8) })) : at.precincts;
  return PRECINCTS.filter((p) => r.areaIds.includes(p.area)).map((p) => {
    const a = area(s, p.area), share = p.popShare / PRECINCTS.filter((x) => x.area === p.area).reduce((n, x) => n + x.popShare, 0), reg = registered(a.pop * share * part);
    const shock = Object.fromEntries(live.map((c) => [c.id, city[c.id]! + areaShock[p.area]![c.id]! + normal(s.rng, st, 0, 0.09) + (p.tilt ?? 0) * (c.party === 'Democratic' ? 1 : c.party === 'Republican' ? -1 : 0)])), w: Record<string, number> = Object.fromEntries(live.map((c) => [c.id, 0])); let ballots = 0;
    for (const k of Object.keys(a.cohorts) as CohortId[]) { const v = reg * a.cohorts[k] * turnoutRate(s, r, p.area, k) * mood, sh = shares(s, r, p.area, k, shock); ballots += v; for (const c of live) w[c.id]! += v * sh[c.id]!; }
    ballots = Math.min(reg, Math.round(ballots * clamp(normal(s.rng, st, 1, 0.05), 0.8, 1.2)));
    const votes = apportion(ballots, live.map((c) => w[c.id]!)), early = clamp(normal(s.rng, st, 0.42, 0.06), 0.2, 0.65);
    // Advance ballots lean slightly differently from election-day ballots.
    const adv = votes.map((v) => Math.min(v, Math.round(v * clamp(early + normal(s.rng, st, 0, 0.035), 0.1, 0.8))));
    return { id: p.id, areaId: p.area, ballots, votes: Object.fromEntries(live.map((c, i) => [c.id, votes[i]!])), advance: Object.fromEntries(live.map((c, i) => [c.id, adv[i]!])), reportAt: 28 + Math.round(roll(s.rng, st) * 150 + (big ? Math.max(0, Math.log10(Math.max(10, ballots)) - 2) * 24 : (ballots / 900 / ballotScale) * 20)) };
  });
}
export function openNight(s: GameState, r: Race) {
  if (r.office === 'president') { openRunNight(s, r); return; }
  const precincts = castVotes(s, r), live = r.candidates.filter((c) => !c.eliminated);
  s.night = { raceId: r.id, office: r.office, title: r.title, kind: r.phase, day: s.day, minute: 0, end: Math.max(...precincts.map((p) => p.reportAt)) + 6, registered: r.areaIds.reduce((n, a) => n + registered(area(s, a).pop * slice(s, r.office)), 0), precincts, candidateIds: live.map((c) => c.id), names: Object.fromEntries(live.map((c) => [c.id, c.name])), calledFor: null, calledAt: null, speech: 'none', finished: false };
  if (!live.some((c) => c.isPlayer)) { finishNight(s); return; }
  interrupt(s, 'election', r.phase === 'primary' ? 'Primary election night' : 'Election night', `Polls close at 7:00 PM. Results come in by ${wide(r.office) ? 'county' : 'precinct'}.`, 'night');
}
export const ADVANCE_MINUTE = 8;
/** Minutes after the first polls close that a place starts to count. Only states differ. */
const opens = (areaId: string) => (areaId.startsWith('us-') ? CLOSES[areaId.slice(3)] ?? 0 : 0);
export function counted(n: ElectionNight, minute = n.minute, areaId?: string) {
  const totals: Record<string, number> = Object.fromEntries(n.candidateIds.map((c) => [c, 0])); let inFull = 0, all = 0;
  for (const p of n.precincts) { if (areaId && p.areaId !== areaId) continue; all++; const full = minute >= p.reportAt; if (full) inFull++; const src = full ? p.votes : minute >= ADVANCE_MINUTE + opens(p.areaId) ? p.advance : null; if (src) for (const c of n.candidateIds) totals[c]! += src[c] ?? 0; }
  return { totals, ballots: Object.values(totals).reduce((a, b) => a + b, 0), inFull, precincts: all };
}
/** Chance that each candidate ends in a winning place, judged only from what has been reported. */
export function projection(s: GameState, n: ElectionNight): { chance: Record<string, number>; outstanding: number } {
  const c = counted(n), seats = n.kind === 'primary' ? 2 : 1; if (c.ballots === 0) return { chance: Object.fromEntries(n.candidateIds.map((x) => [x, 0])), outstanding: 1 };
  let outN = 0; const exp: Record<string, number> = { ...c.totals };
  for (const p of n.precincts) { if (n.minute >= p.reportAt) continue; const early = Object.values(p.advance).reduce((a, b) => a + b, 0), guess = Math.max(0, Math.round((early / 0.42) * (1 + peekNormal(s.seed, `out/${p.id}/${n.day}`) * 0.06)) - early); outN += guess; for (const x of n.candidateIds) exp[x]! += guess * ((p.advance[x] ?? 0) / Math.max(1, early)); }
  const total = c.ballots + outN, sorted = [...n.candidateIds].sort((a, b) => exp[b]! - exp[a]!), cut = sorted[seats - 1]!, next = sorted[seats], sd = Math.max(0.0008, (outN / total) * 0.016 + 0.0008 * Math.sign(outN)), chance: Record<string, number> = {};
  for (const x of n.candidateIds) { const other = sorted.indexOf(x) < seats ? next : cut; const m = other === undefined ? 1 : (exp[x]! - exp[other]!) / total; chance[x] = outN === 0 ? (sorted.indexOf(x) < seats ? 1 : 0) : 1 / (1 + Math.exp(-1.7 * (m / sd))); }
  return { chance, outstanding: outN / total };
}
export function advanceNight(s: GameState, minutes: number) {
  const n = s.night; if (!n || n.finished) throw new EngineError('invalid', 'There is no count under way.');
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) throw new EngineError('invalid', 'Pick a valid number of minutes.');
  for (let i = 0; i < minutes && n.minute < n.end; i++) { n.minute++; if (n.office === 'president') { callRun(s, n); continue; } if (!n.calledFor && n.minute > 20) { const pr = projection(s, n), seats = n.kind === 'primary' ? 2 : 1, sure = n.candidateIds.filter((x) => pr.chance[x]! > 0.995); if (sure.length >= seats) { n.calledFor = n.kind === 'primary' ? sure.slice(0, 2).join(',') : sure[0]!; n.calledAt = n.minute; } } }
  if (n.minute >= n.end) finishNight(s);
}
function tally(n: ElectionNight) { return n.candidateIds.map((id) => ({ id, name: n.names[id]!, votes: n.precincts.reduce((a, p) => a + (p.votes[id] ?? 0), 0) })).sort((a, b) => b.votes - a.votes || (a.id < b.id ? -1 : 1)); }
export function finishNight(s: GameState) {
  const n = s.night; if (!n || n.finished) return; if (n.office === 'president') { finishRunNight(s); return; } const r = s.race!; n.minute = n.end; n.finished = true;
  const totals = tally(n), ballots = totals.reduce((a, t) => a + t.votes, 0), seats = n.kind === 'primary' ? 2 : 1; let note: string | null = null;
  if (totals.length > seats && totals[seats - 1]!.votes === totals[seats]!.votes) { note = 'The count ended in a tie. It was settled by lot (provisional rule).'; if (roll(s.rng, 'votes') < 0.5) [totals[seats - 1], totals[seats]] = [totals[seats]!, totals[seats - 1]!]; }
  const winners = totals.slice(0, seats).map((t) => t.id);
  const rec: ElectionRecord = { raceId: n.raceId, office: n.office, title: n.title, kind: n.kind, day: n.day, totals, byArea: Object.fromEntries(r.areaIds.map((a) => [a, counted(n, n.end, a).totals])), turnout: ballots / n.registered, registered: n.registered, ballots, winnerIds: winners, playerRan: n.candidateIds.includes('player'), certified: null, recount: note };
  s.elections.push(rec); const won = winners.includes('player'), lead = totals[0]!, me = totals.find((t) => t.id === 'player');
  const ev = record(s, { kind: 'election', title: n.kind === 'primary' ? `Primary: ${totals.slice(0, 2).map((t) => t.name).join(' and ')} advance` : `${lead.name} wins: ${n.title}`, detail: totals.map((t) => `${t.name} ${t.votes.toLocaleString('en-US')} (${pct(t.votes / ballots, 1)})`).join(', '), areaIds: r.areaIds, importance: 3 });
  news(s, 'ledger', ev.title, `Unofficial results. ${ev.detail}. Turnout was ${pct(rec.turnout, 1)}.`, ev.id);
  if (rec.playerRan) s.careerLog.push({ day: s.day, text: `${n.kind === 'primary' ? (won ? 'Advanced from the primary' : 'Lost the primary') : won ? 'Won' : 'Lost'}: ${n.title}` });
  if (n.kind === 'primary') {
    for (const c of r.candidates) if (!winners.includes(c.id)) c.eliminated = true; r.phase = 'general'; learn(s, 'speaking', 2);
    // Losing candidates' groups are free to choose again.
    for (const o of r.orgs) if (o.choice && !winners.includes(o.choice)) { o.choice = null; o.decides = Math.max(s.day + 30, r.general - 35); }
    if (rec.playerRan) interrupt(s, 'result', won ? 'You advance to November' : 'Your campaign ends here', won ? `You finished with ${pct(me!.votes / ballots, 1)}.` : `You finished with ${me ? pct(me.votes / ballots, 1) : 'no'} votes. You can rebuild and run again.`, 'result');
    if (rec.playerRan && !won) leaveRaceStaff(s);
  } else if (rec.playerRan) interrupt(s, 'result', won ? 'You won' : 'You lost', won ? 'The results become official in about a week.' : 'You can concede tonight and plan what comes next.', 'result');
}
function leaveRaceStaff(s: GameState) { rememberInnerCircle(s); endCampaignStaff(s); }
export function speak(s: GameState): string {
  const n = s.night; if (!n || !n.finished) throw new EngineError('invalid', 'Wait for the count to finish.'); if (n.speech !== 'none') throw new EngineError('limit', 'You already spoke tonight.');
  if (n.office === 'president') return speakRun(s);
  const rec = s.elections.at(-1)!; if (!rec.playerRan) throw new EngineError('invalid', 'You were not on the ballot.'); const won = rec.winnerIds.includes('player'); n.speech = won ? 'victory' : 'concession'; learn(s, 'speaking', 1.5);
  shiftOpinion(s, null, won ? 0.03 : 0.06, won ? 'Your victory speech' : 'A gracious concession'); if (!won) learn(s, 'trust', 4);
  return won ? 'You thanked your team and invited everyone who voted the other way to help you lead.' : 'You congratulated the winner. People will remember how you handled it.';
}
/** Makes results official about a week later, with a recount when the margin is half a percent or less. */
export function certify(s: GameState) {
  for (const e of s.elections) {
    if (e.certified !== null || s.day < e.day + 8) continue; e.certified = s.day; if (e.office === 'president') { certifyRun(s, e); continue; }
    if (e.kind === 'general' && e.totals.length > 1 && (e.totals[0]!.votes - e.totals[1]!.votes) / e.ballots <= 0.005) {
      const before = e.totals[0]!.id; for (const t of e.totals) { const d = Math.round(normal(s.rng, 'votes', 0, 2.2)); t.votes = Math.max(0, t.votes + d); const a = Object.keys(e.byArea).find((x) => (e.byArea[x]![t.id] ?? 0) + d >= 0)!; e.byArea[a]![t.id]! += d; }
      const tie = e.totals[0]!.votes === e.totals[1]!.votes; if (!tie) e.totals.sort((a, b) => b.votes - a.votes); e.ballots = e.totals.reduce((n, t) => n + t.votes, 0); e.turnout = e.ballots / e.registered; e.winnerIds = [e.totals[0]!.id];
      e.recount = tie ? 'The recount ended in a tie, settled by lot (provisional rule).' : before === e.totals[0]!.id ? 'A recount confirmed the winner.' : 'A recount changed the winner.'; if (e.playerRan) interrupt(s, 'result', 'Recount finished', e.recount, 'result');
    }
    if (e.kind !== 'general') continue; const year = new Date(e.day * 86400000).getUTCFullYear(), start = startDay(e.office, year + 1), gov = e.office === 'governor';
    if (e.winnerIds[0] === 'player') { s.elected = { office: e.office, start, areaIds: Object.keys(e.byArea) }; interrupt(s, 'result', 'Your victory is official', e.office === 'mayor' ? 'You can start building your team now. Nobody starts until you take office.' : gov && s.office.id !== 'governor' ? 'You can name your cabinet now. Lawmakers vote on each name after you take office.' : isCongress(e.office) ? 'You are sworn in on January 3.' : 'You take office in January.', e.office === 'mayor' ? 'team' : gov && s.office.id !== 'governor' ? 'cabinet' : null); if (gov) readySlates(s); }
    // Someone else moves into the governor's office, and old statehouse colleagues will deal with them.
    if (gov && e.winnerIds[0] !== 'player' && s.capitol && s.office.id !== 'governor') { const w = s.race?.candidates.find((c) => c.id === e.winnerIds[0]); if (w && w.name !== s.capitol.governor.name) Object.assign(s.capitol.governor, { name: w.name, portrait: w.portrait, party: w.party === 'Democratic' ? 'Democratic' : 'Republican', position: { ...w.position }, tie: partyOf(s) === w.party ? 0 : -0.15 }); }
    if (e.office === 'mayor' && e.winnerIds[0] !== 'player') s.incoming = { name: e.totals[0]!.name, start };
    if (s.race?.id === e.raceId) { leaveRaceStaff(s); const left = s.finance.balances.campaign; if (left > 0) post(s, 'campaign', -left, 'Leftover money given to local charities'); s.race = null; }
  }
}
