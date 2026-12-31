import { bench, inSession } from '../engine/capitol.ts';
import { useSyncExternalStore } from 'react';
import type { Command, GameState } from '../engine/types.ts';
import { run } from '../engine/engine.ts';
import { createCareer, restartOptions } from '../engine/world.ts';
import { wide } from '../engine/governor.ts';
import { fmtDate } from '../engine/calendar.ts';
import { openMoment, momentView, racing } from '../engine/field.ts';
import { play } from './sound.ts';
import { loadUs, metroById, metroOf, seedOf } from './places.ts';
import { autosave, load, put, storageMessage } from './storage.ts';
import { createDaily, dailyTown } from '../engine/daily.ts';
import { keepScore, slotOf } from './daily.ts';
import { forget } from './clock.ts';

export type Tab = 'office' | 'map' | 'government' | 'politics' | 'world';
export interface Toast { id: number; text: string; bad: boolean }
export interface Prefs { contrast: boolean; motion: boolean; text: number; sound: boolean }
export interface App { game: GameState | null; tab: Tab; stack: string[]; speed: number; toast: Toast | null; saveError: string | null; mapView: 'auto' | 'town' | 'state' | 'city' | 'metro' | 'capitol' | 'nation' | 'country'; prefs: Prefs; updateReady: boolean; /** Opens the title on the new career form. */ fresh: boolean }
const PREF = 'mandate-prefs';
function prefs(): Prefs { try { return { contrast: false, motion: false, text: 1, sound: true, ...JSON.parse(localStorage.getItem(PREF) ?? '{}') }; } catch { return { contrast: false, motion: false, text: 1, sound: true }; } }
let app: App = { game: null, tab: 'office', stack: [], speed: 0, toast: null, saveError: null, mapView: 'auto', prefs: prefs(), updateReady: false, fresh: false };
const subs = new Set<() => void>();
export const getApp = () => app;
export function set(p: Partial<App>) { app = { ...app, ...p }; subs.forEach((f) => f()); }
export const useApp = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getApp);
export const useGame = () => useApp().game!;

let toastId = 0;
export function say(text: string, bad = false) { if (!text) return; const id = ++toastId; set({ toast: { id, text, bad } }); setTimeout(() => { if (app.toast?.id === id) set({ toast: null }); }, bad ? 7000 : 5000); }
let timer: ReturnType<typeof setTimeout> | null = null, saving: Promise<void> = Promise.resolve();
export function saveNow(): Promise<void> {
  if (timer) { clearTimeout(timer); timer = null; } const g = app.game; if (!g) return Promise.resolve();
  saving = saving.then(() => autosave(g)).then(() => { if (app.saveError) set({ saveError: null }); }).catch((e) => set({ saveError: storageMessage(e) })); return saving;
}
const saveSoon = () => { timer ??= setTimeout(() => void saveNow(), 1200); };

