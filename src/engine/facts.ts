import type { GameState } from './types.ts';
import { FACTS } from './content/scenario.ts';
import { placeOf } from './place.ts';
import { chamberOf } from './content/capitol.ts';
import { ELECTORS } from './content/run.ts';
import { HOUSE_SEATS, usInfo } from './content/congress.ts';
import { govInfo } from './content/governor.ts';
type Fact = (typeof FACTS)[number];
const SHARED = ['term-start', 'finance-rules', 'recount', 'people'];
/** What is real in this career. Olathe's checked facts are never claimed for another town. */
export function factsFor(s: GameState): Fact[] {
  const p = placeOf(s), g = s.agenda, live = g?.items.filter((x) => x.live).length ?? 0;
  const issues: Fact[] = g ? [{ id: 'issues', claim: g.searched ? `${live} of ${g.items.length} issues come from real headlines gathered through ${g.searched}. The game sorts headlines into subjects by keyword, so some may be misplaced. The rest are common concerns.` : 'The issues are common concerns for a place this size. They did not come from the news.', status: g.searched ? 'estimate' : 'provisional', source: g.searched ? 'GDELT Project open data; each headline links to its publisher' : 'Game design' }, { id: 'answers', claim: 'Who likes each answer, what it costs and what it changes are game estimates.', status: 'estimate', source: 'Game model' }] : [];
  const k = chamberOf(p.state, 'state-house', p.id), up = chamberOf(p.state, 'state-senate', p.id), state: Fact[] = k ? [
    { id: 'chambers', claim: `The ${k.name} has ${k.seats} seats${up ? ` and the Senate has ${up.seats}` : '. The state has no second chamber'}. Term lengths and minimum ages follow public listings.`, status: 'verified', source: 'National Conference of State Legislatures, Ballotpedia and Wikipedia, read in December 2026' },
    { id: 'session', claim: 'Every state uses the same short session, committees, filing rules and veto rule. Term limits are simplified, and which years a district votes in may differ.', status: 'provisional', source: 'Game design' },
    { id: 'groups', claim: 'The groups of lawmakers, their leaders, the governor and the size of each party are invented.', status: 'fictional', source: 'Game model' },
  ] : [], i = govInfo(p.state);
  if (i) state.push(
    { id: 'governor', claim: `${p.stateName} elects its governor every ${i.every} years, with a minimum age of ${i.age} and ${i.limit ? `a limit of ${i.limit.terms} ${i.limit.terms === 1 ? 'term' : 'terms'}${i.limit.life ? ' in a lifetime' : ' in a row'}` : 'no term limit'}.`, status: 'verified', source: 'Ballotpedia, read in December 2026. Some limits are simplified, and so are a few override rules' },
    { id: 'counties', claim: `County names, lines, populations and 2024 votes for president on the state map are real.${p.state === 'AK' ? ' Alaska counts votes by other areas, so every borough shows the statewide result.' : p.state === 'CT' ? ' Connecticut now reports by planning region, so county votes are matched to the closest ones.' : ''}`, status: 'verified', source: 'US Census Bureau 2024 estimates and county lines; county returns compiled by Tony McGovern (MIT license)' },
    { id: 'regions', claim: 'The regions group neighboring counties for play. They are not official districts.', status: 'provisional', source: 'Game design' },
    { id: 'state-money', claim: 'The size of the state budget, its savings, the service scores and disaster costs are estimates from population.', status: 'estimate', source: 'Game model' },
    { id: 'cabinet', claim: 'Every state uses the same six cabinet jobs, one yearly budget and one big plan. Real states differ, and voters elect some of those officials.', status: 'provisional', source: 'Game design' });
  const us = usInfo(p.state, 'us-house'); if (i && us) state.push(
    { id: 'us-seats', claim: `${p.stateName} has ${HOUSE_SEATS[p.state]} of the 435 House seats, and its Senate seats come up in the years this game uses. A representative must be 25 and a senator 30. Most bills need 60 votes in the Senate.`, status: 'verified', source: 'US Census Bureau 2020 apportionment, the Constitution and Ballotpedia, read in December 2026' },
    { id: 'us-district', claim: 'Your House district is the regions closest to your home town. It does not follow the real district lines.', status: 'provisional', source: 'Game design' },
    { id: 'us-people', claim: 'Every president, group in Congress, leader and witness is invented, and so is the size of each party.', status: 'fictional', source: 'Game model' },
    { id: 'us-rules', claim: 'The calendar of Congress, its committees, the spending bill and shutdowns are simplified. The projects and what they cost are invented.', status: 'provisional', source: 'Game design' });
  state.push(
    { id: 'pres-votes', claim: `There are 538 electoral votes and 270 win. ${p.stateName} has ${ELECTORS[p.state]}. If nobody reaches 270, the House chooses with one vote for each state. A president must be 35.`, status: 'verified', source: 'US Constitution and the US Census Bureau 2020 apportionment' },
    { id: 'pres-lean', claim: 'Each state starts from how it voted for president in 2024. The hours its polls close follow the 2024 schedule.', status: 'verified', source: 'County returns compiled by Tony McGovern (MIT license); poll closing times from 270toWin, read in December 2026' },
    { id: 'pres-rules', claim: 'Both parties share one simplified primary calendar, close to the 2024 order, with four delegates for each electoral vote. The winner of every state takes all its electoral votes. In reality Maine and Nebraska split theirs.', status: 'provisional', source: 'Game design, after the 2024 calendar listed by 270toWin' },
    { id: 'pres-money', claim: 'The size of the national budget and debt is close to real totals for the late 2020s and rounded. What each step costs or brings in is a guess, and so is what it does.', status: 'estimate', source: 'Game model, after Congressional Budget Office outlooks' },
    { id: 'pres-term', claim: 'A president may be elected twice, needs two thirds of both chambers to be overruled on a veto, and must bring troops home after about 60 days without a vote in Congress.', status: 'verified', source: 'US Constitution, 22nd Amendment and the War Powers Resolution of 1973. The game shortens some steps' },
    { id: 'pres-world', claim: 'The countries on the world map are real, with lines from Natural Earth that take no side in any dispute. Every leader, quarrel, crisis, deal and quote is invented.', status: 'fictional', source: 'Game design; Natural Earth, public domain' },
    { id: 'pres-people', claim: 'Every candidate, running mate, poll and result in a race for president is made up.', status: 'fictional', source: 'Game model' });
  if (p.olathe) return [...FACTS, ...state, ...issues];
  return [
    { id: 'place', claim: `${p.name} is a real place in ${p.stateName} with about ${Math.round(p.popStart).toLocaleString('en-US')} people.`, status: 'verified', source: 'GeoNames and Overture Maps population figures, which may lag the latest census' },
    p.outlineReal ? { id: 'limits', claim: 'The outline on the map is the town’s mapped boundary, simplified to keep the game small.', status: 'verified', source: 'Overture Maps, OpenStreetMap contributors' } : { id: 'limits', claim: 'No mapped boundary was available, so the outline is a simple stand-in.', status: 'provisional', source: 'Game design' },
    { id: 'rules', claim: `Every town uses the same simplified government: a mayor and six council members, a hired city manager, and city elections in odd years. ${p.name}’s real charter and election dates may differ.`, status: 'provisional', source: 'Game design' },
    { id: 'areas', claim: 'The areas, wards and precincts, and their streets, drains, voters and jobs, are invented for play.', status: 'provisional', source: 'Game model' },
    { id: 'money', claim: 'The city budget, salaries and project costs are scaled from population. They are not the town’s real figures.', status: 'estimate', source: 'Game model' },
    { id: 'lean', claim: 'How voters lean between parties is a rough estimate for the whole state.', status: 'estimate', source: 'Game model' }, ...state, ...issues, ...FACTS.filter((f) => SHARED.includes(f.id)),
  ];
}
