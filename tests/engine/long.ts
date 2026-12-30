import { expect, it } from 'vitest';
import { campaign } from '../helpers.ts';
import { playDays } from '../../src/engine/bot.ts';
import { reconcile } from '../../src/engine/core.ts';
import { toFile } from '../../src/engine/save.ts';
// Four seeds of 26 years: 104 simulated years. One file each, so they run side by side.
export const long = (seed: string) => it(`stays healthy for 26 years: ${seed}`, () => {
  let worst = 0; const s = playDays(campaign(seed), 365 * 26, { check: (x) => { worst = Math.max(worst, x.economy.inflation); if (Object.values(reconcile(x)).some((d) => d)) throw new Error('Ledger is off'); } });
  expect(s.day - s.startDay).toBeGreaterThanOrEqual(365 * 26); expect(worst).toBeLessThan(0.12); expect(s.economy.unemployment).toBeLessThan(0.15); expect(s.council).toHaveLength(6); expect(s.mayorName).toBeTruthy(); expect(s.elections.length).toBeGreaterThan(6);
  const size = JSON.stringify(toFile(s)).length; expect(size).toBeLessThan(3_000_000); expect(s.finance.balances.general).toBeGreaterThan(-1); const heads = s.news.slice(-40).map((n) => n.headline); expect(new Set(heads).size / heads.length).toBeGreaterThan(0.3);
  expect(s.areas.reduce((n, a) => n + a.pop, 0)).toBeGreaterThan(100_000); expect(s.areas.reduce((n, a) => n + a.pop, 0)).toBeLessThan(400_000);
  console.log(seed, 'KB', Math.round(size / 1024), 'reserves M', Math.round(s.finance.balances.general / 1e6), 'people', Object.keys(s.people).length, 'elections won', s.elections.filter((e) => e.winnerIds[0] === 'player').length, 'inflation max', worst.toFixed(3), 'headline variety', (new Set(heads).size / heads.length).toFixed(2));
}, 120_000);
