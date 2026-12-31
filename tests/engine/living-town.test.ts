import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILDINGS, FACTION_IDS } from '../../src/engine/content/town.ts';
import { fromText, toFile } from '../../src/engine/save.ts';
import { strike } from '../../src/engine/storm.ts';
import type { ElectionNight } from '../../src/engine/types.ts';
import { Works } from '../../src/ui/town/art.tsx';
import { at, layout, under } from '../../src/ui/town/grid.ts';
import { matrix, read } from '../../src/ui/town/paint.ts';
import { counts, neglect, sceneOf, sights } from '../../src/ui/town/scene.ts';
import { days, office } from '../helpers.ts';
import { town } from '../town.ts';

describe('the living town', () => {
  it('lays out any number of areas around one city hall, with no two in one place', () => {
    const sizes = new Set<number>(); for (const s of [office(), ...[['Marfa', 'TX'], ['Boise', 'ID'], ['Burlington', 'VT'], ['New York', 'NY']].map(([n, st]) => office('lay', { place: town(n!, st!) }))]) { const g = layout(s), all = [...Object.values(g.spot), g.hall, ...g.spare].map(String); sizes.add(s.areas.length); expect(Object.keys(g.spot).sort()).toEqual(s.areas.map((x) => x.id).sort()); expect(new Set(all).size).toBe(all.length); expect(all).toHaveLength(g.cols * g.rows); } expect(sizes.size).toBeGreaterThan(2);
    const [x, y] = at(7.5, 3.25), [i, j] = under(x, y); expect(i).toBeCloseTo(7.5); expect(j).toBeCloseTo(3.25);
  });
  it('only looks: drawing never changes the game, and the same game looks the same', () => { const s = days(office(), 40), was = JSON.stringify(s); expect(sceneOf(s)).toEqual(sceneOf(s)); for (const a of s.areas) sights(s, a.id); expect(JSON.stringify(s)).toBe(was); });
  it('shows neglect where scores fall, names it, and offers a fix that can be built', () => {
    const s = office(), id = s.areas[0]!.id, good = neglect({ roads: 90, parks: 90, safety: 95, stormwater: 90, affordability: 90, congestion: 10 }), bad = neglect({ roads: 20, parks: 20, safety: 20, stormwater: 20, affordability: 20, congestion: 90 }); for (const v of Object.values(good)) expect(v).toBe(0); for (const v of Object.values(bad)) expect(v).toBe(1);
    const r = structuredClone(s); r.areas[0]!.roads = 20; const x = sights(r, id)[0]!; expect(x.id).toBe('roads'); expect(x.tone).toBe('bad'); expect(BUILDINGS.some((b) => b.id === x.fix)).toBe(true); expect(sights(r, 'nowhere')).toEqual([]);
  });
  it('brings angry groups to city hall, more of them the angrier they are, and never more than three', () => {
    const s = office(); for (const f of FACTION_IDS) s.town!.mood[f] = 0; expect(sceneOf(s).crowds.filter((c) => c.kind === 'angry')).toHaveLength(0); s.town!.mood.greens = -0.5; const some = sceneOf(s).crowds.find((c) => c.who === 'greens')!; s.town!.mood.greens = -1; const more = sceneOf(s).crowds.find((c) => c.who === 'greens')!;
    expect(some).toMatchObject({ kind: 'angry', at: 'hall' }); expect(more.n).toBeGreaterThan(some.n); for (const f of FACTION_IDS) s.town!.mood[f] = -1; expect(sceneOf(s).crowds.filter((c) => c.at === 'hall')).toHaveLength(3); s.town!.mood = { ...s.town!.mood, main: 0, trades: 0, porch: 0, greens: 0, wallet: 0, heritage: 0.8 }; expect(sceneOf(s).crowds.find((c) => c.at === 'hall')).toMatchObject({ kind: 'glad', who: 'heritage' });
  });
  it('shows a storm while it lasts, and its damage until repaired', () => { const s = days(office(), 30); strike(s); const x = sceneOf(s); expect(x.sky).toBe('storm'); expect(x.districts.some((d) => d.damage > 0)).toBe(true); for (const a of s.storms.at(-1)!.areas) a.repaired = 1; expect(sceneOf(s).districts.every((d) => d.damage === 0)).toBe(true); });
  it('needs nothing new from a save', () => { const s = days(office(), 20); expect(sceneOf(fromText(JSON.stringify(toFile(s, 'x'))).state)).toEqual(sceneOf(s)); for (const f of ['town', 'half-hired', 'metro']) expect(sceneOf(fromText(readFileSync(`static/demos/${f}.json`, 'utf8')).state).districts.length).toBeGreaterThan(2); });
  it('colors an area only once votes are in, and leaves a tie blank', () => {
    const p = (id: string, areaId: string, reportAt: number, a: number, b: number) => ({ id, areaId, reportAt, votes: { a, b }, advance: { a: 0, b: 0 } }), n = (minute: number) => ({ minute, precincts: [p('1', 'x', 10, 60, 40), p('2', 'x', 30, 10, 90), p('3', 'y', 20, 5, 5)] }) as unknown as ElectionNight;
    expect(counts(n(0), 0).map((c) => c.leader)).toEqual([null, null]); expect(counts(n(10), 0)[0]).toMatchObject({ leader: 'a', share: 0.6, done: 1, total: 2 }); expect(counts(n(30), 0)[0]).toMatchObject({ leader: 'b', share: 0.65, done: 2 }); expect(counts(n(30), 0)[1]!.leader).toBeNull();
  });
  it('can draw every building at every size, with sound numbers', () => {
    for (const b of BUILDINGS) for (const n of [1, 2, 3]) { const ops = read(createElement(Works, { kind: b.id, i: 2, j: 3, n })); expect(ops.length, b.id).toBeGreaterThan(2); for (const o of ops) { expect(o.d).not.toMatch(/NaN|undefined/); expect(o.m.every(Number.isFinite), b.id).toBe(true); } }
    expect(matrix('translate(3 4) scale(2)')).toEqual([2, 0, 0, 2, 3, 4]);
  });
});
