import type { Money, OfficeId, TraitId } from '../types.ts';
export type Appointer = 'player' | 'player-with-consent' | 'council' | 'manager';
export interface Role {
  id: string; title: string; group: 'campaign' | 'mayor' | 'council' | 'manager'; appointer: Appointer; about: string; effect: string;
  salary: [Money, Money]; weights: Partial<Record<TraitId, number>>; field: string; scarce?: boolean;
}
export const ROLES: Role[] = [
  { id: 'campaign-manager', title: 'Campaign manager', group: 'campaign', appointer: 'player', about: 'Runs the calendar and the team', effect: 'Every campaign action works better', salary: [36_000, 62_000], weights: { competence: 3, leadership: 3, experience: 2 }, field: 'Campaign management' },
  { id: 'field-director', title: 'Field director', group: 'campaign', appointer: 'player', about: 'Organizes volunteers and canvassing', effect: 'Stronger door knocking and recruiting', salary: [26_000, 44_000], weights: { competence: 2, leadership: 3, communication: 2 }, field: 'Field organizing' },
  { id: 'fundraiser', title: 'Fundraiser', group: 'campaign', appointer: 'player', about: 'Finds donors and tracks money', effect: 'Raises money each week', salary: [28_000, 48_000], weights: { competence: 3, communication: 3, integrity: 1 }, field: 'Fundraising' },
  { id: 'pollster', title: 'Pollster', group: 'campaign', appointer: 'player', about: 'Measures what voters think', effect: 'Cheaper, sharper polls', salary: [28_000, 50_000], weights: { competence: 4, experience: 2, integrity: 1 }, field: 'Survey research', scarce: true },
  { id: 'campaign-comms', title: 'Communications lead', group: 'campaign', appointer: 'player', about: 'Handles press, ads and debates', effect: 'Stronger ads, plans and debate prep', salary: [28_000, 48_000], weights: { communication: 4, competence: 2, crisis: 1 }, field: 'Communications' },

  { id: 'chief-of-staff', title: 'Chief of staff', group: 'mayor', appointer: 'player', about: 'Ranks your decisions and coordinates the office', effect: 'Better briefings, one more meeting a week', salary: [118_000, 158_000], weights: { competence: 3, leadership: 3, loyalty: 2, experience: 2 }, field: 'Public administration' },
  { id: 'budget-adviser', title: 'Budget adviser', group: 'mayor', appointer: 'player', about: 'Checks cost estimates and the city budget', effect: 'Narrower cost ranges and fewer overruns', salary: [92_000, 128_000], weights: { competence: 4, integrity: 2, experience: 2 }, field: 'Public finance' },
  { id: 'planning-adviser', title: 'Planning adviser', group: 'mayor', appointer: 'player', about: 'Works on land use, housing and transit deals', effect: 'Better project terms and shorter reviews', salary: [88_000, 120_000], weights: { competence: 3, communication: 2, experience: 2 }, field: 'City planning' },
  { id: 'emergency-adviser', title: 'Emergency policy adviser', group: 'mayor', appointer: 'player', about: 'Connects you to emergency planning', effect: 'Higher storm readiness and faster response', salary: [84_000, 116_000], weights: { crisis: 4, competence: 2, leadership: 2 }, field: 'Emergency management', scarce: true },
  { id: 'communications', title: 'Communications adviser', group: 'mayor', appointer: 'player', about: 'Explains decisions to residents and the press', effect: 'Softens bad news and amplifies good news', salary: [78_000, 108_000], weights: { communication: 4, integrity: 1, crisis: 1 }, field: 'Public affairs' },
  { id: 'council-liaison', title: 'Council liaison', group: 'mayor', appointer: 'player', about: 'Works with council members before votes', effect: 'Better vote counts and warmer relationships', salary: [76_000, 104_000], weights: { communication: 3, loyalty: 1, experience: 3 }, field: 'Legislative affairs' },

  { id: 'planning-commissioner', title: 'Planning commissioner', group: 'mayor', appointer: 'player-with-consent', about: 'Unpaid three-year seat. You nominate and the council must consent.', effect: 'Shapes how fast projects get through review', salary: [0, 0], weights: { competence: 2, integrity: 3, experience: 1 }, field: 'Architecture and land use' },
  { id: 'internal-auditor', title: 'Internal auditor', group: 'council', appointer: 'council', about: 'Independent of the city manager. The whole council decides; you may put a name forward.', effect: 'Finds waste and flags conflicts', salary: [112_000, 146_000], weights: { integrity: 4, competence: 3, experience: 2 }, field: 'Government auditing', scarce: true },

  { id: 'finance-director', title: 'Finance director', group: 'manager', appointer: 'manager', about: 'Runs city finance', effect: '', salary: [150_000, 190_000], weights: { competence: 3 }, field: 'Public finance' },
  { id: 'public-works-director', title: 'Public works director', group: 'manager', appointer: 'manager', about: 'Runs streets, drains and facilities', effect: '', salary: [150_000, 190_000], weights: { competence: 3 }, field: 'Civil engineering' },
  { id: 'police-chief', title: 'Police chief', group: 'manager', appointer: 'manager', about: 'Leads the police department', effect: '', salary: [160_000, 205_000], weights: { leadership: 3 }, field: 'Law enforcement' },
  { id: 'fire-chief', title: 'Fire chief', group: 'manager', appointer: 'manager', about: 'Leads fire and medical response', effect: '', salary: [160_000, 205_000], weights: { leadership: 3 }, field: 'Fire service' },
  { id: 'emergency-manager', title: 'Emergency manager', group: 'manager', appointer: 'manager', about: 'Plans for and runs disaster response', effect: '', salary: [105_000, 140_000], weights: { crisis: 3 }, field: 'Emergency management' },
  { id: 'planning-director', title: 'Planning director', group: 'manager', appointer: 'manager', about: 'Runs zoning and permits', effect: '', salary: [140_000, 175_000], weights: { competence: 3 }, field: 'City planning' },
];
export const ROLE: Record<string, Role> = Object.assign(Object.create(null), Object.fromEntries(ROLES.map((r) => [r.id, r])));
/** Roles the office holder can fill, or put forward, in each office. */
export const rolesFor = (office: OfficeId, campaigning: boolean) =>
  ROLES.filter((r) => (r.group === 'campaign' && campaigning) || (office === 'mayor' && (r.group === 'mayor' || r.group === 'council')));
