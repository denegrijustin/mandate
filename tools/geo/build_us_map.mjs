// Turns the place list into the files the game ships: one national index, one outline file per state, and the map itself.
// Usage: node tools/geo/build_us_map.mjs <places.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { geoAlbersUsa } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
const require = createRequire(import.meta.url), atlas = JSON.parse(readFileSync(require.resolve('us-atlas/counties-albers-10m.json'), 'utf8')), src = JSON.parse(readFileSync(process.argv[2], 'utf8'));
// The same projection us-atlas uses for its pre-projected files.
const proj = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const FIPS = { '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', 10: 'DE', 11: 'DC', 12: 'FL', 13: 'GA', 15: 'HI', 16: 'ID', 17: 'IL', 18: 'IN', 19: 'IA', 20: 'KS', 21: 'KY', 22: 'LA', 23: 'ME', 24: 'MD', 25: 'MA', 26: 'MI', 27: 'MN', 28: 'MS', 29: 'MO', 30: 'MT', 31: 'NE', 32: 'NV', 33: 'NH', 34: 'NJ', 35: 'NM', 36: 'NY', 37: 'NC', 38: 'ND', 39: 'OH', 40: 'OK', 41: 'OR', 42: 'PA', 44: 'RI', 45: 'SC', 46: 'SD', 47: 'TN', 48: 'TX', 49: 'UT', 50: 'VT', 51: 'VA', 53: 'WA', 54: 'WV', 55: 'WI', 56: 'WY' };
const thin = (pts, min) => pts.filter((p, i) => i === 0 || i === pts.length - 1 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > min);
const path = (pts, min, close) => { const t = thin(pts, min); if (close && t.length < 4) return ''; let x = 0, y = 0; return t.map((p, i) => { const a = Math.round(p[0] * 10), b = Math.round(p[1] * 10), s = i ? `l${(a - x) / 10} ${(b - y) / 10}` : `M${a / 10} ${b / 10}`; x = a; y = b; return s; }).join('').replaceAll(' -', '-') + (close ? 'z' : ''); };
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const states = feature(atlas, atlas.objects.states).features.filter((f) => FIPS[f.id]).map((f) => { const p = polys(f.geometry), big = p.map((q) => q[0]).sort((a, b) => b.length - a.length)[0], xs = big.map((q) => q[0]), ys = big.map((q) => q[1]); return { id: FIPS[f.id], d: p.map((q) => path(q[0], 0.35, true)).join(''), box: [Math.min(...p.flatMap((q) => q[0].map((v) => v[0]))), Math.min(...p.flatMap((q) => q[0].map((v) => v[1]))), Math.max(...p.flatMap((q) => q[0].map((v) => v[0]))), Math.max(...p.flatMap((q) => q[0].map((v) => v[1])))].map((v) => Math.round(v * 10) / 10), at: [Math.round((Math.min(...xs) + Math.max(...xs)) / 2), Math.round((Math.min(...ys) + Math.max(...ys)) / 2)] }; });
const counties = mesh(atlas, atlas.objects.counties, (a, b) => a !== b && a.id.slice(0, 2) === b.id.slice(0, 2)).coordinates.map((l) => path(l, 0.7, false)).join('');
writeFileSync('src/data/us/map.json', JSON.stringify({ meta: { source: 'us-atlas 3.0.1, from U.S. Census Bureau cartographic boundary files, 2017 edition', license: 'ISC, public domain data', width: 975, height: 610 }, states, counties }));
const byState = {}, index = [];
for (const p of src.places) {
  const xy = proj([p.lon, p.lat]); if (!xy) { console.error('off the map', p.name, p.state); continue; }
  const county = p.county.replace(/ (County|Parish)$/, ''); (byState[p.state] ??= []).push(p);
  index.push([p.name, p.state, county, p.pop, Math.round(xy[0] * 10) / 10, Math.round(xy[1] * 10) / 10]);
}
writeFileSync('src/data/us/index.json', JSON.stringify({ meta: { source: `Overture Maps ${src.release} divisions, with GeoNames populations where Overture has none or the two differ by more than double`, license: 'ODbL-1.0 and CC BY 4.0', attribution: '© OpenStreetMap contributors, Overture Maps Foundation. GeoNames, CC BY 4.0.', columns: ['name', 'state', 'county', 'population', 'x', 'y'] }, places: index }));
for (const [st, l] of Object.entries(byState)) writeFileSync(`src/data/us/shapes/${st}.json`, JSON.stringify(Object.fromEntries(l.map((p) => [`${p.name}|${p.county.replace(/ (County|Parish)$/, '')}`, [p.lon, p.lat, ...p.shape]]))));
console.log(index.length, 'places,', states.length, 'states');
