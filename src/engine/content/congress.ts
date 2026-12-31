import type { BlocId, HearingWay, IssueId, PanelId, RhythmId, UsOffice } from '../types.ts';
import { NATION } from './capitol.ts';
import { STATES } from './states.ts';
import type { StateMark } from './works.ts';

/** House seats after the 2020 census. They add up to 435. The next census will move some, which the game leaves out. */
export const HOUSE_SEATS: Record<string, number> = { AL: 7, AK: 1, AZ: 9, AR: 4, CA: 52, CO: 8, CT: 5, DE: 1, FL: 28, GA: 14, HI: 2, ID: 2, IL: 17, IN: 9, IA: 4, KS: 4, KY: 6, LA: 6, ME: 2, MD: 8, MA: 9, MI: 13, MN: 8, MS: 4, MO: 8, MT: 2, NE: 3, NV: 4, NH: 2, NJ: 12, NM: 3, NY: 26, NC: 14, ND: 1, OH: 15, OK: 5, OR: 6, PA: 17, RI: 2, SC: 7, SD: 1, TN: 9, TX: 38, UT: 4, VT: 1, VA: 11, WA: 10, WV: 2, WI: 8, WY: 1 };
/** Each state's two Senate seats come up in different years: 2024, 2026 and 2028, then every six years. */
export const SENATE_CLASS: Record<1 | 2 | 3, string> = {
  1: 'AZ CA CT DE FL HI IN ME MD MA MI MN MS MO MT NE NV NJ NM NY ND OH PA RI TN TX UT VT VA WA WV WI WY', 2: 'AL AK AR CO DE GA ID IL IA KS KY LA ME MA MI MN MS MT NE NH NJ NM NC OK OR RI SC SD TN TX VA WV WY', 3: 'AL AK AZ AR CA CO CT FL GA HI ID IL IN IA KS KY LA MD MO NV NH NY NC ND OH OK OR PA SC SD UT VT WA WI',
};
/** Remainder of a Senate class's election years when divided by six. */
const REM = { 1: 2, 2: 4, 3: 0 } as const;
export const senateRems = (state: string): number[] => ([1, 2, 3] as const).filter((k) => SENATE_CLASS[k].split(' ').includes(state)).map((k) => REM[k]);
export interface UsInfo { every: number; age: number; seats: number; needed: number; member: string; short: string; votes: (year: number) => boolean }
/** Null for the District of Columbia, which has no voting members. */
export function usInfo(state: string, office: UsOffice): UsInfo | null {
  if (!STATES[state] || !HOUSE_SEATS[state]) return null;
  return office === 'us-house' ? { every: 2, age: 25, seats: 435, needed: 218, member: 'representative', short: 'House', votes: (y) => y % 2 === 0 } : { every: 6, age: 30, seats: 100, needed: 60, member: 'senator', short: 'Senate', votes: (y) => senateRems(state).includes(y % 6) };
}
export const NATIONAL: BlocId[] = NATION.map((b) => b.id);

