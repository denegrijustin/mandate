import type { GameState } from './types.ts';
import { hash32 } from './rng.ts';
import { DATA_VERSION, GAME_VERSION, SCHEMA } from './world.ts';
import { reconcile } from './core.ts';

export interface SaveFile { format: 'mandate-save'; schema: number; gameVersion: string; dataVersion: string; seed: string; checksum: string; savedDay: number; label: string; state: GameState }
export const checksum = (s: GameState) => { const t = JSON.stringify(s); return `${hash32(t).toString(16)}-${hash32([...t].length + t.slice(-4000)).toString(16)}-${t.length}`; };
export function toFile(s: GameState, label = ''): SaveFile { return { format: 'mandate-save', schema: SCHEMA, gameVersion: GAME_VERSION, dataVersion: DATA_VERSION, seed: s.seed, checksum: checksum(s), savedDay: s.day, label, state: s }; }

type Json = Record<string, unknown>;
/** Each step upgrades a save by one version. The original file is always kept as a backup first. */
export const MIGRATIONS: Record<number, (s: Json) => Json> = {
  // Version 1 had a single on/off alert setting and no inner circle.
  1: (s) => ({ ...s, schema: 2, alerts: typeof s.alerts === 'object' && s.alerts ? s.alerts : { urgent: true, expiring: true, elections: true, emergencies: true, notices: s.alerts !== false }, innerCircle: s.innerCircle ?? [], incoming: s.incoming ?? null }),
};
export class SaveError extends Error {}
const obj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const SHAPE: Record<string, 'number' | 'string' | 'boolean' | 'object' | 'array'> = {
  schema: 'number', seed: 'string', nextId: 'number', day: 'number', startDay: 'number', lastBriefing: 'number', difficulty: 'string', rng: 'object', alerts: 'object', player: 'object', office: 'object', areas: 'array', people: 'object', seats: 'object', council: 'array', mayorName: 'string', managerName: 'string', clerkName: 'string', proposals: 'object', policies: 'array', audit: 'array', finance: 'object', economy: 'object', projects: 'object', storms: 'array', readiness: 'number', elections: 'array', opinionShifts: 'array', approvalHistory: 'array', promises: 'array', cooldowns: 'object', history: 'array', news: 'array', interrupts: 'array', pendingEffects: 'array', world: 'object', careerLog: 'array', innerCircle: 'array', retired: 'boolean', ironman: 'boolean',
};
/** Treats a file purely as data. Rejects anything malformed, oversized or tampered with. */
export function fromText(text: string): { state: GameState; migratedFrom: number | null; label: string } {
  if (text.length > 40_000_000) throw new SaveError('This file is too large to be a MANDATE save.');
  let f: unknown; try { f = JSON.parse(text, (k, v) => { if (k === '__proto__' || k === 'constructor' || k === 'prototype') throw new SaveError('This file contains unsafe keys.'); return v; }); } catch (e) { throw e instanceof SaveError ? e : new SaveError('This file is not a readable save.'); }
  if (!obj(f) || f.format !== 'mandate-save' || !obj(f.state)) throw new SaveError('This is not a MANDATE save file.');
  if (f.checksum !== checksum(f.state as unknown as GameState)) throw new SaveError('This save is damaged or was edited. Try an earlier copy.');
  let st: Json = f.state; const from = Number(st.schema); if (!Number.isInteger(from) || from < 1) throw new SaveError('This save has no valid version.');
  if (from > SCHEMA) throw new SaveError('This save comes from a newer version of the game. Update first.');
  for (let v = from; v < SCHEMA; v++) { const m = MIGRATIONS[v]; if (!m) throw new SaveError(`Saves from version ${v} are no longer supported.`); st = m(st); }
  validate(st); return { state: st as unknown as GameState, migratedFrom: from === SCHEMA ? null : from, label: typeof f.label === 'string' ? f.label.slice(0, 120) : '' };
}
export function validate(s: Json) {
  for (const [k, t] of Object.entries(SHAPE)) { const v = s[k], ok = t === 'array' ? Array.isArray(v) : t === 'object' ? obj(v) : typeof v === t; if (!ok || (t === 'number' && !Number.isFinite(v))) throw new SaveError(`This save is missing or has a bad value for “${k}”.`); }
  const g = s as unknown as GameState; if (g.areas.length !== 8) throw new SaveError('This save has the wrong number of areas.');
  if (Object.values(g.finance.balances).some((b) => !Number.isSafeInteger(b))) throw new SaveError('This save has an invalid balance.');
  if (Object.values(reconcile(g)).some((d) => d !== 0)) throw new SaveError('The money in this save does not add up.');
  for (const [id, p] of Object.entries(g.proposals)) if (!obj(p) || p.id !== id || !obj(p.payload)) throw new SaveError('This save has a damaged request.');
  for (const seat of Object.values(g.seats)) if (seat.personId && !g.people[seat.personId]) throw new SaveError('This save refers to a person who does not exist.');
}
