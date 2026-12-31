import { contests, forecast } from './run.ts';
import { conventionDay, countDay, MAJORITY, TO_WIN } from './content/run.ts';
import { inMajority, usDesk, usLive } from './congress.ts';
import { partyOf } from './capitol.ts';
import type { GameState, HistoryEvent, Proposal } from './types.ts';
import { areaName, placeOf } from './place.ts';
import { fmtDate, parts, toDay } from './calendar.ts';
import { holder, money, pct } from './core.ts';
import { isOpen } from './proposals.ts';
import { estimatedApproval, promiseProgress } from './opinion.ts';
import { rolesFor } from './content/roles.ts';
import { projectedRevenue, spending, debtService } from './budget.ts';
import { leaning } from './council.ts';
import { company, promiseText } from './backers.ts';
import { MEASURE } from './content/metro.ts';
import { THEME } from './content/themes.ts';
import { desk } from './governor.ts';
import { POST_IDS } from './content/governor.ts';
import { bargain, bench, billName, expected, FILE_BY, inSession, live, needed, otherName } from './capitol.ts';

export interface BriefItem { text: string; link?: string; tone?: 'good' | 'bad' | 'plain' }
export interface Briefing { by: string; acting: boolean; since: string; changed: BriefItem[]; matters: BriefItem[]; sign: BriefItem[]; wait: BriefItem[]; nothing: BriefItem[]; away: string | null }
export const inbox = (s: GameState): Proposal[] => Object.values(s.proposals).filter(isOpen).sort((a, b) => urgency(s, b) - urgency(s, a) || (a.id < b.id ? -1 : 1));
export const urgency = (s: GameState, p: Proposal) => (p.urgent ? 100 : 0) + (p.tagged ? 40 : 0) + Math.max(0, 40 - ((p.due ?? s.day + 90) - s.day)) + Math.log10(Math.max(1, p.oneTime + p.annual)) * 3 + (p.status === 'deferred' ? -30 : 0);
const line = (s: GameState, p: Proposal): BriefItem => ({ text: `${p.title}${p.due ? `. Due ${fmtDate(p.due)}` : ''}${p.oneTime ? `, ${money(p.oneTime)}` : p.annual ? `, ${money(p.annual)} a year` : ''}`, link: `proposal:${p.id}`, tone: p.urgent || (p.due ?? 1e9) - s.day < 7 ? 'bad' : 'plain' });

