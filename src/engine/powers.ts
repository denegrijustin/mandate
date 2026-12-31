import type { GameState, OfficeId, PowerId, Powers, Proposal } from './types.ts';
import { EngineError } from './types.ts';
import { clamp } from './rng.ts';
import { area, learn, money, post, record, shiftOpinion, skill } from './core.ts';
import { areaName, campCash, cash, payCash, placeOf } from './place.ts';
import { fieldAreas, foes, ground, push, pulse, racing } from './field.ts';
import { reach } from './campaign.ts';
import { leaning } from './council.ts';
import { bond, HOME } from './metro.ts';
import { bench, billName } from './capitol.ts';
import { isState } from './calendar.ts';
import { SERVICES, SERVICE_IDS } from './content/governor.ts';
import { desk } from './governor.ts';
import { pres } from './president.ts';
import { liveCrisis, warm } from './world-stage.ts';
import { usDesk, up, yearMoney } from './congress.ts';
import { approachOf } from './agenda.ts';
import { subject } from './content/themes.ts';

/** Abilities the player opens by holding office and pays for with clout. What an office teaches stays with you,
 *  so the road you take to a job changes how you play it. None of them approves, hires or signs anything. */
export type Source = 'start' | Exclude<OfficeId, 'resident'> | 'chair';
export const SOURCES: Record<Source, string> = { start: 'Every candidate', council: 'From the city council', mayor: 'From the mayor’s office', chair: 'From leading the region', 'state-house': 'From the state House', 'state-senate': 'From the state Senate', governor: 'From the governor’s office', 'us-house': 'From the U.S. House', 'us-senate': 'From the U.S. Senate', president: 'From the White House' };
interface Power { id: PowerId; name: string; about: string; from: Source; clout: number; wait: number; target: 'none' | 'area' | 'member' | 'vote' | 'bill' | 'service'; /** Why it cannot be used now, apart from clout and waiting. */ not: (s: GameState) => string | null; cost?: (s: GameState) => number }
const inRace = (s: GameState) => (racing(s) ? null : 'Only during a campaign.'), asGov = (s: GameState) => (desk(s) ? null : 'Only while you are governor.'), inUs = (s: GameState) => (usDesk(s) ? null : 'Only while you serve in Congress.'), asPres = (s: GameState) => (pres(s) ? null : 'Only while you are president.'), asMayor = (s: GameState) => (s.office.id === 'mayor' ? null : 'Only while you are mayor.');
export const openVotes = (s: GameState): Proposal[] => Object.values(s.proposals).filter((p) => p.status === 'external' && p.external && !p.external.vote);
const openBills = (s: GameState) => (bench(s)?.bills ?? []).filter((b) => b.stage === 'committee' || b.stage === 'floor');
export const POWERS: Power[] = [
  { id: 'push', name: 'All hands weekend', about: 'Every team that is not on the road wins ground where it stands, at once.', from: 'start', clout: 3, wait: 28, target: 'none', not: inRace },
  { id: 'donors', name: 'Small-donor drive', about: 'Raises campaign money in a day.', from: 'start', clout: 2, wait: 35, target: 'none', not: inRace },
  { id: 'answer', name: 'Set the record straight', about: 'Wipes out what rivals have gained in one area.', from: 'start', clout: 2, wait: 21, target: 'area', not: (s) => (racing(s) || s.office.id === 'mayor' || s.office.id === 'council' || desk(s) || usDesk(s) || pres(s) ? null : 'Only when a rival is working against you.') },
  { id: 'open-door', name: 'Open-door day', about: 'A full day of residents’ questions in one area. They like you better for it.', from: 'council', clout: 2, wait: 45, target: 'area', not: (s) => (racing(s) || s.office.id !== 'resident' ? null : 'Only in office or during a campaign.') },
  { id: 'colleague', name: 'Speak as a colleague', about: 'One council member trusts you more. It helps with every later vote.', from: 'council', clout: 2, wait: 60, target: 'member', not: (s) => (s.office.id === 'mayor' || s.office.id === 'council' ? null : 'Only at city hall.') },
  { id: 'address', name: 'State of the city', about: 'A speech the whole city hears. Lifts approval and wins ground everywhere.', from: 'mayor', clout: 4, wait: 180, target: 'none', not: asMayor },
  { id: 'fix-week', name: 'Fix-it week', about: 'Crews patch streets and tidy parks in one area, paid from your office budget.', from: 'mayor', clout: 2, wait: 60, target: 'area', not: asMayor, cost: (s) => payCash(s, 12_000) },
  { id: 'favor', name: 'Call in a favor', about: 'The member closest to yes promises their vote on something before the council.', from: 'mayor', clout: 4, wait: 90, target: 'vote', not: (s) => asMayor(s) ?? (openVotes(s).length ? null : 'Nothing is waiting for a council vote.') },
  { id: 'convene', name: 'Convene the mayors', about: 'Dinner for every mayor in the region. All of them warm to you.', from: 'chair', clout: 3, wait: 120, target: 'none', not: (s) => asMayor(s) ?? (s.metro.chair === HOME ? null : 'Only while you chair the regional council.') },
  { id: 'grant', name: 'Bring money home', about: 'A state grant for the city’s reserves. Works at half strength once you are mayor.', from: 'state-house', clout: 5, wait: 240, target: 'none', not: (s) => (isState(s.office.id) || s.office.id === 'mayor' ? null : 'Only as a state lawmaker or mayor.') },
  { id: 'work-floor', name: 'Work the floor', about: 'One long night in the hallways. Every group warms to one of your bills.', from: 'state-house', clout: 4, wait: 60, target: 'bill', not: (s) => (!bench(s) ? 'Only while you serve in the legislature.' : openBills(s).length ? null : 'You have no bill before your chamber.') },
  { id: 'line', name: 'A line to the governor', about: 'The governor takes your call and warms to you. It helps your bills and the budget.', from: 'state-senate', clout: 3, wait: 90, target: 'none', not: (s) => (bench(s) ? null : 'Only while you serve in the legislature.') },
  { id: 'pulpit', name: 'Address the state', about: 'Every station carries it. Lifts approval and wins ground in every region.', from: 'governor', clout: 4, wait: 150, target: 'none', not: asGov },
  { id: 'mansion', name: 'Dinner at the mansion', about: 'Every group of lawmakers gets a seat at your table. All of them warm to you.', from: 'governor', clout: 3, wait: 90, target: 'none', not: asGov },
  { id: 'order', name: 'Executive order', about: 'Improves one state service at once, without a vote. Lawmakers dislike being skipped.', from: 'governor', clout: 5, wait: 180, target: 'service', not: asGov },
  { id: 'casework', name: 'Casework week', about: 'Your whole office does nothing but fix people’s problems with the government. Home feels closer.', from: 'us-house', clout: 3, wait: 75, target: 'none', not: inUs },
  { id: 'sunday', name: 'Sunday morning show', about: 'The whole country watches you over breakfast. Your national name grows.', from: 'us-house', clout: 3, wait: 60, target: 'none', not: inUs },
  { id: 'hold', name: 'Talk all night', about: 'Stops the next bill on the calendar by standing up and not sitting down.', from: 'us-senate', clout: 4, wait: 120, target: 'none', not: (s) => (s.office.id !== 'us-senate' ? 'Only while you serve in the U.S. Senate.' : nextVote(s) ? null : 'Nothing is waiting for a vote.') },
  { id: 'oval', name: 'Address the nation', about: 'Nine o’clock, every channel. Lifts approval everywhere, and every group in Congress hears about it from home.', from: 'president', clout: 4, wait: 120, target: 'none', not: asPres },
  { id: 'retreat', name: 'Weekend in the woods', about: 'Cabins, sweaters, no phones. You rest, your vice president relaxes, and both parties behave.', from: 'president', clout: 3, wait: 90, target: 'none', not: asPres },
  { id: 'hotline', name: 'The other phone', about: 'It is not red. It cools a crisis at once, any hour of the night.', from: 'president', clout: 4, wait: 100, target: 'none', not: (s) => asPres(s) ?? (liveCrisis(s) ? null : 'Only during a crisis abroad.') },
  { id: 'delegation', name: 'Gather the delegation', about: 'Everyone your state sends to Washington asks for the same thing. More project money for home.', from: 'us-senate', clout: 5, wait: 240, target: 'none', not: inUs },
];
const nextVote = (s: GameState) => usDesk(s)?.votes.filter((v) => !v.tally && !v.owed).sort((a, b) => a.day - b.day)[0];
export const POWER = Object.fromEntries(POWERS.map((p) => [p.id, p])) as Record<PowerId, Power>;
export const emptyPowers = (): Powers => ({ clout: 2, held: [], used: {} });
export const unlocked = (s: GameState, p: Power) => p.from === 'start' || s.powers.held.includes(p.from);
/** Notes each office and the regional chair the first time you hold them. */
export function noteOffice(s: GameState) {
  const h = s.powers.held, add = (x: Exclude<Source, 'start'>) => { if (!h.includes(x)) h.push(x); };
  if (s.office.id !== 'resident') add(s.office.id); if (s.metro.chair === HOME) add('chair');
}
export const teaches = (x: Source) => POWERS.filter((p) => p.from === x).map((p) => p.name);
export const readyOn = (s: GameState, p: Power) => (s.powers.used[p.id] === undefined ? s.day : s.powers.used[p.id]! + p.wait);
export function powerBlock(s: GameState, p: Power): string | null {
  if (!unlocked(s, p)) return `Unlocks ${p.from === 'chair' ? 'when you chair the regional council' : `when you serve as ${p.from === 'mayor' ? 'mayor' : p.from === 'council' ? 'a council member' : p.from === 'governor' ? 'governor' : p.from === 'us-house' ? 'a U.S. representative' : p.from === 'us-senate' ? 'a U.S. senator' : p.from === 'president' ? 'president' : p.from === 'state-senate' ? 'a state senator' : 'a member of the state House'}`}.`;
  const no = p.not(s); if (no) return no; const d = readyOn(s, p) - s.day; if (d > 0) return `Ready in ${d} day${d === 1 ? '' : 's'}.`;
  if (s.powers.clout < p.clout) return `Needs ${p.clout} clout. You have ${s.powers.clout}.`; const c = p.cost?.(s) ?? 0; return c && s.finance.balances.office < c ? `Needs ${money(c)} in your office budget.` : null;
}
export const readyPowers = (s: GameState) => (s.retired ? [] : POWERS.filter((p) => !powerBlock(s, p)));
/** The places, people or votes an ability can be aimed at. */
export function targets(s: GameState, p: Power): { id: string; name: string }[] {
  if (p.target === 'area') return (racing(s) || desk(s) || usDesk(s) || pres(s) ? fieldAreas(s) : s.areas.map((a) => a.id)).map((id) => ({ id, name: areaName(s, id) }));
  if (p.target === 'service') return SERVICE_IDS.map((id) => ({ id, name: SERVICES[id].name }));
  if (p.target === 'member') return s.council.map((m) => ({ id: m.id, name: m.name })); if (p.target === 'bill') return openBills(s).map((b) => ({ id: b.id, name: billName(b) })); return p.target === 'vote' ? openVotes(s).map((v) => ({ id: v.id, name: v.title })) : [];
}
export function usePower(s: GameState, id: PowerId, target: string | null): string {
  const p = Object.hasOwn(POWER, id) ? POWER[id] : undefined; if (!p) throw new EngineError('invalid', 'Pick one of the listed abilities.');
  const no = powerBlock(s, p); if (no) throw new EngineError(unlocked(s, p) ? 'unavailable' : 'unauthorized', no);
  const aim = p.target === 'none' ? null : targets(s, p).find((t) => t.id === target); if (aim === undefined) throw new EngineError('invalid', 'Choose who or where first.');
  const said = act(s, id, aim?.id ?? ''); s.powers.clout -= p.clout; s.powers.used[id] = s.day; record(s, { kind: 'power', title: p.name, detail: said, areaIds: p.target === 'area' ? [aim!.id] : [], importance: 2 }); return said;
}
function act(s: GameState, id: PowerId, at: string): string {
  const me = racing(s) ? s.race!.candidates[0]! : null;
  switch (id) {
    case 'push': { const teams = s.field.units.filter((u) => !u.to && u.order !== 'away'), places = [...new Set(teams.map((u) => u.at))]; if (!places.length) throw new EngineError('unavailable', 'Every team is on the road. Wait until one arrives.'); for (const u of teams) { push(s, u.at, 0.09); reach(me!, u.at, 0.035, 0.03); } for (const x of places) pulse(s, x, 'good', `Your whole team turned out in ${areaName(s, x)}`); return `Your teams won ground in ${places.map((x) => areaName(s, x)).join(', ')}.`; }
    case 'donors': { const sum = Math.round(campCash(s, 6_000) * (0.7 + skill(s, 'economics') * 0.6)); post(s, 'campaign', sum, 'Small-donor drive'); return `Small donors gave ${money(sum)}.`; }
    case 'answer': { const g = ground(s, at); if (g >= 0) push(s, at, 0.08); else s.field.ground[at] = 0.03; const f = foes(s)[0]; pulse(s, at, 'good', `You answered ${f?.name ?? 'your critics'} in ${areaName(s, at)}`); learn(s, 'speaking', 0.6); return `${areaName(s, at)} heard your side. ${g < 0 ? 'What rivals gained there is gone.' : 'You gained a little ground.'}`; }
    case 'open-door': if (me && s.race!.areaIds.includes(at)) reach(me, at, 0.05, 0.05); if (s.office.id !== 'resident') shiftOpinion(s, at, 0.035, 'Open-door day'); push(s, at, 0.06); pulse(s, at, 'good', `Residents lined up to talk to you in ${areaName(s, at)}`); return `You stayed until the last question in ${areaName(s, at)}.`;
    case 'colleague': { const m = s.council.find((c) => c.id === at)!; m.relationship = clamp(m.relationship + 0.16, -1, 1); return `${m.name} remembers who did the work. They trust you more.`; }
    case 'address': shiftOpinion(s, null, 0.018 + skill(s, 'speaking') * 0.018, 'State of the city speech'); for (const a of s.areas) push(s, a.id, 0.06); learn(s, 'speaking', 1.5); return 'The speech led every local broadcast. You gained ground across the city.';
    case 'fix-week': { const a = area(s, at), c = payCash(s, 12_000); post(s, 'office', -c, 'Fix-it week'); a.roads = clamp(a.roads + 2, 0, 100); a.parks = clamp(a.parks + 2, 0, 100); shiftOpinion(s, at, 0.025, 'Fix-it week'); push(s, at, 0.05); pulse(s, at, 'good', `Crews spent the week in ${areaName(s, at)}`); return `Crews fixed what they could in ${areaName(s, at)} for ${money(c)}.`; }
    case 'favor': { const v = s.proposals[at]!, m = s.council.map((c) => ({ c, n: leaning(s, c, v).score })).filter((x) => x.n < 0.32).sort((a, b) => b.n - a.n)[0]; if (!m) throw new EngineError('unavailable', 'Every member already looks likely to vote yes.'); m.c.commitments[at] = (m.c.commitments[at] ?? 0) + 0.45 - m.n; m.c.relationship = clamp(m.c.relationship - 0.05, -1, 1); return `${m.c.name} gave you their word on it. They will expect to be remembered.`; }
    case 'work-floor': { const b = openBills(s).find((x) => x.id === at)!; for (const g of s.capitol!.blocs) b.moved[g.id] = (b.moved[g.id] ?? 0) + 0.06; return 'By midnight every group had heard from you. All of them moved a little.'; }
    case 'line': { const g = s.capitol!.governor; g.tie = clamp(g.tie + 0.2, -1, 1); return `Governor ${g.name} picked up on the second ring. They remember who calls.`; }
    case 'pulpit': shiftOpinion(s, null, 0.016 + skill(s, 'speaking') * 0.018, 'Your address to the state'); for (const id of fieldAreas(s)) push(s, id, 0.06); learn(s, 'speaking', 1.5); return 'The whole state was listening. You gained ground in every region.';
    case 'mansion': for (const b of s.gov!.blocs) b.tie = clamp(b.tie + 0.07, -1, 1); return 'Old enemies shared a table and nobody threw anything. Every group is a little warmer to you.';
    case 'order': { const k = at as 'schools', g = s.gov!; g.marks[k] = clamp(g.marks[k] + 5, 0, 100); for (const b of g.blocs) b.tie = clamp(b.tie - 0.03, -1, 1); shiftOpinion(s, null, 0.012, 'Your executive order'); return `${SERVICES[k].name} improved at once. Lawmakers grumble that you skipped them.`; }
    case 'casework': { const c = s.congress!; up(c, 'touch', 10); shiftOpinion(s, null, 0.022, 'Casework week'); learn(s, 'administration', 1); return 'Two hundred checks, visas and pensions came loose in five days. People at home are telling each other.'; }
    case 'sunday': { const c = s.congress!; up(c, 'name', 4 + skill(s, 'speaking') * 4); up(c, 'party', 1); learn(s, 'speaking', 1.2); return 'Nine minutes, one good line, and a mug you were not allowed to keep. The country knows you a little better.'; }
    case 'hold': { const c = s.congress!, v = nextVote(s)!, g = c.blocs.find((b) => b.id === v.sponsor)!; c.votes = c.votes.filter((x) => x !== v); s.interrupts = s.interrupts.filter((i) => i.link !== `us-vote:${v.id}`); g.tie = clamp(g.tie - 0.15, -1, 1); up(c, 'name', 5); s.player.energy = clamp(s.player.energy - 20, 0, 100); shiftOpinion(s, null, -0.02, 'You talked all night', null, approachOf(v.theme, v.approach)!.likes); return `Fourteen hours, one recipe for chili, and the bill on ${subject(v.theme)} is gone from the calendar.`; }
    case 'delegation': { const c = s.congress!, n = Math.round((yearMoney(s) * 0.4) / 1e5) * 1e5; c.works.left += n; return `Nobody agreed on anything else, but you have ${money(n)} more in projects to place at home.`; }
    case 'oval': { const p = pres(s)!; shiftOpinion(s, null, 0.014 + skill(s, 'speaking') * 0.02, 'Your address to the nation'); for (const b of p.blocs) b.tie = clamp(b.tie + 0.025, -1, 1); for (const b of p.bills) if (b.stage === 'house' || b.stage === 'senate') for (const g of p.blocs) b.moved[g.id] = (b.moved[g.id] ?? 0) + 0.035; learn(s, 'speaking', 1.5); return 'Eleven minutes, no charts. Phones in Congress rang until midnight.'; }
    case 'retreat': { const p = pres(s)!; s.player.energy = clamp(s.player.energy + 28, 0, 100); s.player.stress = clamp(s.player.stress - 16, 0, 100); p.vice.tie = clamp(p.vice.tie + 0.08, -1, 1); for (const b of p.blocs) b.tie = clamp(b.tie + 0.035, -1, 1); return 'Someone brought a guitar. You came home rested, and nobody has said a word about the canoe.'; }
    case 'hotline': { const c = liveCrisis(s)!, n = s.pres!.world.nations[c.nation]!; c.heat = clamp(c.heat - 22, 0, 100); warm(n, 0.05); return `${n.leader} picked up in a bathrobe. So did you. It helped. Everyone is a little further from the edge.`; }
    case 'convene': for (const c of s.metro.cities) bond(c, 0.09); return 'A long dinner, and nobody left early. Every mayor in the region is a little warmer to you.';
    case 'grant': { const sum = Math.round(cash(s, 900_000) * (s.office.id === 'mayor' ? 0.5 : 1)); post(s, 'general', sum, 'State grant you secured'); shiftOpinion(s, null, 0.015, 'You brought home a state grant'); return `${placeOf(s).name} receives a state grant of ${money(sum)}.`; }
  }
}
