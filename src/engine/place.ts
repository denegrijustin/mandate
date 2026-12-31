import type { AreaState, DeptId, GameState, Money, OfficeId } from './types.ts';
import { GEO } from './content/geo.ts';
import { AREA_SEEDS, DEPTS, ORGS, POP_2020, RESERVES_2027, REVENUE_2027 } from './content/scenario.ts';
import { PROJECTS, type ProjectDef } from './content/projects.ts';
import { EMPLOYERS, OUTLETS } from './content/names.ts';
import { STATES, STORMS, type StateInfo } from './content/states.ts';
import { stateMap } from './statemap.ts';
import { isCongress } from './calendar.ts';
import { clamp, hash32, peek, peekNormal } from './rng.ts';

/** What a save keeps about the chosen town. Everything else is worked out from it, the same way every time. */
export interface PlaceSeed { id: string; name: string; state: string; county: string; pop: number; lon: number; lat: number; shape: string[]; near: string[] }
export type Ring = [number, number][];
export type Conditions = Pick<AreaState, 'roads' | 'stormwater' | 'parks' | 'congestion' | 'affordability' | 'safety' | 'turnout' | 'lean' | 'cohorts'> & { jobsPer: number; landmark: string };
export interface PlaceArea { id: string; name: string; ward: number; popShare: number; center: [number, number]; adjacent: string[]; rings: Ring[] }
export interface PlacePrecinct { id: string; area: string; popShare: number; rings: Ring[] }
export interface Place {
  id: string; olathe: boolean; name: string; state: string; stateName: string; county: string; info: StateInfo; storm: (typeof STORMS)[keyof typeof STORMS];
  /** Size relative to Olathe. Olathe is exactly 1. `pay` scales salaries, `camp` campaign money, `civic` public costs, `count` jobs and homes. */
  scale: number; pay: number; camp: number; civic: number; count: number; popStart: number; ballotScale: number; step: number;
  bbox: [number, number, number, number]; city: Ring[]; outlineReal: boolean; areas: PlaceArea[]; precincts: PlacePrecinct[]; names: Record<string, string>; wards: Record<string, number>; seeds: Record<string, Conditions>;
  depts: Record<DeptId, Money>; revenue: { property: Money; sales: Money; other: Money }; reserves: Money; office: Money; payrollCap: Money;
  projects: ProjectDef[]; project: Record<string, ProjectDef>; outlets: Record<keyof typeof OUTLETS, string>; orgs: Record<string, string>; employers: string[]; district: string[]; offices: Record<OfficeId, string>; region: { city: string; note: string }[]; near: string[];
}
const OFFICE_BUDGET = 940_000, CAP = 760_000, BASE_POP = 148_900;
const ringsOf = (g: { type: string; coordinates: unknown }) => (g.type === 'Polygon' ? (g.coordinates as Ring[]) : (g.coordinates as Ring[][]).flat());
const offices = (name: string, st: StateInfo): Record<OfficeId, string> => ({ resident: `${name} resident`, mayor: `Mayor of ${name}`, council: `${name} City Council, at large`, 'state-house': st.chamber ? `${st.name} ${st.chamber}` : 'State legislature', 'state-senate': `${st.name} Senate`, governor: `Governor of ${st.name}`, 'us-house': `U.S. House, ${st.name}`, 'us-senate': `U.S. Senate, ${st.name}`, president: 'President of the United States' });
const dict = <T,>(o: Record<string, T>): Record<string, T> => Object.assign(Object.create(null), o);

