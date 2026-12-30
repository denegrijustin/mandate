import type { AreaState, BackgroundId, CohortId, DeptId, IssueId, Money, OfficeId, SkillId, CampaignActionType } from '../types.ts';

/** Facts used by the 2027 scenario. `verified` items were checked against the cited source on 2026-12-29.
 *  Anything marked provisional is a simplification and is labeled that way in the game. */
export const FACTS: { id: string; claim: string; status: 'verified' | 'estimate' | 'provisional' | 'fictional'; source: string }[] = [
  { id: 'gov-form', claim: 'Olathe has a modified mayor-council-manager government: a mayor, two at-large members and four ward members, all with four-year terms.', status: 'verified', source: 'Olathe Charter Ordinance 76, sec. 2.1–2.2; olatheks.gov Form of Government' },
  { id: 'mayor-role', claim: 'The mayor presides over the council, signs ordinances and has a full vote. The charter text lists no veto.', status: 'verified', source: 'Olathe Charter Ordinance 76, sec. 2.4' },
  { id: 'manager', claim: 'The council appoints the city manager. The manager hires and removes most city employees and prepares the budget. Council members may not direct hiring or firing.', status: 'verified', source: 'Olathe Charter Ordinance 76, sec. 2.8 and art. IV' },
  { id: 'council-hires', claim: 'The internal auditor and municipal judge are not appointed by the city manager.', status: 'verified', source: 'Olathe Charter Ordinance 76, art. IV' },
  { id: 'four-votes', claim: 'Four members make a quorum and an ordinance needs four yes votes. The council meets twice a month.', status: 'verified', source: 'Olathe Charter Ordinance 76, sec. 2.7–2.9' },
  { id: 'planning-commission', claim: 'The mayor appoints planning commissioners with the consent of the governing body, for three-year unpaid terms.', status: 'verified', source: 'Olathe Unified Development Ordinance 18.80.020' },
  { id: 'elections', claim: 'City elections are nonpartisan and held in odd years. The primary is the first Tuesday in August, used only to narrow a race to two. The general is the Tuesday after the first Monday in November.', status: 'verified', source: 'olatheks.gov Elections; Charter Ordinance 76, art. III; K.S.A. 25-2108a' },
  { id: 'eligibility', claim: 'A candidate for mayor must be 18, a U.S. citizen, a registered voter and an Olathe resident.', status: 'verified', source: 'olatheks.gov Elections' },
  { id: 'mayor-2027', claim: 'The mayor was last elected in November 2023, so the seat is next up in November 2027. The 2023 race drew 24,770 votes.', status: 'verified', source: 'Johnson County Election Office, 2023 official final results' },
  { id: 'population', claim: 'The 2020 census counted 141,290 residents, 72.3% of them adults.', status: 'verified', source: '2020 Census DP-1 via University of Kansas' },
  { id: 'budget', claim: 'The proposed 2027 general fund has $188.3 million in revenue, $185.3 million in spending and $63.3 million in reserves. The 2026 levy was 23.17 mills.', status: 'verified', source: 'City of Olathe 2027 proposed budget; Johnson County Post, Sept. 23, 2025' },
  { id: 'dept-split', claim: 'Fire, public works, planning and general government spending follow the 2027 proposal. The split between police, parks, emergency management and transfers is estimated.', status: 'estimate', source: 'City of Olathe 2027 proposed budget, with game estimates' },
  { id: 'districts', claim: 'City limits, roads, water, parks, schools and hospitals are real. The eight areas, four wards and forty precincts are illustrative, not official boundaries.', status: 'provisional', source: 'Overture Maps / OpenStreetMap; tools/geo/build_olathe.py' },
  { id: 'area-stats', claim: 'Area population, turnout, road condition and voter groups are estimates made for the game.', status: 'estimate', source: 'Game model' },
  { id: 'mayor-staff', claim: 'Olathe’s real mayor has no paid personal staff. The Mayor’s Office here is a fictional pilot program funded by the council.', status: 'provisional', source: 'Game design' },
  { id: 'term-start', claim: 'New terms start on the second Monday in January. Meeting weekdays and special meeting timing are also simplified.', status: 'provisional', source: 'Game design' },
  { id: 'finance-rules', claim: 'Campaign contribution limits and disclosure deadlines are not simulated yet.', status: 'provisional', source: 'Game design' },
  { id: 'recount', claim: 'A margin of half a percent or less triggers a recount, and a tie is settled by lot. Real recount rules differ.', status: 'provisional', source: 'Game design' },
  { id: 'people', claim: 'Every candidate, council member, city official, adviser, company and news outlet is fictional.', status: 'fictional', source: 'Game design' },
];

