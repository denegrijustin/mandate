/** Facts and simplifications for each state. Chamber names, capitals and regular election years are public facts.
 *  `tilt` is a rough game estimate of how the state has leaned (-1 Republican to 1 Democratic), and `storm` is the
 *  hazard the game uses there. Neither is a forecast. */
export type StormId = 'thunder' | 'tropical' | 'winter' | 'river' | 'monsoon';
export interface StateInfo { name: string; capital: string; chamber: string | null; every: 2 | 4; rem: number; tilt: number; storm: StormId }
const HOUSE = 'House of Representatives', ASM = 'State Assembly', DEL = 'House of Delegates';
type Row = [name: string, capital: string, tilt: number, storm: StormId, chamber?: string, every?: 2 | 4, rem?: number];
const ROWS: Record<string, Row> = {
  AL: ['Alabama', 'Montgomery', -0.28, 'thunder', HOUSE, 4, 2], AK: ['Alaska', 'Juneau', -0.12, 'winter'], AZ: ['Arizona', 'Phoenix', -0.03, 'monsoon'], AR: ['Arkansas', 'Little Rock', -0.3, 'thunder'],
  CA: ['California', 'Sacramento', 0.26, 'river', ASM], CO: ['Colorado', 'Denver', 0.11, 'thunder'], CT: ['Connecticut', 'Hartford', 0.17, 'winter'], DE: ['Delaware', 'Dover', 0.15, 'tropical'], DC: ['District of Columbia', 'Washington', 0.8, 'thunder', ''],
  FL: ['Florida', 'Tallahassee', -0.09, 'tropical'], GA: ['Georgia', 'Atlanta', -0.02, 'tropical'], HI: ['Hawaii', 'Honolulu', 0.25, 'tropical'], ID: ['Idaho', 'Boise', -0.34, 'winter'], IL: ['Illinois', 'Springfield', 0.14, 'thunder'], IN: ['Indiana', 'Indianapolis', -0.18, 'thunder'], IA: ['Iowa', 'Des Moines', -0.12, 'thunder'],
  KS: ['Kansas', 'Topeka', -0.16, 'thunder'], KY: ['Kentucky', 'Frankfort', -0.28, 'thunder'], LA: ['Louisiana', 'Baton Rouge', -0.2, 'tropical', HOUSE, 4, 3], ME: ['Maine', 'Augusta', 0.08, 'winter'], MD: ['Maryland', 'Annapolis', 0.3, 'tropical', DEL, 4, 2], MA: ['Massachusetts', 'Boston', 0.3, 'winter'],
  MI: ['Michigan', 'Lansing', 0.01, 'winter'], MN: ['Minnesota', 'Saint Paul', 0.05, 'winter'], MS: ['Mississippi', 'Jackson', -0.2, 'tropical', HOUSE, 4, 3], MO: ['Missouri', 'Jefferson City', -0.17, 'thunder'], MT: ['Montana', 'Helena', -0.18, 'winter'], NE: ['Nebraska', 'Lincoln', -0.2, 'thunder', 'Legislature', 4, 0],
  NV: ['Nevada', 'Carson City', 0, 'monsoon', ASM], NH: ['New Hampshire', 'Concord', 0.05, 'winter'], NJ: ['New Jersey', 'Trenton', 0.12, 'tropical', 'General Assembly', 2, 1], NM: ['New Mexico', 'Santa Fe', 0.09, 'monsoon'], NY: ['New York', 'Albany', 0.2, 'winter', ASM], NC: ['North Carolina', 'Raleigh', -0.02, 'tropical'], ND: ['North Dakota', 'Bismarck', -0.35, 'winter', HOUSE, 4, 0],
  OH: ['Ohio', 'Columbus', -0.09, 'thunder'], OK: ['Oklahoma', 'Oklahoma City', -0.33, 'thunder'], OR: ['Oregon', 'Salem', 0.15, 'river'], PA: ['Pennsylvania', 'Harrisburg', 0, 'winter'], RI: ['Rhode Island', 'Providence', 0.18, 'winter'], SC: ['South Carolina', 'Columbia', -0.14, 'tropical'], SD: ['South Dakota', 'Pierre', -0.28, 'winter'],
  TN: ['Tennessee', 'Nashville', -0.27, 'thunder'], TX: ['Texas', 'Austin', -0.1, 'thunder'], UT: ['Utah', 'Salt Lake City', -0.21, 'monsoon'], VT: ['Vermont', 'Montpelier', 0.32, 'winter'], VA: ['Virginia', 'Richmond', 0.07, 'tropical', DEL, 2, 1], WA: ['Washington', 'Olympia', 0.19, 'river'], WV: ['West Virginia', 'Charleston', -0.38, 'thunder', DEL], WI: ['Wisconsin', 'Madison', 0, 'winter', ASM], WY: ['Wyoming', 'Cheyenne', -0.43, 'winter'],
};
export const STATES: Record<string, StateInfo> = Object.assign(Object.create(null), Object.fromEntries(Object.entries(ROWS).map(([id, [name, capital, tilt, storm, chamber = HOUSE, every = 2, rem = 0]]) => [id, { name, capital, tilt, storm, chamber: chamber || null, every, rem }])));
/** Months run from the first to the last month of the season and may wrap past December. `sure` is the month in
 *  which the first storm of a career always arrives, so the system is taught. */
export const STORMS: Record<StormId, { small: string; big: string; months: number[]; sure: number; opens: string }> = {
  thunder: { small: 'Severe thunderstorms and flash flooding', big: 'Tornado and flash flooding', months: [4, 5, 6, 7], sure: 6, opens: 'Winter' },
  tropical: { small: 'Tropical storm and flooding', big: 'Hurricane and storm surge', months: [7, 8, 9, 10], sure: 9, opens: 'Heavy rain' },
  winter: { small: 'Ice storm and flooding', big: 'Blizzard and power failures', months: [12, 1, 2, 3], sure: 2, opens: 'Winter' },
  river: { small: 'Windstorm and flooding', big: 'Days of heavy rain and mudslides', months: [11, 12, 1, 2, 3], sure: 2, opens: 'Heavy rain' },
  monsoon: { small: 'Monsoon storm and flash flooding', big: 'Violent monsoon storm and flash flooding', months: [7, 8, 9], sure: 8, opens: 'Summer heat' },
};
