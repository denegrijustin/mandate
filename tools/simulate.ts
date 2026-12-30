/** Headless simulation. Usage: npm run simulate -- [years] [seeds] */
import { createCareer } from '../src/engine/world.ts';
import { SAMPLE } from '../src/engine/sample.ts';
import { playDays } from '../src/engine/bot.ts';
import { fmtDate } from '../src/engine/calendar.ts';
import { money, reconcile, totalPop } from '../src/engine/core.ts';
import { estimatedApproval } from '../src/engine/opinion.ts';
import { toFile } from '../src/engine/save.ts';
const years = Number(process.argv[2] ?? 8), seeds = Number(process.argv[3] ?? 3);
for (let i = 0; i < seeds; i++) {
  const t = performance.now(); let s = createCareer({ ...SAMPLE, seed: `sim-${i}`, start: i % 2 ? 'office' : 'campaign' }), hires = 0;
  s = playDays(s, Math.round(years * 365.25)); hires = s.audit.filter((a) => a.action === 'executed').length;
  const bad = Object.entries(reconcile(s)).filter(([, v]) => v !== 0), e = s.economy;
  console.log(`seed sim-${i}  ${fmtDate(s.day)}  office=${s.office.id}  approve=${Math.round(estimatedApproval(s).approve * 100)}%  pop=${totalPop(s).toLocaleString()}  reserves=${money(s.finance.balances.general)}  mill=${s.finance.budget.mill}  infl=${(e.inflation * 100).toFixed(1)}%  cost=${e.costIndex.toFixed(2)}  storms=${s.storms.length}  projects=${Object.values(s.projects).map((p) => p.stage).join('/') || 'none'}  executed=${hires}  elections=${s.elections.filter((x) => x.kind === 'general').map((x) => (x.winnerIds[0] === 'player' ? 'W' : 'L')).join('')}  save=${Math.round(JSON.stringify(toFile(s)).length / 1024)}KB  ledger=${bad.length ? 'BAD ' + JSON.stringify(bad) : 'ok'}  ${Math.round(performance.now() - t)}ms`);
}
