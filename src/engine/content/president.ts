import type { CohortId, DealKind, Position, PresLine, PresPostId, PresRhythm, ViceTask } from '../types.ts';

/** Words and numbers for the presidency at home. Money is rounded, real in size and simplified in shape. Everyone here is invented. */
export const LINES: Record<PresLine, { name: string; about: string; base: number }> = {
  health: { name: 'Health and care', about: 'Medicare, clinics, medicine and veterans', base: 1_900 }, schools: { name: 'Schools and families', about: 'Classrooms, child care, food and rent help', base: 720 },
  defense: { name: 'Defense', about: 'Ships, bases, pay and readiness', base: 930 }, justice: { name: 'Safety and borders', about: 'Courts, agents, ports of entry and disaster crews', base: 240 }, science: { name: 'Science and energy', about: 'Labs, power lines and weather satellites', base: 210 },
};
export const LINE_IDS = Object.keys(LINES) as PresLine[];
/** Billions a year: what one step of a line costs, what one step of tax brings in, and everything the budget does not touch. */
export const STEP_COST = 70, TAX_GAIN = 210, INCOME = 5_300, FIXED = 2_000;
export const LEVELS = [-1, 0, 1, 2], TAXES = [-1, 0, 1];
export const LEVEL_NAME: Record<string, string> = { '-1': 'Cut', 0: 'Hold', 1: 'Grow', 2: 'Grow fast' }, TAX_NAME: Record<string, string> = { '-1': 'Cut taxes', 0: 'Hold taxes', 1: 'Raise taxes at the top' };

export const POSTS_US: Record<PresPostId, { name: string; job: string; about: string; does: string }> = {
  state: { name: 'Secretary of State', job: 'Secretary of State', about: 'Talks to the world so that you do not have to do all of it.', does: 'Talks with other countries go faster, and envoys do more in a crisis.' },
  treasury: { name: 'Secretary of the Treasury', job: 'Secretary of the Treasury', about: 'Signs the money. Literally.', does: 'The economy grows a little faster, and tariffs hurt a little less.' },
  defense: { name: 'Secretary of Defense', job: 'Secretary of Defense', about: 'Runs the largest employer in the country.', does: 'Defense money goes further, and missions abroad are safer.' },
  justice: { name: 'Attorney General', job: 'Attorney General', about: 'Your government’s lawyer, and not yours.', does: 'Your executive orders hold up better in court.' },
  un: { name: 'Ambassador to the United Nations', job: 'Ambassador to the United Nations', about: 'Sits in very long meetings on your behalf.', does: 'The world’s view of the country improves, and allies answer faster.' },
  homeland: { name: 'Secretary of Homeland Security', job: 'Secretary of Homeland Security', about: 'Storms, ports, borders and long lines.', does: 'You have more crews when disaster strikes.' },
};
export const POST_US_IDS = Object.keys(POSTS_US) as PresPostId[];
export const KIND_US = { expert: { name: 'The expert', about: 'Knows the building. Lawmakers respect them.' }, ally: { name: 'The loyal friend', about: 'Was there when nobody was. Still learning the job.' }, bridge: { name: 'The bridge', about: 'From the other party. Your side grumbles, theirs softens.' }, promised: { name: 'The promise', about: 'You gave them your word during the campaign.' } } as const;
export const BIOS = { expert: ['Ran the department’s hardest office for nine years.', 'Wrote the manual. Then rewrote it, shorter.', 'Has testified forty times and never once said “I do not recall.”'], ally: ['Drove your first campaign van.', 'Answered your phone when it only rang with bill collectors.', 'Has believed in this longer than you have.'], bridge: ['Voted against your party for twenty years and brought cookies to the votes.', 'Lost a seat by being reasonable at the wrong moment.', 'Famous for reading bills before voting on them.'], promised: ['Backed you when it counted, and remembers the exact date.'] };
export const TROUBLES = ['took a private jet to a conference about saving fuel', 'has been answering official mail from a personal account called “bigfish88”', 'gave a contract to a cousin, then said they had never met the cousin', 'told a reporter what everyone thinks of the vice president’s singing', 'spent $31,000 on a dining table and called it “a conference surface”'];

export const RHYTHMS_US: Record<PresRhythm, { name: string; about: string; trade: string }> = {
  desk: { name: 'At the desk', about: 'The five lines of government improve a little faster.', trade: 'People see less of you.' }, road: { name: 'On the road', about: 'Approval rises a little across the country each week, most where your teams are.', trade: 'It is tiring.' },
  hill: { name: 'On Capitol Hill', about: 'One more meeting a week, and every group in Congress warms slowly.', trade: 'Nobody outside Washington notices.' }, world: { name: 'On the phone abroad', about: 'Talks move faster, and every leader you deal with warms slowly.', trade: 'People at home ask who is minding the store.' },
};
export const VICE: Record<ViceTask, { name: string; about: string }> = {
  senate: { name: 'Count votes in the Senate', about: 'Senators lean a little toward your bills and your picks.' }, road: { name: 'Visit the states', about: 'Wins a little ground each week where you are weakest.' }, abroad: { name: 'Go to funerals and summits', about: 'One leader a week warms to you.' }, rest: { name: 'Have lunch with you', about: 'You trust each other more, and your stress falls.' },
};
export const VICE_WAS: Record<string, string> = { neighbor: 'A governor who still calls it “my state”', runner: 'The rival you beat, still a little', hand: 'Thirty years in the Senate', star: 'A former astronaut', boss: 'A company founder' };