export const POP_2020 = 141290;
/** Growth assumption used to carry the 2020 census count to the scenario year. */
export const ANNUAL_GROWTH = 0.0075;
export const ADULT_SHARE = 0.723;
/** Registered voters as a share of adults. Estimate. */
export const REGISTERED_SHARE = 0.86;

export const ISSUES: Record<IssueId, { name: string; pledge: string }> = {
  roads: { name: 'Roads', pledge: 'Improve average street condition' },
  housing: { name: 'Housing costs', pledge: 'Make housing more affordable' },
  safety: { name: 'Public safety', pledge: 'Make neighborhoods safer' },
  taxes: { name: 'Taxes', pledge: 'Hold the property tax rate' },
  growth: { name: 'Jobs and growth', pledge: 'Add local jobs' },
  parks: { name: 'Parks and trails', pledge: 'Improve parks' },
  storm: { name: 'Storm readiness', pledge: 'Prepare the city for severe storms' },
  transit: { name: 'Getting around', pledge: 'Cut traffic delays' },
};
export const COHORTS: Record<CohortId, { name: string; tax: number; growth: number; turnout: number; issues: Partial<Record<IssueId, number>> }> = {
  families: { name: 'Families with children', tax: 0.1, growth: 0.1, turnout: 1.0, issues: { safety: 0.3, parks: 0.25, roads: 0.2, taxes: 0.15, transit: 0.1 } },
  renters: { name: 'Younger renters', tax: 0.4, growth: 0.45, turnout: 0.45, issues: { housing: 0.5, transit: 0.25, growth: 0.15, parks: 0.1 } },
  trades: { name: 'Trades and hourly workers', tax: -0.15, growth: 0.3, turnout: 0.75, issues: { growth: 0.3, housing: 0.25, roads: 0.25, taxes: 0.2 } },
  professionals: { name: 'Professionals and owners', tax: 0.05, growth: 0.35, turnout: 1.15, issues: { growth: 0.3, roads: 0.25, taxes: 0.25, transit: 0.2 } },
  retirees: { name: 'Retirees', tax: -0.45, growth: -0.4, turnout: 1.75, issues: { taxes: 0.4, safety: 0.3, storm: 0.15, roads: 0.15 } },
};
type Seed = Pick<AreaState, 'roads' | 'stormwater' | 'parks' | 'congestion' | 'affordability' | 'safety' | 'turnout' | 'lean' | 'cohorts'> & { jobsPer: number; landmark: string };
/** Starting conditions by illustrative area. All estimates. Conditions run from 0 (failing) to 100 (excellent). */
export const AREA_SEEDS: Record<string, Seed> = {
  'k10-north': { roads: 74, stormwater: 72, parks: 66, congestion: 48, affordability: 38, safety: 80, turnout: 1.05, lean: { tax: -0.05, growth: 0.15 }, cohorts: { families: 0.33, renters: 0.14, trades: 0.12, professionals: 0.29, retirees: 0.12 }, jobsPer: 0.72, landmark: 'K-10 corridor and Olathe Northwest High School' },
  northgate: { roads: 58, stormwater: 50, parks: 60, congestion: 52, affordability: 55, safety: 66, turnout: 0.88, lean: { tax: 0.05, growth: 0.05 }, cohorts: { families: 0.25, renters: 0.27, trades: 0.24, professionals: 0.11, retirees: 0.13 }, jobsPer: 0.5, landmark: 'Olathe North High School and Mill Creek' },
  'lake-olathe': { roads: 70, stormwater: 64, parks: 82, congestion: 38, affordability: 42, safety: 82, turnout: 1.12, lean: { tax: -0.15, growth: -0.15 }, cohorts: { families: 0.32, renters: 0.09, trades: 0.15, professionals: 0.25, retirees: 0.19 }, jobsPer: 0.25, landmark: 'Lake Olathe and Prairie Center Park' },
  'original-town': { roads: 46, stormwater: 38, parks: 52, congestion: 55, affordability: 62, safety: 58, turnout: 0.8, lean: { tax: 0.2, growth: 0.15 }, cohorts: { families: 0.2, renters: 0.34, trades: 0.27, professionals: 0.08, retirees: 0.11 }, jobsPer: 1.2, landmark: 'Downtown and the School for the Deaf' },
  'indian-creek': { roads: 60, stormwater: 52, parks: 68, congestion: 62, affordability: 50, safety: 72, turnout: 0.98, lean: { tax: 0.0, growth: -0.05 }, cohorts: { families: 0.27, renters: 0.2, trades: 0.18, professionals: 0.19, retirees: 0.16 }, jobsPer: 0.85, landmark: 'Indian Creek Greenway and Olathe East High School' },
  'black-bob': { roads: 63, stormwater: 58, parks: 70, congestion: 60, affordability: 48, safety: 75, turnout: 1.05, lean: { tax: -0.05, growth: -0.1 }, cohorts: { families: 0.28, renters: 0.16, trades: 0.18, professionals: 0.19, retirees: 0.19 }, jobsPer: 0.55, landmark: 'Black Bob Park and MidAmerica Nazarene University' },
  heritage: { roads: 72, stormwater: 66, parks: 74, congestion: 46, affordability: 40, safety: 82, turnout: 1.08, lean: { tax: -0.1, growth: 0.0 }, cohorts: { families: 0.35, renters: 0.1, trades: 0.15, professionals: 0.27, retirees: 0.13 }, jobsPer: 0.3, landmark: 'Heritage Park and the southeast subdivisions' },
  'lone-elm': { roads: 65, stormwater: 55, parks: 64, congestion: 44, affordability: 54, safety: 74, turnout: 0.92, lean: { tax: -0.1, growth: 0.2 }, cohorts: { families: 0.31, renters: 0.16, trades: 0.28, professionals: 0.13, retirees: 0.12 }, jobsPer: 0.95, landmark: 'Lone Elm Park, Olathe Hospital and the south I-35 job corridor' },
};
export const DEPTS: Record<DeptId, { name: string; base: Money; about: string }> = {
  police: { name: 'Police', base: 56_000_000, about: 'Patrol, investigations and dispatch' },
  fire: { name: 'Fire and rescue', base: 41_320_998, about: 'Fire stations, medical response and inspections' },
  streets: { name: 'Streets and public works', base: 13_407_117, about: 'Paving, engineering, snow and facilities' },
  parks: { name: 'Parks and libraries', base: 15_500_000, about: 'Parks, trails, recreation and the library' },
  planning: { name: 'Planning and permits', base: 3_509_371, about: 'Zoning, inspections and housing programs' },
  emergency: { name: 'Emergency management and drainage', base: 3_400_000, about: 'Sirens, shelters, drills and storm drains' },
  general: { name: 'City administration', base: 12_130_551, about: 'Manager, finance, legal, clerk and human resources' },
  transfers: { name: 'Transfers and existing debt', base: 40_045_556, about: 'Payments the city already owes and shared services' },
};
export const REVENUE_2027 = { property: 64_440_707, sales: 78_166_490, other: 45_673_941 };
export const RESERVES_2027 = 63_256_291;
export const MILL_2026 = 23.17;
export const OFFICE_ALLOTMENT = 940_000;
export const OFFICE_NAMES: Record<OfficeId, string> = { resident: 'Olathe resident', mayor: 'Mayor of Olathe', council: 'Olathe City Council, at large', 'kansas-house': 'Kansas House of Representatives' };

