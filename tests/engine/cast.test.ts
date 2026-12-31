import { describe, expect, it } from 'vitest';
import { answerScene, applyOpening, castFor, dailyCast, ensureStory, fill, listeners, openScene, opposes, rollCall, sceneView, tallyOf, context } from '../../src/engine/cast.ts';
import { LINES, NAMES, SCENE, SCENES } from '../../src/engine/content/cast.ts';
import { OPENING } from '../../src/engine/content/opening.ts';
import { must } from '../../src/engine/bot.ts';
import { checksum, fromText, toFile } from '../../src/engine/save.ts';
import { restartOptions } from '../../src/engine/world.ts';
import { createDaily } from '../../src/engine/daily.ts';
import { today } from '../../src/engine/today.ts';
import type { GameState, OpeningPick } from '../../src/engine/types.ts';
import { campaign, days, office, refused } from '../helpers.ts';
import { metro, town } from '../town.ts';

const night: OpeningPick = { podium: 'trap', hall: 'purse', quote: 'fight' };
const force = (s: GameState, id: string) => { s = structuredClone(s); s.story!.scenes.unshift({ id: `scene-${id}`, template: id, opened: s.day, expires: s.day + 9, status: 'open', choice: null, result: '' }); return s; };
const PICKS = (['memo', 'trap', 'people'] as const).flatMap((podium) => (['purse', 'neighbors', 'deal'] as const).flatMap((hall) => (['fight', 'serve', 'dare'] as const).map((quote) => ({ podium, hall, quote }))));

