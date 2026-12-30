import { expect, it } from 'vitest';
import { TOWNS, shapes, town } from '../town.ts';
import { campaign, office } from '../helpers.ts';
import { playDays } from '../../src/engine/bot.ts';
import { placeFrom } from '../../src/engine/place.ts';
import { fromText, toFile } from '../../src/engine/save.ts';
import { factsFor } from '../../src/engine/facts.ts';
import { around, find, fold, townAt, type Town } from '../../src/app/places.ts';

const LIST = [['New York', 'NY'], ['Boise', 'ID'], ['Marfa', 'TX'], ['Washington', 'DC'], ['New Orleans', 'LA'], ['Anchorage', 'AK']] as const;
it('every town has an outline file entry, and every state has towns', () => {
  const by = new Map<string, string[]>(); for (const p of TOWNS) by.set(p[1], [...(by.get(p[1]) ?? []), `${p[0]}|${p[2]}`]); expect(by.size).toBe(51); expect(TOWNS.length).toBeGreaterThan(13_000);
  for (const [st, keys] of by) { const s = shapes(st); expect(new Set(keys).size, st).toBe(keys.length); for (const k of keys) expect(Math.abs(s[k]?.[0] ?? 0), k).toBeGreaterThan(50); }
});
it('builds a sound town from every 40th place', () => {
  for (let i = 0; i < TOWNS.length; i += 40) { const [n, st, c] = TOWNS[i]!, p = placeFrom(town(n, st, c)); expect(p.areas.length).toBeGreaterThan(2); expect(p.areas.reduce((x, a) => x + a.popShare, 0)).toBeCloseTo(1); for (const a of p.areas) { expect(a.rings.length, `${n} ${a.id}`).toBeGreaterThan(0); for (const o of a.adjacent) expect(p.names[o]).toBeTruthy(); } for (const d of p.projects) { expect(d.sites.length).toBeGreaterThan(0); expect(d.defaultScope).toBeGreaterThanOrEqual(d.scopeRange[0]); expect(d.defaultScope).toBeLessThanOrEqual(d.scopeRange[1]); } }
});
it.each(LIST)('%s, %s plays from the campaign and from city hall, and saves', (n, st) => {
  for (const s0 of [campaign(`p-${n}`, { place: town(n, st) }), office(`o-${n}`, { place: town(n, st) })]) { const s = playDays(s0, 420), t = fromText(JSON.stringify(toFile(s))).state; expect(t).toEqual(s); expect(s.areas.every((a) => a.pop > 0 && Number.isFinite(a.roads))).toBe(true); for (const v of Object.values(s.finance.balances)) expect(Number.isInteger(v)).toBe(true); expect(JSON.stringify([s.news, s.proposals])).not.toMatch(/Olathe|\bK-10\b/); }
});
it('plays the same way twice, and never claims Olathe facts elsewhere', () => {
  const run = () => playDays(campaign('same', { place: town('Boise', 'ID') }), 100); expect(run()).toEqual(run()); const f = factsFor(run()); expect(JSON.stringify(f)).not.toContain('Olathe'); expect(f.find((x) => x.id === 'money')!.status).toBe('estimate');
});
it('finds towns by tap and by name', () => {
  const l = TOWNS.map(([name, state, county, pop, x, y], i): Town => ({ i, name, state, county, pop, x, y, key: fold(name) })), kc = l.find((t) => t.name === 'Olathe' && t.state === 'KS')!;
  expect(townAt(l, kc.x, kc.y, 0.01)).toBe(kc); expect(townAt(l, kc.x, kc.y, 30).name).toBe('Kansas City'); expect(find(l, 'st. lou', '')[0]!.name).toMatch(/Louis/); expect(find(l, 'springfield', 'MA')[0]!.state).toBe('MA'); expect(find(l, 'zzzzz', '')).toEqual([]); expect(around(l, kc, 6)).toHaveLength(6);
});