export const BACKGROUNDS: Record<BackgroundId, { name: string; strength: string; liability: string; skills: Partial<Record<SkillId, number>>; known: number; funds: Money; org: string }> = {
  business: { name: 'Business executive', strength: 'Raises money easily and reads a budget', liability: 'Some voters worry about whose side you are on', skills: { economics: 22, negotiation: 12, trust: -8 }, known: 0.1, funds: 32_000, org: 'commerce' },
  healthcare: { name: 'Healthcare executive', strength: 'Runs large teams and stays calm under pressure', liability: 'Known inside the hospital more than outside it', skills: { administration: 20, crisis: 14, charisma: -4 }, known: 0.09, funds: 25_000, org: 'firefighters' },
  teacher: { name: 'Teacher', strength: 'Trusted by families and speaks plainly', liability: 'Starts with little money', skills: { trust: 18, speaking: 14, economics: -6 }, known: 0.15, funds: 9_000, org: 'educators' },
  attorney: { name: 'Attorney', strength: 'Argues well and knows how councils work', liability: 'Can come across as guarded', skills: { negotiation: 20, speaking: 12, trust: -4 }, known: 0.09, funds: 22_000, org: 'homeowners' },
  veteran: { name: 'Veteran', strength: 'Leads in a crisis and works long days', liability: 'New to city finance', skills: { crisis: 20, endurance: 14, economics: -4 }, known: 0.1, funds: 13_000, org: 'firefighters' },
  organizer: { name: 'Community organizer', strength: 'Begins with volunteers and neighborhood ties', liability: 'Business groups are cautious', skills: { charisma: 16, endurance: 12, administration: -6 }, known: 0.16, funds: 7_000, org: 'neighbors' },
};
export const ORGS: Record<string, { name: string; issue: IssueId; position: { tax: number; growth: number }; reach: Partial<Record<CohortId, number>> }> = {
  commerce: { name: 'South Corridor Commerce League', issue: 'growth', position: { tax: -0.3, growth: 0.7 }, reach: { professionals: 0.16, trades: 0.06 } },
  firefighters: { name: 'Prairie Firefighters Association', issue: 'safety', position: { tax: 0.4, growth: 0.1 }, reach: { retirees: 0.1, families: 0.1, trades: 0.08 } },
  educators: { name: 'Olathe Area Educators Circle', issue: 'parks', position: { tax: 0.4, growth: 0 }, reach: { families: 0.16, renters: 0.06 } },
  homeowners: { name: 'United Homeowners Council', issue: 'taxes', position: { tax: -0.6, growth: -0.4 }, reach: { retirees: 0.16, professionals: 0.06 } },
  neighbors: { name: 'Neighbors First Coalition', issue: 'housing', position: { tax: 0.5, growth: 0.2 }, reach: { renters: 0.2, trades: 0.08 } },
};
export const ACTIONS: Record<CampaignActionType, { name: string; about: string; energy: number; cost: Money; needs?: 'area' | 'org' }> = {
  doors: { name: 'Knock on doors', about: 'Best way to win over one area. Volunteers multiply it.', energy: 7, cost: 150, needs: 'area' },
  calls: { name: 'Fundraising calls', about: 'Brings in money. Works better when people know you. Each extra session in a week raises less.', energy: 5, cost: 0 },
  townhall: { name: 'Hold a town hall', about: 'Raises name recognition and trust in one area.', energy: 8, cost: 900, needs: 'area' },
  press: { name: 'Release a policy plan', about: 'Reaches the whole city lightly and builds credibility.', energy: 4, cost: 300 },
  'debate-prep': { name: 'Prepare for a debate', about: 'Improves your next debate.', energy: 4, cost: 0 },
  endorsement: { name: 'Court a local group', about: 'Improves your odds of an endorsement.', energy: 4, cost: 100, needs: 'org' },
  volunteers: { name: 'Recruit volunteers', about: 'More volunteers make door knocking stronger.', energy: 5, cost: 250 },
  rest: { name: 'Take time off', about: 'Restores energy. Tired candidates make less progress.', energy: -20, cost: 0 },
};
