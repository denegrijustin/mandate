import type { DisasterCall, IssueId, PostId, ServiceId } from '../types.ts';

/** Election years, terms, limits and minimum ages for governor are public facts, read from Ballotpedia in December 2026.
 *  Override votes follow the same source, by group. Kansas elects its governor in 2026, 2030 and so on. */
export interface GovInfo { every: 2 | 4; rem: number; age: number; /** Terms allowed, or null. */ limit: { terms: number; life: boolean } | null; /** Share of each chamber needed to override a veto. */ override: number }
const REM: Record<string, number> = { ...Object.fromEntries(['DE', 'IN', 'MO', 'MT', 'NC', 'ND', 'UT', 'WA', 'WV'].map((x) => [x, 0])), KY: 3, LA: 3, MS: 3, NJ: 1, VA: 1 };
const AGE: Record<string, number> = { AZ: 25, CA: 18, IL: 25, KS: 25, LA: 25, MA: 18, MN: 25, MT: 25, NV: 25, OH: 18, OK: 31, RI: 18, SD: 21, VT: 18, WA: 18, WI: 18 };
const FREE = ['CT', 'ID', 'IL', 'IA', 'MA', 'MN', 'NH', 'NY', 'TX', 'UT', 'VT', 'WA', 'WI'], LIFE = ['AR', 'CA', 'DE', 'MI', 'MS', 'MO', 'NV', 'ND', 'OK'];
const HALF = ['AL', 'AR', 'IN', 'KY', 'TN', 'WV'], FIFTHS = ['DE', 'IL', 'MD', 'NE', 'NC', 'OH', 'RI'];
export const govInfo = (state: string): GovInfo | null => (state === 'DC' ? null : { every: ['NH', 'VT'].includes(state) ? 2 : 4, rem: ['NH', 'VT'].includes(state) ? 0 : REM[state] ?? 2, age: AGE[state] ?? 30, limit: FREE.includes(state) ? null : { terms: state === 'VA' ? 1 : 2, life: LIFE.includes(state) }, override: HALF.includes(state) ? 0.5 : FIFTHS.includes(state) ? 0.6 : 2 / 3 });
export const overrideText = (n: number) => (n === 0.5 ? 'more than half' : n === 0.6 ? 'three-fifths' : 'two-thirds');

export const POSTS: Record<PostId, { title: string; short: string; does: string; service: ServiceId | null }> = {
  money: { title: 'Budget director', short: 'Budget', does: 'Finds savings, so every budget stretches further.', service: null }, schools: { title: 'Education secretary', short: 'Schools', does: 'Moves the school mark faster.', service: 'schools' }, health: { title: 'Health secretary', short: 'Health', does: 'Moves the health mark faster.', service: 'health' },
  roads: { title: 'Transportation secretary', short: 'Roads', does: 'Moves the road mark faster.', service: 'roads' }, safety: { title: 'Public safety secretary', short: 'Safety', does: 'Moves the safety mark and leads disaster crews.', service: 'safety' }, jobs: { title: 'Commerce secretary', short: 'Jobs', does: 'Helps the state economy grow.', service: null },
};
export const POST_IDS = Object.keys(POSTS) as PostId[];
export const KINDS = { expert: { name: 'Expert', about: 'Knows the work. Owes you nothing.' }, ally: { name: 'Your ally', about: 'Loyal, and your party likes the choice.' }, bridge: { name: 'From the other party', about: 'Wins trust across the aisle. Your own side grumbles.' } } as const;
/** `share` is the part of the state budget it takes, `step` what one notch costs, in percent of the whole budget. */
export const SERVICES: Record<ServiceId, { name: string; step: number; low: string; high: string; cares: IssueId }> = {
  schools: { name: 'Schools', step: 1.2, low: 'Bigger classes', high: 'More teachers and better pay', cares: 'parks' }, health: { name: 'Health care', step: 0.9, low: 'Clinics cut hours', high: 'More clinics and shorter waits', cares: 'housing' }, roads: { name: 'Roads and transit', step: 0.6, low: 'Repairs wait', high: 'Faster repairs', cares: 'roads' }, safety: { name: 'Public safety', step: 0.4, low: 'Fewer troopers', high: 'More troopers and emergency crews', cares: 'safety' },
};
export const SERVICE_IDS = Object.keys(SERVICES) as ServiceId[];
export const TAX_STEP = 1.3, LEVELS = ['Deep cut', 'Cut', 'Keep up', 'Grow', 'Big push'], TAXES = ['Big tax cut', 'Tax cut', 'No change', 'Tax increase', 'Big tax increase'];
export const CALLS: Record<DisasterCall, { name: string; about: string }> = {
  declare: { name: 'Declare a state emergency', about: 'Puts the National Guard under your orders. Crews do little without it.' }, aid: { name: 'Ask Washington for help', about: 'If the president agrees, federal money pays most of the rebuilding.' }, speak: { name: 'Speak to the state', about: 'Tell people what to do and what comes next.' },
};
