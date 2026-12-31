/** Scripted races for president, for balance. Usage: node tools/run.ts [careers] [party letters] [offices held first, comma separated] [difficulty] [-v] */
import { createCareer } from '../src/engine/world.ts';
import { SAMPLE } from '../src/engine/sample.ts';
import { playDays } from '../src/engine/bot.ts';
import { reconcile } from '../src/engine/core.ts';
import { fromText, toFile } from '../src/engine/save.ts';
import type { Difficulty, GameState, Party } from '../src/engine/types.ts';
const [n = '10', who = 'RDI', held = '', difficulty = 'politician', loud] = process.argv.slice(2), PARTY: Record<string, Party> = { R: 'Republican', D: 'Democratic', I: 'Independent' };
for (const p of who) {
  let won = 0, named = 0, floor = 0, house = 0; const t = performance.now(), notes: string[] = [];
  for (let i = 0; i < Number(n); i++) {
    const base = createCareer({ ...SAMPLE, seed: `run-${i}`, start: 'campaign', office: 'president', difficulty: difficulty as Difficulty, party: PARTY[p]!, position: { tax: p === 'D' ? 0.3 : p === 'R' ? -0.3 : 0.05, growth: 0.2 } });
    // A climbed career begins the same race with the offices, skills and name that climbing leaves behind.
    let s: GameState = base; if (held) { const { startRun } = await import('../src/engine/run.ts'); s = structuredClone(base); s.powers.held = held.split(',') as never; s.race = null; s.run = null; s.finance.balances.campaign = 0; s.finance.ledger = []; for (const k of Object.keys(s.player.skills) as (keyof typeof s.player.skills)[]) s.player.skills[k] = Math.min(90, s.player.skills[k] + 5 * s.powers.held.length); startRun(s, 2028); }
    let safe = 0; while (s.run!.stage !== 'won' && s.run!.stage !== 'lost' && safe++ < 100) { const was = s.run!.stage; s = playDays(s, 7, { run: false, capitol: false }); if (s.run!.stage === 'floor' && was !== 'floor') floor++; if (s.run!.stage === 'house' && was !== 'house') house++; }
    s = playDays(s, 120, { run: false }); fromText(JSON.stringify(toFile(s))); if (!held && Object.values(reconcile(s)).some((x) => x)) console.log('LEDGER', i);
    const q = s.run!; named += q.clinched ? 1 : 0; won += s.office.id === 'president' ? 1 : 0; notes.push(`${q.clinched ? 'nominee' : 'out'} ${q.contests.length} nights, ${q.delegates.player} delegates, ${q.electors ? `${q.electors.player} EV, popular ${JSON.stringify(Object.values(q.popular).map((x) => Math.round(x / 1e5) / 10))}` : ''} ${q.stage} ${q.note} money ${Math.round(s.finance.ledger.filter((l) => l.account === 'campaign' && l.amount > 0).reduce((a, l) => a + l.amount, 0) / 1e6)}M`);
  }
  console.log(`${p}: nominated ${named}, elected ${won} of ${n}. Floor fights ${floor}, House votes ${house}. ${Math.round(performance.now() - t)}ms${loud ? `\n  ${notes.join('\n  ')}` : ''}`);
}
