import type { GameState, Proposal } from './types.ts';
import { autoDay, coveredBy } from './authority.ts';
import { count, inbox, urgency } from './briefing.ts';
import { inPlay } from './agenda.ts';
import { batchable, problem } from './proposals.ts';
import { money } from './core.ts';
import { active, momentView, openMoment } from './field.ts';
import { canAct } from './metro.ts';
import { openScene, sceneView } from './cast.ts';
import { company, promiseText } from './backers.ts';
import { MEASURE } from './content/metro.ts';
import { subject, THEME } from './content/themes.ts';
import { POST_IDS } from './content/governor.ts';
import { alive, askOf, countPres, crewsFree, HOUSE_NEEDS, pres as white, SENATE_NEEDS, whyNoPres, workTip } from './president.ts';
import { POSTS_US, POST_US_IDS } from './content/president.ts';
import { canSettle, clockLeft, crisisDef, askText } from './world-stage.ts';
import { NATION_US } from './content/world.ts';
import { askPlan, canName, chamberName, chambers, countVotes, crewsLeft, desk, majorityOf, whyNoPlan } from './governor.ts';
import { billAsk, fedAskText, fedTip, FILE_BY as US_FILE_BY, inWashington, usDesk, usExpected, usNeeded, whyNoBill, whyNoFed, whyNoHold } from './congress.ts';
import { parts, toDay } from './calendar.ts';
import { adLimit, callBlock, canSpeak, debateNow, floorCount } from './run.ts';
import { BALLOT_BY, conventionDay, countDay } from './content/run.ts';
import { areaName } from './place.ts';
import { bargain, bench, expected, FILE_BY, inSession, needed, whyNotFile } from './capitol.ts';

