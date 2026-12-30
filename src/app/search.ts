import type { Headline } from '../engine/types.ts';
import type { Found } from '../engine/agenda.ts';
import { LEVEL_IDS, sort } from '../engine/agenda.ts';
import { read, searches, validAsk, type Ask, type Level } from './issue-query.ts';

export type Stage = 'waiting' | 'looking' | 'done' | 'failed' | 'skipped';
export interface Search { stages: Record<Level, Stage>; found: Found }
const GAP = 5_600, PATIENCE = 14_000;
/** The news service allows about one question every five seconds. */
let last = 0; const pause = (ms: number, stop: AbortSignal) => new Promise<void>((ok, no) => { const t = setTimeout(ok, Math.max(0, ms)); stop.addEventListener('abort', () => { clearTimeout(t); no(new Error('stopped')); }, { once: true }); });
async function get(url: string, stop: AbortSignal): Promise<string> { const r = await fetch(url, { signal: AbortSignal.any([stop, AbortSignal.timeout(PATIENCE)]), credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(`status ${r.status}`); return r.text(); }
/** The hosted copy can ask its own server first, which remembers recent answers. */
const relay = (a: Ask) => (location.pathname.startsWith('/mandate/') ? `./api/issues?${new URLSearchParams({ ...a })}` : null);
async function ask(a: Ask, stop: AbortSignal): Promise<Headline[]> {
  const via = relay(a); if (via) try { const j = JSON.parse(await get(via, stop)) as { articles?: unknown }; if (Array.isArray(j.articles)) return read(JSON.stringify(j), a); } catch (e) { if (stop.aborted) throw e; }
  let got: Headline[] = [], worked = false;
  for (const url of searches(a)) {
    for (let tries = 0; tries < 2; tries++) { await pause(last + GAP - Date.now(), stop); last = Date.now(); try { got = [...got, ...read(await get(url, stop), a)]; worked = true; break; } catch (e) { if (stop.aborted) throw e; } }
    if (sort(got, a.level).length >= 4) break;
  }
  if (!worked) throw new Error('No answer'); return got;
}
/** One search per career, at the start: the town, then its state, then the country. Reports after each step. */
export async function lookUp(place: { name: string; county: string; state: string }, today: string, stop: AbortSignal, tell: (s: Search) => void) {
  const s: Search = { stages: { local: 'waiting', state: 'waiting', federal: 'waiting' }, found: { at: today, headlines: { local: [], state: [], federal: [] } } }, show = () => tell({ stages: { ...s.stages }, found: { at: today, headlines: { ...s.found.headlines } } });
  for (const level of LEVEL_IDS) {
    s.stages[level] = 'looking'; show(); const a = validAsk({ level, place: place.name, county: place.county, state: place.state });
    try { if (!a || !navigator.onLine) throw new Error('offline'); s.found.headlines[level] = await ask(a, stop); s.stages[level] = 'done'; } catch { if (stop.aborted) return; s.stages[level] = 'failed'; } show();
  }
}