type Likes = Record<CohortId, number>;
const L = (families: number, renters: number, trades: number, professionals: number, retirees: number): Likes => ({ families, renters, trades, professionals, retirees });
/** Things a president can do alone. Each can be thrown out by the courts, and undone by the next president. */
export interface UsOrder { id: string; name: string; about: string; trade: string; likes: Likes; position: Position; /** How likely judges are to dislike it, before anything else. */ risk: number; mark?: Partial<Record<PresLine, number>>; jobs?: number; prices?: number; world?: number }
export const US_ORDERS: UsOrder[] = [
  { id: 'fees', name: 'Ban surprise fees', about: 'Airlines, hotels and ticket sellers must show the whole price first.', trade: 'Companies raise the first price and complain.', likes: L(0.5, 0.6, 0.4, 0.1, 0.5), position: { tax: 0.3, growth: -0.2 }, risk: 0.22, prices: -0.0006 },
  { id: 'permits', name: 'Answer permits in a year', about: 'Every agency must say yes or no within twelve months.', trade: 'Some things that needed a longer look will not get one.', likes: L(0.1, 0.1, 0.6, 0.5, 0), position: { tax: -0.2, growth: 0.7 }, risk: 0.2, jobs: 0.0009, mark: { science: 0.12 } },
  { id: 'overtime', name: 'Pay more people overtime', about: 'Managers in name only get paid for hour forty-one.', trade: 'Some firms cut hours instead.', likes: L(0.4, 0.6, 0.7, -0.4, 0), position: { tax: 0.5, growth: -0.3 }, risk: 0.42, prices: 0.0004 },
  { id: 'vets', name: 'Hire veterans first', about: 'A clear path into federal jobs for people leaving the service.', trade: 'Others wait longer for the same jobs.', likes: L(0.2, 0, 0.5, 0, 0.5), position: { tax: 0, growth: 0 }, risk: 0.06, mark: { defense: 0.1 } },
  { id: 'lands', name: 'Protect more public land', about: 'Two million acres stay as they are, elk included.', trade: 'Towns that counted on drilling lose the work.', likes: L(0.3, 0.3, -0.4, 0.3, 0.2), position: { tax: 0.3, growth: -0.6 }, risk: 0.24, mark: { science: 0.08 }, jobs: -0.0004 },
  { id: 'drill', name: 'Open more land to drilling', about: 'Faster leases for oil, gas and the metals in your phone.', trade: 'Neighbors get trucks, dust and lawsuits.', likes: L(0, -0.2, 0.7, 0.1, 0.1), position: { tax: -0.4, growth: 0.6 }, risk: 0.28, prices: -0.0006, jobs: 0.0005 },
  { id: 'border', name: 'Send more agents to the border', about: 'Shorter lines at the gates, more eyes between them.', trade: 'Families wait longer for answers.', likes: L(0.2, -0.5, 0.4, 0, 0.6), position: { tax: 0, growth: -0.4 }, risk: 0.34, mark: { justice: 0.22 }, world: -0.05 },
  { id: 'dreamers', name: 'Shield people who came as children', about: 'No removal for those who grew up here and pass a check.', trade: 'Opponents sue the same afternoon.', likes: L(0.2, 0.7, 0, 0.4, -0.2), position: { tax: 0.3, growth: 0.4 }, risk: 0.5, jobs: 0.0004, world: 0.05 },
  { id: 'pills', name: 'Cap the price of insulin and nine more', about: 'Ten common medicines at one low price.', trade: 'Drug makers call it theft, with charts.', likes: L(0.6, 0.6, 0.5, 0.1, 0.8), position: { tax: 0.5, growth: -0.2 }, risk: 0.46, mark: { health: 0.24 } },
  { id: 'robots', name: 'Label anything made by a machine', about: 'Pictures, voices and customer service must say so.', trade: 'Tech companies call it a brake.', likes: L(0.5, 0.3, 0.4, -0.1, 0.6), position: { tax: 0.2, growth: -0.4 }, risk: 0.3, mark: { science: 0.05 } },
  { id: 'forms', name: 'Cut one federal form in three', about: 'If nobody has read it since 1987, it goes.', trade: 'It turns out somebody did read that one.', likes: L(0.3, 0.1, 0.5, 0.6, 0.3), position: { tax: -0.4, growth: 0.4 }, risk: 0.16, jobs: 0.0005 },
  { id: 'lunch', name: 'Free breakfast in every public school', about: 'Paid from money Congress already set aside, mostly.', trade: 'Budget hawks count every pancake.', likes: L(0.8, 0.7, 0.4, 0, 0.1), position: { tax: 0.6, growth: 0 }, risk: 0.36, mark: { schools: 0.22 } },
];
export const US_ORDER: Record<string, UsOrder> = Object.assign(Object.create(null), Object.fromEntries(US_ORDERS.map((o) => [o.id, o])));
export const MAX_ORDERS = 5;