/** Sends a command to the engine. Returns true when it was accepted. */
export function send(cmd: Command, quiet = false): boolean {
  if (!app.game) return false; const before = app.game, r = run(before, cmd);
  if (!r.ok) { say(r.error, true); return false; }
  set({ game: r.state }); if (!quiet) say(r.message); cheer(before, r.state); saveSoon(); return true;
}
/** Marks a goal reached and a challenge finished, whatever the player was doing at the time. */
function cheer(before: GameState, now: GameState) {
  const won = now.history.slice(before.history.length).filter((e) => e.kind === 'goal'); if (won.length) { play('good'); say(`${won.map((e) => e.title).join('. ')}. ${won.length > 1 ? `You now have ${now.powers.clout} clout.` : won[0]!.detail}`); }
  if (now.town && now.office.id === 'mayor' && before.office.id !== 'mayor') set({ mapView: 'town', tab: 'map' });
  const c = now.challenge; if (c?.result && !before.challenge?.result) { keepScore(c.date, c.result.score); set({ speed: 0, stack: ['daily'], toast: null }); play('called'); }
}
/** Sends an order from the live map, with the sound that goes with it. */
export function command(cmd: Command): boolean {
  const old = app.game?.field.log[0]?.id, ok = send(cmd); if (!ok) { play('bad'); return false; }
  const p = app.game!.field.log[0]; play(p && p.id !== old && p.tone !== 'plain' ? (p.tone === 'good' ? 'good' : 'bad') : 'order'); return true;
}
const levels = { urgent: 'urgent', expiring: 'expiring', emergency: 'emergencies', election: 'elections', result: 'elections', notice: 'notices', moment: 'notices', auto: 'auto' } as const;
/** Moves time and stops for anything the player asked to be told about. */
export function advance(days: number) {
  const g = app.game; if (!g) return; if (g.challenge?.result) { set({ speed: 0 }); open('daily'); return; }
  if (g.night && !g.night.finished) { set({ speed: 0 }); open('night'); return; }
  const seen = new Set(g.interrupts.map((i) => i.id)); if (!send({ type: 'time.advance', days, untilInterrupt: true }, true)) { set({ speed: 0 }); return; }
  const n = app.game!, fresh = n.interrupts.filter((i) => !seen.has(i.id) && n.alerts[levels[i.level]]); // A moment slows the clock instead of stopping it, unless the player was skipping ahead.
  if (fresh.some((i) => i.level !== 'moment')) set({ speed: 0 });
  const m = openMoment(n), old = new Set(g.field.log.map((p) => p.id)), news = n.field.log.filter((p) => !old.has(p.id));
  if (m && !g.field.moments.some((x) => x.id === m.id)) { play('moment'); if (app.tab !== 'map') say(`${momentView(n, m).title}. Open the map to answer.`); } else if (news.length && app.speed <= 2) play(news.some((p) => p.tone === 'bad') ? 'bad' : 'good');
  if (n.night && !n.night.finished) { set({ speed: 0 }); open('night'); } else { const e = fresh.find((i) => i.level === 'emergency'); if (e?.link) open(e.link); }
}
export const setSpeed = (speed: number) => set({ speed });
export function open(link: string) {
  const tabs: Record<string, Tab> = { map: 'map', economy: 'world', race: 'politics', government: 'government' };
  if (link === 'metro') { set({ tab: 'map', mapView: 'metro', stack: [] }); return; }
  if (link === 'state-works' || link === 'us-works') { set({ tab: 'map', mapView: 'state', stack: [] }); return; }
  if (link === 'us-map') { set({ tab: 'map', mapView: 'country', stack: [] }); return; }
  if (link === 'world') { set({ tab: 'world', stack: [] }); return; }
  if (link === 'town') { set({ tab: 'map', mapView: 'town', stack: [] }); return; }
  if (link === 'statehouse') { set({ tab: 'map', mapView: 'capitol', stack: [] }); return; }
  if (tabs[link]) { set({ tab: tabs[link], stack: [] }); return; }
  if (app.stack.at(-1) !== link) set({ stack: [...app.stack, link], speed: 0, toast: null });
}
export const back = () => set({ stack: app.stack.slice(0, -1) });
export const closeAll = () => set({ stack: [] });
export const swap = (link: string) => set({ stack: [...app.stack.slice(0, -1), link] });
/** A career opens on the town itself while the town is where you work or where you are running. */
const atHome = (g: GameState) => !!g.town && !g.retired && !wide(g.office.id) && g.office.id !== 'president' && !(bench(g) && inSession(g)) && !(g.race && !['mayor', 'council'].includes(g.race.office));
export function start(game: GameState) { if (game.day === game.startDay) forget(game); const home = atHome(game); set({ fresh: false, game, tab: home ? 'map' : 'office', mapView: bench(game) && inSession(game) ? 'capitol' : home || (game.town && !racing(game) && !wide(game.office.id) && game.office.id !== 'president') ? 'town' : 'auto', stack: [], speed: 0, toast: null }); void saveNow(); void meetNeighbors(game); }
/** A career from before the metro existed gets its real neighbors the first time it opens. If they cannot load, the city map works as before. */
async function meetNeighbors(g: GameState) { if (!g.place || g.metro.towns.length) return; const id = g.place.id; try { const near = await metroById(id); if (near && app.game?.place?.id === id && !app.game.metro.towns.length) send({ type: 'metro.survey', ...near }, true); } catch { /* Tried again next time. */ } }
/** Starts a day's challenge from its first morning. The current career is saved first and is not touched. */
export async function playDaily(date: string) {
  try { set({ speed: 0 }); await saveNow(); const { towns } = await loadUs(), t = dailyTown(date, towns), [place, near] = await Promise.all([seedOf(towns, t), metroOf(towns, t)]); start(createDaily(date, place, near)); } catch { say('That town could not load. Check your connection and try again.', true); }
}
export async function resumeDaily(date: string) { try { start(await load(slotOf(date))); } catch (e) { say((e as Error).message, true); } }
export async function quit() { set({ speed: 0 }); await saveNow(); set({ game: null, stack: [] }); }
/** Keeps a permanent copy of this career, then starts over. If the copy fails, nothing changes. */
export async function newGame(again: boolean) {
  const g = app.game; if (!g) return; set({ speed: 0 });
  if (g.challenge) { if (again) return playDaily(g.challenge.date); await saveNow(); set({ game: null, stack: [], fresh: true }); return; }
  try { await saveNow(); await put(`manual-${Date.now()}`, 'manual', `Kept on ${fmtDate(g.day)}, before a new game`, g); } catch (e) { say(storageMessage(e), true); return; }
  if (again) { start(createCareer(restartOptions(g))); say('Your old career is saved. Back to day one.'); } else set({ game: null, stack: [], fresh: true });
}
export function setPrefs(p: Partial<Prefs>) { const n = { ...app.prefs, ...p }; set({ prefs: n }); try { localStorage.setItem(PREF, JSON.stringify(n)); } catch { /* Settings still apply for this session. */ } }
if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', () => { if (document.hidden) { set({ speed: 0 }); if (app.game) void saveNow(); } }); addEventListener('pagehide', () => void saveNow()); }
