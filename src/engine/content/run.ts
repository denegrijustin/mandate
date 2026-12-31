import type { SkillId } from '../types.ts';
import { HOUSE_SEATS } from './congress.ts';
import { nth, toDay } from '../calendar.ts';

/** The race for president: real electoral votes and, simplified, the usual order of the primaries. Everyone in it is invented. */
export const CODES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'];
/** One for each seat in Congress, from the 2020 census, and three for the District of Columbia. */
export const ELECTORS: Record<string, number> = Object.fromEntries(CODES.map((c) => [c, c === 'DC' ? 3 : HOUSE_SEATS[c]! + 2]));
export const ALL_ELECTORS = 538, TO_WIN = 270, PER_ELECTOR = 4;
/** Delegates are the game's own simple scale: four for each electoral vote, in both parties. */
export const delegatesOf = (code: string) => ELECTORS[code]! * PER_ELECTOR;
export const ALL_DELEGATES = ALL_ELECTORS * PER_ELECTOR, MAJORITY = ALL_DELEGATES / 2 + 1;
/** Rough centers on the national map, for travel. */
export const AT: Record<string, [number, number]> = { AK: [125, 530], AL: [676, 436], AR: [568, 393], AZ: [203, 385], CA: [91, 284], CO: [330, 289], CT: [887, 193], DC: [828, 268], DE: [854, 257], FL: [742, 529], GA: [738, 425], HI: [319, 588], IA: [542, 229], ID: [202, 123], IL: [611, 276], IN: [666, 272], KS: [456, 308], KY: [682, 317], LA: [586, 478], MA: [901, 171], MD: [823, 265], ME: [924, 98], MI: [640, 126], MN: [538, 129], MO: [562, 312], MS: [614, 440], MT: [285, 97], NC: [791, 351], ND: [430, 103], NE: [436, 238], NH: [895, 134], NJ: [861, 232], NM: [310, 393], NV: [141, 268], NY: [835, 169], OH: [723, 252], OK: [449, 380], OR: [103, 130], PA: [808, 226], RI: [904, 185], SC: [777, 400], SD: [428, 176], TN: [679, 360], TX: [420, 474], UT: [227, 265], VA: [789, 299], VT: [873, 139], WA: [123, 58], WI: [595, 165], WV: [774, 280], WY: [306, 194] };
/** The four Census Bureau regions. */
export const PARTS = { northeast: 'CT ME MA NH NJ NY PA RI VT', midwest: 'IL IN IA KS MI MN MO NE ND OH SD WI', south: 'AL AR DC DE FL GA KY LA MD MS NC OK SC TN TX VA WV', west: 'AK AZ CA CO HI ID MT NV NM OR UT WA WY' } as const;
export type Part = keyof typeof PARTS;
export const PART_NAME: Record<Part, string> = { northeast: 'the Northeast', midwest: 'the Midwest', south: 'the South', west: 'the West' };
export const partOf = (code: string) => (Object.keys(PARTS) as Part[]).find((p) => PARTS[p].split(' ').includes(code))!;
/** When the last polls close, in minutes after 7 PM Eastern. States with two closing times use the later one. */
const CLOSE: [number, string][] = [[0, 'GA IN KY SC VT VA'], [30, 'NC OH WV'], [60, 'AL CT DC DE FL IL ME MD MA MS MO NH NJ OK PA RI TN'], [90, 'AR'], [120, 'AZ CO IA KS LA MI MN NE NM NY ND SD TX WI WY'], [180, 'MT NV UT'], [240, 'CA ID OR WA'], [300, 'HI'], [360, 'AK']];
export const CLOSES: Record<string, number> = Object.fromEntries(CLOSE.flatMap(([m, l]) => l.split(' ').map((c) => [c, m])));
/** One calendar for both parties, in the order recent years have used. Real dates change every cycle. */
export function calendar(year: number): { day: number; name: string; states: string[] }[] {
  const first = nth(year, 2, 1, 1), big = nth(year, 3, 2, 1), l = (x: string) => x.split(' ');
  return [
    { day: first, name: 'Iowa', states: ['IA'] }, { day: first + 8, name: 'New Hampshire', states: ['NH'] }, { day: big - 17, name: 'Nevada', states: ['NV'] }, { day: big - 10, name: 'South Carolina and Michigan', states: ['SC', 'MI'] },
    { day: big, name: 'Super Tuesday', states: l('AL AK AR CA CO ME MA MN NC OK TN TX UT VT VA') }, { day: big + 7, name: 'Georgia and three more', states: l('GA HI MS WA') }, { day: big + 14, name: 'Seven big states', states: l('AZ FL IL KS OH MO LA') },
    { day: big + 28, name: 'New York and four more', states: l('NY CT DE RI WI') }, { day: big + 49, name: 'Pennsylvania', states: ['PA'] }, { day: big + 63, name: 'Indiana and four more', states: l('IN MD NE WV ND') }, { day: big + 77, name: 'Kentucky and three more', states: l('KY OR ID WY') }, { day: big + 91, name: 'The last five', states: l('DC MT NJ NM SD') },
  ];
}
/** From this day the Republican calendar gives every delegate in a state to its winner. */
export const winnerTakesAll = (year: number) => toDay(year, 3, 15);
export const conventionDay = (year: number) => nth(year, 7, 1, 3);
export const swearIn = (year: number) => toDay(year + 1, 1, 20);
/** Congress counts the electoral votes. The House picks if nobody has 270. */
export const countDay = (year: number) => toDay(year + 1, 1, 6);
export const BALLOT_BY = (year: number) => toDay(year, 8, 31);

