import type { MayorStyle, MeasureId, WantId } from '../types.ts';

/** Metro content. Data only. Every mayor, company and team is fictional. Dollar and job figures are at Olathe size
 *  and scale with the town. */
export const STYLES: Record<MayorStyle, { name: string; about: string; /** How far they push incentives, as a share of the asking price. */ push: number }> = {
  builder: { name: 'Builder', about: 'Wants cranes on the skyline. Bids hard and likes shared projects.', push: 0.85 },
  guardian: { name: 'Penny-pincher', about: 'Watches every dollar. Rarely overbids and doubts new costs.', push: 0.42 },
  dealmaker: { name: 'Dealmaker', about: 'Everything is a trade. Will share a win, and will outbid you if you let them.', push: 0.95 },
  showman: { name: 'Showman', about: 'Loves a headline. Raises the stakes when others are watching.', push: 1.05 },
};
export const WANTS: Record<WantId, { name: string; mine: string }> = {
  land: { name: 'Open land', mine: 'Better housing supply frees up land' }, taxes: { name: 'Low taxes', mine: 'Your property tax rate' }, workers: { name: 'Workers nearby', mine: 'Your population, and a regional rail line' },
  roads: { name: 'Easy access', mine: 'Street condition and traffic' }, living: { name: 'Quality of life', mine: 'Parks and safety' },
};
export interface PrizeTemplate { id: string; name: string; about: string; jobs: number; perJob: number; wants: Partial<Record<WantId, number>>; /** They already operate somewhere in the metro and may move. */ moving?: boolean; traffic: number; perk?: 'safety' | 'parks' | 'affordability'; catch: string }
export const PRIZES: PrizeTemplate[] = [
  { id: 'parts-plant', name: 'Battery parts plant', about: 'Three shifts, steady pay and a lot of trucks.', jobs: 1400, perJob: 9500, wants: { land: 0.45, taxes: 0.3, workers: 0.25 }, traffic: 7, catch: 'Truck traffic will wear down nearby streets.' },
  { id: 'hospital', name: 'Regional heart hospital', about: 'Two hundred beds and a helicopter pad. The nearest one now is across the metro.', jobs: 1100, perJob: 8500, wants: { living: 0.4, roads: 0.35, workers: 0.25 }, traffic: 4, perk: 'safety', catch: 'It pays no property tax, so the gain is mostly jobs and care.' },
  { id: 'headquarters', name: 'Insurance headquarters', about: 'They have outgrown their old tower and want a new address.', jobs: 1250, perJob: 11500, wants: { living: 0.45, taxes: 0.25, workers: 0.3 }, moving: true, traffic: 5, catch: 'These jobs already exist nearby. The region gains nothing overall.' },
  { id: 'warehouse', name: 'Grocery distribution hub', about: 'A million square feet beside a highway.', jobs: 900, perJob: 6000, wants: { roads: 0.45, land: 0.35, taxes: 0.2 }, traffic: 9, catch: 'Machines may replace some of the promised jobs.' },
  { id: 'campus', name: 'University health campus', about: 'Nursing and lab programs for two thousand students.', jobs: 650, perJob: 9000, wants: { living: 0.4, workers: 0.35, roads: 0.25 }, traffic: 3, perk: 'affordability', catch: 'Students need housing before the campus can pay off.' },
  { id: 'arena', name: 'Minor league arena', about: 'Hockey, concerts and graduations. The team wants a five-thousand-seat hall.', jobs: 420, perJob: 19000, wants: { roads: 0.4, living: 0.35, workers: 0.25 }, moving: true, traffic: 6, perk: 'parks', catch: 'Much of the spending moves from other local businesses.' },
  { id: 'lab', name: 'Animal health lab', about: 'Researchers, good salaries and a long lease.', jobs: 580, perJob: 13000, wants: { living: 0.45, workers: 0.35, taxes: 0.2 }, traffic: 2, catch: 'Many hires will come from other states.' },
  { id: 'call-center', name: 'Customer service center', about: 'Quick to open and quick to close.', jobs: 1000, perJob: 4500, wants: { workers: 0.45, taxes: 0.35, land: 0.2 }, moving: true, traffic: 4, catch: 'The last two cities to land one lost it within five years.' },
  { id: 'data-hub', name: 'Data center', about: 'A huge building, a huge power bill and few cars.', jobs: 180, perJob: 42000, wants: { land: 0.4, taxes: 0.45, roads: 0.15 }, traffic: 0, catch: 'Few jobs for the money, and heavy water and power use.' },
  { id: 'film', name: 'Streaming studio', about: 'Two sound stages and a tour. The company loves a good story about a city.', jobs: 520, perJob: 12500, wants: { living: 0.4, land: 0.3, taxes: 0.3 }, traffic: 2, perk: 'parks', catch: 'Studios move when a better credit comes along.' },
];
export const PRIZE: Record<string, PrizeTemplate> = Object.assign(Object.create(null), Object.fromEntries(PRIZES.map((p) => [p.id, p])));
export const COMPANIES = ['Harrow & Pine', 'Bluestem', 'Lattice Works', 'Cottonwood', 'Meridian North', 'Fallow Creek', 'Ninefold', 'Stonebriar', 'Tallgrass', 'Copperline', 'Wrenfield', 'Oxbow'];

