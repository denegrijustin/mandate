/** Plays the same careers with and without the town. Usage: node tools/town.ts [years] [first seed] [seeds] */
import { playDays } from '../src/engine/bot.ts';
import { money, reconcile } from '../src/engine/core.ts';
import { overallApproval } from '../src/engine/opinion.ts';
import { SAMPLE } from '../src/engine/sample.ts';
import { FACTION_IDS } from '../src/engine/content/town.ts';
import { hometown, yearlyCost } from '../src/engine/town.ts';
import { createCareer } from '../src/engine/world.ts';
const years = Number(process.argv[2] ?? 8), first = Number(process.argv[3] ?? 0), seeds = Number(process.argv[4] ?? 2);
for (let i = first; i < first + seeds; i++) for (const town of [false, true]) {
  let s = createCareer({ ...SAMPLE, seed: `town-${i}`, start: 'campaign' }); const t0 = s.day; let sum = 0, n = 0; while (s.day - t0 < years * 365.25) { s = playDays(s, 28, { town }); if (s.office.id !== 'resident') { sum += overallApproval(s); n++; } }
  const t = s.town!, ran = s.elections.filter((e) => e.playerRan && e.kind === 'general'), ev = (k: RegExp) => s.history.filter((e) => k.test(e.title)).length;
  console.log(`town-${i} ${town ? 'BUILDS' : 'plain '} office=${s.office.id} won=${ran.filter((e) => e.winnerIds.includes('player')).length}/${ran.length} approval=${(sum / Math.max(1, n)).toFixed(3)} reserves=${money(s.finance.balances.general)} balanced=${Object.values(reconcile(s)).every((x) => !x)}` + (town ? ` works=${t.built.length} levels=${t.built.reduce((a, b) => a + b.level, 0)} orders=${t.orders.map((o) => o.id)} running=${money(yearlyCost(s))} kept=${t.kept} broken=${t.broken} protests=${ev(/ protest in /)} lift=${hometown(s).toFixed(3)} mood=${FACTION_IDS.map((f) => `${f}:${t.mood[f].toFixed(2)}`).join(' ')}` : ''));
}
