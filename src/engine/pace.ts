import type { GameState, Interrupt } from './types.ts';

/** Big years play in full. In a quiet stretch, small news waits for one review each season, so the clock stops less.
 *  Nothing that needs an answer is ever held back. */
export const emptyPace = (): GameState['pace'] => ({ quiet: true, held: [] });
export const HOLD = 60, SETTLE = 90;
/** True when no race, crisis, stadium deal or legislative session is under way. */
export function isQuiet(s: GameState): boolean {
  const c = s.capitol; return s.pace.quiet && !s.challenge && !s.retired && s.office.id !== 'resident' && s.day - s.office.since >= SETTLE && !s.race && !s.elected && !s.storms.some((x) => x.stage === 'response') && s.metro.stadium?.stage !== 'talks' && !(c?.seated && s.day >= c.opens && s.day <= c.closes + 10) && !(s.gov?.seated && (!!s.gov.disaster || (s.day >= s.gov.opens && s.day <= s.gov.closes + 24))) && !(s.congress?.seated && (!!s.congress.hearing || s.congress.spending?.stage === 'shut')) && !(s.pres?.seated && (s.pres.world.crisis?.stage === 'open' || !!s.pres.world.mission || s.pres.storm?.stage === 'response' || s.pres.shut !== null));
}
/** News that can wait: things already settled, and things nobody has to answer. */
export function canWait(s: GameState, level: Interrupt['level'], title: string, link: string | null): boolean {
  if (!isQuiet(s)) return false; const to = link?.split(':')[0] ?? '';
  if (level === 'auto') return true;
  if (level === 'notice') return !['proposal', 'prize', 'member', 'moment', 'vote', 'bill', 'budget', 'career', 'floor', 'state-budget', 'offer', 'deal', 'company', 'backers', 'desk', 'cabinet', 'state-book', 'plan', 'disaster', 'bloc', 'scene', 'state-works', 'state-work', 'us-vote', 'us-bill', 'us-spend', 'us-work', 'us-works', 'us-bloc', 'hearing', 'congress', 'oath', 'pres-cabinet', 'pres-post', 'pres-book', 'pres-mail', 'pres-bill', 'pres-court', 'pres-bank', 'pres-legacy', 'world-ask', 'nation', 'crisis', 'mission'].includes(to);
  if (level === 'result') return title.startsWith('Passed') && ['proposal', 'region'].includes(to);
  if (level === 'urgent') return title.endsWith(' resigned');
  return level === 'expiring' && s.proposals[link?.slice(9) ?? '']?.kind === 'appointment';
}
/** January, April, July and October. */
export const isSeason = (m: number, d: number) => d === 1 && m % 3 === 1;
