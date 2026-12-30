import geo from '../../data/olathe-geo.json' with { type: 'json' };
export const GEO = geo;
export const AREA_WARD: Record<string, number> = Object.fromEntries(geo.areas.map((a) => [a.id, a.ward]));
export const AREA_NAME: Record<string, string> = Object.fromEntries(geo.areas.map((a) => [a.id, a.name]));
export const PRECINCTS = geo.precincts.map((p) => ({ id: p.id, area: p.area, popShare: p.popShare }));