export const PANELS: Record<PanelId, { name: string; themes: string[]; perk: string }> = {
  money: { name: 'Spending', themes: ['us-prices'], perk: 'More project money for home every fall.' },
  health: { name: 'Health and retirement', themes: ['us-health', 'us-social-security'], perk: 'Health and Social Security bills get a friendly hearing.' },
  works: { name: 'Transport and energy', themes: ['us-infrastructure', 'us-climate'], perk: 'Road and energy bills get a friendly hearing.' },
  trade: { name: 'Trade and technology', themes: ['us-tariffs', 'us-tech'], perk: 'Trade and technology bills get a friendly hearing.' },
  justice: { name: 'Justice and borders', themes: ['us-immigration'], perk: 'Immigration bills get a friendly hearing.' },
  defense: { name: 'Defense and veterans', themes: ['us-defense'], perk: 'Defense bills get a friendly hearing.' },
};
export const PANEL_IDS = Object.keys(PANELS) as PanelId[];
/** What each step on a committee asks for: years served, and standing with your party out of 100. */
export const RANKS = [
  { name: 'Member', lead: 'Member', years: 0, party: 0, about: 'You ask questions near the end.' },
  { name: 'Subcommittee chair', lead: 'Senior member', years: 1.9, party: 48, about: 'You run hearings, and bills find you.' },
  { name: 'Committee chair', lead: 'Top member of the minority', years: 3.9, party: 60, about: 'Nothing on your subjects moves without you.' },
  { name: 'Party leadership', lead: 'Party leadership', years: 5.9, party: 74, about: 'You help decide what comes to the floor.' },
] as const;
export const RHYTHMS: Record<RhythmId, { name: string; about: string; trade: string }> = {
  washington: { name: 'Mostly Washington', about: 'Two extra meetings a week. You make every vote, and your party notices.', trade: 'People at home see less of you every week.' },
  split: { name: 'Home on weekends', about: 'One extra meeting a week. You hold steady at home.', trade: 'A late flight costs you a vote now and then.' },
  home: { name: 'Mostly home', about: 'People see you everywhere, and it shows on election day.', trade: 'No extra meetings, and you will miss votes unless you promise to be there.' },
};
/** What a senator or representative can put on the state map. Every project is invented. `cost` is in parts of a year's money, which is about seven. */
export interface FedWork { id: string; name: string; a: string; about: string; cost: number; days: number; does: Partial<Record<StateMark, number>>; likes: IssueId[]; pair: string; pairNote: string; opens: string; look: string }
export const FED_WORKS: FedWork[] = [
  { id: 'vets', name: 'Veterans clinic', a: 'a veterans clinic', about: 'Short lines, and coffee that is almost good.', cost: 3, days: 300, does: { safety: 3, jobs: 70 }, likes: ['safety'], pair: 'rail', pairNote: 'Patients can now arrive by train.', opens: 'The first patient outranked the doctor.', look: 'clinic' },
  { id: 'lab', name: 'Research lab', a: 'a research lab', about: 'Nobody can explain what it does. Everyone wants one.', cost: 5, days: 420, does: { jobs: 230 }, likes: ['growth'], pair: 'broadband', pairNote: 'The lab’s computers have stopped complaining.', opens: 'Something hummed. The scientists clapped.', look: 'school' },
  { id: 'rail', name: 'Passenger rail station', a: 'a passenger rail station', about: 'One platform, two trains a day and a very large clock.', cost: 4, days: 390, does: { congestion: -8, jobs: 60 }, likes: ['transit', 'roads'], pair: 'vets', pairNote: 'The clinic runs a van from the platform.', opens: 'The first train was four minutes early. Nobody was ready.', look: 'depot' },
  { id: 'levee', name: 'River levee', a: 'a river levee', about: 'Two miles of dirt that everyone is suddenly proud of.', cost: 4, days: 330, does: { stormwater: 13 }, likes: ['storm'], pair: 'refuge', pairNote: 'The river has somewhere better to go.', opens: 'A family walked all of it and declared it a hill.', look: 'pond' },
  { id: 'refuge', name: 'Wildlife refuge', a: 'a wildlife refuge', about: 'Forty kinds of birds and one very tame goose.', cost: 2, days: 210, does: { parks: 10, stormwater: 2 }, likes: ['parks', 'storm'], pair: 'levee', pairNote: 'Birds nest along the levee now.', opens: 'The goose attended. The goose bit a deputy secretary.', look: 'park' },
  { id: 'broadband', name: 'Rural internet hub', a: 'a rural internet hub', about: 'Fast internet for people who were promised it in 2009.', cost: 3, days: 240, does: { jobs: 110, affordability: 2 }, likes: ['growth', 'housing'], pair: 'lab', pairNote: 'The lab trains the people who run it.', opens: 'A farmer streamed the ceremony from a tractor.', look: 'tower' },
  { id: 'bridge', name: 'Interstate bridge', a: 'an interstate bridge', about: 'Replaces one that everybody crossed holding their breath.', cost: 6, days: 450, does: { roads: 11, congestion: -5 }, likes: ['roads', 'growth'], pair: 'army', pairNote: 'Trucks from the depot cross it all night.', opens: 'Six governors’ worth of photographs, and one very long ribbon.', look: 'ramp' },
  { id: 'army', name: 'Army repair depot', a: 'an Army repair depot', about: 'Fixes trucks the size of houses.', cost: 6, days: 420, does: { jobs: 320, congestion: 2 }, likes: ['growth', 'safety'], pair: 'bridge', pairNote: 'The heavy loads no longer go through downtown.', opens: 'A general cut the ribbon with a very large wrench.', look: 'troopers' },
];
export const FED_WORK: Record<string, FedWork> = Object.assign(Object.create(null), Object.fromEntries(FED_WORKS.map((x) => [x.id, x])));

