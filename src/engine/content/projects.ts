import type { Financing, Money } from '../types.ts';
export interface SiteDef { id: string; name: string; areaIds: string[]; at: [number, number]; route?: [number, number][]; note: string; costFactor: number; benefit: number; friction: number }
export interface ProjectDef {
  id: string; name: string; kind: 'development' | 'transit' | 'drainage'; about: string; partner: string; partnerRole: string; unit: string; scopeRange: [number, number, number]; defaultScope: number;
  baseCost: Money; perUnit: Money; annualPerUnit: Money; months: number; jobsPerUnit: number; homesPerUnit: number; ridersPerUnit: number; minCityShare: number; maxCityShare: number; communityName: string; financing: Financing[]; sites: SiteDef[];
}
const SF = 38.8836, RV = -94.797, S151 = 38.8547;
export const PROJECTS: ProjectDef[] = [
  { id: 'mixed-use', name: 'Mixed-use district', kind: 'development', about: 'Apartments over shops with offices and a public square.', partner: 'Prairie Gate Partners', partnerRole: 'developer', unit: 'homes', scopeRange: [150, 900, 50], defaultScope: 400,
    baseCost: 14_000_000, perUnit: 265_000, annualPerUnit: 420, months: 26, jobsPerUnit: 0.75, homesPerUnit: 1, ridersPerUnit: 0, minCityShare: 0.05, maxCityShare: 0.45, communityName: 'Homes at reduced rent', financing: ['tif', 'bonds', 'cash'],
    sites: [
      { id: 'downtown', name: 'Downtown, east of the courthouse', areaIds: ['original-town'], at: [-94.8135, 38.8815], note: 'Older pipes raise costs. Walkable and close to jobs.', costFactor: 1.12, benefit: 1.1, friction: 0.35 },
      { id: 'ridgeview-119', name: '119th and Ridgeview', areaIds: ['k10-north', 'northgate'], at: [-94.7965, 38.915], note: 'Easy highway access. Traffic is already heavy.', costFactor: 1.0, benefit: 1.0, friction: 0.55 },
      { id: 'lone-elm-south', name: 'Lone Elm at 159th', areaIds: ['lone-elm'], at: [-94.829, 38.8395], note: 'Open land and low cost. Needs new roads and drains.', costFactor: 0.92, benefit: 0.85, friction: 0.25 },
    ] },
  { id: 'rapid-bus', name: 'Rapid bus line', kind: 'transit', about: 'Frequent buses with priority at traffic signals and raised stops.', partner: 'Two Rivers Transit Compact', partnerRole: 'regional transit agency', unit: 'stops', scopeRange: [6, 20, 1], defaultScope: 12,
    baseCost: 9_000_000, perUnit: 1_650_000, annualPerUnit: 165_000, months: 20, jobsPerUnit: 4, homesPerUnit: 0, ridersPerUnit: 165, minCityShare: 0.25, maxCityShare: 0.9, communityName: 'Discounted fares', financing: ['bonds', 'cash'],
    sites: [
      { id: 'santa-fe', name: 'Santa Fe corridor, Parker to Black Bob', areaIds: ['original-town', 'indian-creek', 'black-bob'], at: [-94.7975, SF], route: [[-94.8345, SF], [-94.8195, SF], [RV, SF], [-94.7796, SF], [-94.7614, SF]], note: 'Links downtown, schools and shops. The strongest ridership.', costFactor: 1.08, benefit: 1.2, friction: 0.4 },
      { id: 'ridgeview', name: 'Ridgeview, College to 151st', areaIds: ['k10-north', 'northgate', 'original-town'], at: [RV, 38.897], route: [[RV, 38.9272], [RV, 38.9126], [RV, 38.8983], [RV, SF], [RV, 38.8691], [RV, S151]], note: 'Connects northern jobs to older neighborhoods.', costFactor: 1.0, benefit: 0.95, friction: 0.3 },
      { id: 'hospital', name: '151st Street, hospital to Heritage', areaIds: ['lone-elm', 'heritage', 'black-bob'], at: [-94.797, S151], route: [[-94.8345, S151], [-94.8267, S151], [RV, S151], [-94.7796, S151], [-94.7614, S151]], note: 'Serves hospital shifts. Fewer riders off-peak.', costFactor: 0.94, benefit: 0.75, friction: 0.25 },
    ] },
  { id: 'stormworks', name: 'Creek and storm drain upgrade', kind: 'drainage', about: 'Bigger culverts, detention ponds and restored creek banks.', partner: 'Three Creeks Watershed Fund', partnerRole: 'county watershed fund', unit: 'drain sites', scopeRange: [4, 24, 2], defaultScope: 10,
    baseCost: 2_500_000, perUnit: 1_050_000, annualPerUnit: 14_000, months: 14, jobsPerUnit: 1, homesPerUnit: 0, ridersPerUnit: 0, minCityShare: 0.5, maxCityShare: 1, communityName: 'Flood-prone homes served first', financing: ['bonds', 'cash'],
    sites: [
      { id: 'mill-creek', name: 'Mill Creek, Northgate and downtown', areaIds: ['northgate', 'original-town'], at: [-94.809, 38.899], note: 'The oldest drains in the city.', costFactor: 1.1, benefit: 1.25, friction: 0.15 },
      { id: 'indian-creek', name: 'Indian Creek, 119th to 135th', areaIds: ['indian-creek', 'black-bob'], at: [-94.7719, 38.8876], note: 'Repeated street flooding after heavy rain.', costFactor: 1.0, benefit: 1.0, friction: 0.15 },
      { id: 'cedar-creek', name: 'Cedar Creek, Lone Elm to Lake Olathe', areaIds: ['lone-elm', 'lake-olathe'], at: [-94.8419, 38.845], note: 'Protects growth areas before they fill in.', costFactor: 0.9, benefit: 0.8, friction: 0.1 },
    ] },
];
export const PROJECT: Record<string, ProjectDef> = Object.assign(Object.create(null), Object.fromEntries(PROJECTS.map((p) => [p.id, p])));
export const FINANCING: Record<Financing, { name: string; about: string }> = {
  bonds: { name: 'City bonds', about: 'Borrow now and repay over 20 years with interest.' },
  tif: { name: 'Tax increment financing', about: 'New property tax from the site repays its costs, so the general fund waits years to benefit.' },
  cash: { name: 'Cash from reserves', about: 'No interest, but it drains savings the city may need.' },
};
