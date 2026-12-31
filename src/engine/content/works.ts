import type { IssueId, ServiceId } from '../types.ts';

/** What a governor can put on the state map. Every work is invented. `cost` and `upkeep` are in parts per thousand of the state budget,
 *  so a big state pays more for the same thing. Building times are shorter than real ones. */
export type StateMark = 'roads' | 'parks' | 'safety' | 'stormwater' | 'affordability' | 'congestion' | 'jobs';
export interface StateWork {
  id: string; name: string; a: string; about: string; cost: number; upkeep: number; days: number;
  /** Points for the region it stands in. Jobs are counted per hundred thousand residents. */ does: Partial<Record<StateMark, number>>;
  /** What the whole state gains. */ mark?: [ServiceId | 'ready', number];
  /** Lawmakers who care about these subjects cheer, or complain. */ likes: IssueId[]; minds: IssueId[];
  /** Works better beside this one. */ pair: string; pairNote: string; opens: string; /** Which drawing it uses. */ look: string;
}
export const STATE_WORKS: StateWork[] = [
  { id: 'interchange', name: 'Highway interchange', a: 'a highway interchange', about: 'Four ramps and one very confusing sign.', cost: 5, upkeep: 0.1, days: 300, does: { roads: 7, congestion: -9 }, mark: ['roads', 1.5], likes: ['roads', 'growth'], minds: ['transit'], pair: 'fair', pairNote: 'Fair traffic now has a way out.', opens: 'The first driver through missed the exit and went around again.', look: 'ramp' },
  { id: 'campus', name: 'College campus', a: 'a college campus', about: 'Classrooms, dorms and a mascot nobody voted for.', cost: 8, upkeep: 0.35, days: 420, does: { jobs: 260, parks: 4 }, mark: ['schools', 2.5], likes: ['parks', 'growth'], minds: ['taxes'], pair: 'hospital', pairNote: 'Nursing students walk across the street to work.', opens: 'Two hundred freshmen are already lost.', look: 'school' },
  { id: 'hospital', name: 'Regional hospital', a: 'a regional hospital', about: 'So nobody has to drive two hours to be seen.', cost: 9, upkeep: 0.4, days: 450, does: { jobs: 200, safety: 3 }, mark: ['health', 3], likes: ['housing', 'storm'], minds: ['taxes'], pair: 'campus', pairNote: 'It trains its own nurses next door.', opens: 'The first baby born here is named after the parking garage.', look: 'clinic' },
  { id: 'lake', name: 'Flood control lake', a: 'a flood control lake', about: 'Holds back a flood. Holds many boats.', cost: 6, upkeep: 0.1, days: 360, does: { stormwater: 12, parks: 3 }, mark: ['ready', 3], likes: ['storm', 'roads'], minds: ['growth'], pair: 'statepark', pairNote: 'Campers can fish from the tent.', opens: 'The bass were delivered by truck and looked surprised.', look: 'pond' },
  { id: 'statepark', name: 'State park', a: 'a state park', about: 'Trails, cabins and a ranger who takes this seriously.', cost: 3, upkeep: 0.1, days: 240, does: { parks: 11 }, likes: ['parks', 'transit'], minds: ['growth'], pair: 'lake', pairNote: 'The best campsites now have a view of the water.', opens: 'The ranger cut the ribbon with a pocketknife.', look: 'park' },
  { id: 'windfarm', name: 'Wind farm', a: 'a wind farm', about: 'Pays rent to farmers and sells power to everyone.', cost: 7, upkeep: -0.5, days: 330, does: { jobs: 140 }, likes: ['growth', 'taxes'], minds: ['storm'], pair: 'interchange', pairNote: 'The blades fit under the bridge, by four inches.', opens: 'It spun on the first try. So did the reporters’ hats.', look: 'windfarm' },
  { id: 'troopers', name: 'Trooper post', a: 'a trooper post', about: 'Help that arrives before the coffee gets cold.', cost: 3, upkeep: 0.2, days: 220, does: { safety: 8 }, mark: ['safety', 2], likes: ['safety'], minds: ['housing'], pair: 'interchange', pairNote: 'They can see the ramps from the front desk.', opens: 'The first call was about a cow. The cow was fine.', look: 'troopers' },
  { id: 'homes', name: 'Workforce homes', a: 'workforce homes', about: 'Homes that a teacher and a welder can afford.', cost: 6, upkeep: 0.15, days: 330, does: { affordability: 7, jobs: 60 }, likes: ['housing', 'transit'], minds: ['taxes'], pair: 'campus', pairNote: 'New graduates can stay in the area.', opens: 'Forty families got keys. One got the wrong keys.', look: 'homes' },
  { id: 'fair', name: 'State fairground', a: 'a state fairground', about: 'A grandstand, a barn and a sculpture made of butter.', cost: 4, upkeep: 0.05, days: 260, does: { jobs: 110, parks: 5 }, likes: ['growth', 'storm'], minds: ['safety'], pair: 'interchange', pairNote: 'People can now reach the butter.', opens: 'The butter sculpture looks a little like you.', look: 'fair' },
];
export const STATE_WORK: Record<string, StateWork> = Object.assign(Object.create(null), Object.fromEntries(STATE_WORKS.map((x) => [x.id, x])));
