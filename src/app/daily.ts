import { dailySpec, dailyTown, KINDS, starText, TWISTS } from '../engine/daily.ts';
import type { GameState } from '../engine/types.ts';
import type { Town } from './places.ts';

/** Daily scores stay on this device. The first finish of a day is the one that counts. Later tries are practice. */
export interface DailyScore { score: number; best: number; tries: number }
const KEY = 'mandate-daily', two = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
/** The player's own calendar day. The engine never reads a clock, so the date is passed in. */
export const todayKey = () => iso(new Date());
export const sayDate = (k: string) => new Date(`${k}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export function scores(): Record<string, DailyScore> {
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, DailyScore>; return Object.fromEntries(Object.entries(o).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && [v?.score, v?.best, v?.tries].every((n) => typeof n === 'number' && Number.isFinite(n)))); } catch { return {}; }
}
export function keepScore(date: string, score: number) {
  const all = scores(), was = all[date]; all[date] = was ? { score: was.score, best: Math.max(was.best, score), tries: was.tries + 1 } : { score, best: score, tries: 1 };
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* The score still shows on this screen. */ }
}
/** Days in a row with a finished challenge, ending today or yesterday. */
export function streak(all: Record<string, DailyScore>, date: string): number {
  const back = (k: string) => { const d = new Date(`${k}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }; let k = all[date] ? date : back(date), n = 0; while (all[k]) { n++; k = back(k); } return n;
}
export const slotOf = (date: string) => `daily-${date}`;
export function describe(date: string, towns: Town[]) { const d = dailySpec(date), t = dailyTown(date, towns); return { ...d, town: t, title: `${KINDS[d.kind].title}: ${t.name}, ${t.state}`, twistName: TWISTS[d.twist].name, twistAbout: TWISTS[d.twist].about, about: KINDS[d.kind].about }; }
/** What the player may choose to copy and send. Nothing is sent by the game. */
export function shareText(s: GameState, score: number): string {
  const c = s.challenge!, at = location.protocol === 'https:' ? `\n${location.origin}${location.pathname}` : '';
  return `MANDATE daily challenge, ${sayDate(c.date)}\n${KINDS[c.kind].title} in ${s.place!.name}, ${s.place!.state}. Twist: ${TWISTS[c.twist].name.toLowerCase()}\n${score} of 1,000 ${starText(score)}${at}`;
}