/** What a national law does, by subject. */
export const LAW_DOES: Record<string, { mark?: Partial<Record<PresLine, number>>; growth?: number; prices?: number; world?: number; roads?: number; storm?: number }> = {
  'us-prices': { prices: -0.004 }, 'us-immigration': { mark: { justice: 5 }, growth: 0.001 }, 'us-health': { mark: { health: 7 } }, 'us-tariffs': { growth: 0.0025, world: 3 }, 'us-social-security': { mark: { health: 3, schools: 2 } }, 'us-climate': { mark: { science: 6 }, storm: 4, world: 3 }, 'us-infrastructure': { roads: 5, growth: 0.002 }, 'us-defense': { mark: { defense: 7 }, world: 2 }, 'us-tech': { mark: { science: 5 }, growth: 0.0015 },
};

export const STORMS: { kind: string; parts: string[]; hits: [number, number]; need: [number, number]; text: string }[] = [
  { kind: 'Hurricane', parts: ['FL', 'LA', 'TX', 'NC', 'SC', 'GA', 'AL', 'MS', 'NY', 'NJ'], hits: [2, 3], need: [4, 8], text: 'The water is in the living rooms and the power is out in three time zones’ worth of phone calls.' },
  { kind: 'Wildfires', parts: ['CA', 'OR', 'WA', 'CO', 'MT', 'NM', 'AZ', 'ID', 'NV', 'UT'], hits: [2, 3], need: [4, 7], text: 'The sky is orange at noon. Whole towns are on the road with the dog and the photo albums.' },
  { kind: 'River floods', parts: ['MO', 'IA', 'IL', 'KS', 'NE', 'KY', 'TN', 'OH', 'WV', 'AR', 'MN'], hits: [2, 3], need: [3, 6], text: 'The river has decided it lives downtown now.' },
  { kind: 'Tornadoes', parts: ['OK', 'KS', 'TX', 'AL', 'MS', 'MO', 'IN', 'TN', 'AR', 'NE'], hits: [2, 3], need: [3, 6], text: 'Eleven touched down in one evening. People are digging with their hands.' },
  { kind: 'Ice storm', parts: ['TX', 'OK', 'ME', 'VT', 'NH', 'NY', 'PA', 'MI', 'VA', 'MA'], hits: [2, 3], need: [3, 5], text: 'Two million homes are dark, and it is nine degrees.' },
  { kind: 'Earthquake', parts: ['CA', 'WA', 'OR', 'AK', 'UT', 'SC', 'MO', 'NV'], hits: [1, 2], need: [6, 10], text: 'Forty seconds. The bridges are closed and the hospitals are working by flashlight.' },
];
export const STORM_CALLS: Record<string, { name: string; about: string; trade: string }> = {
  declare: { name: 'Declare a national emergency', about: 'Unlocks federal crews and money.', trade: 'Everything that goes wrong is now yours.' }, guard: { name: 'Call up the Guard', about: 'Four more crews, at once.', trade: 'Governors like to be asked first.' }, go: { name: 'Go there', about: 'Stand in it with them. People remember who came.', trade: 'It takes a lot out of you, and slows traffic for ambulances.' }, rules: { name: 'Waive the paperwork', about: 'Help moves faster everywhere.', trade: 'Some of the money will walk away.' },
};
export const BASE_CREWS = 8;

export const COURT_SEATS = 9;
export const LIBRARIES: Record<string, { name: string; about: string }> = {
  home: { name: 'Next to the old city hall', about: 'Your green folder is in the first glass case. The parking is free.' }, school: { name: 'Inside your old high school', about: 'The gym is now a model of your office. The bleachers stayed.' }, river: { name: 'A long low building by the water', about: 'Glass on every side. The geese have opinions.' }, small: { name: 'One room at the public library', about: 'You asked them to spend the rest on books.' },
};
export const DEALS: Record<DealKind, { name: string; about: string; trade: string; tie: number }> = {
  trade: { name: 'Trade deal', about: 'Lower tariffs on both sides. More exports, lower prices.', trade: 'Some factories at home will not survive it.', tie: 0.1 }, security: { name: 'Security pact', about: 'Share bases, ships and warnings. Helps in every later crisis.', trade: 'Their problems become yours.', tie: 0.3 }, science: { name: 'Science and energy pact', about: 'Shared labs, shared satellites, one very long acronym.', trade: 'It costs money, and rivals read the papers too.', tie: 0 },
};