/** The five questions. Everything comes from saved facts. No language model is involved. */
export function briefing(s: GameState): Briefing {
  const chief = holder(s, 'chief-of-staff'), acting = !chief, by = s.office.id === 'mayor' ? chief?.name ?? s.clerkName : holder(s, 'campaign-manager')?.name ?? 'Your notes', since = s.lastBriefing, box = inbox(s);
  const ev = s.history.filter((e) => e.day >= since).sort((a, b) => b.importance - a.importance || b.day - a.day), ap = estimatedApproval(s), past = s.approvalHistory.filter((h) => h.day <= since).at(-1), now = s.approvalHistory.at(-1);
  const changed: BriefItem[] = ev.slice(0, 5).map((e) => ({ text: `${e.title}. ${e.detail}`.trim(), link: `event:${e.id}`, tone: 'plain' }));
  if (!changed.length) changed.push({ text: 'Nothing major since your last briefing.' });
  const matters: BriefItem[] = [];
  if (s.office.id === 'mayor') {
    const gap = projectedRevenue(s, s.finance.budget.mill) - spending(s.finance.budget) - debtService(s);
    matters.push({ text: gap >= 0 ? `The city is on track to take in ${money(gap)} more than it spends this year. Reserves are ${money(s.finance.balances.general)}.` : `The city is on track to spend ${money(-gap)} more than it takes in. Reserves of ${money(s.finance.balances.general)} cover it for now.`, link: 'budget', tone: gap < 0 ? 'bad' : 'good' });
    matters.push({ text: `About ${pct(ap.approve)} approve of your work and ${pct(ap.disapprove)} disapprove, give or take ${pct(ap.margin)}.${past && now && Math.abs(now.value - past.value) > 0.015 ? ` That is ${now.value > past.value ? 'up' : 'down'} since your last briefing.` : ''}`, link: 'opinion', tone: ap.approve > ap.disapprove ? 'good' : 'bad' });
    const weak = [...s.areas].sort((a, b) => a.stormwater - b.stormwater)[0]!; if (s.readiness < 50 && nearSeason(s)) matters.push({ text: `Storm season is close. Readiness is ${Math.round(s.readiness)} of 100 and drains are weakest in ${areaName(s, weak.id)}.`, link: 'map', tone: 'bad' });
    const vac = rolesFor('mayor', false).filter((r) => !s.seats[r.id]?.personId); if (vac.length) matters.push({ text: `${vac.length} of your positions ${vac.length === 1 ? 'is' : 'are'} vacant: ${vac.slice(0, 3).map((r) => r.title.toLowerCase()).join(', ')}${vac.length > 3 ? ' and others' : ''}.`, link: 'team', tone: 'bad' });
  } else if (desk(s) && !s.race) {
    const g = desk(s)!, open = g.desk.filter((b) => !b.result), n = POST_IDS.filter((k) => !g.posts[k].holder).length; if (g.disaster) matters.push({ text: `${g.disaster.kind} hit ${g.disaster.hits.map((h) => areaName(s, h.id)).join(' and ')}. ${g.disaster.stage === 'response' ? 'People are still waiting for help.' : 'Rebuilding has not been settled.'}`, link: 'disaster', tone: 'bad' });
    matters.push({ text: `The state has ${money(g.reserve)} in savings. ${s.day >= g.opens && s.day <= g.closes ? `The session runs until ${fmtDate(g.closes)}.` : `The next session opens ${fmtDate(g.opens)}.`}`, link: 'government' }); if (open.length) matters.push({ text: `${open.length} ${open.length === 1 ? 'bill is' : 'bills are'} waiting on your desk.`, link: `desk:${open[0]!.id}`, tone: 'bad' });
    if (n) matters.push({ text: `${n} of your 6 cabinet jobs ${n === 1 ? 'is' : 'are'} open.`, link: 'cabinet', tone: 'bad' }); matters.push({ text: `About ${pct(ap.approve)} of the state approve of your work and ${pct(ap.disapprove)} disapprove, give or take ${pct(ap.margin)}.`, link: 'opinion', tone: ap.approve > ap.disapprove ? 'good' : 'bad' });
  } else if (usDesk(s) && !s.race) {
    const c = usDesk(s)!, sp = c.spending, b = c.bills.filter(usLive); if (sp?.stage === 'shut') matters.push({ text: 'The government is shut down. It hurts everyone in Congress a little more each week.', link: 'us-spend', tone: 'bad' });
    matters.push({ text: `${partyOf(s) === null ? 'You belong to neither party.' : `Your party is in the ${inMajority(s) ? 'majority' : 'minority'}.`} ${b.length ? `You carry ${b.length} ${b.length === 1 ? 'bill' : 'bills'}.` : 'None of your bills is moving.'}`, link: 'congress' }); if (c.works.left > 0) matters.push({ text: `You have ${money(c.works.left)} in federal projects to place at home.`, link: 'us-works' });
    if (c.touch < 42) matters.push({ text: 'People at home say they never see you. Spend more weeks there.', link: 'congress', tone: 'bad' }); matters.push({ text: `About ${pct(ap.approve)} at home approve of your work and ${pct(ap.disapprove)} disapprove, give or take ${pct(ap.margin)}.`, link: 'opinion', tone: ap.approve > ap.disapprove ? 'good' : 'bad' });
  } else if (bench(s) && !s.race) {
    const c = bench(s)!, b = c.bills.filter(live); matters.push({ text: inSession(s) ? `The session runs until ${fmtDate(c.closes)}. ${b.length ? `You carry ${b.length} ${b.length === 1 ? 'bill' : 'bills'}.` : c.filed ? 'Your bills are settled.' : 'You have filed no bills.'}` : `The next session opens ${fmtDate(c.opens)}. This is the season to build trust with groups.`, link: 'government' }); for (const x of b.slice(0, 2)) if (x.stage === 'floor') matters.push({ text: `${billName(x)}. You count about ${Math.round(expected(s, bargain(x), true))} yes votes. You need ${needed(s)}.`, link: `bill:${x.id}` });
    matters.push({ text: `About ${pct(ap.approve)} at home approve of your work and ${pct(ap.disapprove)} disapprove, give or take ${pct(ap.margin)}. ${s.mayorName} is mayor.`, link: 'opinion', tone: ap.approve > ap.disapprove ? 'good' : 'bad' });
  } else if (s.race?.office === 'president' && s.run) {
    const q = s.run, r = s.race, going = s.day < r.general, next = contests(s).find((c) => c.day >= s.day && !q.contests.some((x) => x.day === c.day)), f = r.phase === 'general' ? forecast(s) : null;
    if (going) matters.push({ text: r.phase === 'primary' && next ? `${next.name}: ${next.day - s.day} days away. You have ${q.delegates.player ?? 0} of the ${MAJORITY.toLocaleString('en-US')} delegates you need.` : f ? `${r.general - s.day} days until the election. Public polls lean your way in states worth ${f.mine} of the ${TO_WIN} you need, and ${f.close} are close.` : 'The primaries are over and nobody has a majority.', link: 'race' });
    matters.push({ text: `The campaign has ${money(s.finance.balances.campaign)} and offices in ${Object.keys(q.offices).length} states.`, link: 'race' });
  } else if (s.race) { const r = s.race, next = r.phase === 'primary' ? r.primary! : r.general, p = r.polls.at(-1); matters.push({ text: `${next - s.day} days until the ${r.phase === 'primary' ? 'primary. The top two advance' : 'general election'}.`, link: 'race' }); matters.push({ text: `The campaign has ${money(s.finance.balances.campaign)} and ${r.candidates[0]!.volunteers} volunteers.`, link: 'race' }); matters.push({ text: p ? `Your last poll had you at ${pct(p.shares.player ?? 0)}, give or take ${pct(p.margin)}.` : 'You have no poll yet. You are guessing where you stand.', link: 'race' }); }
  else matters.push({ text: 'You are a private citizen. Your next move is up to you.', link: 'career' });
  const urgent = box.filter((p) => p.urgent || (p.due ?? 1e9) - s.day <= 14), later = box.filter((p) => !urgent.includes(p));
  const proposed = Object.values(s.proposals).filter((p) => p.status === 'external' && p.external).map((p): BriefItem => ({ text: `${p.title}. The council votes ${fmtDate(p.external!.day)}. You count ${count(s, p)} likely yes votes, including yours. Four are needed.`, link: `proposal:${p.id}` }));
  return {
    by, acting: acting && s.office.id === 'mayor', since: fmtDate(since), changed, matters, sign: urgent.length ? urgent.slice(0, 5).map((p) => line(s, p)) : [{ text: 'Nothing needs your signature right now.' }], wait: [...later.slice(0, 5).map((p) => line(s, p)), ...proposed.slice(0, 3)].concat(!later.length && !proposed.length ? [{ text: 'Nothing else is waiting.' }] : []),
    nothing: urgent.length ? urgent.slice(0, 4).map((p) => ({ text: `${p.title}: ${p.ifNothing}`, link: `proposal:${p.id}` })) : [{ text: s.race ? 'Your weekly plan repeats and rivals keep campaigning.' : desk(s) ? 'State agencies keep running. Bills you ignore become law, and no request is ever approved for you.' : usDesk(s) ? 'Congress keeps voting, with or without you. Nobody casts your vote for you.' : 'City departments keep running. No request is ever approved for you.' }],
    away: s.day - since > 45 ? `It has been ${s.day - since} game days since you last read a briefing.` : null,
  };
}
/** From two months before storm season until its second month. */
const nearSeason = (s: GameState) => { const f = placeOf(s).storm.months[0]!, m = parts(s.day).m; return [-2, -1, 0, 1].some((d) => ((f + d + 11) % 12) + 1 === m); };
export const count = (s: GameState, p: Proposal) => 1 + s.council.filter((m) => leaning(s, m, p).score > 0.08).length;