export type Rhythm = 'road' | 'donors' | 'media' | 'rest';
export const RHYTHM: Record<Rhythm, { name: string; about: string }> = {
  road: { name: 'On the road', about: 'Your stops win more ground, and people you meet remember it. Tiring.' }, donors: { name: 'With donors', about: 'Dinners that cost more than cars. The most money.' },
  media: { name: 'On every screen', about: 'More people everywhere learn your name, a little at a time.' }, rest: { name: 'Home for a few days', about: 'Your own bed. Energy comes back, and stops go better.' },
};
/** Three rounds in each debate. The opening shows what they are doing, and one answer fits it best. */
export type DebateWay = 'calm' | 'numbers' | 'story' | 'strike';
export const DEBATE_WAYS: Record<DebateWay, { name: string; about: string; skill: SkillId }> = {
  calm: { name: 'Stay calm and let it pass', about: 'For someone who wants you angry.', skill: 'trust' }, numbers: { name: 'Correct the numbers', about: 'For a claim that is not true.', skill: 'economics' },
  story: { name: 'Tell a real person’s story', about: 'For an answer nobody at home can follow.', skill: 'charisma' }, strike: { name: 'Say they did not answer', about: 'For someone who is dodging.', skill: 'speaking' },
};
export const OPENINGS: Record<string, { text: string; way: DebateWay }> = {
  poke: { text: '{foe} calls you “kid,” smiles, and waits for your face to change.', way: 'calm' }, talk: { text: '{foe} talks over you for the third time and looks delighted.', way: 'calm' }, laugh: { text: '{foe} laughs loudly into the microphone while you speak.', way: 'calm' }, family: { text: '{foe} brings up your family, then looks at the camera, not at you.', way: 'calm' },
  double: { text: '{foe} says prices doubled last year. They went up three percent.', way: 'numbers' }, record: { text: '{foe} says you voted against a bill that never existed.', way: 'numbers' }, first: { text: '{foe} says no other country has ever done this. Eleven have.', way: 'numbers' }, chart: { text: '{foe} holds up a chart. The years are in the wrong order.', way: 'numbers' },
  acronym: { text: '{foe} uses nine initials in one sentence. A man in the front row closes his eyes.', way: 'story' }, percent: { text: '{foe} has said “basis points” four times. The moderator is lost.', way: 'story' }, section: { text: '{foe} reads section 4, part b, out loud.', way: 'story' }, plan: { text: '{foe} describes a fourteen step plan and is only on step six.', way: 'story' },
  thanks: { text: '{foe} thanks the moderator, the city and the weather. The time runs out.', way: 'strike' }, other: { text: 'Asked about hospitals, {foe} talks warmly about highways.', way: 'strike' }, later: { text: '{foe} promises a plan “in the coming weeks,” as they did in the last debate.', way: 'strike' }, both: { text: 'Asked yes or no, {foe} says “that is the right question.”', way: 'strike' },
};
export type SpeechId = 'work' | 'change' | 'steady' | 'home';
export const SPEECHES: Record<SpeechId, { name: string; line: string; about: string; skill: SkillId }> = {
  work: { name: 'A fair day’s pay', line: '“Nobody in this country should work full time and be afraid of the mail.”', about: 'Lands hardest when you know your numbers.', skill: 'economics' }, change: { name: 'Turn the page', line: '“They have had their turn. Look around. That was it.”', about: 'Best when the president’s party is unpopular.', skill: 'speaking' },
  steady: { name: 'A steady hand', line: '“On the worst day, you should know who is answering the phone.”', about: 'Best for someone who has led through trouble.', skill: 'crisis' }, home: { name: 'Where I come from', line: '“I know what a pothole costs, and I know who hits it on the way to work.”', about: 'Best for someone people already like.', skill: 'charisma' },
};
/** The other people who want the job. Each is a type the game fills with an invented name. */
export const RIVALS: { id: string; bio: string; strategy: 'ground' | 'money' | 'media'; known: number; valence: number; tax: number; funds: number }[] = [
  { id: 'senator', bio: 'senator who has run before', strategy: 'money', known: 0.72, valence: 0.12, tax: 0.05, funds: 1.5 }, { id: 'governor', bio: 'two-term governor with a good story', strategy: 'ground', known: 0.5, valence: 0.17, tax: -0.12, funds: 1.1 },
  { id: 'firebrand', bio: 'House member who fills arenas', strategy: 'media', known: 0.6, valence: 0.08, tax: 0.42, funds: 0.9 }, { id: 'tycoon', bio: 'billionaire who has never lost, or run', strategy: 'money', known: 0.55, valence: 0, tax: -0.2, funds: 2.4 }, { id: 'general', bio: 'retired general with a bestselling book', strategy: 'media', known: 0.45, valence: 0.1, tax: 0, funds: 0.8 },
];
export const RIVAL_NOW = 'the president, running again';
export const MATES: Record<string, { name: string; about: string; lift: number; risk: number; home: number; unity: number }> = {
  neighbor: { name: 'Governor of a close state', about: 'Popular at home, unknown elsewhere.', lift: 0.02, risk: 0.3, home: 0.09, unity: 0 }, runner: { name: 'The rival you beat', about: 'Brings their voters. The two of you do not eat lunch together.', lift: 0.02, risk: 0.35, home: 0.05, unity: 0.06 },
  hand: { name: 'Thirty years in the Senate', about: 'Knows where every door leads. Voters who worry about you relax.', lift: 0.05, risk: 0.2, home: 0.03, unity: 0.02 }, star: { name: 'A former astronaut', about: 'Everyone likes them. Nobody knows what they think.', lift: 0.075, risk: 0.5, home: 0.04, unity: -0.01 },
  boss: { name: 'A company founder', about: 'Plain talk and deep pockets. Lawyers on call.', lift: 0.05, risk: 0.6, home: 0.03, unity: -0.02 },
};
/** What a check into someone's past can turn up, by how bad it is. */
export const FOUND = { clean: ['Two parking tickets, both paid.', 'A library book from 1994. They have offered to return it.', 'Nothing. The researchers sound disappointed.'], some: ['A tax bill paid two years late.', 'A lawsuit with a neighbor over a fence, still going.', 'A speaking fee nobody mentioned.'], bad: ['A house in the name of a brother-in-law nobody can find.', 'Three former aides who will not return calls, and one who will.', 'A company that closed the week before payday.'] } as const;
export const SCANDAL = ['A tax bill turns into a front page', 'A former aide of your running mate starts talking', 'Your running mate’s old company is in court'];
/** Jobs you can promise. Each can be promised once, and people will remember in January. */
export const JOBS = ['Secretary of State', 'Attorney General', 'Secretary of the Treasury', 'Secretary of Defense', 'Ambassador to the United Nations'];
/** Groups who decide when nobody has a majority. */
export const FLOOR_ASKS = ['a line in the platform about farm prices', 'a prime-time speech for their mayor', 'a promise to visit in the first hundred days', 'a new hospital for veterans', 'someone from home in the cabinet'];
export const STATE_LEADERS = ['governor', 'party chair', 'big-city mayor', 'senator', 'union leader', 'farm bureau president', 'former governor'];
