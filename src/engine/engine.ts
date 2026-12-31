import { answerScene, callCast } from './cast.ts';
import { buildWork, moreWorks, nameWork } from './works.ts';
import { addTo, answerAsk, askExtra, build as buildWorks, clear as clearWorks, nameIt, pledge as pledgeWorks, setOrder } from './town.ts';
import type { Actor, Command, GameState, Result } from './types.ts';
import { cash, payCash, placeOf } from './place.ts';
import { EngineError } from './types.ts';
import { money, holder } from './core.ts';
import { tick, PURSUITS } from './tick.ts';
import * as P from './proposals.ts';
import * as S from './staffing.ts';
import { meet } from './council.ts';
import { act } from './storm.ts';
import { drop, offer, openProject, projectOf, submitProject } from './projects.ts';
import { spending } from './budget.ts';
import { debate, openings, poll, setAds, setPlan, startRace, withdraw } from './campaign.ts';
import { advanceNight, speak } from './election.ts';
import { templateOf } from './events.ts';
import { takeStance } from './agenda.ts';
import { setAssist } from './assist.ts';
import { assertPlayer } from './authority.ts';
import { answerMoment, deal, giveOrder, recall } from './field.ts';
import * as M from './metro.ts';
import * as C from './capitol.ts';
import * as G from './governor.ts';
import * as R from './run.ts';
import * as U from './congress.ts';
import * as O from './president.ts';
import * as W from './world-stage.ts';
import { checkGoals, goalKind, swapGoal } from './goals.ts';
import { usePower } from './powers.ts';
import * as B from './backers.ts';
import { settleDaily } from './daily.ts';
import { offerStadium, submitStadium } from './stadium.ts';

/** The only way to change a game. Works on a copy and returns it only if everything succeeds. */
export function run(state: GameState, cmd: Command, actor: Actor = 'player'): Result {
  const s = structuredClone(state);
  try { const message = dispatch(s, cmd, actor); if (goalKind(s) === s.goals.kind) checkGoals(s); settleDaily(s); return { ok: true, message, state: s }; }
  catch (e) { if (e instanceof EngineError) return { ok: false, state, error: e.message, code: e.code }; throw e; }
}
const STOP = (s: GameState, before: number) => s.interrupts.some((i) => i.day === s.day && Number(i.id.split('-')[1]) >= before && (i.level === 'urgent' ? s.alerts.urgent : i.level === 'expiring' ? s.alerts.expiring : i.level === 'emergency' ? s.alerts.emergencies : i.level === 'auto' ? s.alerts.auto : i.level === 'notice' || i.level === 'moment' ? s.alerts.notices : s.alerts.elections));

