// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { campaign, days, office } from '../helpers.ts';
import { playDays } from '../../src/engine/bot.ts';
import { checksum, fromText, toFile } from '../../src/engine/save.ts';
import * as db from '../../src/app/storage.ts';
if (!globalThis.structuredClone) throw new Error('structuredClone is needed');
const text = (s = office()) => JSON.stringify(toFile(s, 'x')), bad = (f: (o: any) => void, fix = true) => { const o = JSON.parse(text()); f(o); if (fix) o.checksum = checksum(o.state); return JSON.stringify(o); };
const v1 = () => bad((o) => { o.schema = 1; o.state.schema = 1; o.state.alerts = false; delete o.state.innerCircle; delete o.state.incoming; });
describe('save files', () => {
  it('round-trips and carries on identically', () => { const s = playDays(campaign('rt'), 120), t = fromText(JSON.stringify(toFile(s))).state; expect(t).toEqual(s); expect(checksum(days(t, 30))).toBe(checksum(days(s, 30))); });
  it('records version, data and seed', () => { const f = toFile(office('seedy')); expect(f).toMatchObject({ format: 'mandate-save', schema: 13, seed: 'seedy' }); expect(f.gameVersion && f.dataVersion).toBeTruthy(); });
  it.each([['empty', ''], ['not json', '{"format":'], ['code', 'alert(1)'], ['array', '[]'], ['other json', '{"a":1}'], ['cut short', text().slice(0, 5000)], ['edited', bad((o) => { o.state.finance.balances.general += 1; }, false)], ['invented money', bad((o) => { o.state.finance.balances.general += 1e6; })], ['fraction money', bad((o) => { o.state.finance.balances.office = 0.5; })], ['missing list', bad((o) => { delete o.state.areas; })], ['wrong type', bad((o) => { o.state.day = 'x'; })], ['ghost employee', bad((o) => { o.state.seats['chief-of-staff'] = { roleId: 'chief-of-staff', personId: 'ghost' }; })], ['newer', bad((o) => { o.schema = 99; o.state.schema = 99; })], ['prototype', text().replace('"state":{', '"state":{"__proto__":{"x":1},')]])('refuses %s', (_n, t) => { expect(() => fromText(t)).toThrow(); expect(({} as any).x).toBeUndefined(); });
  it('upgrades a version 1 save', () => { const r = fromText(v1()); expect(r.migratedFrom).toBe(1); expect(r.state.alerts.notices).toBe(false); expect(r.state.innerCircle).toEqual([]); days(r.state, 10); });
});
describe('device storage', () => {
  beforeEach(async () => { for (const m of await db.list()) await db.remove(m.key); });
  const raw = async (key: string, t: string) => { await db.closeForTests(); const d: IDBDatabase = await new Promise((ok) => { const r = indexedDB.open('mandate', 1); r.onsuccess = () => ok(r.result); }); await new Promise((ok) => { const x = d.transaction('slots', 'readwrite'), o = x.objectStore('slots'), g = o.get(key); g.onsuccess = () => o.put({ ...(g.result ?? { key, kind: 'manual', label: 'old', savedAt: 1 }), text: t }); x.oncomplete = ok; }); d.close(); };
  it('rotates three autosaves and keeps manual ones', async () => { let s = office(), t = 1000; const now = vi.spyOn(Date, 'now').mockImplementation(() => (t += 10)); await db.put('manual-1', 'manual', 'Mine', s); for (let i = 0; i < 6; i++) { s = days(s, 1); await db.autosave(s); } now.mockRestore(); const l = await db.list(); expect(l.filter((x) => x.kind === 'auto')).toHaveLength(3); expect(l.filter((x) => x.kind === 'manual')).toHaveLength(1); expect((await db.latest())!.state.day).toBe(s.day); });
  it('skips a damaged autosave and recovers the one before it', async () => { let t = 1000; const now = vi.spyOn(Date, 'now').mockImplementation(() => (t += 10)); const a = office(), b = days(a, 1); await db.autosave(a); await db.autosave(b); now.mockRestore(); const newest = (await db.list())[0]!.key; await raw(newest, text().slice(0, 900)); const r = (await db.latest())!; expect(r.skipped).toBe(1); expect(r.state.day).toBe(a.day); });
  it('keeps the original before an upgrade', async () => { await raw('manual-old', v1()); await db.load('manual-old'); const b = (await db.list()).find((x) => x.kind === 'backup')!; expect(b.key).toBe('backup-manual-old'); expect(fromText(JSON.stringify(toFile(await db.load('manual-old')))).migratedFrom).toBeNull(); });
  it('reports a full device and keeps the old copy', async () => { const a = office(); await db.put('manual-q', 'manual', 'q', a); const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); }); const e = await db.put('manual-q', 'manual', 'q', days(a, 3)).catch((x) => x); put.mockRestore(); expect(db.storageMessage(e)).toMatch(/out of space/); expect((await db.load('manual-q')).day).toBe(a.day); });
  it('uses one slot for permanent choices', async () => { let s = office('iron', { ironman: true }); for (let i = 0; i < 3; i++) { s = days(s, 1); await db.autosave(s); } expect((await db.list()).filter((x) => x.kind === 'auto')).toHaveLength(1); });
});