describe('the opening night', () => {
  it('shows the same council the career will have', () => { const a = campaign('eve', { name: 'Riley Quinn' }), b = campaign('eve', { name: 'Riley Quinn', party: 'Republican', priorities: ['taxes', 'storm', 'parks'], funding: 'warchest', opening: night }); expect(b.council.map((c) => c.name)).toEqual(a.council.map((c) => c.name)); expect(b.mayorName).toBe(a.mayorName); });
  it('always ends in a small win, by a margin that fits the choices', () => { for (let i = 0; i < 12; i++) { const s = campaign(`roll-${i}`), l = listeners(s.council); expect(l.purse.id).not.toBe(l.neighbors.id); for (const p of PICKS) { const v = rollCall(s.council, s.mayorName, p); expect(new Set(v.map((x) => x.id)).size).toBe(7); expect(tallyOf(v)).toBe(p.hall === 'deal' ? '7 to 0' : p.podium === 'memo' ? '5 to 2' : '4 to 3'); expect(v.at(-1)!.swing).toBe(true); } } });
  it('puts the rival on the ballot and leaves no unfilled words', () => { for (const p of PICKS) { const s = campaign('words', { opening: p }); expect(s.race!.candidates.filter((c) => c.name === s.story!.cast.rival.name)).toHaveLength(1); expect(s.field.rival!.name).toBe(s.story!.cast.rival.name); expect(JSON.stringify([s.news, s.history, s.careerLog, s.story])).not.toMatch(/\{\w+\}/); } });
  it('refuses made-up choices', () => { expect(() => campaign('bad', { opening: { ...night, podium: 'shout' as 'memo' } })).toThrow(); });
  it('is played again on restart and left out of other starts', () => { const s = campaign('again', { opening: night }); expect(restartOptions(s).opening).toEqual(night); expect(office('desk', { opening: night }).story!.opening).toBeNull(); });
});
describe('the cast', () => {
  it('is the same for the same seed and never shares a name with anyone else', () => { expect(castFor('x')).toEqual(castFor('x')); for (let i = 0; i < 10; i++) { const s = office(`who-${i}`), names = Object.values(s.story!.cast).map((c) => c.name); expect(s.council.some((c) => names.includes(c.name)) || names.includes(s.mayorName)).toBe(false); } });
  it('has complete words for every scene, answer and line', () => {
    const base = office('script'), at = [campaign('script', { opening: night }), campaign('script', { opening: { podium: 'memo', hall: 'deal', quote: 'dare' } }), campaign('script', { opening: { podium: 'people', hall: 'neighbors', quote: 'serve' } }), base];
    expect(new Set(SCENES.map((t) => t.id)).size).toBe(SCENES.length);
    for (const g of at) for (const t of SCENES) { if (g === base && ['a-table', 'r-radio', 'p-source', 'p-quote', 'r-clerk', 'c-room', 'c-eleven', 'j-lake'].includes(t.id)) continue; const s = force(g, t.id), v = sceneView(s, s.story!.scenes[0]!); expect(v.options.length, t.id).toBeGreaterThan(1); const said = [v.title, v.text, ...v.options.flatMap((o) => [o.label, o.detail]), ...t.options.flatMap((o) => [o.text, o.mem, o.badText ?? '', o.badMem ?? '']), t.lapseText, t.lapseMem].map((x) => fill(s, x)); for (const x of said) expect(x, t.id).not.toMatch(/\{|\}|undefined|—|““|””/); expect(v.text.length).toBeGreaterThan(40); }
    for (const set of Object.values(LINES)) for (const w of Object.values(set)) expect(fill(base, typeof w === 'string' ? w : w(context(base)))).not.toMatch(/\{|\}|—/);
    expect(JSON.stringify([OPENING, NAMES])).not.toContain('—');
  });
  it('accepts every answer once, remembers it and never asks again', () => { for (const t of SCENES) for (const o of t.options) { let s = force(campaign('ask', { opening: night }), t.id); if (!sceneView(s, s.story!.scenes[0]!).options.some((x) => x.id === o.id)) continue; const id = s.story!.scenes[0]!.id; s = must(s, { type: 'cast.answer', id, choice: o.id }); expect(s.story!.memories.at(-1)!.key).toBe(`${t.id}:${o.id}`); expect(refused(s, { type: 'cast.answer', id, choice: o.id })).toBe('stale'); fromText(JSON.stringify(toFile(s))); } });
  it('knocks in the first days, waits in today’s list and moves on if ignored', () => { let s = campaign('knock', { opening: night }); s = days(s, 3); const x = openScene(s)!; expect(x.template).toBe('a-table'); expect(today(s).some((i) => i.link === `scene:${x.id}`)).toBe(true); s = days(s, 11); expect(s.story!.scenes.find((y) => y.id === x.id)!.status).toBe('lapsed'); expect(s.interrupts.some((i) => i.link === `scene:${x.id}`)).toBe(false); });
  it('plays the same day by day as in one jump', () => { const a = days(campaign('jump', { opening: night }), 60), b = must(campaign('jump', { opening: night }), { type: 'time.advance', days: 60, untilInterrupt: false }); expect(checksum(a)).toBe(checksum(b)); });
  it('makes a wronged rival work harder and a respected one stop', () => {
    const run = (bond: number) => { let s = office('heat'); s = structuredClone(s); s.story!.cast.rival.bond = bond; s.story!.next = s.day + 999; s = days(s, 70); return s.areas.reduce((n, a) => n + (s.field.ground[a.id] ?? 0), 0); }; expect(run(-1)).toBeLessThan(run(0.2));
    let s = structuredClone(office('peace')); expect(s.field.rival!.name).toBe(s.story!.cast.rival.name); s.story!.cast.rival.bond = 0.6; expect(opposes(s)).toBe(false); s = days(s, 2); expect(s.field.rival!.name).not.toBe(s.story!.cast.rival.name);
  });
  it('hands the aide’s chair to Josie', () => { let s = force(office('heir'), 'a-folder'); const old = s.story!.cast.aide.name; s = must(s, { type: 'cast.answer', id: 'scene-a-folder', choice: 'josie' }); expect(s.story!.cast.aide.name).toMatch(/^Josie /); expect(s.story!.cast.aide.before).toBe(old); });
  it('takes a call once a month', () => { for (const who of ['aide', 'rival', 'reporter'] as const) { const s = must(office('call'), { type: 'cast.call', who }); expect(refused(s, { type: 'cast.call', who })).toBe('limit'); } });
  it('joins an older career the next day and keeps its rival', () => { const s = structuredClone(office('old')); delete s.story; s.field.rival!.name = 'Pat Example'; const r = fromText(JSON.stringify(toFile(s))).state; expect(r.story).toBeUndefined(); expect(days(r, 1).story!.cast.rival.name).toBe('Pat Example'); ensureStory(r); dailyCast(r); expect(r.story).toBeDefined(); });
  it('stays out of the daily challenge', () => { const s = createDaily('2026-12-31', town('Boise', 'ID'), metro('Boise', 'ID')); expect(s.story).toBeUndefined(); expect(days(s, 2).story).toBeUndefined(); });
  it('rejects a damaged story', () => { for (const f of [(s: GameState) => { s.story!.cast.aide.bond = 9; }, (s: GameState) => { s.story!.opening = { podium: 'x' } as never; }, (s: GameState) => { s.story!.scenes = [{ template: 'none' } as never]; }, (s: GameState) => { s.story!.center = 'nowhere'; }]) { const s = structuredClone(campaign('hurt', { opening: night })); f(s); expect(() => fromText(JSON.stringify(toFile(s)))).toThrow(/story/); } });
  it('knows every scene by its address', () => { for (const t of SCENES) expect(SCENE[t.id]).toBe(t); expect(() => answerScene(office('none'), 'scene-x', 'a')).toThrow(); expect(applyOpening).toBeTypeOf('function'); });
});
