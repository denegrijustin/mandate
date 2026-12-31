import type { AskId, CommitteeId, ExtraId, IssueId, Position, PressId, StateOffice } from '../types.ts';
import { hash32 } from '../rng.ts';
import { STATES } from './states.ts';

/** Seats, Senate terms and minimum ages are public facts, gathered from the National Conference of State Legislatures,
 *  Ballotpedia and Wikipedia. Term limits are simplified. See docs/DATA_SOURCES.md for what is firm and what is not. */
export interface ChamberInfo { name: string; short: string; member: string; seats: number; every: 2 | 4; rem: number; age: number }
type Row = [senate: number, house: number, senateAge: number, houseAge: number, senateYears?: 2 | 4, senateRem?: number];
const ROWS: Record<string, Row> = {
  AL: [35, 105, 25, 21, 4, 2], AK: [20, 40, 25, 21], AZ: [30, 60, 25, 25, 2], AR: [35, 100, 25, 21], CA: [40, 80, 18, 18], CO: [35, 65, 25, 25], CT: [36, 151, 18, 18, 2], DE: [21, 41, 27, 24], FL: [40, 120, 21, 21], GA: [56, 180, 25, 21, 2],
  HI: [25, 51, 25, 18], ID: [35, 70, 18, 18, 2], IL: [59, 118, 21, 21], IN: [50, 100, 25, 21], IA: [50, 100, 25, 21], KS: [40, 125, 18, 18, 4, 0], KY: [38, 100, 30, 24], LA: [39, 105, 18, 18, 4, 3], ME: [35, 151, 25, 21, 2], MD: [47, 141, 25, 21, 4, 2],
  MA: [40, 160, 18, 18, 2], MI: [38, 110, 21, 21, 4, 2], MN: [67, 134, 21, 21, 4, 2], MS: [52, 122, 25, 21, 4, 3], MO: [34, 163, 30, 24], MT: [50, 100, 18, 18], NE: [0, 49, 21, 21], NV: [21, 42, 21, 21], NH: [24, 400, 30, 18, 2], NJ: [40, 80, 30, 21, 4, 3],
  NM: [42, 70, 25, 21, 4, 0], NY: [63, 150, 18, 18, 2], NC: [50, 120, 25, 21, 2], ND: [47, 94, 18, 18], OH: [33, 99, 18, 18], OK: [48, 101, 25, 21], OR: [30, 60, 21, 21], PA: [50, 203, 25, 21], RI: [38, 75, 18, 18, 2], SC: [46, 124, 25, 21, 4, 0],
  SD: [35, 70, 21, 21, 2], TN: [33, 99, 30, 21], TX: [31, 150, 26, 21], UT: [29, 75, 25, 25], VT: [30, 150, 18, 18, 2], VA: [40, 100, 21, 21, 4, 3], WA: [49, 98, 18, 18], WV: [34, 100, 25, 18], WI: [33, 99, 18, 18], WY: [31, 62, 25, 21],
};
/** Years allowed: in each chamber, or in both together. Lifetime in the game, although some states allow a return after a break. */
const LIMITS: Record<string, { years: number; both: boolean }> = { ...Object.fromEntries(['AZ', 'CO', 'FL', 'ME', 'MO', 'MT', 'NE', 'ND', 'OH', 'SD'].map((x) => [x, { years: 8, both: false }])), NV: { years: 12, both: false }, LA: { years: 12, both: false }, CA: { years: 12, both: true }, MI: { years: 12, both: true }, OK: { years: 12, both: true }, AR: { years: 12, both: true } };
export const limitOf = (state: string) => LIMITS[state] ?? null;
/** One chamber as the game knows it, or null where a state has none. `place` picks which half of a staggered Senate you live in. */
export function chamberOf(state: string, office: StateOffice, place: string): ChamberInfo | null {
  const st = STATES[state], r = ROWS[state]; if (!st?.chamber || !r) return null;
  if (office === 'state-house') { const [short, member] = st.chamber === 'House of Representatives' ? ['House', 'representative'] : st.chamber === 'House of Delegates' ? ['House', 'delegate'] : st.chamber === 'Legislature' ? ['Legislature', 'senator'] : ['Assembly', 'assembly member']; return { name: `${st.name} ${st.chamber}`, short, member: `state ${member}`, seats: r[1], every: st.every, rem: st.rem, age: r[3] }; }
  if (!r[0]) return null; const every = r[4] ?? 4; return { name: `${st.name} Senate`, short: 'Senate', member: 'state senator', seats: r[0], every, rem: r[5] ?? (every === 2 ? 0 : (hash32(`senate/${place}`) % 2) * 2), age: r[2] };
}
export interface BlocDef { id: string; name: string; party: 'Democratic' | 'Republican'; share: number; position: Position; cares: IssueId[]; wants: string }
const b = (id: string, name: string, share: number, tax: number, growth: number, cares: IssueId[], wants: string): BlocDef => ({ id, name, party: id.startsWith('d') ? 'Democratic' : 'Republican', share, position: { tax, growth }, cares, wants });
/** Groups of lawmakers. They are the game's own, not real caucuses. */
export const BLOCS: BlocDef[] = [
  b('d-lead', 'Democratic leaders', 0.09, 0.35, 0.1, ['parks', 'taxes'], 'Members who can be counted on'), b('d-prog', 'Progressives', 0.19, 0.85, -0.1, ['housing', 'transit'], 'Services paid for by those who earn most'), b('d-labor', 'Labor Democrats', 0.16, 0.5, 0.35, ['growth', 'roads'], 'Good wages and public works'), b('d-city', 'City Democrats', 0.21, 0.55, 0.3, ['transit', 'safety'], 'Money that reaches city blocks'),
  b('d-suburb', 'Suburban Democrats', 0.18, 0.15, 0.1, ['parks', 'housing'], 'Schools first and no surprises'), b('d-rural', 'Small-town Democrats', 0.07, -0.05, 0, ['roads', 'storm'], 'Roads, water and hospitals that stay open'), b('d-new', 'First-term Democrats', 0.1, 0.45, 0.15, ['safety', 'housing'], 'Something to show voters at home'),
  b('r-lead', 'Republican leaders', 0.09, -0.4, 0.2, ['taxes', 'growth'], 'Members who can be counted on'), b('r-tax', 'Tax cutters', 0.2, -0.85, 0.1, ['taxes'], 'Lower taxes, every year'), b('r-biz', 'Business Republicans', 0.18, -0.35, 0.65, ['growth', 'roads'], 'Fewer rules and faster permits'), b('r-rural', 'Farm and ranch Republicans', 0.2, -0.3, -0.15, ['storm', 'roads'], 'Water, roads and no rules made for cities'),
  b('r-suburb', 'Suburban Republicans', 0.12, -0.05, 0.15, ['parks', 'safety'], 'Good schools and a steady budget'), b('r-order', 'Law and order Republicans', 0.13, -0.3, -0.05, ['safety'], 'Officers, courts and prisons'), b('r-new', 'First-term Republicans', 0.08, -0.5, 0.1, ['taxes', 'safety'], 'Something to show voters at home'),
];
export const BLOC: Record<string, BlocDef> = Object.assign(Object.create(null), Object.fromEntries(BLOCS.map((x) => [x.id, x])));
export const COMMITTEES: Record<CommitteeId, { name: string; issues: IssueId[]; perk: string }> = {
  money: { name: 'Budget and taxes', issues: ['taxes', 'growth'], perk: 'Better odds in the budget fight.' }, schools: { name: 'Education', issues: ['parks'], perk: 'School bills get a friendly hearing.' }, safety: { name: 'Public safety and courts', issues: ['safety'], perk: 'Crime bills get a friendly hearing.' },
  roads: { name: 'Roads and water', issues: ['roads', 'transit', 'storm'], perk: 'Road and water bills get a friendly hearing.' }, homes: { name: 'Housing and health', issues: ['housing'], perk: 'Housing and health bills get a friendly hearing.' },
};
export const EXTRAS: Record<ExtraId, { name: string; about: string; trade: string }> = {
  phase: { name: 'Phase it in over three years', about: 'Easier for people who worry about cost.', trade: 'Voters feel it later.' }, sunset: { name: 'End it after five years', about: 'Wins over groups that dislike the idea.', trade: 'Your closest allies want it to last.' },
  towns: { name: 'Let towns choose how', about: 'Small towns and farm groups like local control.', trade: 'City groups call it uneven.' }, cap: { name: 'Cap what it can cost', about: 'Tax cutters can live with it.', trade: 'Groups that want services dislike it.' },
};
export const ASKS: Record<AskId, { name: string; about: string }> = {
  roads: { name: 'Road money', about: 'Rebuild the worst streets at home.' }, schools: { name: 'School building money', about: 'Better school grounds and parks in one area.' }, drains: { name: 'Flood control money', about: 'Bigger drains where water collects.' },
  safety: { name: 'A crisis response center', about: 'Faster help for emergencies at home.' }, buses: { name: 'Bus money', about: 'More service where traffic is worst.' }, cash: { name: 'A grant to the city', about: 'Goes straight into the city’s reserves.' },
};
export const PRESSES: Record<PressId, { name: string; about: string }> = {
  quiet: { name: 'Ask quietly', about: 'Costs nothing. Leaders help members they like.' }, trade: { name: 'Offer your vote', about: 'Better odds. You will owe the leaders a vote.' }, public: { name: 'Take it to the public', about: 'Works if people at home back you. Leaders dislike it.' },
};