/** Hearings. Each round shows how the witness is acting. The right way to ask follows from that. */
export const WAYS: Record<HearingWay, { name: string; about: string }> = {
  facts: { name: 'Check the numbers', about: 'For an answer that does not add up.' }, press: { name: 'Demand an answer', about: 'For a witness who is dodging.' }, listen: { name: 'Give them time', about: 'For a witness who has more to say.' },
};
export const TELLS: Record<string, { text: string; way: HearingWay }> = {
  round: { text: 'Every number they give ends in three zeros.', way: 'facts' }, twice: { text: 'They said forty sites. Page six of their own report says fourteen.', way: 'facts' }, average: { text: 'They keep saying “on average” and moving on quickly.', way: 'facts' }, chart: { text: 'They hold up a chart. The bottom of it is missing.', way: 'facts' },
  thanks: { text: 'They thank you for the question, twice, and do not answer it.', way: 'press' }, lawyer: { text: 'A lawyer leans in and whispers. They nod and read a statement.', way: 'press' }, recall: { text: '“I would have to get back to you on that.” It is the fifth time.', way: 'press' }, clock: { text: 'They talk slowly and look at the clock above your head.', way: 'press' },
  pause: { text: 'They start a sentence, stop, and look at the people behind them.', way: 'listen' }, letter: { text: 'They are holding a letter they have not mentioned.', way: 'listen' }, voice: { text: 'Their voice catches when they say how many people worked there.', way: 'listen' }, quiet: { text: 'They set down their notes and take off their glasses.', way: 'listen' },
};
export const TOPICS: Record<string, { panel: PanelId; title: string; witness: string }> = {
  storage: { panel: 'money', title: 'The $90 million storage room', witness: 'agency budget chief' }, checks: { panel: 'money', title: 'Checks mailed to the wrong people', witness: 'payments director' },
  insulin: { panel: 'health', title: 'Why one vial costs ten times more here', witness: 'drug company president' }, homes: { panel: 'health', title: 'What happened at the nursing homes', witness: 'nursing home owner' },
  rails: { panel: 'works', title: 'The train that left the tracks', witness: 'railroad safety chief' }, grid: { panel: 'works', title: 'Four days without power', witness: 'power company director' },
  chips: { panel: 'trade', title: 'The factory that never opened', witness: 'factory developer' }, phones: { panel: 'trade', title: 'The app that listened', witness: 'software company founder' },
  courts: { panel: 'justice', title: 'Nine years waiting for a hearing', witness: 'court administrator' }, border: { panel: 'justice', title: 'The camera towers that do not work', witness: 'contractor' },
  boots: { panel: 'defense', title: 'Boots that fall apart', witness: 'supply contractor' }, wait: { panel: 'defense', title: 'Veterans still waiting for a doctor', witness: 'clinic director' },
};
