import type { GameState, OfficeId } from '../engine/types.ts';

/** How long you have really played, kept only on this device. It is not part of the save and nothing is sent anywhere.
 *  Time counts while the game is on screen and you have touched it in the last two minutes. */
export type Played = Partial<Record<OfficeId, { ms: number; days: number }>>;
const KEY = 'mandate-clock', IDLE = 120_000, STEP = 5_000, KEEP = 30;
export const careerKey = (s: GameState) => [s.seed, s.startDay, s.player.name, s.place?.id ?? 'KS/Olathe', s.origin.office].join('|');
type Store = Record<string, { at: number; by: Played }>;
function read(): Store {
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store, fine = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0; return Object.fromEntries(Object.entries(o).filter(([, v]) => v && fine(v.at) && v.by && Object.values(v.by).every((x) => fine(x?.ms) && fine(x?.days)))); } catch { return {}; }
}
function write(o: Store) { try { const l = Object.entries(o).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP); localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(l))); } catch { /* The clock is a nicety. The game runs without it. */ } }
export const played = (s: GameState): Played => read()[careerKey(s)]?.by ?? {};
function add(s: GameState, ms: number, days: number) { const o = read(), k = careerKey(s), c = (o[k] ??= { at: 0, by: {} }), x = (c.by[s.office.id] ??= { ms: 0, days: 0 }); x.ms += ms; x.days += days; c.at = Date.now(); write(o); }
export const forget = (s: GameState) => { const o = read(); delete o[careerKey(s)]; write(o); };
/** Watches the page and adds up active time. `get` returns the open game. */
export function runClock(get: () => GameState | null) {
  let touched = Date.now(), last = Date.now(), day: number | null = null, key = '';
  for (const e of ['pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(e, () => { touched = Date.now(); }, { passive: true });
  setInterval(() => {
    const now = Date.now(), ms = Math.min(now - last, STEP * 2), s = get(); last = now; if (!s) { day = null; return; } const k = careerKey(s), days = day !== null && k === key ? Math.max(0, s.day - day) : 0; day = s.day; key = k;
    if (days || (!document.hidden && now - touched < IDLE)) add(s, document.hidden || now - touched >= IDLE ? 0 : ms, days);
  }, STEP);
}
export const hours = (ms: number) => { const m = Math.round(ms / 60_000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
