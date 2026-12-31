// Turns real counties into the statewide maps: six to nine regions a state, each a group of neighboring counties.
// Usage: node tools/geo/build_state_maps.mjs <co-est2024-pop.csv> <2024_US_County_Level_Presidential_Results.csv>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { geoAlbersUsa } from 'd3-geo';
import { feature, merge, neighbors } from 'topojson-client';
const require = createRequire(import.meta.url), atlas = JSON.parse(readFileSync(require.resolve('us-atlas/counties-10m.json'), 'utf8')), towns = JSON.parse(readFileSync('src/data/us/index.json', 'utf8')).places;
const FIPS = { '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', 10: 'DE', 12: 'FL', 13: 'GA', 15: 'HI', 16: 'ID', 17: 'IL', 18: 'IN', 19: 'IA', 20: 'KS', 21: 'KY', 22: 'LA', 23: 'ME', 24: 'MD', 25: 'MA', 26: 'MI', 27: 'MN', 28: 'MS', 29: 'MO', 30: 'MT', 31: 'NE', 32: 'NV', 33: 'NH', 34: 'NJ', 35: 'NM', 36: 'NY', 37: 'NC', 38: 'ND', 39: 'OH', 40: 'OK', 41: 'OR', 42: 'PA', 44: 'RI', 45: 'SC', 46: 'SD', 47: 'TN', 48: 'TX', 49: 'UT', 50: 'VT', 51: 'VA', 53: 'WA', 54: 'WV', 55: 'WI', 56: 'WY' };
const proj = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const cells = (line) => { const out = []; let q = false, v = ''; for (const ch of line) if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(v); v = ''; } else v += ch; out.push(v.trim()); return out; };
const plain = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^st\.? /, 'saint ').replace(/^ste\.? /, 'sainte ').replace(/[^a-z]/g, '');
const SUFFIX = / (County|Parish|Borough|Census Area|Municipality|City and Borough|Planning Region)$/;
const NAME = Object.fromEntries(feature(atlas, atlas.objects.states).features.filter((f) => FIPS[f.id]).map((f) => [f.properties.name, FIPS[f.id]]));
const pops = new Map();
for (const line of readFileSync(process.argv[2], 'utf8').split('\n').slice(2)) { const c = cells(line); if (!c[0]?.includes(', ')) continue; const [n, st] = c[0].split(', '); const city = / city$/.test(n) && !['Carson City'].includes(n); pops.set(`${NAME[st]}|${city ? 'city:' : ''}${plain(n.replace(SUFFIX, '').replace(/ city$/, ''))}`, Number(c.at(-1).replaceAll(',', ''))); }
const votes = new Map(), state = {};
for (const line of readFileSync(process.argv[3], 'utf8').split('\n').slice(1)) { const c = line.split(','); if (c.length < 8) continue; const id = c[1].padStart(5, '0'), gop = +c[3], dem = +c[4]; votes.set(id, [gop, dem]); const s = (state[FIPS[id.slice(0, 2)]] ??= [0, 0]); s[0] += gop; s[1] += dem; }
// The outlines use Connecticut's eight former counties, while newer tables use its nine planning regions.
const CT = { '09001': [957419, ['09190', '09120']], '09003': [899498, ['09110']], '09005': [185186, ['09160']], '09007': [164245, ['09130']], '09009': [864835, ['09170', '09140']], '09011': [268555, ['09180']], '09013': [149788, ['09110']], '09015': [116418, ['09150']] };
for (const [id, [, from]] of Object.entries(CT)) votes.set(id, from.reduce((n, f) => [n[0] + votes.get(f)[0], n[1] + votes.get(f)[1]], [0, 0]));
pops.set('AK|valdezcordova', pops.get('AK|chugach') + pops.get('AK|copperriver'));
// The town list files a few large cities under no county, so their regions are named here.
const CALL = { 'MO|Independence': 'Kansas City', 'NY|Lindenhurst': 'Long Island', 'NY|Ramapo': 'Yonkers', 'NY|Union': 'Binghamton', 'WI|City of Superior': 'Superior', 'VT|Rutland City': 'Rutland', 'VT|Saint Albans City': 'Saint Albans' };
const geoms = atlas.objects.counties.geometries, near = neighbors(geoms), missing = [];
const thin = (pts, min) => pts.filter((p, i) => i === 0 || i === pts.length - 1 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > min);
const path = (pts, min) => { const t = thin(pts, min); if (t.length < 4) return ''; let x = 0, y = 0; return t.map((p, i) => { const a = Math.round(p[0]), b = Math.round(p[1]), s = i ? `l${a - x} ${b - y}` : `M${a} ${b}`; x = a; y = b; return s; }).join('').replaceAll(' -', '-') + 'z'; };
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const out = {}; mkdirSync('src/data/us/states', { recursive: true });
for (const [fips, st] of Object.entries(FIPS)) {
  const idx = geoms.map((g, i) => i).filter((i) => geoms[i].id.slice(0, 2) === fips), at = new Map(idx.map((g, i) => [g, i]));
  const flat = idx.map((g) => polys(feature(atlas, geoms[g]).geometry).map((p) => p[0].map((q) => proj(q)).filter(Boolean)));
  const xs = flat.flat(2).map((p) => p[0]), ys = flat.flat(2).map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), k = Math.min(1000 / (Math.max(...xs) - x0), 1000 / (Math.max(...ys) - y0)), W = Math.round((Math.max(...xs) - x0) * k), H = Math.round((Math.max(...ys) - y0) * k), fit = (p) => [(p[0] - x0) * k, (p[1] - y0) * k];
  const list = idx.map((g, i) => {
    const id = geoms[g].id, name = geoms[g].properties.name, city = +id.slice(2) >= 510 && ['VA', 'MD', 'MO'].includes(st), pop = CT[id]?.[0] ?? pops.get(`${st}|${city ? 'city:' : ''}${plain(name)}`) ?? pops.get(`${st}|${plain(name)}`); if (!pop) missing.push(`${st} ${id} ${name}`);
    const v = st === 'AK' ? state.AK : votes.get(id) ?? state[st], ring = [...flat[i]].sort((a, b) => b.length - a.length)[0].map(fit), bx = ring.map((p) => p[0]), by = ring.map((p) => p[1]);
    return { id, name: name + (city && st === 'VA' && geoms.some((q, z) => at.has(z) && z !== g && q.properties.name === name) ? ' city' : ''), pop: pop ?? 1000, lean: Math.round(((v[1] - v[0]) / (v[0] + v[1])) * 100) / 100, x: (Math.min(...bx) + Math.max(...bx)) / 2, y: (Math.min(...by) + Math.max(...by)) / 2, near: new Set(near[g].filter((z) => at.has(z)).map((z) => at.get(z))) };
  });
  // Islands and other loose counties join the closest one, so every region can be reached.
  const reach = () => { const seen = new Set([0]), q = [0]; while (q.length) for (const n of list[q.pop()].near) if (!seen.has(n)) { seen.add(n); q.push(n); } return seen; };
  for (let r = reach(); r.size < list.length; r = reach()) { let best = null; for (const a of r) for (let b = 0; b < list.length; b++) if (!r.has(b)) { const d = Math.hypot(list[a].x - list[b].x, list[a].y - list[b].y); if (!best || d < best[0]) best = [d, a, b]; } list[best[1]].near.add(best[2]); list[best[2]].near.add(best[1]); }
  const total = list.reduce((n, c) => n + c.pop, 0), want = Math.min(list.length, list.length < 6 ? list.filter((c) => c.pop > 1000).length : total < 1.2e6 ? 6 : total < 6e6 ? 7 : total < 15e6 ? 8 : 9), w = (c) => c.pop ** 0.6;
  let cs = [[...list].sort((a, b) => b.pop - a.pop)[0]].map((c) => [c.x, c.y]); const D = (c, p) => Math.hypot(c.x - p[0], c.y - p[1]);
  while (cs.length < want) { const c = [...list].sort((a, b) => Math.min(...cs.map((p) => D(b, p))) * w(b) ** 0.45 - Math.min(...cs.map((p) => D(a, p))) * w(a) ** 0.45)[0]; cs.push([c.x, c.y]); }
  for (let n = 0; n < 6; n++) { const sum = cs.map(() => [0, 0, 0]); for (const c of list) { const b = cs.map((p, j) => [D(c, p), j]).sort((p, q) => p[0] - q[0])[0][1]; sum[b][0] += c.x * w(c); sum[b][1] += c.y * w(c); sum[b][2] += w(c); } cs = cs.map((p, j) => (sum[j][2] ? [sum[j][0] / sum[j][2], sum[j][1] / sum[j][2]] : p)); }
  // Grow every region outward from its middle county, so each one is a single piece.
  const seeds = []; for (const p of cs) seeds.push([...list.keys()].filter((i) => !seeds.includes(i)).sort((a, b) => D(list[a], p) - D(list[b], p))[0]);
  const own = Array(list.length).fill(-1), cost = Array(list.length).fill(Infinity), q = seeds.map((i, j) => [0, i, j]); while (q.length) { q.sort((a, b) => a[0] - b[0]); const [d, i, j] = q.shift(); if (d >= cost[i]) continue; cost[i] = d; own[i] = j; for (const n of list[i].near) q.push([d + Math.hypot(list[i].x - list[n].x, list[i].y - list[n].y), n, j]); }
  const names = new Set(), regions = seeds.map((_, j) => {
    const mine = [...list.keys()].filter((i) => own[i] === j), inside = new Set(mine.map((i) => plain(list[i].name.replace(SUFFIX, '').replace(/ city$/, '')))), town = towns.filter((t) => t[1] === st && (inside.has(plain(t[2].replace(SUFFIX, ''))) || (!t[2] && inside.has(plain(t[0]))))).sort((a, b) => b[3] - a[3]).find((t) => !names.has(t[0]));
    const big = [...mine].sort((a, b) => list[b].pop - list[a].pop)[0], name = CALL[`${st}|${town?.[0]}`] ?? town?.[0] ?? list[big].name; names.add(name); const m = merge(atlas, mine.map((i) => geoms[idx[i]])), sum = mine.reduce((n, i) => n + list[i].pop, 0);
    return { name, mine, sum, d: m.coordinates.map((p) => path(p[0].map((z) => proj(z)).filter(Boolean).map(fit), 3)).join(''), at: [Math.round(mine.reduce((n, i) => n + list[i].x * w(list[i]), 0) / mine.reduce((n, i) => n + w(list[i]), 0)), Math.round(mine.reduce((n, i) => n + list[i].y * w(list[i]), 0) / mine.reduce((n, i) => n + w(list[i]), 0))], near: [...new Set(mine.flatMap((i) => [...list[i].near].map((z) => own[z])))].filter((z) => z !== j) };
  });
  const order = regions.map((_, i) => i).sort((a, b) => regions[b].sum - regions[a].sum), rank = order.map((_, i) => order.indexOf(i));
  out[st] = { r: order.map((i) => [regions[i].name, ...regions[i].at, regions[i].near.map((z) => rank[z]).sort((a, b) => a - b)]), c: list.map((c, i) => [c.name, c.pop, c.lean, rank[own[i]]]) };
  writeFileSync(`src/data/us/states/${st}.json`, JSON.stringify({ w: W, h: H, regions: order.map((i) => regions[i].d), counties: flat.map((f) => f.map((p) => path(p.map(fit), 3)).join('')) }));
}
writeFileSync('src/data/us/counties.json', JSON.stringify({ meta: { outlines: 'us-atlas 3.0.1, U.S. Census Bureau cartographic boundary files, 2017 edition', population: 'U.S. Census Bureau, county estimates for July 1, 2024. Connecticut uses 2020 census counts for its former counties.', lean: 'Democratic lead over Republican in the 2024 presidential vote, from tonmcg/US_County_Level_Election_Results_08-24, MIT. Alaska uses the statewide figure. Connecticut is matched from planning regions.', license: 'Public domain figures. MIT for the compiled vote table.' }, states: out }));
console.log(Object.keys(out).length, 'states. No population for:', missing.join('; ') || 'none');
