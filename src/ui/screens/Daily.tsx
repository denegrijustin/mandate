import { useEffect, useState } from 'react';
import { closeAll, open, playDaily, quit, resumeDaily, say, useGame } from '../../app/store.ts';
import { describe, sayDate, scores, shareText, slotOf, streak, todayKey } from '../../app/daily.ts';
import { list } from '../../app/storage.ts';
import type { UsData } from '../../app/places.ts';
import { GOALS_FOR_ALL, KINDS, PARTS, starText, stars, TWISTS } from '../../engine/daily.ts';
import { fmtDate } from '../../engine/calendar.ts';
import { Btn, Facts, Meter, Section, Sheet } from '../kit.tsx';
import '../../goals.css';

/** The title page's invitation to today's game. */
export function DailyCard({ us }: { us: UsData | null }) {
  const [date] = useState(todayKey), [going, setGoing] = useState(false), [busy, setBusy] = useState(false), done = scores()[date], run = streak(scores(), date);
  useEffect(() => { list().then((l) => setGoing(l.some((x) => x.key === slotOf(date)))).catch(() => {}); }, [date]);
  if (!us) return null; const d = describe(date, us.towns), go = (f: () => Promise<void>) => { setBusy(true); void f().finally(() => setBusy(false)); };
  return <section className="daily-card" aria-label="Daily challenge"><p className="small">Daily challenge, {sayDate(date)}{run > 1 ? `. ${run} days in a row` : ''}</p><h2>{d.title}</h2><p>{d.about} <b>{d.twistName}:</b> {d.twistAbout[0]!.toLowerCase() + d.twistAbout.slice(1)}</p>
    {done ? <><p><b>{done.score} of 1,000</b> <span aria-label={`${stars(done.score)} of 3 stars`}>{starText(done.score)}</span>{done.best > done.score ? `. Best in practice: ${done.best}` : ''}</p><Btn block disabled={busy} onClick={() => go(() => playDaily(date))}>Play again for practice</Btn></>
      : going ? <Btn kind="gold" block disabled={busy} onClick={() => go(() => resumeDaily(date))}>Continue today’s challenge</Btn> : <Btn kind="gold" block disabled={busy} onClick={() => go(() => playDaily(date))}>Play today’s challenge</Btn>}
    <p className="small">Everyone gets the same town today. Your score stays on this device.</p></section>;
}
/** A reminder at the top of the Office while a challenge runs. */
export function DailyNote() {
  const s = useGame(), c = s.challenge; if (!c) return null; const d = Math.max(0, c.end - s.day);
  return <div className="note" role="status"><p><b>Daily challenge: {KINDS[c.kind].title.toLowerCase()}.</b> {c.result ? `Finished with ${c.result.score} points.` : d ? `${d} day${d === 1 ? '' : 's'} left.` : s.night?.finished ? 'The votes are in. Advance one day to see your score.' : 'The vote is today.'}</p><Btn onClick={() => open('daily')} style={{ marginTop: '.5rem' }}>{c.result ? 'See your score' : 'How scoring works'}</Btn></div>;
}
export function DailySheet() {
  const s = useGame(), c = s.challenge, [busy, setBusy] = useState(false); if (!c) return <Sheet title="Daily challenge"><p>This career is not a daily challenge. Find today’s on the title screen.</p></Sheet>;
  const r = c.result, all = scores(), kept = all[c.date], practice = !!r && !!kept && kept.tries > 1, run = streak(all, todayKey());
  if (!r) return <Sheet title="Daily challenge"><div><h1>{KINDS[c.kind].title}</h1><p>{KINDS[c.kind].about}</p></div><p className="note"><b>{TWISTS[c.twist].name}.</b> {TWISTS[c.twist].about}</p><Facts items={[['Ends', fmtDate(c.end)], ['Goals met so far', `${s.goals.met}`]]} />
    <Section title="How you score"><ul className="rows">{PARTS[c.kind].map((p) => <li key={p.id}><span className="grow">{p.label}{p.id === 'goals' ? `, ${GOALS_FOR_ALL[c.kind]} for full points` : ''}</span><b className="num">{p.of}</b></li>)}</ul></Section><p className="soft">The first finish of the day counts. After that you can replay it for practice. Only one copy is saved, so choices stand.</p></Sheet>;
  return <Sheet title="Your score" foot={<div className="actions"><Btn kind="gold" onClick={() => void navigator.clipboard.writeText(shareText(s, r.score)).then(() => say('Copied. Paste it anywhere to compare.')).catch(() => say('This browser did not allow copying.', true))}>Copy result</Btn><Btn disabled={busy} onClick={() => { setBusy(true); void playDaily(c.date).finally(() => setBusy(false)); }}>Play it again</Btn><Btn onClick={() => { closeAll(); void quit(); }}>Back to title</Btn></div>}>
    <div className="daily-score"><p aria-label={`${stars(r.score)} of 3 stars`}>{starText(r.score)}</p><h1>{r.score} <small>of 1,000</small></h1><p>{KINDS[c.kind].title} in {s.place!.name}, {s.place!.state}. {sayDate(c.date)}.</p></div>
    {practice && <p className="note">This was practice. Your score for the day is {kept!.score}, and your best try is {kept!.best}.</p>}{run > 1 && <p><b>{run} days in a row.</b></p>}
    <ul className="goals">{r.parts.map((p) => <li className="goal" key={p.label}><span className="goal-top"><b className="grow">{p.label}</b><span className="num">{p.points} of {p.of}</span></span><Meter value={p.points / p.of} label={p.label} /></li>)}</ul>
    <p className="soft">Compare with someone who played the same day. The town, the rivals and the first morning are the same for everyone.</p></Sheet>;
}