const OLATHE_REGION = [
  { city: 'Overland Park', note: 'approves a new office park near the highway' }, { city: 'Lenexa', note: 'opens a civic plaza and public market' }, { city: 'Shawnee', note: 'delays a trail bridge after bids come in high' }, { city: 'Gardner', note: 'courts a logistics company with land near the rail hub' },
  { city: 'De Soto', note: 'adds water lines as factory workers move in' }, { city: 'Spring Hill', note: 'debates a new school site' }, { city: 'Leawood', note: 'raises its street budget' }, { city: 'Kansas City, Kansas', note: 'plans riverfront housing' }, { city: 'Kansas City, Missouri', note: 'extends a streetcar study' }, { city: 'Lee’s Summit', note: 'annexes farmland for new homes' }, { city: 'Independence', note: 'repairs an aging power plant' },
];
let olathe: Place | null = null;
function olathePlace(): Place {
  const st = STATES.KS!;
  return (olathe ??= {
    id: 'KS/Olathe', olathe: true, name: 'Olathe', state: 'KS', stateName: 'Kansas', county: 'Johnson', info: st, storm: STORMS.thunder, scale: 1, pay: 1, camp: 1, civic: 1, count: 1, popStart: POP_2020 * 1.0537, ballotScale: 1, step: 10_000,
    bbox: GEO.bbox as [number, number, number, number], city: ringsOf(GEO.city), outlineReal: true,
    areas: GEO.areas.map((a) => ({ id: a.id, name: a.name, ward: a.ward, popShare: a.popShare, center: a.center as [number, number], adjacent: a.adjacent, rings: ringsOf(a.geometry) })), precincts: GEO.precincts.map((p) => ({ id: p.id, area: p.area, popShare: p.popShare, rings: ringsOf(p.geometry) })),
    names: Object.fromEntries(GEO.areas.map((a) => [a.id, a.name])), wards: Object.fromEntries(GEO.areas.map((a) => [a.id, a.ward])), seeds: AREA_SEEDS,
    depts: Object.fromEntries(Object.entries(DEPTS).map(([k, v]) => [k, v.base])) as Record<DeptId, Money>, revenue: REVENUE_2027, reserves: RESERVES_2027, office: OFFICE_BUDGET, payrollCap: CAP,
    projects: PROJECTS, project: dict(Object.fromEntries(PROJECTS.map((p) => [p.id, p]))), outlets: OUTLETS, orgs: Object.fromEntries(Object.entries(ORGS).map(([k, o]) => [k, o.name])), employers: EMPLOYERS, district: ['northgate', 'original-town', 'indian-creek'], offices: offices('Olathe', st), region: OLATHE_REGION, near: ['Lenexa', 'Overland Park', 'Gardner'],
  });
}