export interface MeasureDef { id: MeasureId; name: string; about: string; effect: string; /** Your yearly share. */ annual: number; years: number; like: Record<MayorStyle, number>; stance: { tax: number; growth: number }; big?: boolean }
export const MEASURES: MeasureDef[] = [
  { id: 'crews', name: 'Shared emergency crews', about: 'One roster of fire crews, trucks and shelters for the whole metro.', effect: 'Neighbors always answer when a storm hits you, and readiness climbs.', annual: 240_000, years: 4, like: { builder: 0.12, guardian: 0.2, dealmaker: 0.1, showman: 0.12 }, stance: { tax: 0.2, growth: 0 } },
  { id: 'watershed', name: 'Watershed fund', about: 'Creeks ignore city limits. Upstream cities would help pay for downstream drains.', effect: 'Storm drains improve a little every month, in every neighborhood.', annual: 850_000, years: 4, like: { builder: 0.1, guardian: -0.08, dealmaker: 0.06, showman: -0.08 }, stance: { tax: 0.35, growth: -0.1 } },
  { id: 'transit', name: 'Regional rail line', about: 'Trains between the member cities, paid for by all of them.', effect: 'Opens after 18 months. Then traffic eases and employers rate you higher on access and workers.', annual: 2_900_000, years: 8, like: { builder: 0.25, guardian: -0.3, dealmaker: 0.05, showman: 0.15 }, stance: { tax: 0.6, growth: 0.4 } },
  { id: 'housing', name: 'Regional housing plan', about: 'Every member city agrees to allow its share of new homes.', effect: 'Homes get more affordable each month. Some homeowners object.', annual: 380_000, years: 4, like: { builder: 0.25, guardian: -0.12, dealmaker: 0.04, showman: -0.05 }, stance: { tax: 0.15, growth: 0.6 } },
  { id: 'truce', name: 'Incentive truce', about: 'Members stop trying to outbid each other for employers.', effect: 'No member may offer more than 40% of the asking price, including you.', annual: 0, years: 2, like: { builder: -0.12, guardian: 0.4, dealmaker: -0.2, showman: -0.22 }, stance: { tax: -0.3, growth: -0.2 } },
  { id: 'sports', name: 'Regional sports authority', about: 'An independent board with a small regional sales tax. It owns and maintains big-league venues.', effect: 'It can borrow for a stadium, so no city carries the debt alone. Shoppers pay a little more.', annual: 0, years: 20, like: { builder: 0.2, guardian: -0.3, dealmaker: 0.15, showman: 0.35 }, stance: { tax: 0.35, growth: 0.4 }, big: true },
];
export const MEASURE: Record<string, MeasureDef> = Object.assign(Object.create(null), Object.fromEntries(MEASURES.map((m) => [m.id, m])));

/** What neighboring cities do each month. Each act changes that city, so it matters in the next contest. */
export const ACTS: { note: string; by: MayorStyle[]; jobs?: number; pop?: number; marks?: Partial<Record<WantId, number>> }[] = [
  { note: 'approves a new office park near the highway', by: ['builder', 'dealmaker'], jobs: 0.012, marks: { land: -3, roads: -1 } }, { note: 'cuts its property tax rate', by: ['guardian', 'dealmaker'], marks: { taxes: 5, living: -2 } },
  { note: 'opens a riverfront park with a concert', by: ['showman', 'builder'], marks: { living: 5, taxes: -2 } }, { note: 'delays a trail bridge after bids come in high', by: ['guardian'], marks: { living: -2, taxes: 1 } },
  { note: 'annexes farmland for new homes', by: ['builder', 'dealmaker'], pop: 0.008, marks: { land: 5, roads: -2 } }, { note: 'widens its busiest road', by: ['builder', 'showman'], marks: { roads: 5, taxes: -2 } },
  { note: 'raises its street budget', by: ['builder', 'guardian'], marks: { roads: 3, taxes: -1 } }, { note: 'lures a restaurant group with free rent', by: ['showman', 'dealmaker'], jobs: 0.004, marks: { living: 2, taxes: -1 } },
  { note: 'freezes hiring to protect its reserves', by: ['guardian'], jobs: -0.002, marks: { taxes: 2, living: -2 } }, { note: 'breaks ground on apartments near downtown', by: ['builder', 'dealmaker'], pop: 0.005, marks: { workers: 3, roads: -1 } },
  { note: 'renames its main street and throws a parade', by: ['showman'], marks: { living: 1 } }, { note: 'loses a call center to another state', by: ['guardian', 'showman', 'dealmaker', 'builder'], jobs: -0.008, marks: { workers: 2 } },
];
export const TEAMS = ['Drovers', 'Ironclads', 'Harriers', 'Voyagers', 'Nightjars'];
