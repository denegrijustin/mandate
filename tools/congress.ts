/** Scripted careers in Congress, for balance. Usage: node tools/congress.ts [office|campaign] [us-house|us-senate] [careers] [years] [party letters] [first office, held for a term before] */
import { createCareer } from '../src/engine/world.ts';
import { SAMPLE } from '../src/engine/sample.ts';
import { playDays } from '../src/engine/bot.ts';
import { reconcile } from '../src/engine/core.ts';
import { rankName, usDesk } from '../src/engine/congress.ts';
import { estimatedApproval } from '../src/engine/opinion.ts';
import { fromText, toFile } from '../src/engine/save.ts';
import type { OfficeId, Party } from '../src/engine/types.ts';
const [start = 'office', office = 'us-house', n = '4', years = '4', who = 'RDI', first = office] = process.argv.slice(2), PARTY: Record<string, Party> = { R: 'Republican', D: 'Democratic', I: 'Independent' };
for (const p of who) {
  let won = 0, ran = 0, laws = 0, filed = 0, builds = 0, clicks = 0; const t = performance.now(), notes: string[] = [];
  for (let i = 0; i < Number(n); i++) {
    let s = createCareer({ ...SAMPLE, seed: `us-${i}`, start: start as 'office', office: first as 'us-house', party: PARTY[p]!, position: { tax: p === 'D' ? 0.3 : p === 'R' ? -0.3 : 0.05, growth: 0.2 } });
    s = playDays(s, Math.round(Number(years) * 365.25), { office: office as OfficeId }); fromText(JSON.stringify(toFile(s))); const c = s.congress, e = s.elections.filter((x) => x.kind === 'general' && x.office === office);
    won += e.filter((x) => x.winnerIds[0] === 'player').length; ran += e.length; if (Object.values(reconcile(s)).some((x) => x)) console.log('LEDGER', i);
    if (c) { laws += c.laws.filter((l) => l.mine).length; filed += s.history.filter((h) => h.kind === 'bill' && h.title.startsWith('You file')).length; builds += c.works.built.length; clicks += s.audit.length; notes.push(`${e.map((x) => Math.round(1000 * x.totals.find((v) => v.id === 'player')!.votes / x.totals.reduce((a, v) => a + v.votes, 0)) / 10).join('/')} ${usDesk(s) ? rankName(s) : 'out'} name ${Math.round(c.name)} touch ${Math.round(c.touch)} party ${Math.round(c.party)} missed ${c.missed} hearings ${c.hearings} app ${Math.round(estimatedApproval(s).approve * 100)}`); }
  }
  console.log(`${p}: won ${won} of ${ran}. Laws ${laws} of ${filed} filed. Projects ${builds}. ${Math.round(performance.now() - t)}ms\n  ${notes.join('\n  ')}`);
}
