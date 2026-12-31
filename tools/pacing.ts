/** How often the cast turns up over a career. Usage: node tools/pacing.ts [years] [seeds] */
import { answerScene, openScene, sceneView } from '../src/engine/cast.ts';
import { playDays } from '../src/engine/bot.ts';
import { SAMPLE } from '../src/engine/sample.ts';
import { createCareer } from '../src/engine/world.ts';
import { SCENES } from '../src/engine/content/cast.ts';
const years = Number(process.argv[2] ?? 30), first = Number(process.argv[3] ?? 0), seen = new Map<string, number>(), seeds = Number(process.argv[4] ?? 1);
for (let i = first; i < first + seeds; i++) {
  let s = createCareer({ ...SAMPLE, seed: `cast-${i}`, start: 'campaign', opening: { podium: (['memo', 'trap', 'people'] as const)[i % 3]!, hall: (['purse', 'neighbors', 'deal'] as const)[(i >> 1) % 3]!, quote: 'serve' } }); const per: string[][] = [];
  const t0 = s.day; while (s.day - t0 < years * 365.25) { s = playDays(s, 3); const x = openScene(s); if (x) { const v = sceneView(s, x), o = v.options[(i + s.day) % v.options.length]!; s = structuredClone(s); answerScene(s, x.id, o.id); const y = Math.floor((s.day - t0) / 365.25); (per[y] ??= []).push(x.template); seen.set(x.template, (seen.get(x.template) ?? 0) + 1); } }
  console.log(`cast-${i} ${Array.from(per, (p, y) => `${y}:${p?.join(',') ?? '-'}`).join(' | ')}\n  office=${s.office.id} bonds=${Object.values(s.story!.cast).map((c) => `${c.name} ${c.bond.toFixed(2)} ${c.job}`).join('; ')} lines=${s.story!.lines.length} won=${s.elections.filter((e) => e.playerRan && e.winnerIds.includes('player')).length}/${s.elections.filter((e) => e.playerRan).length}`);
}
console.log('never seen:', SCENES.filter((t) => !seen.has(t.id)).map((t) => t.id).join(', ') || 'none');