/** One thing worth doing now. `auto` is the day the game will settle it if the player leaves it alone. */
export interface TodayItem { id: string; title: string; why: string; link: string; due: number | null; auto: number | null; score: number }
/** What needs the player, most pressing first. Reads the state and never changes it. */
export function today(s: GameState): TodayItem[] {
  if (s.retired || (s.night && !s.night.finished)) return [];
  const out: TodayItem[] = [], add = (x: Partial<TodayItem> & Pick<TodayItem, 'id' | 'title' | 'why' | 'link' | 'score'>) => out.push({ due: null, auto: null, ...x });
  const r = s.race, live = !!r && !r.candidates[0]!.eliminated && s.day < r.general;
  if (live && !s.assist.debates && r.debates.some((d) => !d.done && s.day >= d.day)) add({ id: 'debate', title: 'Walk on stage for the debate', why: 'Skipping it costs you credibility.', link: 'debate', due: s.day, score: 250 });
  const q = s.run, pres = r?.office === 'president' && !!q;
  if (pres) {
    if (!s.assist.debates && debateNow(s)?.rounds.length) add({ id: 'run-debate', title: 'Walk on stage for the debate', why: 'Three rounds, live. Your podium will be empty tomorrow.', link: 'run-debate', due: s.day + 1, score: 250 });
    if (canSpeak(s)) add({ id: 'run-speech', title: 'Give your convention speech', why: 'For many voters this is the first real look at you.', link: 'run-speech', due: conventionDay(q.year) + 3, score: 235 });
    if (q.stage === 'mate' && !q.mate) add({ id: 'run-mate', title: 'Choose a running mate', why: 'Wait too long and your staff picks the safe one.', link: 'run-mate', due: conventionDay(q.year), score: 95 });
    if (q.groups.length && s.player.attention > 0) { const c = floorCount(s); if (c.mine < c.needed * 1.05) add({ id: 'run-floor', title: q.stage === 'house' ? 'Find votes in the House' : 'Find votes for the convention', why: `About ${c.mine} of the ${c.needed} you need.`, link: 'run-floor', due: q.stage === 'house' ? countDay(q.year) : conventionDay(q.year), score: 120 }); }
    if (live && s.player.attention > 0) for (const g of q.gone) if (!g.backs && !callBlock(s, g.id)) { const c = r!.candidates.find((x) => x.id === g.id); if (c) add({ id: `call-${g.id}`, title: `Call ${c.name}`, why: 'They left the race, and their voters are looking for someone.', link: 'race', due: r!.phase === 'primary' ? g.day + 14 : null, score: 68 }); }
    if (live && q.ballots && !s.assist.ads && s.day <= BALLOT_BY(q.year)) { const n = Object.values(q.ballots).filter((x) => x >= 1).length; if (n < 51) add({ id: 'run-sign', title: 'Get on more ballots', why: `You are on ${n} of 51.`, link: 'race', due: BALLOT_BY(q.year), score: 70 }); }
    if (live && !s.assist.ads && !q.weekly && s.finance.balances.campaign > adLimit(s) / 4) add({ id: 'run-ads', title: 'Put your money to work', why: 'No ads are running, and rivals are on every screen.', link: 'race', score: 56 });
  }
  const m = openMoment(s); if (m) add({ id: m.id, title: momentView(s, m).title, why: 'It will not wait. Answer on the map.', link: 'map', due: m.expires, score: 240 });
  const sc = openScene(s); if (sc) { const v = sceneView(s, sc); add({ id: sc.id, title: v.title, why: `${v.person.name} is waiting for an answer.`, link: `scene:${sc.id}`, due: sc.expires, score: 160 }); }
  for (const o of s.backers.offers) add({ id: o.id, title: `Answer ${company(s, o.backer).name}`, why: `${money(o.amount)} for a promise to ${promiseText(s, o)}.`, link: `offer:${o.id}`, due: o.expires, score: 54 + Math.max(0, 20 - (o.expires - s.day)) });
  if (canAct(s)) {
    const g = s.metro, t = g.table, st = g.stadium;
    for (const p of g.prizes) if (p.status === 'open' && !p.passed && !p.offer && !p.proposalId) add({ id: p.id, title: `Make a pitch to ${p.name}`, why: `About ${p.jobs.toLocaleString('en-US')} jobs. Your neighbors are bidding.`, link: `prize:${p.id}`, due: p.closes, score: 52 + Math.max(0, 40 - (p.closes - s.day)) });
    if (t && t.vote === null && !s.assist.metro) add({ id: 'region', title: `Regional vote: ${MEASURE[t.measure]!.name.toLowerCase()}`, why: 'Say how you will vote, and talk to other mayors.', link: 'region', due: t.day, score: 50 + Math.max(0, 30 - (t.day - s.day)) });
    if (st?.stage === 'talks' && !st.terms && !st.authorized) add({ id: 'stadium', title: `The ${st.team} want a new home`, why: 'Bid for them, back a neighbor or stay out.', link: 'stadium', due: st.decides, score: 48 + Math.max(0, 40 - (st.decides - s.day)) });
  }
  const c = bench(s);
  if (c) {
    if (inSession(s) && !c.committee) add({ id: 'committee', title: 'Pick your committee', why: 'Bills on its subjects get a friendlier hearing.', link: 'capitol', due: c.opens + 14, score: 70 });
    if (!whyNotFile(s)) add({ id: 'file', title: c.filed ? 'File a second bill' : 'File a bill', why: c.filed ? 'You can carry two this session.' : 'This is how you leave a mark.', link: 'bill:new', due: c.opens + FILE_BY, score: c.filed ? 36 : 64 });
    for (const v of c.votes) if (!v.tally && v.aye === null) add({ id: v.id, title: `${v.owed ? 'You promised this vote' : 'Decide your vote'}: ${THEME[v.theme]!.name.toLowerCase()}`, why: 'Missing it costs you at home.', link: `floor:${v.id}`, due: v.day, score: 62 + Math.max(0, 20 - (v.day - s.day)) });
    for (const b of c.bills) if (['committee', 'floor'].includes(b.stage) && s.player.attention > 0 && expected(s, bargain(b), true) < needed(s) * 1.04) add({ id: b.id, title: `Find votes: ${THEME[b.theme]!.name.toLowerCase()}`, why: `You count about ${Math.round(expected(s, bargain(b), true))} of the ${needed(s)} you need.`, link: `bill:${b.id}`, due: b.day, score: 58 + Math.max(0, 20 - (b.day - s.day)) });
    if (c.budget && c.budget.won === null && !c.budget.ask) add({ id: 'state-budget', title: 'Ask for something for home', why: 'The state budget is being written.', link: 'state-budget', due: c.budget.day, score: 66 });
  }
  const g = desk(s);
  if (canName(s) && s.gov) { const n = POST_IDS.filter((k) => !s.gov!.posts[k].holder && !s.gov!.posts[k].named).length; if (n) add({ id: 'cabinet', title: n === 6 ? 'Name your cabinet' : `Fill ${n} cabinet ${n === 1 ? 'job' : 'jobs'}`, why: 'Empty jobs are run by weak stand-ins.', link: 'cabinet', score: 61 }); }
  if (g) {
    const d = g.disaster; if (d?.stage === 'response' && (!d.calls.includes('declare') || crewsLeft(d) > 0)) add({ id: 'disaster', title: d.calls.includes('declare') ? 'Send your remaining crews' : `Declare an emergency: ${d.kind.toLowerCase()}`, why: 'People are waiting for help.', link: 'disaster', due: d.ends, score: 230 }); if (d?.stage === 'rebuild' && !(d.aid && d.aid.won === null)) add({ id: 'rebuild', title: 'Decide who pays to rebuild', why: 'Towns are waiting to hear what the state will cover.', link: 'disaster', due: d.ends, score: 90 });
    if (g.book?.stage === 'draft') add({ id: 'state-book', title: 'Write the state budget', why: 'Miss the date and last year’s plan goes out again.', link: 'state-book', due: g.book.day - 73, score: 72 });
    if (!whyNoPlan(s)) add({ id: 'plan', title: 'Pick your big plan', why: 'You can push one a year. It is what people remember.', link: 'plan', due: g.opens + 60, score: 68 });
    for (const b of g.desk) if (!b.result) add({ id: b.id, title: `${b.owed ? 'You promised to sign' : 'Sign or veto'}: ${THEME[b.theme]!.name.toLowerCase()}`, why: 'It becomes law without you if you wait.', link: `desk:${b.id}`, due: b.day, score: 74 + Math.max(0, 10 - (b.day - s.day)) });
    if (g.plan?.stage === 'talks' && s.player.attention > 0) { const c = chambers(g).find((x) => countVotes(s, askPlan(g.plan!), x) < majorityOf(g, x) * 1.04); if (c) add({ id: 'plan-votes', title: 'Find votes for your big plan', why: `You count about ${Math.round(countVotes(s, askPlan(g.plan), c))} of the ${majorityOf(g, c)} you need in the ${chamberName(s, c)}.`, link: 'plan', due: g.plan.day, score: 60 + Math.max(0, 20 - (g.plan.day - s.day)) }); }
  }
  const u = usDesk(s);
  if (u) {
    const h = u.hearing, sp = u.spending, a = u.works.ask, t = fedTip(s);
    if (sp?.stage === 'shut' && !sp.stand) add({ id: 'us-shut', title: 'The government is shut down', why: 'Work on a deal, or stand with your side.', link: 'us-spend', score: 210 });
    if (!u.panel) add({ id: 'us-panel', title: 'Pick your committee', why: 'It decides your hearings and which bills come easier.', link: 'us-panel', due: s.office.since + 21, score: 76 });
    if (h) add({ id: h.id, title: 'Question a witness', why: 'Three questions, on camera.', link: 'hearing', due: h.day, score: 73 });
    if (sp?.stage === 'open' && !sp.press) add({ id: 'us-spend', title: 'Ask for projects back home', why: 'The yearly spending bill is being written.', link: 'us-spend', due: sp.day, score: 66 });
    for (const v of u.votes) if (!v.tally && v.aye === null) add({ id: v.id, title: `${v.owed ? 'You promised this vote' : 'Decide your vote'}: ${subject(v.theme)}`, why: whyNoHold(s, v) ? 'Missing it costs you at home.' : 'It is close. They need you, and they know it.', link: `us-vote:${v.id}`, due: v.day, score: 64 + Math.max(0, 20 - (v.day - s.day)) });
    if (!whyNoBill(s) && inWashington(s.day)) add({ id: 'us-bill', title: u.filed ? 'File a second bill' : 'File a bill in Congress', why: u.filed ? 'You can carry two a year.' : 'This is how a national law gets your name on it.', link: 'us-bill:new', due: toDay(parts(s.day).y, 1, 3) + US_FILE_BY, score: u.filed ? 34 : 60 });
    for (const b of u.bills) if (['committee', 'floor'].includes(b.stage) && s.player.attention > 0 && usExpected(s, billAsk(b)) < usNeeded(u) * 1.04) add({ id: b.id, title: `Find votes: ${subject(b.theme)}`, why: `You count about ${Math.round(usExpected(s, billAsk(b)))} of the ${usNeeded(u)} you need.`, link: `us-bill:${b.id}`, due: b.day, score: 58 + Math.max(0, 20 - (b.day - s.day)) });
    if (a && !whyNoFed(s, a.kind, a.areaId)) add({ id: 'us-ask', title: `The ${areaName(s, a.areaId)} region is asking`, why: fedAskText(s, a), link: 'us-works', due: a.due, score: 50 }); else if (t) add({ id: 'us-works', title: t.kind ? 'Start a project at home' : 'Finish a project at home', why: t.text, link: t.link ?? 'us-works', score: 46 });
  }
  const o = white(s);
  if (o) {
    const w = o.world, x = w.crisis?.stage === 'open' ? w.crisis : null, st = o.storm, empty = POST_US_IDS.filter((k) => !o.posts[k].holder && !o.posts[k].named).length, tip = workTip(s), left = clockLeft(s);
    if (st?.stage === 'response' && (!st.calls.includes('declare') || crewsFree(st) > 0)) add({ id: 'pres-storm', title: st.calls.includes('declare') ? 'Send your remaining crews' : `Declare an emergency: ${st.kind.toLowerCase()}`, why: 'People are waiting for help.', link: 'pres-storm', due: st.ends, score: 232 });
    if (x) add({ id: x.id, title: askText(s, crisisDef(x).title, x.nation, x.second), why: canSettle(x) ? 'They are ready to talk terms. You can end this.' : x.last.length ? 'You have acted this week. It moves again on its own clock.' : 'It gets worse each week you do nothing.', link: 'crisis', due: x.next, score: x.last.length && !canSettle(x) ? 78 : 225 });
    if (o.shut !== null) add({ id: 'pres-shut', title: 'The government is shut down', why: 'Make a deal, or hold your ground.', link: 'pres-book', score: 215 });
    if (w.mission && left !== null && w.mission.vote === 'none') add({ id: 'mission', title: 'Ask Congress about the mission', why: `${left} days left before the law brings everyone home.`, link: 'mission', due: s.day + left, score: 90 + Math.max(0, 60 - left) });
    if (empty) add({ id: 'pres-cabinet', title: empty === 6 ? 'Name your cabinet' : `Fill ${empty} cabinet ${empty === 1 ? 'job' : 'jobs'}`, why: 'Empty chairs make everything slower.', link: 'pres-cabinet', score: 82 });
    for (const k of POST_US_IDS) if (o.posts[k].trouble) add({ id: `pres-${k}`, title: `Trouble: ${o.posts[k].holder!.name}`, why: `The ${POSTS_US[k].name} is on every front page.`, link: `pres-post:${k}`, score: 86 });
    if (o.seat && !o.seat.named) add({ id: 'pres-court', title: 'Fill a seat on the Supreme Court', why: 'It lasts longer than anything else you do.', link: 'pres-court', score: 84 }); if (o.bank.slate.length) add({ id: 'pres-bank', title: 'Choose who runs the central bank', why: 'Name nobody, and the same person stays.', link: 'pres-bank', due: o.bank.until, score: 76 });
    if (o.book?.stage === 'draft') add({ id: 'pres-book', title: 'Write the national budget', why: 'Miss the date and last year’s numbers go over again.', link: 'pres-book', due: o.book.day, score: 72 });
    for (const m of o.mail) if (!m.call) add({ id: m.id, title: `Sign or veto: ${subject(m.theme)}`, why: 'It becomes law without you if you wait.', link: `pres-mail:${m.id}`, due: m.day, score: 80 + Math.max(0, 10 - (m.day - s.day)) });
    if (w.ask) add({ id: w.ask.id, title: `Answer ${w.nations[w.ask.nation]!.leader}`, why: `${NATION_US[w.ask.nation]!.name} is waiting on the line.`, link: 'world-ask', due: w.ask.due, score: 58 });
    for (const [id, n] of Object.entries(w.nations)) if (n.talk && n.talk.at >= 100) add({ id: `sign-${id}`, title: `Sign the deal with ${NATION_US[id]!.the}`, why: 'It is finished. Congress still has to agree.', link: `nation:${id}`, score: 66 });
    if (!whyNoPres(s)) add({ id: 'pres-bill', title: o.filed ? 'Ask Congress for a second law' : 'Ask Congress for a law', why: o.filed ? 'You can ask for two big things a year.' : 'This is what people remember.', link: 'pres-bill:new', due: toDay(parts(s.day).y, 8, 31), score: o.filed ? 34 : 62 });
    for (const b of o.bills) if (alive(b) && s.player.attention > 0) { const c = b.stage as 'house' | 'senate', need = c === 'house' ? HOUSE_NEEDS : SENATE_NEEDS, n = countPres(s, askOf(b), c); if (n < need * 1.04) add({ id: b.id, title: `Find votes: ${subject(b.theme)}`, why: `You count about ${Math.round(n)} of the ${need} you need in the ${c === 'house' ? 'House' : 'Senate'}.`, link: `pres-bill:${b.id}`, due: b.day, score: 60 + Math.max(0, 20 - (b.day - s.day)) }); }
    if (tip) add({ id: 'pres-work', title: 'Start a national project', why: `${money(o.works.left)} is waiting to be placed.`, link: 'us-map', score: 44 });
  } else if (s.pres && !s.pres.library && s.office.id === 'resident') add({ id: 'library', title: 'Choose a place for your library', why: 'Every former president gets one.', link: 'pres-legacy', score: 47 });
  const idle = active(s) && !s.assist.field ? s.field.units.filter((u) => !u.order && u.kind !== 'you').length : 0; if (idle) add({ id: 'teams', title: `${idle === 1 ? 'A team is' : `${idle} teams are`} waiting for orders`, why: `Send them to a ${pres || o ? 'state' : g || u ? 'region' : 'neighborhood'} on the map.`, link: 'map', score: 42 });
  for (const st of s.storms) if (s.office.id === 'mayor' && st.stage === 'response' && st.actions.length < 4) add({ id: st.id, title: `Lead the response: ${st.kind.toLowerCase()}`, why: `${4 - st.actions.length} first steps are still open to you.`, link: `storm:${st.id}`, due: st.day + 9, score: 200 });
  // Hires and small spending can be reviewed together, so each kind takes one line.
  const open = inbox(s).filter((p) => p.status !== 'deferred' && (s.alerts.auto || !coveredBy(s, p))), groups: [string, Proposal[], (n: number) => string][] = [
    ['hires', open.filter((p) => p.kind === 'appointment' && batchable(p) && !p.tagged), (n) => `Choose your team: ${n} recommendations`], ['small', open.filter((p) => p.kind === 'routine' && !p.tagged), (n) => `Small spending: ${n} requests`]];
  const grouped = new Set<string>();
  for (const [id, list, title] of groups) if (list.length > 1) { for (const p of list) grouped.add(p.id); const days = list.map((p) => autoDay(s, p)); add({ id, title: title(list.length), why: id === 'hires' ? 'Those jobs stay empty until you approve someone.' : 'Requests lapse if nobody answers.', link: 'batch', due: Math.min(...list.map((p) => p.due ?? Infinity)), auto: days.every((d) => d !== null) ? Math.max(...(days as number[])) : null, score: Math.max(...list.map((p) => urgency(s, p))) + (id === 'hires' ? 12 : 0) }); }
  for (const p of open) if (!grouped.has(p.id)) { const auto = autoDay(s, p), stuck = coveredBy(s, p) && p.kind !== 'decision' ? problem(s, p) : null; add({ id: p.id, title: p.title, why: stuck ? `The game could not settle this for you. ${stuck}` : p.oneTime ? `${money(p.oneTime)}. ${p.ifNothing}` : p.ifNothing, link: `proposal:${p.id}`, due: p.due, auto: stuck ? null : auto, score: urgency(s, p) + (p.kind === 'decision' ? 20 : 0) - (auto && !stuck ? 30 : 0) }); }
  if (s.office.id === 'mayor' && !s.assist.council) for (const p of Object.values(s.proposals)) if (p.status === 'external' && p.external && !p.external.vote && s.player.attention > 0 && count(s, p) < 4) add({ id: `vote-${p.id}`, title: `Find votes: ${p.title}`, why: `About ${count(s, p)} of the 4 votes you need. Meet with members before the vote.`, link: `proposal:${p.id}`, due: p.external.day, score: 60 + Math.max(0, 20 - (p.external.day - s.day)) });
  if (live && !pres && !s.assist.week && !r.plan.length) add({ id: 'week', title: 'Plan your campaign week', why: 'Nothing is scheduled, so rivals gain ground.', link: 'race', score: 90 });
  if (live && inPlay(s, r.office).length && !inPlay(s, r.office).some((x) => s.stances[x.theme])) add({ id: 'stance', title: 'Say where you stand', why: 'Voters are asking and you have not taken a position.', link: 'issues', score: 45 });
  if (s.office.id === 'resident' && !s.elected && !s.pursuit && (!r || r.candidates[0]!.eliminated)) add({ id: 'career', title: 'Choose your next step', why: 'You are out of office with no plans yet.', link: 'career', score: 40 });
  return out.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
}
/** Requests the game settled under the player's standing approval, newest first. */
export const decidedForYou = (s: GameState): Proposal[] => Object.values(s.proposals).filter((p) => p.approval && p.approval.actor !== 'player').sort((a, b) => b.approval!.day - a.approval!.day || (a.id < b.id ? 1 : -1));
