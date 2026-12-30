import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { REGIONS, resolveRegion } from '../../src/engine/content/regions.ts';
import { artFor, ASSETS, SPOTS } from '../../src/assets/registry.tsx';
import { THEMES } from '../../src/engine/content/themes.ts';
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
  const used = ASSETS.filter((a) => a.category === 'scene'); expect(used.map((a) => a.id).filter((x) => !x.includes('.any.')).sort()).toEqual(scenes.scenes.flatMap((x) => x.asset ?? []).sort());
  for (const a of used) { expect(readFileSync(`static/art/${a.id}.webp`).length).toBeLessThan(a.maxKB * 1024); }
  expect(scenes.scenes).toHaveLength(36); for (const x of scenes.scenes) expect(existsSync(x.file), x.file).toBe(true);
});
it('every scene is used, and every spot points at a real picture', () => {
  const shown = new Set(Object.values(SPOTS).flat().map(([, art]) => `scene.${art}`)); for (const id of shown) expect(ASSETS.some((a) => a.id === id), id).toBe(true);
  expect(ASSETS.filter((a) => a.category === 'scene' && !shown.has(a.id)).map((a) => a.id)).toEqual(['scene.south-lawn']); // Title page only.
  for (const t of THEMES.filter((x) => x.level !== 'local')) expect(['st-health', 'st-crime', 'st-property-tax', 'st-voting'].includes(t.id) || Object.hasOwn(SPOTS, t.id), t.id).toBe(true);
});
it('rooms never show another town as your own', () => {
  const id = (spot: string, state: string, town: string) => artFor(spot, { state, town })?.id;
  expect([id('mayor', 'KS', 'Olathe'), id('mayor', 'KS', 'Topeka'), id('mayor', 'MO', 'Olathe')]).toEqual(['scene.office.mayor', 'scene.any.mayor', 'scene.any.mayor']);
  expect([id('debate', 'MT', 'Butte'), id('debate', 'OH', 'Dayton'), id('statehouse', 'MT', 'Butte'), id('statehouse', 'OH', 'Dayton'), id('toString', 'KS', 'Olathe')]).toEqual(['scene.tv-debate', 'scene.debate', 'scene.statehouse', undefined, undefined]);
  for (const spot of ['mayor', 'campaign', 'home', 'council', 'canvass', 'debate', 'night', 'storm']) expect(artFor(spot, { state: 'OH', town: 'Dayton' })?.where, spot).toBeUndefined();
});
