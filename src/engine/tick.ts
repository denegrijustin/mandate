import type { GameState, PursuitId } from './types.ts';
import { payCash, placeOf } from './place.ts';
import { generalDay, isCongress, isState, parts, startDay, termStart } from './calendar.ts';
import { chamber, dailyCapitol } from './capitol.ts';
import { dailyGov, desk, leaveGov, takeGov } from './governor.ts';
import { govInfo } from './content/governor.ts';
import { dailyUs, leaveUs, takeUs, usDesk, usMeetings } from './congress.ts';
import { usInfo } from './content/congress.ts';
import { dailyPres, leavePres, pres, presMeetings, takePres, weeklyPres } from './president.ts';
import { isQuiet, isSeason } from './pace.ts';
import { clamp, normal, pick, roll } from './rng.ts';
import { holder, interrupt, learn, news, post, record, shiftOpinion, staffEffect } from './core.ts';
import { dailyProposals } from './proposals.ts';
import { dailyRace, weeklyRace } from './campaign.ts';
import { certify, finishNight, openNight } from './election.ts';
import { allotOffice, monthlyEconomy, monthlyFinance, openBudget, yearEnd } from './budget.ts';
import { monthlyProjects } from './projects.ts';
import { dailyHazard, dailyRecovery, monthlyReadiness } from './storm.ts';
import { dailyEffects, weeklyEvents } from './events.ts';
import { makePromises, monthlyAreas, settlePromises, weeklyOpinion } from './opinion.ts';
import { seasonRoutine, weeklyRoutine } from './routine.ts';
import { endOfficeStaff, inviteInnerCircle, openSeats, weeklyStaff } from './staffing.ts';
import { makeMember } from './world.ts';
import { personName } from './people.ts';
import { campaignHelp, standingHelp, stormHelp, weeklyHelp } from './assist.ts';
import { surface } from './agenda.ts';
import { dailyField, weeklyField } from './field.ts';
import { dailyMetro, hasMetro, leaveMetro, monthlyMetro, weeklyMetro } from './metro.ts';

import { dailyBackers } from './backers.ts';
import { dailyCast } from './cast.ts';
import { dailyTown } from './town.ts';
import { dailyGoals } from './goals.ts';
import { noteOffice, teaches } from './powers.ts';
import { dailyTwist, settleDaily } from './daily.ts';