function dispatch(s: GameState, c: Command, actor: Actor): string {
  assertPlayer(actor, 'This command');
  if (s.retired && !['time.advance', 'interrupt.clear', 'briefing.read', 'alerts.set', 'night.advance', 'metro.survey', 'pace.read'].includes(c.type)) throw new EngineError('unauthorized', 'You have retired. You can still watch the city.');
  switch (c.type) {
    case 'time.advance': {
      if (!Number.isInteger(c.days) || c.days < 1 || c.days > 366) throw new EngineError('invalid', 'Pick between 1 and 366 days.');
      if (s.night && !s.night.finished) throw new EngineError('invalid', 'Finish election night first.'); if (s.challenge?.result) throw new EngineError('unavailable', 'This challenge is over.');
      for (let i = 0; i < c.days; i++) { const mark = s.nextId; tick(s); if (c.untilInterrupt && (STOP(s, mark) || (s.night && !s.night.finished))) break; if (s.night && !s.night.finished) break; if (s.challenge?.result) break; }
      return '';
    }
    case 'interrupt.clear': s.interrupts = s.interrupts.filter((i) => i.id !== c.id); return '';
    case 'briefing.read': s.lastBriefing = s.day; return '';
    case 'alerts.set': { const k = ['urgent', 'expiring', 'elections', 'emergencies', 'notices', 'auto'] as const; if (k.some((x) => typeof c.alerts[x] !== 'boolean')) throw new EngineError('invalid', 'Alert settings are incomplete.'); s.alerts = { ...c.alerts }; return 'Alert settings saved.'; }

    case 'assist.set': return setAssist(s, c.assist);
    case 'proposal.approve': { const p = P.approve(s, actor, c.id, c.rev, c.reason); return p.status === 'external' ? `Approved. The council votes on it next.` : 'Approved.'; }
    case 'proposal.reject': {
      const p = P.get(s, c.id); if (!P.isOpen(p)) throw new EngineError('stale', 'This request is no longer waiting for you.');
      P.close(s, p, 'rejected', 'player', c.reason || 'You said no.'); if (p.payload.kind === 'appointment') S.rejectAppointment(s, p, p.payload);
      const pr = projectOf(s, p); if (pr && pr.stage === 'council') { pr.stage = 'negotiation'; pr.proposalId = null; }
      return p.kind === 'appointment' ? 'Rejected. The position stays vacant until you choose someone.' : 'Rejected.';
    }
    case 'proposal.defer': { const p = P.get(s, c.id); if (!P.isOpen(p)) throw new EngineError('stale', 'This request is no longer waiting for you.'); if (!Number.isInteger(c.days) || c.days < 1 || c.days > 60) throw new EngineError('invalid', 'Defer by 1 to 60 days.'); P.setStatus(s, p, 'deferred', `You set it aside for ${c.days} days`); P.audit(s, p, 'deferred', actor, 'Your decision', 'Deferring is not approval'); if (!p.urgent && p.due !== null && p.kind !== 'decision' && p.kind !== 'budget') p.due = Math.max(p.due, s.day + c.days + 7); return `Set aside. ${p.due !== null ? 'It still has a deadline, and nothing happens unless you approve it.' : ''}`; }
    case 'proposal.return': { const p = P.get(s, c.id); if (!P.isOpen(p)) throw new EngineError('stale', 'This request is no longer waiting for you.'); P.setStatus(s, p, 'returned', 'Sent back for changes'); P.audit(s, p, 'returned', actor, 'Your decision', 'Sent back to staff'); return 'Sent back. Change the terms or choose another option, then approve.'; }
    case 'proposal.tag': { const p = P.get(s, c.id); p.tagged = !p.tagged; return p.tagged ? 'Reserved for you. Staff cannot approve it.' : 'No longer reserved.'; }
    case 'proposal.modify': return modify(s, c);
    case 'proposal.opinion': {
      const p = P.get(s, c.id); if (!P.isOpen(p)) throw new EngineError('stale', 'This request is no longer waiting for you.'); if (p.evidence.some((e) => e.startsWith('Second opinion'))) throw new EngineError('limit', 'You already have a second opinion.'); if (s.player.attention < 1) throw new EngineError('limit', 'You have no meetings left this week. They reset on Monday.');
      s.player.attention--; const who = holder(s, p.kind === 'project' ? 'planning-adviser' : p.kind === 'emergency' ? 'emergency-adviser' : 'budget-adviser') ?? holder(s, 'chief-of-staff'), share = (p.oneTime + p.annual) / s.finance.balances.general;
      p.evidence.push(`Second opinion from ${who?.name ?? 'an outside reviewer'}: ${p.kind === 'appointment' ? (p.payload.kind === 'appointment' && s.people[p.payload.personId]!.confidence < 0.7 ? 'interview this person before deciding.' : 'the record supports this choice.') : share > 0.15 ? `this uses ${Math.round(share * 100)}% of reserves. Consider a smaller size.` : 'the cost is manageable. Watch the schedule.'}`); return 'A second opinion was added to the evidence.';
    }
    case 'batch.approve': { const l = P.approveBatch(s, actor, c.items, { annual: c.expectedAnnual, oneTime: c.expectedOneTime }, c.confirm); return `${l.length} approved. Everything you left out is still waiting.`; }

    case 'staff.autofill': { const r = S.autofill(s, c.roleIds); return `${r.made} recommendation${r.made === 1 ? '' : 's'} added to your inbox. Nobody is hired until you approve.${r.none.length ? ` No candidates for: ${r.none.join(', ')}.` : ''}`; }
    case 'staff.select': return `${S.select(s, actor, c.roleId, c.personId, c.salary, c.interim).title} is ready for your approval.`;
    case 'staff.interview': return S.interview(s, c.personId);
    case 'staff.priority': { const seat = s.seats[c.roleId]; if (!seat || !Object.hasOwn(S.PRIORITY_TEXT, c.priority)) throw new EngineError('invalid', 'That position is not open to you.'); seat.priority = c.priority; return `Staff will look for ${S.PRIORITY_TEXT[c.priority]}.`; }
    case 'staff.reopen': return S.reopen(s, c.roleId);
    case 'staff.dismiss': return S.dismiss(s, actor, c.roleId);
    case 'staff.raise': return S.raise(s, actor, c.roleId, c.salary);
    case 'delegation.set': {
      if (s.office.id !== 'mayor') throw new EngineError('unauthorized', 'Only the mayor can delegate this.');
      if (!['grants', 'studies', 'events'].includes(c.category) || !['personal', 'recommend', 'delegate'].includes(c.mode)) throw new EngineError('unauthorized', 'Only routine Mayor’s Office spending can be delegated. Appointments, budgets, projects and emergencies always need you.');
      if (![c.perItem, c.per90Days, c.maxRisk, c.days].every((x) => Number.isInteger(x) && x >= 0) || c.perItem > Math.max(25_000, payCash(s, 25_000)) || c.per90Days > Math.max(75_000, payCash(s, 75_000)) || c.maxRisk > 60 || c.days < 1 || c.days > 365) throw new EngineError('invalid', 'Limits can be up to $25,000 each, $75,000 per 90 days, risk 60 and one year.');
      s.assist.spending = false; s.policies = s.policies.filter((p) => p.category !== c.category); s.policies.push({ id: `policy-${s.nextId++}`, category: c.category, mode: c.mode, perItem: c.perItem, per90Days: c.per90Days, maxRisk: c.maxRisk, expires: s.day + c.days, createdBy: actor });
      return c.mode === 'delegate' ? `Staff may approve ${c.category} up to ${money(c.perItem)} each. You can take this back at any time.` : 'Staff will bring these to you.';
    }
    case 'council.meet': return meet(s, c.memberId, c.proposalId ? P.get(s, c.proposalId) : null, c.approach);
    case 'project.open': return openProject(s, c.terms).lastReply;
    case 'project.offer': return offer(s, c.projectId, c.terms);
    case 'project.submit': return submitProject(s, c.projectId);
    case 'project.drop': return drop(s, c.projectId);
    case 'budget.revise': { const p = Object.values(s.proposals).find((x) => x.kind === 'budget' && (P.isOpen(x) || x.status === 'external')); if (!p) throw new EngineError('invalid', 'There is no budget to revise right now. One arrives each July.'); return modify(s, { type: 'proposal.modify', id: p.id, payload: { kind: 'budget', draft: c.draft } }); }
    case 'storm.act': return act(s, c.stormId, c.action);

    case 'field.order': return giveOrder(s, c.unitId, c.areaId, c.order);
    case 'field.recall': return recall(s, c.unitId);
    case 'field.deal': return deal(s);
    case 'moment.answer': return answerMoment(s, c.id, c.choice);
    case 'cast.answer': return answerScene(s, c.id, c.choice);
    case 'cast.call': return callCast(s, c.who);
    case 'town.build': return buildWorks(s, c.kind, c.areaId, c.slot);
    case 'town.add': return addTo(s, c.id);
    case 'town.clear': return clearWorks(s, c.id);
    case 'town.name': return nameIt(s, c.id, c.name);
    case 'town.order': return setOrder(s, c.order, c.on);
    case 'town.answer': return answerAsk(s, c.promise);
    case 'town.pledge': return pledgeWorks(s, c.kind, c.areaId);
    case 'town.extra': return askExtra(s);
    case 'goal.swap': return swapGoal(s, c.id);
    case 'power.use': return usePower(s, c.id, c.target);

    case 'backer.accept': return B.acceptOffer(s, c.id, c.style);
    case 'backer.push': return B.pushOffer(s, c.id);
    case 'backer.decline': return B.declineOffer(s, c.id, c.loud);
    case 'backer.meet': return B.courtBacker(s, c.id);
    case 'deal.cross': return B.crossDeal(s, c.id);

    case 'metro.survey': return M.survey(s, c.towns, c.lines);
    case 'metro.send': return M.sendEnvoy(s, c.unitId, c.cityId, c.task);
    case 'metro.bid': return M.bid(s, c.prizeId, c.offer);
    case 'metro.pass': return M.pass(s, c.prizeId);
    case 'metro.table': return M.propose(s, c.measure);
    case 'metro.lobby': return M.lobby(s, c.cityId, c.approach);
    case 'metro.vote': return M.vote(s, c.aye);
    case 'metro.run': return M.run(s, c.running);
    case 'metro.stadium': return offerStadium(s, c.terms);
    case 'metro.stadium-submit': return submitStadium(s);

    case 'race.file': { const o = openings(s).find((x) => x.office === c.office); if (!o?.eligible) throw new EngineError('unauthorized', o?.why || 'You cannot enter that race.'); if (s.interrupts.length) s.interrupts = s.interrupts.filter((i) => i.link !== 'career'); startRace(s, c.office, o.year); s.careerLog.push({ day: s.day, text: `Ran for ${o.title}, ${o.year}` }); return `You are in the race: ${o.title}.`; }
    case 'race.plan': setPlan(s, c.plan); s.assist.week = false; return 'Plan saved. It repeats each week until you change it.';
    case 'race.ads': setAds(s, c.areaId, c.weekly); s.assist.ads = false; return 'Ad plan saved.';
    case 'race.poll': { const p = poll(s, c.sample); return `Poll finished. You are at ${Math.round((p.shares.player ?? 0) * 100)}%, give or take ${Math.round(p.margin * 100)} points.`; }
    case 'race.debate': return debate(s, c.approach);
    case 'race.stance': return takeStance(s, c.theme, c.approach);
    case 'run.office': return R.openOffice(s, c.areaId);
    case 'run.ads': { const said = R.setRunAds(s, c.targets, c.weekly); s.assist.ads = false; return said; }
    case 'run.rhythm': { const said = R.setRunRhythm(s, c.id); s.assist.week = false; return said; }
    case 'run.leader': return R.courtLeader(s, c.areaId);
    case 'run.dinner': return R.donorDinner(s);
    case 'run.sign': return R.buySignatures(s, c.areaId);
    case 'run.call': return R.callRival(s, c.id, c.job);
    case 'run.debate': return R.answerDebate(s, c.way);
    case 'run.check': return R.checkMate(s, c.id);
    case 'run.mate': return R.pickMate(s, c.id);
    case 'run.speech': return R.giveSpeech(s, c.id);
    case 'run.group': return R.meetGroup(s, c.id, c.job);
    case 'race.withdraw': withdraw(s); return 'You left the race.';
    case 'pace.set': if (typeof c.quiet !== 'boolean') throw new EngineError('invalid', 'Turn this on or off.'); s.pace.quiet = c.quiet; return c.quiet ? 'In quiet stretches, small news now waits for one review each season.' : 'Every notice will reach you as it happens.';
    case 'pace.read': s.pace.held = []; s.interrupts = s.interrupts.filter((i) => i.link !== 'review'); return '';
    case 'capitol.committee': return C.chooseCommittee(s, c.id);
    case 'capitol.file': return C.fileBill(s, c.theme, c.approach, c.extras);
    case 'capitol.amend': return C.amend(s, c.billId, c.extras);
    case 'capitol.share': return C.shareCredit(s, c.billId, c.blocId);
    case 'capitol.meet': return C.meetBloc(s, c.blocId, c.billId, c.approach);
    case 'capitol.push': return C.pushOn(s, c.billId, c.to);
    case 'capitol.drop': return C.dropBill(s, c.billId);
    case 'capitol.vote': return C.castVote(s, c.voteId, c.aye);
    case 'capitol.ask': return C.askFor(s, c.ask, c.press);
    case 'gov.name': return G.namePost(s, c.post, c.id);
    case 'gov.dismiss': return G.dismissPost(s, c.post);
    case 'gov.plan': return G.startPlan(s, c.theme, c.approach, c.extras);
    case 'gov.amend': return G.amendPlan(s, c.extras);
    case 'gov.tour': return G.tour(s, c.areaId);
    case 'gov.meet': return G.meetGroup(s, c.blocId, c.on, c.approach);
    case 'gov.budget': return G.sendBudget(s, c.levels, c.tax);
    case 'gov.bill': return G.answerBill(s, c.billId, c.call);
    case 'gov.crews': return G.sendCrews(s, c.areaId, c.crews);
    case 'gov.call': return G.disasterCall(s, c.call);
    case 'gov.rebuild': return G.rebuild(s, c.share);
    case 'gov.build': return buildWork(s, c.kind, c.areaId, c.slot);
    case 'gov.ribbon': return nameWork(s, c.id, c.name);
    case 'gov.more': return moreWorks(s);
    case 'pres.rhythm': return O.setPresRhythm(s, c.id);
    case 'pres.vice': return O.setVice(s, c.task);
    case 'pres.name': return O.nameUs(s, c.post, c.id);
    case 'pres.fire': return O.fireUs(s, c.post);
    case 'pres.stand': return O.standBy(s, c.post);
    case 'pres.file': return O.filePres(s, c.theme, c.approach, c.extras);
    case 'pres.amend': return O.amendPres(s, c.billId, c.extras);
    case 'pres.share': return O.sharePres(s, c.billId, c.blocId);
    case 'pres.tour': return O.tourPres(s, c.billId, c.areaId);
    case 'pres.drop': return O.dropPres(s, c.billId);
    case 'pres.meet': return O.meetPres(s, c.blocId, c.on, c.approach);
    case 'pres.mail': return O.answerMail(s, c.id, c.call);
    case 'pres.order': return O.orderUs(s, c.id, c.on);
    case 'pres.budget': return O.sendBook(s, c.levels, c.tax);
    case 'pres.shut': return O.endShut(s, c.way);
    case 'pres.judge': return O.nameJudge(s, c.id);
    case 'pres.bank': return O.bankTalk(s, c.way);
    case 'pres.chair': return O.nameChair(s, c.id);
    case 'pres.crews': return O.crewsTo(s, c.areaId, c.crews);
    case 'pres.storm': return O.stormCall(s, c.call);
    case 'pres.build': return O.buildUs(s, c.kind, c.areaId, c.slot);
    case 'pres.ribbon': return O.ribbonUs(s, c.id, c.name);
    case 'pres.library': return O.chooseLibrary(s, c.id);
    case 'world.call': return W.callLeader(s, c.nation);
    case 'world.visit': return W.visit(s, c.nation);
    case 'world.talks': return W.openTalks(s, c.nation, c.deal);
    case 'world.press': return W.pressTalks(s, c.nation);
    case 'world.sign': return W.signDeal(s, c.nation);
    case 'world.tariff': return W.setTariff(s, c.nation, c.level);
    case 'world.sanction': return W.setSanction(s, c.nation, c.on);
    case 'world.aid': return W.setAid(s, c.nation, c.on);
    case 'world.answer': return W.answerAsk(s, c.yes);
    case 'world.act': return W.actCrisis(s, c.way, c.target, c.sure);
    case 'world.mission': return W.runMission(s, c.way, c.sure);
    case 'us.panel': return U.choosePanel(s, c.id);
    case 'us.rhythm': return U.setRhythm(s, c.id);
    case 'us.file': return U.fileUs(s, c.theme, c.approach, c.extras);
    case 'us.amend': return U.amendUs(s, c.billId, c.extras);
    case 'us.share': return U.shareUs(s, c.billId, c.blocId);
    case 'us.meet': return U.meetUs(s, c.blocId, c.billId, c.approach);
    case 'us.push': return U.pushUs(s, c.billId, c.to);
    case 'us.drop': return U.dropUs(s, c.billId);
    case 'us.vote': return U.castUs(s, c.voteId, c.aye);
    case 'us.there': return U.beThere(s, c.voteId);
    case 'us.hold': return U.holdOut(s, c.voteId);
    case 'us.spend': return U.askSpending(s, c.press);
    case 'us.stand': return U.standShut(s, c.stand);
    case 'us.ask': return U.askWitness(s, c.way);
    case 'us.party': return U.raiseForParty(s);
    case 'us.build': return U.buildFed(s, c.kind, c.areaId, c.slot);
    case 'us.grow': return U.growFed(s, c.id);
    case 'us.ribbon': return U.nameFed(s, c.id, c.name);
    case 'night.advance': advanceNight(s, c.minutes); return '';
    case 'night.speech': return speak(s);
    case 'career.pursue': if (s.office.id !== 'resident') throw new EngineError('unauthorized', 'You already hold an office.'); if (c.pursuit !== null && !Object.hasOwn(PURSUITS, c.pursuit)) throw new EngineError('invalid', 'Pick one of the listed paths.'); s.pursuit = c.pursuit; s.careerLog.push({ day: s.day, text: c.pursuit ? PURSUITS[c.pursuit].name : 'Took time away' }); return c.pursuit ? `New chapter: ${PURSUITS[c.pursuit].name.toLowerCase()}.` : 'You are taking time away.';
    case 'career.retire': if (s.office.id !== 'resident' || (s.race && !s.race.candidates[0]!.eliminated)) throw new EngineError('invalid', 'Finish your term and any campaign first.'); s.retired = true; s.careerLog.push({ day: s.day, text: 'Retired from public life' }); return 'You retired. You can keep watching the city.';
    default: throw new EngineError('invalid', 'The game does not know that action.');
  }
}
function modify(s: GameState, c: Extract<Command, { type: 'proposal.modify' }>): string {
  const p = P.get(s, c.id), next = c.payload; if (next.kind !== p.payload.kind) throw new EngineError('invalid', 'That does not match this request.');
  if (!['pending', 'deferred', 'returned', 'external', 'blocked'].includes(p.status)) throw new EngineError('stale', 'This request can no longer be changed.');
  const pay = p.payload;
  if (pay.kind === 'appointment') return S.renegotiate(s, p, pay, next);
  if (pay.kind === 'budget' && next.kind === 'budget') {
    if (next.draft.fy !== pay.draft.fy) throw new EngineError('invalid', 'The budget year cannot change.');
    P.revise(s, p, structuredClone(next), { oneTime: 0, annual: spending(next.draft) - spending(s.finance.budget), summary: `Your revision spends ${money(spending(next.draft))} at ${next.draft.mill.toFixed(2)} mills.` }, 'You revised the budget'); const why = P.problem(s, p); if (why) throw new EngineError('invalid', why); return 'Budget revised. Approve it to send it to the council.';
  }
  if (pay.kind === 'emergency' && next.kind === 'emergency') {
    if (next.stormId !== pay.stormId || !Number.isInteger(next.amount) || next.amount < cash(s, 100_000) || next.amount > 25_000_000 * Math.max(1, placeOf(s).scale) || !['reserves', 'bonds'].includes(next.source)) throw new EngineError('invalid', placeOf(s).olathe ? 'Choose between $100,000 and $25 million.' : `Choose between ${money(cash(s, 100_000))} and ${money(25_000_000 * Math.max(1, placeOf(s).scale))}.`);
    P.revise(s, p, { ...next }, { oneTime: next.amount, annual: 0, summary: `Your version: ${money(next.amount)} from ${next.source === 'bonds' ? 'seven-year recovery notes' : 'reserves'}.` }, 'You changed the amount or source'); p.source = next.source === 'bonds' ? 'Seven-year recovery notes' : 'General fund reserves'; return 'Request changed. Approve it to send it to the council.';
  }
  if (pay.kind === 'decision' && next.kind === 'decision') {
    const o = templateOf(pay.templateId, s)?.options.find((x) => x.id === next.choice); if (!o) throw new EngineError('invalid', 'Pick one of the options.');
    P.revise(s, p, { ...pay, choice: o.id }, { oneTime: (o.office ?? 0) + (o.general ?? 0), annual: 0 }, `You chose: ${o.label}`); p.source = o.general ? 'General fund, needs a council vote' : o.office ? 'Mayor’s Office budget' : 'No cost'; return `Selected: ${o.label}. Confirm to go ahead.`;
  }
  if (pay.kind === 'metro') throw new EngineError('invalid', 'Change this from the metro map, where you can see what it does.');
  if (pay.kind === 'project') throw new EngineError('invalid', 'Change project terms in the negotiation, so your partner can respond.');
  throw new EngineError('invalid', 'This request cannot be changed. Reject it or ask for another.');
}
