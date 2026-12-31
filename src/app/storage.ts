import type { GameState } from '../engine/types.ts';
import { fromText, toFile } from '../engine/save.ts';
import { fmtDate } from '../engine/calendar.ts';

/** Local saves only. Three autosaves rotate, manual slots stay until you delete them, and every
 *  upgraded save keeps its original as a backup. A write replaces a record in one transaction,
 *  so an interrupted write leaves the previous copy intact. */
export interface SlotMeta { key: string; kind: 'auto' | 'manual' | 'backup' | 'demo' | 'daily'; label: string; name: string; date: string; office: string; savedAt: number; size: number }
interface Slot extends SlotMeta { text: string }
const DB = 'mandate', STORE = 'slots';
let conn: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  conn ??= new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'key' }); r.onsuccess = () => { r.result.onclose = () => { conn = null; }; ok(r.result); }; r.onerror = () => { conn = null; no(r.error); }; });
  return conn;
}
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | null): Promise<T | undefined> {
  const d = await db();
  return new Promise((ok, no) => { const t = d.transaction(STORE, mode), r = f(t.objectStore(STORE)); t.oncomplete = () => ok(r?.result); t.onabort = t.onerror = () => no(t.error ?? new Error('Storage failed')); });
}
const meta = (key: string, kind: SlotMeta['kind'], label: string, s: GameState, text: string): Slot => ({ key, kind, label, name: s.player.name, date: fmtDate(s.day), office: s.office.id, savedAt: Date.now(), size: text.length, text });
export async function put(key: string, kind: SlotMeta['kind'], label: string, s: GameState) { const text = JSON.stringify(toFile(s, label)); await tx('readwrite', (o) => o.put(meta(key, kind, label, s, text))); }
export async function list(): Promise<SlotMeta[]> { const all = ((await tx('readonly', (o) => o.getAll())) ?? []) as Slot[]; return all.map(({ text: _t, ...m }) => m).sort((a, b) => b.savedAt - a.savedAt); }
export async function remove(key: string) { await tx('readwrite', (o) => o.delete(key)); }
/** Loads a slot, checks it, and backs up the original before keeping an upgraded copy. */
export async function load(key: string): Promise<GameState> {
  const slot = (await tx('readonly', (o) => o.get(key))) as Slot | undefined; if (!slot) throw new Error('That save no longer exists.');
  const r = fromText(slot.text);
  if (r.migratedFrom !== null) { await tx('readwrite', (o) => o.put({ ...slot, key: `backup-${key}`, kind: 'backup', label: `Before update: ${slot.label}` })); await put(key, slot.kind, slot.label, r.state); }
  return r.state;
}
const RING = 3;
export async function autosave(s: GameState) {
  // A challenge has its own place, so it never pushes out a career. The three newest are kept.
  if (s.challenge) { const d = s.challenge.date; await put(`daily-${d}`, 'daily', `Daily challenge, ${d}`, s); for (const x of (await list()).filter((m) => m.kind === 'daily').sort((a, b) => (a.key < b.key ? 1 : -1)).slice(RING)) if (x.key !== `daily-${d}`) await remove(x.key); return; }
  const autos = (await list()).filter((x) => x.kind === 'auto');
  const free = Array.from({ length: s.ironman ? 1 : RING }, (_, i) => `auto-${i}`).find((k) => !autos.some((a) => a.key === k));
  await put(free ?? autos.at(-1)!.key, 'auto', 'Autosave', s);
}
/** Newest save that still passes its checks. Damaged copies are skipped, not deleted. */
export async function latest(): Promise<{ state: GameState; skipped: number } | null> {
  let skipped = 0; for (const m of await list()) { if (m.kind !== 'auto' && m.kind !== 'manual') continue; try { return { state: await load(m.key), skipped }; } catch { skipped++; } }
  return null;
}
export const framed = () => { try { return self !== top; } catch { return true; } };
/** For places that block downloads, such as a page shown inside another site. */
export const copySave = (s: GameState) => navigator.clipboard.writeText(JSON.stringify(toFile(s, 'Exported career')));
export function exportFile(s: GameState) {
  const blob = new Blob([JSON.stringify(toFile(s, 'Exported career'))], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `mandate-${s.player.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${fmtDate(s.day).replace(/[ ,]+/g, '-')}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}
export const storageMessage = (e: unknown) => (e instanceof DOMException && e.name === 'QuotaExceededError' ? 'This device is out of space. Export your career, then delete old saves.' : 'The game could not be saved on this device. Export your career to keep it safe.');
export const closeForTests = async () => { (await conn)?.close(); conn = null; };
