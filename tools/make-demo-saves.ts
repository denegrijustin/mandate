// Builds the two demonstration saves by playing the game through ordinary commands. Nothing about the outcome is stored.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createCareer } from '../src/engine/world.ts';
import { SAMPLE } from '../src/engine/sample.ts';
import { attempt, congressWeek, must, playDays, presidentWeek, pushProject } from '../src/engine/bot.ts';
import { inbox } from '../src/engine/briefing.ts';
import { toFile } from '../src/engine/save.ts';
import { fedTip, whyNoBill } from '../src/engine/congress.ts';
import { fmtDate } from '../src/engine/calendar.ts';
import { forecast } from '../src/engine/run.ts';
import { alive } from '../src/engine/president.ts';
import { liveCrisis } from '../src/engine/world-stage.ts';
import type { GameState } from '../src/engine/types.ts';

/** The evening before a council vote on a downtown district. Meetings are still available, so the result can go either way. */
export function beforeVote(seed = 'demo-vote-9'): GameState {
  let s = createCareer({ ...SAMPLE, seed, start: 'office' });
  s = playDays(s, 60, { projects: false });
  s = pushProject(s, 'mixed-use', 'downtown');
  const p = inbox(s).find((x) => x.kind === 'project'); if (!p) throw new Error('No project reached the inbox.');
  s = must(s, { type: 'proposal.approve', id: p.id, rev: p.rev });
  const day = s.proposals[p.id]!.external!.day; while (s.day < day - 1) s = must(s, { type: 'time.advance', days: 1, untilInterrupt: false });
  for (const i of s.interrupts) s = must(s, { type: 'interrupt.clear', id: i.id });
  return s;
}
/** A new mayor's hiring slate: some approved, one rejected, the rest waiting. */
export function partialSlate(): GameState {
  let s = createCareer({ ...SAMPLE, seed: 'demo-slate', start: 'office' });
  s = must(s, { type: 'staff.autofill' });
  const by = (r: string) => inbox(s).find((p) => p.payload.kind === 'appointment' && p.payload.roleId === r)!;
  const chief = by('chief-of-staff'); if (chief.payload.kind === 'appointment') s = must(s, { type: 'staff.interview', personId: chief.payload.personId });
  for (const r of ['chief-of-staff', 'budget-adviser']) { const p = by(r); s = must(s, { type: 'proposal.approve', id: p.id, rev: p.rev }); }
  s = must(s, { type: 'proposal.reject', id: by('planning-adviser').id });
  for (const i of s.interrupts) s = attempt(s, { type: 'interrupt.clear', id: i.id });
  return s;
}
/** Almost two years in: a team wants a stadium, an employer is choosing a city and mayors are about to vote. */
export function inTheMetro(seed = 'demo-metro'): GameState {
  let s = createCareer({ ...SAMPLE, seed, start: 'office' }); s = playDays(s, s.metro.stadium!.talks - s.day + 6, { metro: true, projects: false });
  while (!(s.metro.table && s.metro.table.vote === null && s.metro.prizes.some((p) => p.status === 'open' && !p.offer)) && s.metro.stadium!.decides - s.day > 60) s = playDays(s, 1, { metro: false, projects: false });
  for (const i of s.interrupts) s = must(s, { type: 'interrupt.clear', id: i.id }); return s;
}
/** Five years of building: cranes, a few finished corners and somebody at the door. */
export function builtTown(seed = 'demo-town'): GameState {
  let s = createCareer({ ...SAMPLE, seed, start: 'office' }); s = playDays(s, 365 * 5, { town: true, projects: false }); while (!(s.office.id === 'mayor' && s.town!.ask && !s.town!.ask.promised && s.town!.built.some((b) => !b.open)) && s.day - s.startDay < 365 * 7) s = playDays(s, 1, { projects: false });
  for (const i of s.interrupts) s = must(s, { type: 'interrupt.clear', id: i.id }); return s;
}
/** Your first term in the House: a hearing, a vote you have not decided and project money to place. */
export function inCongress(seed = 'demo-congress'): GameState {
  let s = createCareer({ ...SAMPLE, seed, start: 'office', office: 'us-house', party: 'Republican' }); const ready = () => !!s.congress!.hearing && s.congress!.votes.some((v) => !v.tally && v.aye === null) && !!fedTip(s)?.kind && !whyNoBill(s);
  for (let w = 0; w < 90 && !(w > 4 && ready()); w++) { s = congressWeek(s, false); for (let d = 0; d < 7 && !(w > 4 && ready()); d++) s = must(s, { type: 'time.advance', days: 1, untilInterrupt: false }); }
  for (const i of s.interrupts) s = must(s, { type: 'interrupt.clear', id: i.id }); return s;
}
/** Three weeks before a presidential election that could go either way. */
export function lastWeeks(seed = 'demo-president'): GameState {
  for (let i = 0; i < 24; i++) {
    let s = createCareer({ ...SAMPLE, seed: `${seed}-${i}`, start: 'campaign', office: 'president', party: 'Republican' });
    while (s.run!.stage !== 'lost' && s.race!.general - s.day > 21) s = playDays(s, 1, { run: false, capitol: false }); if (s.run!.stage === 'lost') continue;
    const f = forecast(s); if (Math.max(f.mine, f.theirs) >= 270 || f.mine < 170) continue;
    for (const x of s.interrupts) s = must(s, { type: 'interrupt.clear', id: x.id }); return s;
  } throw new Error('No close race for president turned up.');
}
/** Your first year in the White House, with a crisis abroad and Congress still thinking about your bill. */
export function inTheOval(seed = 'demo-white-house'): GameState {
  for (let i = 0; i < 12; i++) {
    let s = createCareer({ ...SAMPLE, seed: `${seed}-${i}`, start: 'office', office: 'president', party: 'Republican' }); const ready = () => !!liveCrisis(s) && s.pres!.bills.some(alive);
    for (let w = 0; w < 60 && !(w > 6 && ready()); w++) { if (!liveCrisis(s)) s = presidentWeek(s); for (let d = 0; d < 7 && !(w > 6 && ready()); d++) s = must(s, { type: 'time.advance', days: 1, untilInterrupt: false }); }
    if (!ready() || s.pres!.world.mission) continue; for (const x of s.interrupts) s = must(s, { type: 'interrupt.clear', id: x.id }); return s;
  } throw new Error('No busy week in the White House turned up.');
}
export const DEMOS = [
  { id: 'before-the-vote', label: 'Demo: the night before a council vote', make: () => beforeVote() },
  { id: 'half-hired', label: 'Demo: a half-approved hiring slate', make: partialSlate },
  { id: 'metro', label: 'Demo: the stadium talks begin', make: () => inTheMetro() },
  { id: 'town', label: 'Demo: a town you built', make: () => builtTown() },
  { id: 'congress', label: 'Demo: a week in Congress', make: () => inCongress() },
  { id: 'white-house', label: 'Demo: a crisis in the White House', make: () => inTheOval() },
  { id: 'president', label: 'Demo: three weeks to election day', make: () => lastWeeks() },
];
if (import.meta.main) {
  mkdirSync('static/demos', { recursive: true });
  for (const d of DEMOS) { const a = JSON.stringify(toFile(d.make(), d.label)); if (a !== JSON.stringify(toFile(d.make(), d.label))) throw new Error(`${d.id} is not deterministic`); writeFileSync(`static/demos/${d.id}.json`, a); console.log(d.id, fmtDate(JSON.parse(a).savedDay), `${Math.round(a.length / 1024)} KB, identical on a second build`); }
}