export const QUESTIONS = ['What are my most important decisions?', 'Which projects are over budget?', 'Why did approval change?', 'What could go wrong with my projects?', 'Which advisers disagree?', 'Am I keeping my promises?'] as const;
export function answer(s: GameState, q: (typeof QUESTIONS)[number]): BriefItem[] {
  const projects = Object.values(s.projects).filter((p) => p.stage !== 'failed');
  switch (q) {
    case QUESTIONS[0]: { const b = inbox(s).slice(0, 5); return b.length ? b.map((p) => line(s, p)) : [{ text: 'Your inbox is empty.' }]; }
    case QUESTIONS[1]: { const o = projects.filter((p) => p.overrun > 0.005); return o.length ? o.map((p) => ({ text: `${p.name} is ${Math.round(p.overrun * 100)}% over. It now costs ${money(p.budget)}.`, link: `project:${p.id}`, tone: 'bad' as const })) : [{ text: projects.some((p) => p.started) ? 'No project is over budget.' : 'No project has started yet.' }]; }
    case QUESTIONS[2]: { const m = new Map<string, { d: number; c: string | null }>(); for (const x of s.opinionShifts) if (x.day > s.day - 90) { const y = m.get(x.label) ?? { d: 0, c: x.causeId }; y.d += x.delta; m.set(x.label, y); } const l = [...m].sort((a, b) => Math.abs(b[1].d) - Math.abs(a[1].d)).slice(0, 6); return l.length ? [{ text: 'Largest estimated causes over 90 days. Daily life in each neighborhood also matters.' }, ...l.map(([k, v]) => ({ text: `${k}: ${v.d > 0 ? 'helped' : 'hurt'} ${Math.abs(v.d) > 0.03 ? 'a lot' : Math.abs(v.d) > 0.01 ? 'some' : 'a little'}`, tone: v.d > 0 ? 'good' as const : 'bad' as const, ...(v.c ? { link: `event:${v.c}` } : {}) }))] : [{ text: 'No single event stands out in the last 90 days.' }]; }
    case QUESTIONS[3]: { const l = projects.filter((p) => ['negotiation', 'council', 'design', 'construction'].includes(p.stage)); return l.length ? l.map((p) => { const pr = p.proposalId ? s.proposals[p.proposalId] : null; return { text: `${p.name}: ${pr?.risks[0] ?? 'Terms are not final, so costs could still move.'}`, link: `project:${p.id}` }; }) : [{ text: 'You have no active projects.' }]; }
    case QUESTIONS[4]: { const l = inbox(s).filter((p) => p.dissent.length); return l.length ? l.slice(0, 6).map((p) => ({ text: `${p.title}: ${p.dissent[0]}`, link: `proposal:${p.id}` })) : [{ text: 'No one has objected to anything in your inbox.' }]; }
    default: { const deals = s.backers.deals.filter((d) => d.status !== 'void').slice(-8).map((d): BriefItem => ({ text: `To ${company(s, d.backer).name}: ${promiseText(s, d)}. ${d.status === 'kept' ? 'Kept.' : d.status === 'broken' ? 'Broken.' : d.status === 'called' ? 'They are waiting.' : 'Not due yet.'}`, link: `deal:${d.id}`, tone: d.status === 'kept' ? 'good' : d.status === 'broken' ? 'bad' : 'plain' })); return s.promises.length || deals.length ? [...s.promises.map((p) => ({ text: `${p.text}: ${p.status === 'open' ? `${Math.max(0, Math.round(promiseProgress(s, p) * 100))}% of the way` : p.status}`, tone: p.status === 'kept' ? 'good' as const : p.status === 'broken' ? 'bad' as const : 'plain' as const })), ...deals] : [{ text: 'You have not made any promises in office yet.' }]; }
  }
}
/** Walks back from one event to what caused it, as far as anyone could know. */
export function why(s: GameState, id: string): HistoryEvent[] {
  const out: HistoryEvent[] = [], seen = new Set<string>(); let next = [id];
  while (next.length && out.length < 12) { const ids: string[] = next; next = []; for (const i of ids) { if (seen.has(i)) continue; seen.add(i); const e = s.history.find((x) => x.id === i), p = Object.hasOwn(s.proposals, i) ? s.proposals[i] : undefined; if (e) { out.push(e); next.push(...e.causes); } else if (p?.causeId) next.push(p.causeId); } }
  return out;
}
export function important(s: GameState): { date: number; text: string }[] {
  const y = parts(s.day).y, out: { date: number; text: string }[] = [];
  if (s.race?.office === 'president' && s.run) { const q = s.run, next = contests(s).find((c) => c.day >= s.day && !q.contests.some((x) => x.day === c.day)); if (s.race.phase === 'primary' && next) out.push({ date: next.day, text: next.name }); for (const d of q.debates) if (!d.done && d.day >= s.day) out.push({ date: d.day, text: 'Debate' }); if (conventionDay(q.year) >= s.day) out.push({ date: conventionDay(q.year), text: 'Convention' }); if (s.race.general >= s.day) out.push({ date: s.race.general, text: 'Election day' }); if (q.stage === 'house') out.push({ date: countDay(q.year), text: 'The House votes' }); } else if (s.race) { if (s.race.phase === 'primary' && s.race.primary) out.push({ date: s.race.primary, text: 'Primary' }); out.push({ date: s.race.general, text: 'General election' }); for (const d of s.race.debates) if (!d.done && d.day >= s.day) out.push({ date: d.day, text: 'Debate' }); }
  for (const p of Object.values(s.proposals)) if (p.status === 'external' && p.external) out.push({ date: p.external.day, text: `Council vote: ${p.title}` });
  if (s.office.id === 'mayor') { if (s.metro.table) out.push({ date: s.metro.table.day, text: `Regional vote: ${MEASURE[s.metro.table.measure]!.name}` }); for (const p of s.metro.prizes) if (p.status === 'open' && !p.passed) out.push({ date: p.closes, text: `${p.name} chooses a city` }); if (s.metro.stadium?.stage === 'talks') out.push({ date: s.metro.stadium.decides, text: `The ${s.metro.stadium.team} choose a home` }); }
  if (s.office.id === 'mayor') out.push({ date: s.day <= toDay(y, 7, 1) ? toDay(y, 7, 1) : toDay(y + 1, 7, 1), text: 'City budget arrives' });
  const c = bench(s); if (c) { if (s.day < c.opens) out.push({ date: c.opens, text: 'The session opens' }); else { if (c.filed < 2 && s.day <= c.opens + FILE_BY) out.push({ date: c.opens + FILE_BY, text: 'Last day to file a bill' }); out.push({ date: c.closes, text: 'The session closes' }); } for (const b of c.bills) if (live(b)) out.push({ date: b.day, text: `${b.stage === 'floor' ? 'Floor vote' : b.stage === 'committee' ? 'Committee vote' : b.stage === 'other' ? `The ${otherName(s)} decides` : 'The governor decides'}: ${THEME[b.theme]!.name}` }); for (const v of c.votes) if (!v.tally) out.push({ date: v.day, text: `Floor vote: ${THEME[v.theme]!.name}` }); if (c.budget && c.budget.won === null) out.push({ date: c.budget.day, text: 'The state budget is settled' }); }
  const u = usDesk(s); if (u) { for (const v of u.votes) if (!v.tally) out.push({ date: v.day, text: `Vote: ${THEME[v.theme]!.name}` }); for (const b of u.bills) if (usLive(b)) out.push({ date: b.day, text: `${b.stage === 'committee' ? 'Committee vote' : b.stage === 'floor' ? 'Floor vote on your bill' : b.stage === 'other' ? 'The other chamber decides' : 'The president decides'}: ${THEME[b.theme]!.name}` }); if (u.hearing) out.push({ date: u.hearing.day, text: 'Your committee hearing' }); if (u.spending?.stage === 'open') out.push({ date: u.spending.day, text: 'The spending bill is due' }); }
  const g = desk(s); if (g) { if (s.day < g.opens) out.push({ date: g.opens, text: 'The session opens' }); else { if (!g.plans && s.day <= g.opens + 60) out.push({ date: g.opens + 60, text: 'Last day to start a big plan' }); out.push({ date: g.closes, text: 'The session closes' }); } if (g.book?.stage === 'draft') out.push({ date: toDay(g.book.year, 2, 15), text: 'Your state budget is due' }); if (g.book?.stage === 'sent') out.push({ date: g.book.day, text: 'Lawmakers vote on the budget' }); if (g.plan?.stage === 'talks') out.push({ date: g.plan.day, text: 'Lawmakers vote on your big plan' }); for (const b of g.desk) if (!b.result) out.push({ date: b.day, text: `Answer the bill on ${THEME[b.theme]!.name.toLowerCase()}` }); for (const p of Object.values(g.posts)) if (p.named) { out.push({ date: p.named.day, text: 'Vote on your cabinet pick' }); break; } }
  if (s.elected) out.push({ date: s.elected.start, text: 'You take office' }); else if (s.office.until) out.push({ date: s.office.until, text: 'Your term ends' });
  return out.filter((x) => x.date >= s.day).sort((a, b) => a.date - b.date);
}