/** Reads one outline ring stored as Google-style deltas, longitude first, at four decimals. */
export function decodeRing(t: string): Ring {
  const out: Ring = []; let i = 0, x = 0, y = 0; const next = () => { let r = 0, k = 0, b = 0; do { b = t.charCodeAt(i++) - 63; r |= (b & 31) << k; k += 5; } while (b >= 32 && i < t.length); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < t.length) { x += next(); y += next(); if (!Number.isFinite(x + y)) break; out.push([x / 1e4, y / 1e4]); } return out;
}
const inside = (rings: Ring[], x: number, y: number) => { let on = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, ay] = r[i]!, [bx, by] = r[j]!; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on; } return on; };
/** Keeps the part of a ring that is closer to `a` than to `b`. */
function clip(r: Ring, a: [number, number], b: [number, number], kx: number): Ring {
  const nx = (b[0] - a[0]) * kx * kx, ny = b[1] - a[1], c = (nx * (a[0] + b[0]) + ny * (a[1] + b[1])) / 2, side = (p: [number, number]) => nx * p[0] + ny * p[1] - c, out: Ring = [];
  for (let i = 0; i < r.length; i++) { const p = r[i]!, q = r[(i + 1) % r.length]!, sp = side(p), sq = side(q); if (sp <= 0) out.push(p); if (sp < 0 !== sq < 0 && sp !== sq) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
  return out;
}
const cell = (rings: Ring[], seeds: [number, number][], i: number, kx: number) => rings.map((r) => seeds.reduce((acc, s, j) => (j === i || acc.length < 3 ? acc : clip(acc, seeds[i]!, s, kx)), r)).filter((r) => r.length > 2);
/** Spreads k centers evenly over the points. Always gives the same answer for the same town. */
function spread(pts: [number, number][], k: number, kx: number, first: [number, number]): [number, number][] {
  const d2 = (a: [number, number], b: [number, number]) => ((a[0] - b[0]) * kx) ** 2 + (a[1] - b[1]) ** 2, c: [number, number][] = [first];
  while (c.length < k) { let best = pts[0]!, far = -1; for (const p of pts) { const m = Math.min(...c.map((q) => d2(p, q))); if (m > far) { far = m; best = p; } } c.push(best); }
  for (let n = 0; n < 9; n++) { const sum = c.map(() => [0, 0, 0]); for (const p of pts) { let b = 0; for (let j = 1; j < k; j++) if (d2(p, c[j]!) < d2(p, c[b]!)) b = j; const z = sum[b]!; z[0]! += p[0]; z[1]! += p[1]; z[2]!++; } sum.forEach((z, j) => { if (z[2]) c[j] = [z[0]! / z[2]!, z[1]! / z[2]!]; }); }
  return c;
}
const near = (c: [number, number][], p: [number, number], kx: number) => { let b = 0, m = Infinity; c.forEach((q, j) => { const d = ((p[0] - q[0]) * kx) ** 2 + (p[1] - q[1]) ** 2; if (d < m) { m = d; b = j; } }); return b; };
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
const NOTES = ['approves a new office park near the highway', 'opens a public market', 'delays a trail bridge after bids come in high', 'courts a new employer with cheap land', 'adds water lines as new homes go up', 'debates a new school site', 'raises its street budget', 'plans homes near its old downtown', 'studies a new bus route', 'annexes farmland for new homes', 'repairs an aging power plant'];
const nice = (n: number) => { const st = n >= 1000 ? 50 : n >= 100 ? 10 : n >= 25 ? 5 : 1; return Math.max(1, Math.round(n / st) * st); };

function build(q: PlaceSeed): Place {
  const st = STATES[q.state] ?? STATES.KS!, scale = q.pop / BASE_POP, r = (k: string) => peek(q.id, k), j = (k: string, sd: number) => peekNormal(q.id, k) * sd;
  let city = q.shape.map(decodeRing).filter((x) => x.length > 2); const outlineReal = city.length > 0;
  if (!outlineReal) { const rad = 0.012 * Math.max(0.6, (q.pop / 10_000) ** 0.4), kx0 = Math.cos((q.lat * Math.PI) / 180); city = [Array.from({ length: 12 }, (_, i): [number, number] => [q.lon + (Math.cos((i * Math.PI) / 6) * rad) / kx0, q.lat + Math.sin((i * Math.PI) / 6) * rad])]; }
  let bbox: Place['bbox'] = [Infinity, Infinity, -Infinity, -Infinity]; for (const g of city) for (const [x, y] of g) bbox = [Math.min(bbox[0], x), Math.min(bbox[1], y), Math.max(bbox[2], x), Math.max(bbox[3], y)];
  const kx = Math.cos((((bbox[1] + bbox[3]) / 2) * Math.PI) / 180), w = (bbox[2] - bbox[0]) * kx, h = bbox[3] - bbox[1], size = Math.max(Math.sqrt((w * h) / 1500), Math.max(w, h) / 90, 1e-5), pts: [number, number][] = [], grid = new Map<string, number>();
  for (let gx = 0; gx * size < w; gx++) for (let gy = 0; gy * size < h; gy++) { const x = bbox[0] + ((gx + 0.5) * size) / kx, y = bbox[1] + (gy + 0.5) * size; if (inside(city, x, y)) { grid.set(`${gx},${gy}`, pts.length); pts.push([x, y]); } }
  while (pts.length < 12) pts.push([q.lon + pts.length * 1e-4, q.lat + (pts.length % 3) * 1e-4]);
  const k = q.pop < 5_000 ? 3 : q.pop < 20_000 ? 4 : q.pop < 100_000 ? 6 : 8, heart = pts[near(pts, [q.lon, q.lat], kx)]!, cs = spread(pts, k, kx, heart), mid = near(cs, [q.lon, q.lat], kx), own = pts.map((p) => near(cs, p, kx)), used = new Set<string>();
  const adj = cs.map(() => new Set<number>()); for (const [key, i] of grid) { const [gx, gy] = key.split(',').map(Number) as [number, number]; for (const o of [`${gx + 1},${gy}`, `${gx},${gy + 1}`]) { const n = grid.get(o); if (n !== undefined && own[n] !== own[i]) { adj[own[i]!]!.add(own[n]!); adj[own[n]!]!.add(own[i]!); } } }
  const label = cs.map((c, i) => { if (i === mid) return q.pop < 5_000 ? 'Town center' : 'Downtown'; const ang = Math.atan2(c[1] - cs[mid]![1], (c[0] - cs[mid]![0]) * kx), at = Math.round(ang / (Math.PI / 4)); for (const o of [0, 1, -1, 2, -2, 3, -3, 4]) { const n = `${COMPASS[(((at + o) % 8) + 8) % 8]} side`; if (!used.has(n)) { used.add(n); return n; } } return `Area ${i + 1}`; });
  const ids = label.map((x) => x.toLowerCase().replaceAll(' ', '-')), far = Math.max(...cs.map((c) => Math.hypot((c[0] - cs[mid]![0]) * kx, c[1] - cs[mid]![1])), 1e-9);
  const raw = cs.map((c, i) => Math.sqrt(own.filter((o) => o === i).length / pts.length + 0.02) * (1.35 - 0.6 * (Math.hypot((c[0] - cs[mid]![0]) * kx, c[1] - cs[mid]![1]) / far)) * (0.9 + r(`share/${i}`) * 0.2)), all = raw.reduce((a, b) => a + b, 0), order = ids.map((_, i) => i);
  const areas: PlaceArea[] = cs.map((c, i) => { const n = [...adj[i]!]; if (!n.length) n.push(near(cs.map((x, z): [number, number] => (z === i ? [999, 999] : x)), c, kx)); return { id: ids[i]!, name: label[i]!, ward: Math.floor((order.indexOf(i) * 4) / Math.max(4, k)) + 1, popShare: raw[i]! / all, center: c, adjacent: n.sort((a, b) => a - b).map((x) => ids[x]!), rings: cell(city, cs, i, kx) }; });
  const total = clamp(Math.round(q.pop / 3_500), k, 48), precincts: PlacePrecinct[] = areas.flatMap((a, i) => { const mine = pts.filter((_, z) => own[z] === i), n = Math.min(Math.max(1, Math.round(total * a.popShare)), Math.max(1, mine.length)); if (n === 1 || mine.length < 2) return [{ id: `${a.id}-1`, area: a.id, popShare: a.popShare, rings: a.rings }]; const c = spread(mine, n, kx, mine[0]!); return c.map((_, z) => ({ id: `${a.id}-${z + 1}`, area: a.id, popShare: (a.popShare / n) * (0.85 + r(`p/${i}/${z}`) * 0.3), rings: cell(a.rings, c, z, kx) })); });
  const kinds = Object.keys(AREA_SEEDS).filter((x) => x !== 'original-town'), start = Math.floor(r('kind') * kinds.length), urban = q.pop > 300_000 ? 0.12 : q.pop < 10_000 ? -0.08 : 0;
  const seeds = Object.fromEntries(areas.map((a, i): [string, Conditions] => { const b = AREA_SEEDS[i === mid ? 'original-town' : kinds[(start + i * 3) % kinds.length]!]!, v = (x: number, key: string) => Math.round(clamp(x + j(`${key}/${i}`, 5), 20, 92)), c = Object.entries(b.cohorts).map(([id, x]) => [id, x * (0.85 + r(`c/${i}/${id}`) * 0.3)] as const), sum = c.reduce((n, [, x]) => n + x, 0);
    return [a.id, { roads: v(b.roads, 'roads'), stormwater: v(b.stormwater, 'water'), parks: v(b.parks, 'parks'), congestion: v(b.congestion + clamp(Math.log10(scale) * 9, -18, 12), 'traffic'), affordability: v(b.affordability, 'homes'), safety: v(b.safety, 'safety'), turnout: Math.round(b.turnout * 100) / 100, lean: { tax: clamp(b.lean.tax + st.tilt * 0.6 + urban, -0.6, 0.6), growth: b.lean.growth }, cohorts: Object.fromEntries(c.map(([id, x]) => [id, x / sum])) as Conditions['cohorts'], jobsPer: Math.round(b.jobsPer * (0.85 + r(`jobs/${i}`) * 0.3) * 100) / 100, landmark: 'Illustrative area. Conditions are estimates.' }]; }));
  const pay = scale < 1 ? Math.max(0.03, scale ** 0.7) : Math.min(1.5, 1 + (scale - 1) * 0.05), camp = scale < 1 ? Math.max(0.12, scale ** 0.6) : Math.min(6, scale ** 0.5), civic = scale < 1 ? scale ** 0.85 : Math.min(20, scale ** 0.7), count = scale < 1 ? Math.max(0.03, scale ** 0.75) : Math.min(8, scale ** 0.6), dk = scale < 1 ? Math.max(0.012, scale ** 0.9) : count, step = scale < 0.12 ? 1_000 : 10_000, mul = (n: number, f: number, s2 = step) => Math.max(s2, Math.round((n * f) / s2) * s2);
  const by = (f: (s: Conditions) => number) => [...areas].sort((a, b) => f(seeds[a.id]!) - f(seeds[b.id]!)), hub = areas[mid]!, wet = by((x) => x.stormwater), edge = [...areas].filter((a) => a !== hub).sort((a, b) => b.popShare - a.popShare), busy = by((x) => -x.congestion).find((a) => a !== hub) ?? hub, last = edge.at(-1) ?? hub, e2 = edge[1] ?? edge[0]!;
  const site = (id: string, name: string, list: PlaceArea[], note: string, costFactor: number, benefit: number, friction: number, line = false) => ({ id, name, areaIds: [...new Set(list.map((a) => a.id))], at: (line ? [(list[0]!.center[0] + list.at(-1)!.center[0]) / 2, (list[0]!.center[1] + list.at(-1)!.center[1]) / 2] : list[0]!.center) as [number, number], ...(line ? { route: list.map((a) => a.center) } : {}), note, costFactor, benefit, friction });
  const [dev, bus, drain] = PROJECTS as [ProjectDef, ProjectDef, ProjectDef], small = scale < 0.15, step2 = nice(50 * dk), hi = nice(900 * dk);
  const projects: ProjectDef[] = [
    { ...dev, partner: 'Common Gate Partners', scopeRange: [Math.max(2, Math.round((150 * dk) / step2) * step2), Math.max(8, Math.round(hi / step2) * step2), step2], defaultScope: Math.max(4, Math.round((400 * dk) / step2) * step2), baseCost: mul(14_000_000, dk), sites: [site('downtown', `${hub.name} blocks`, [hub], 'Older pipes raise costs. Walkable and close to jobs.', 1.12, 1.1, 0.35), site('corridor', `${busy.name} corridor`, [busy], 'Easy road access. Traffic is already heavy.', 1, 1, 0.55), site('edge', `${last.name} edge`, [last], 'Open land and low cost. Needs new roads and drains.', 0.92, 0.85, 0.25)] },
    { ...bus, ...(small ? { name: 'Town shuttle', about: 'Small buses on a fixed loop, with shelters at each stop.' } : {}), partner: 'Regional Transit Compact', baseCost: mul(9_000_000, civic), perUnit: mul(1_650_000, civic, 1_000), annualPerUnit: Math.max(200, Math.round((165_000 * civic) / 100) * 100), jobsPerUnit: 4 * count, ridersPerUnit: Math.max(4, 165 * count), sites: [site('main-line', `${edge[0]!.name} to ${e2.name}, through ${hub.name.toLowerCase()}`, [edge[0]!, hub, e2], 'Links homes, schools and shops. The strongest ridership.', 1.08, 1.2, 0.4, true), site('cross-line', `${hub.name} to ${busy.name}`, [hub, busy], 'Connects jobs to older streets.', 1, 0.95, 0.3, true), site('edge-line', `${last.name} to ${hub.name}`, [last, hub], 'Serves shift workers. Fewer riders off-peak.', 0.94, 0.75, 0.25, true)] },
    { ...drain, partner: 'County Watershed Fund', baseCost: mul(2_500_000, civic), perUnit: mul(1_050_000, civic, 1_000), annualPerUnit: Math.max(50, Math.round((14_000 * civic) / 10) * 10), jobsPerUnit: Math.max(0.1, count), sites: [site('old-drains', `${wet[0]!.name} drains`, [wet[0]!], 'The oldest drains in the city.', 1.1, 1.25, 0.15), site('street-drains', `${wet[1]!.name} drains`, [wet[1]!], 'Repeated street flooding after heavy rain.', 1, 1, 0.15), site('growth-drains', `${wet.at(-1)!.name} drains`, [wet.at(-1)!], 'Protects growth areas before they fill in.', 0.9, 0.8, 0.1)] },
  ];
  const towns = q.near.length ? q.near : ['A neighboring town'], n = q.name, money = (x: number) => Math.round(x * scale);
  return {
    id: q.id, olathe: false, name: n, state: q.state, stateName: st.name, county: q.county, info: st, storm: STORMS[st.storm], scale, pay, camp, civic, count, popStart: q.pop, ballotScale: Math.max(0.05, q.pop / precincts.length / (BASE_POP / 40)), step, bbox, city, outlineReal, areas, precincts, names: Object.fromEntries(areas.map((a) => [a.id, a.name])), wards: Object.fromEntries(areas.map((a) => [a.id, a.ward])), seeds,
    depts: Object.fromEntries(Object.entries(DEPTS).map(([id, v]) => [id, money(v.base)])) as Record<DeptId, Money>, revenue: { property: money(REVENUE_2027.property), sales: money(REVENUE_2027.sales), other: money(REVENUE_2027.other) }, reserves: money(RESERVES_2027), office: Math.round((OFFICE_BUDGET * pay) / 1000) * 1000, payrollCap: Math.round((CAP * pay) / 1000) * 1000,
    projects, project: dict(Object.fromEntries(projects.map((p) => [p.id, p]))), outlets: { ledger: `The ${n} Civic Ledger`, prairie: 'Statewide Radio Desk', watch: 'Main Street Business Watch' }, orgs: { ...Object.fromEntries(Object.entries(ORGS).map(([id, o]) => [id, o.name])), commerce: `${n} Shops and Jobs League`, firefighters: 'United Firefighters Circle', educators: `${n} Area Educators Circle` },
    employers: ['a county agency', 'a regional consulting firm', 'a local nonprofit', `a midsize ${st.name} city`, st.chamber ? `a statehouse office in ${st.capital}` : 'a council office', 'a private firm nearby', 'a university research center', 'a federal field office'], district: q.pop > 600_000 ? [hub.id] : k <= 4 ? ids : [hub.id, ...hub.adjacent].slice(0, 3), offices: offices(n, st), region: NOTES.map((note, i) => ({ city: towns[i % towns.length]!, note })), near: towns.slice(0, 3),
  };
}
const bySeed = new WeakMap<object, Place>(), byHash = new Map<number, Place>();
export function placeFrom(q: PlaceSeed | null | undefined): Place {
  if (!q) return olathePlace(); let p = bySeed.get(q); if (p) return p; const h = hash32(JSON.stringify(q)); p = byHash.get(h);
  if (!p) { p = build(q); if (byHash.size > 12) byHash.clear(); byHash.set(h, p); } bySeed.set(q, p); return p;
}
export const placeOf = (s: Pick<GameState, 'place'>): Place => placeFrom(s.place);
export const areaName = (s: Pick<GameState, 'place'>, id: string) => (id.startsWith('us-') ? STATES[id.slice(3)]?.name : undefined) ?? placeOf(s).names[id] ?? stateMap(placeOf(s).state)?.names[id] ?? id;
/** Public costs for a town this size. Olathe amounts come back unchanged. */
export const cash = (s: Pick<GameState, 'place'>, n: number) => { const p = placeOf(s); return p.olathe ? n : tidy(n * p.civic); };
type Spender = Pick<GameState, 'place'> & { race?: { office: OfficeId } | null };
/** A race for governor costs as much as the state is big. City and district races cost what the town can bear. */
export const campScale = (s: Spender) => (s.race?.office === 'president' ? 250 : isCongress(s.race?.office ?? '') || s.race?.office === 'governor' ? (s.race!.office === 'us-house' ? 6 : s.race!.office === 'us-senate' ? 15 : 12) * (s.race!.office === 'us-house' ? 1 : clamp(Math.sqrt((stateMap(placeOf(s).state)?.pop ?? 3e6) / 2.97e6), 0.45, 3.5)) : placeOf(s).camp);
export const campCash = (s: Spender, n: number) => (placeOf(s).olathe && s.race?.office !== 'governor' && s.race?.office !== 'president' && !isCongress(s.race?.office ?? '') ? n : tidy(n * campScale(s)));
export const payCash = (s: Pick<GameState, 'place'>, n: number) => { const p = placeOf(s); return p.olathe ? n : tidy(n * p.pay); };
export const heads = (s: Pick<GameState, 'place'>, n: number) => { const p = placeOf(s); return p.olathe ? n : Math.sign(n) * nice(Math.abs(n) * p.count); };
export const salaryStep = (s: Pick<GameState, 'place'>) => (placeOf(s).pay < 0.5 ? 100 : 500);
function tidy(n: number) { const a = Math.abs(n); if (a < 1) return 0; const st = 10 ** Math.max(0, Math.floor(Math.log10(a)) - 1); return Math.round(n / st) * st; }
