import type { GameState } from './types.ts';
import { FACTS } from './content/scenario.ts';
import { placeOf } from './place.ts';
type Fact = (typeof FACTS)[number];
const SHARED = ['term-start', 'finance-rules', 'recount', 'people'];
/** What is real in this career. Olathe's checked facts are never claimed for another town. */
export function factsFor(s: GameState): Fact[] {
  const p = placeOf(s), g = s.agenda, live = g?.items.filter((x) => x.live).length ?? 0;
  const issues: Fact[] = g ? [{ id: 'issues', claim: g.searched ? `${live} of ${g.items.length} issues come from real headlines gathered through ${g.searched}. The game sorts headlines into subjects by keyword, so some may be misplaced. The rest are common concerns.` : 'The issues are common concerns for a place this size. They did not come from the news.', status: g.searched ? 'estimate' : 'provisional', source: g.searched ? 'GDELT Project open data; each headline links to its publisher' : 'Game design' }, { id: 'answers', claim: 'Who likes each answer, what it costs and what it changes are game estimates.', status: 'estimate', source: 'Game model' }] : [];
  if (p.olathe) return [...FACTS, ...issues];
  return [
    { id: 'place', claim: `${p.name} is a real place in ${p.stateName} with about ${Math.round(p.popStart).toLocaleString('en-US')} people.`, status: 'verified', source: 'GeoNames and Overture Maps population figures, which may lag the latest census' },
    p.outlineReal ? { id: 'limits', claim: 'The outline on the map is the town’s mapped boundary, simplified to keep the game small.', status: 'verified', source: 'Overture Maps, OpenStreetMap contributors' } : { id: 'limits', claim: 'No mapped boundary was available, so the outline is a simple stand-in.', status: 'provisional', source: 'Game design' },
    { id: 'rules', claim: `Every town uses the same simplified government: a mayor and six council members, a hired city manager, and city elections in odd years. ${p.name}’s real charter and election dates may differ.`, status: 'provisional', source: 'Game design' },
    { id: 'areas', claim: 'The areas, wards and precincts, and their streets, drains, voters and jobs, are invented for play.', status: 'provisional', source: 'Game model' },
    { id: 'money', claim: 'The city budget, salaries and project costs are scaled from population. They are not the town’s real figures.', status: 'estimate', source: 'Game model' },
    { id: 'lean', claim: 'How voters lean between parties is a rough estimate for the whole state.', status: 'estimate', source: 'Game model' }, ...issues, ...FACTS.filter((f) => SHARED.includes(f.id)),
  ];
}
