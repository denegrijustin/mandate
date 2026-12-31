/** Scripted presidential terms, for balance. Usage: node tools/president.ts [careers] [party letters] [days] [-v | idle] */
import { createCareer } from '../src/engine/world.ts';
import { SAMPLE } from '../src/engine/sample.ts';
import { playDays } from '../src/engine/bot.ts';
import { overallApproval } from '../src/engine/opinion.ts';
import { legacy } from '../src/engine/president.ts';
import { fromText, toFile } from '../src/engine/save.ts';
import { parts } from '../src/engine/calendar.ts';
import type { GameState, Party } from '../src/engine/types.ts';
const [n = '4', who = 'RDI', days = '1470', mode = ''] = process.argv.slice(2), PARTY: Record<string, Party> = { R: 'Republican', D: 'Democratic', I: 'Independent' }, idle = mode === 'idle';
for (const p of who) {
  let again = 0; const t = performance.now(), notes: string[] = [];
  for (let i = 0; i < Number(n); i++) {
    let s: GameState = createCareer({ ...SAMPLE, seed: `pres-${i}`, start: 'office', office: 'president', party: PARTY[p]!, position: { tax: p === 'D' ? 0.3 : p === 'R' ? -0.3 : 0.05, growth: 0.2 } }), ap = '', left = Number(days), wins = 0;
    while (left > 0) { const k = Math.min(182, left); s = playDays(s, k, idle ? { capitol: false, run: false } : {}); left -= k; ap += ` ${(overallApproval(s) * 100).toFixed(0)}`; } fromText(JSON.stringify(toFile(s)));
    const w = s.pres!, x = w.world; wins = s.elections.filter((e) => e.office === 'president' && e.winnerIds[0] === 'player' && e.kind === 'general').length; again += wins ? 1 : 0;
    notes.push(`${i} ${parts(s.day).y} ${s.office.id} won ${wins} approval${ap} | debt ${(w.debt / 1e12).toFixed(1)}T gap ${(w.gap / 1e9).toFixed(0)}B marks ${Object.values(w.marks).map(Math.round).join('/')} | laws ${w.laws.length} own ${w.bills.filter((b) => b.stage === 'law').length}/${w.bills.length} vetoes ${w.vetoes} orders ${w.orders.map((o) => o.status[1]).join('')} built ${w.works.built.length} | standing ${Math.round(x.standing)} crises ${x.past.map((c) => (s.history.some((h) => h.day === c.day && h.title.startsWith('It ends, more')) ? '=' : c.good ? '+' : '-')).join('')} deals ${Object.values(x.nations).reduce((m, z) => m + z.deals.length, 0)} | infl ${(s.economy.inflation * 100).toFixed(1)} growth ${(s.economy.growth * 100).toFixed(1)} jobless ${(s.economy.unemployment * 100).toFixed(1)} | run ${s.run?.stage ?? '-'} ${s.run?.electors?.player ?? ''} ${s.run?.note ?? ''} | ${legacy(s)?.title} ${Math.round(legacy(s)?.score ?? 0)}`);
  }
  console.log(`${p}: re-elected ${again} of ${n}. ${Math.round(performance.now() - t)}ms\n  ${notes.join('\n  ')}`);
}
