import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { REGIONS, resolveRegion } from '../../src/engine/content/regions.ts';
import { ASSETS } from '../../src/assets/registry.tsx';
import scenes from '../../src/data/scenes.json' with { type: 'json' };

it('has complete profiles with unique IDs in all 50 states', () => {
  expect(REGIONS).toHaveLength(412); expect(new Set(REGIONS.map((r) => r.id)).size).toBe(412); expect(new Set(REGIONS.map((r) => r.state)).size).toBe(50);
  for (const r of REGIONS) for (const v of Object.values(r)) expect(v.trim()).not.toBe('');
});
it('finds an exact town, and never guesses', () => {
  const m = resolveRegion({ state: ' ks ', town: 'olathe' }); expect(m.status === 'brief' && m.profile.region).toBe('Johnson County suburbs');
  const two = resolveRegion({ state: 'KS', town: 'Kansas City' }); expect(two.status !== 'brief' && [two.status, two.options.length]).toEqual(['ambiguous', 2]);
  expect(resolveRegion({ state: 'KS', regionId: 'KS-wyandotte-western-edge-kansas-city' }).status).toBe('brief');
  for (const q of [{ state: 'KS', town: 'Gardner' }, { state: 'KS' }, { state: 'KS', town: ' ' }, { state: 'MO', town: 'Olathe' }, { state: 'MO', regionId: 'KS-flint-hills-cottonwood-falls' }]) expect(resolveRegion(q)).toEqual({ status: 'unmapped', options: [] });
});
it('every scene in the game has a file, a size limit and a place, and matches the catalog', () => {
  const used = ASSETS.filter((a) => a.category === 'scene'); expect(used.map((a) => a.id).sort()).toEqual(scenes.scenes.flatMap((x) => x.asset ?? []).sort());
  for (const a of used) { expect(a.places?.length).toBeGreaterThan(0); expect(readFileSync(`static/art/${a.id}.webp`).length).toBeLessThan(a.maxKB * 1024); }
  expect(scenes.scenes).toHaveLength(36); for (const x of scenes.scenes) expect(existsSync(x.file), x.file).toBe(true);
});