export const PURSUITS: Record<PursuitId, { name: string; about: string; pay: number }> = {
  nonprofit: { name: 'Lead a local nonprofit', about: 'Builds trust and charm. Neighborhoods get to know you.', pay: 5_200 },
  consultant: { name: 'Work as a consultant', about: 'Builds negotiation and economic skill. Pays best.', pay: 11_500 },
  commentator: { name: 'Host a local radio hour', about: 'Builds speaking skill and name recognition.', pay: 4_000 },
  planning: { name: 'Volunteer on a neighborhood board', about: 'Builds administration skill. Unpaid.', pay: 0 },
};
/** Exactly one simulated day. Systems always run in this order. */
export function tick(s: GameState) {
  if (s.night && !s.night.finished) finishNight(s);
  s.day++;
  const { y, m, d, dow } = parts(s.day);
  certify(s); changeOffice(s);
  if (s.incoming && s.day >= s.incoming.start) { s.mayorName = s.incoming.name; s.incoming = null; }
  if (dow === 1) campaignHelp(s);
  dailyEffects(s); dailyField(s); dailyMetro(s); dailyCapitol(s); dailyGov(s); dailyUs(s); dailyPres(s); dailyRace(s); dailyProposals(s); dailyBackers(s); dailyHazard(s); dailyTwist(s); stormHelp(s); dailyRecovery(s); settlePromises(s);
  if (dow === 1) {
    s.player.attention = 4 + (s.office.id === 'mayor' ? 1 : desk(s) ? 2 : pres(s) ? presMeetings(s) : usMeetings(s)) + (staffEffect(s, 'chief-of-staff') > 0 ? 1 : 0);
    weeklyRace(s); weeklyField(s); weeklyMetro(s); weeklyPres(s); weeklyStaff(s); weeklyOpinion(s); weeklyEvents(s); weeklyRoutine(s); weeklyHelp(s);
    if (!s.race) s.player.energy = clamp(s.player.energy + 6, 0, 100);
    s.player.stress = clamp(s.player.stress + (pres(s) ? 0.8 : s.office.id === 'mayor' || desk(s) || usDesk(s) ? 0.5 : -1.2) + (s.race ? 0.8 : 0) - staffEffect(s, 'chief-of-staff') * 0.6 - (s.player.stress - 30) * 0.02, 0, 100);
  }
  if (d === 1) { if (m === 1) yearEnd(s); monthlyEconomy(s); monthlyFinance(s); monthlyAreas(s); monthlyReadiness(s); monthlyProjects(s); monthlyMetro(s); region(s); career(s); surface(s); if (m === 7 && s.office.id === 'mayor') openBudget(s); if (m === 1) councilTerms(s, y); }
  if (isSeason(m, d)) { if (isQuiet(s)) seasonRoutine(s); if (s.pace.held.length && s.office.id !== 'resident') s.interrupts.push({ id: `int-${s.nextId++}`, day: s.day, level: 'result', title: 'Season review', detail: `${s.pace.held.length} smaller ${s.pace.held.length === 1 ? 'thing' : 'things'} happened while you worked. None needed you right away.`, link: 'review' }); }
  dailyCast(s); dailyTown(s); standingHelp(s); openRace(s, y); noteOffice(s); dailyGoals(s); settleDaily(s);
}
function openRace(s: GameState, y: number) {
  const r = s.race;
  if (r && (s.day === r.primary || s.day === r.general)) openNight(s, r);
  // City elections go ahead whether or not you run.
  if (y % 4 === 3 && s.day === generalDay(y) && r?.office !== 'mayor') { const stays = s.office.id !== 'mayor' && roll(s.rng, 'world') < 0.6, name = stays ? s.mayorName : personName(s); const ev = record(s, { kind: 'election', title: `${name} wins the race for mayor`, importance: 2 }); news(s, 'ledger', ev.title, stays ? 'Voters gave the mayor another term.' : 'A new mayor takes office in January.', ev.id); s.incoming = { name, start: termStart(y + 1) }; }
}
function changeOffice(s: GameState) {
  const o = s.office;
  if (s.elected && s.day >= s.elected.start) {
    const { office } = s.elected, same = office === o.id; s.elected = null;
    // Someone who worked for you may be the one who takes over.
    const aide = !same && o.id === 'mayor' && !s.incoming ? ['chief-of-staff', 'communications', 'budget-adviser'].map((r) => holder(s, r)).find((p) => !!p && p.relationship > 0 && roll(s.rng, 'world') < 0.5) ?? null : null;
    if (!same && o.id === 'mayor') leaveMayor(s); if (!same) { leaveGov(s); leaveUs(s); leavePres(s); }
    if (office === 'council' && !same) s.council.splice(s.council.findIndex((c) => c.ward === null && c.nextElection % 4 === 1), 1);
    if (o.id === 'council' && !same) s.council.push(makeMember(s, 'At large', null, parts(s.day).y + 3));
    const fresh = !s.powers.held.includes(office as 'mayor'); s.office = { id: office, since: s.day, until: startDay(office, parts(s.day).y + (isCongress(office) ? usInfo(placeOf(s).state, office)!.every : isState(office) ? chamber(s, office)?.every ?? 2 : office === 'governor' ? govInfo(placeOf(s).state)!.every : 4)) };  if (office === 'governor') takeGov(s, same); if (isCongress(office)) takeUs(s, office); if (office === 'president') takePres(s, same); s.pursuit = null;
    record(s, { kind: 'career', title: `You take office: ${placeOf(s).offices[office]}`, importance: 3 }); s.careerLog.push({ day: s.day, text: `Sworn in: ${placeOf(s).offices[office]}` });
    makePromises(s, s.player.priorities, s.office.until! - 30);
    if (!same && o.id === 'mayor' && !s.incoming) { s.mayorName = aide?.name ?? personName(s); const ev = record(s, { kind: 'council', title: `The council appoints ${s.mayorName} as mayor`, detail: `You left for another office, so the council filled the rest of your term.${aide ? ' They used to work for you.' : ''}`, importance: 2 }); news(s, 'ledger', ev.title, ev.detail, ev.id); }
    if (office === 'mayor') { if (!same) takeOffice(s); s.mayorName = s.player.name; }
    interrupt(s, 'result', `You are sworn in: ${placeOf(s).offices[office]}`, `${office === 'mayor' ? 'Your transition briefing is ready.' : isCongress(office) ? 'Pick a committee, plan your weeks, and place your first projects at home.' : office === 'governor' ? `You lead ${placeOf(s).stateName} from ${placeOf(s).info.capital} now. Write a budget by February 15 and pick one big plan.` : office === 'president' ? same ? 'You know where the light switches are this time.' : 'The house is white, the desk is old, and the phone is already ringing. Name your cabinet and decide how to spend your weeks.' : isState(office) ? `Your desk is in ${placeOf(s).info.capital} now. ${s.mayorName} runs the city.` : 'Votes on your calendar will appear in your inbox.'}${fresh && teaches(office as 'mayor').length ? ` New abilities: ${teaches(office as 'mayor').join(', ')}.` : ''}${fresh && s.town ? office === 'mayor' ? ' You can build on the town map.' : isState(office) ? ' New things to build are open back home.' : '' : ''}`, office === 'president' ? (same ? 'pres-cabinet' : 'oath') : 'briefing');
  } else if (o.until !== null && s.day >= o.until) {
    if (o.id === 'mayor') leaveMayor(s); leaveGov(s); leaveUs(s); leavePres(s); if (o.id === 'council') s.council.push(makeMember(s, 'At large', null, parts(s.day).y + 3));
    s.careerLog.push({ day: s.day, text: `Left office: ${placeOf(s).offices[o.id]}` }); record(s, { kind: 'career', title: `Your term ends: ${placeOf(s).offices[o.id]}`, importance: 3 });
    s.office = { id: 'resident', since: s.day, until: null }; if (o.id === 'president') interrupt(s, 'result', 'You are a former president', 'The helicopter circled once so you could look. See what they will say about you, and pick a place for your library.', 'pres-legacy'); else interrupt(s, 'result', 'Your term has ended', 'Choose what to do next. The city keeps moving.', 'career');
  }
}
export function takeOffice(s: GameState) { allotOffice(s); openSeats(s); inviteInnerCircle(s); }
/** Finished steps stay on record. Anything still waiting is withdrawn, never carried out for you. */
function leaveMayor(s: GameState) {
  endOfficeStaff(s); for (const p of Object.values(s.proposals)) if (['pending', 'deferred', 'returned', 'approved', 'external', 'scheduled', 'blocked'].includes(p.status)) { p.status = 'withdrawn'; p.log.push({ day: s.day, status: 'withdrawn', note: 'You left office before it took effect.' }); }
  for (const p of Object.values(s.projects)) if (['negotiation', 'council'].includes(p.stage)) p.stage = 'failed';
  leaveMetro(s); s.policies = []; const left = s.finance.balances.office; if (left) { post(s, 'office', -left, 'Returned at end of term'); post(s, 'general', left, 'Unspent Mayor’s Office money'); }
}
function councilTerms(s: GameState, y: number) {
  s.council = s.council.map((c) => {
    if (c.nextElection !== y - 1) return c;
    if (roll(s.rng, 'world') < 0.7) return { ...c, nextElection: c.nextElection + 4 };
    const n = makeMember(s, c.seat, c.ward, c.nextElection + 4); news(s, 'ledger', `${n.name} joins the council`, `${n.name} replaces ${c.name} in the ${c.seat} seat.`); return n;
  });
}
/** The wider world moves on its own, and some of it reaches your town. */
function region(s: GameState) {
  if (!hasMetro(s)) { const recent = s.world.region.slice(0, 5).map((x) => x.note), r = pick(s.rng, 'world', placeOf(s).region.filter((x) => !recent.includes(x.note))); s.world.region.unshift({ ...r, day: s.day }); s.world.region.length = Math.min(24, s.world.region.length); }
  if (roll(s.rng, 'world') < 0.035 && !pres(s)) {
    const shocks = [
      { t: 'Shipping delays raise building costs', b: 'A port closure abroad slowed deliveries of steel and electrical parts. Local projects may cost more.', f: () => { s.economy.costIndex *= 1.025; s.economy.inflation += 0.004; } },
      { t: 'A foreign buyer cuts factory orders', b: 'New tariffs overseas reduced orders at regional plants.', f: () => { s.economy.growth -= 0.012; } },
      { t: 'Fuel prices fall', b: 'New supply abroad lowered fuel prices. Shoppers have a little more to spend.', f: () => { s.economy.growth += 0.007; s.economy.inflation -= 0.003; } },
      { t: 'New families arrive after a crisis abroad', b: 'Aid groups are helping refugee families settle in the region. Schools and landlords are adjusting.', f: () => { for (const a of s.areas) { const n = Math.round(a.pop * 0.0012); a.pop += n; } } },
    ];
    const k = pick(s.rng, 'world', shocks); k.f(); const ev = record(s, { kind: 'world', title: k.t, detail: k.b, importance: 2 }); news(s, 'prairie', k.t, k.b, ev.id);
  }
}
function career(s: GameState) {
  if (s.office.id === 'mayor') post(s, 'personal', payCash(s, 1_900), 'Mayor’s pay (estimate)'); else if (s.office.id === 'council') post(s, 'personal', payCash(s, 1_300), 'Council pay (estimate)'); else if (isState(s.office.id)) post(s, 'personal', 2_400, 'Legislative pay (estimate)'); else if (s.office.id === 'governor') post(s, 'personal', 7_800, 'Governor’s pay (estimate)'); else if (isCongress(s.office.id)) post(s, 'personal', 9_600, 'Congressional pay (estimate)'); else if (s.office.id === 'president') post(s, 'personal', 21_000, 'President’s pay (estimate)');
  const p = s.pursuit; if (!p || s.office.id !== 'resident') return;
  if (PURSUITS[p].pay) post(s, 'personal', PURSUITS[p].pay, PURSUITS[p].name);
  if (p === 'nonprofit') { learn(s, 'trust', 0.7); learn(s, 'charisma', 0.4); shiftOpinion(s, null, 0.006, 'Your nonprofit work'); }
  if (p === 'consultant') { learn(s, 'negotiation', 0.7); learn(s, 'economics', 0.6); }
  if (p === 'commentator') { learn(s, 'speaking', 0.8); shiftOpinion(s, null, normal(s.rng, 'world', 0.003, 0.01), 'Your radio show'); }
  if (p === 'planning') { learn(s, 'administration', 0.9); learn(s, 'trust', 0.2); }
}
