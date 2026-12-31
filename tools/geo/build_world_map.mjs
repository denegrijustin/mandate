// Turns public-domain Natural Earth outlines into the small world map the presidency uses.
// Usage: node tools/geo/build_world_map.mjs <world-atlas 2.0.2>/countries-110m.json
import { readFileSync, writeFileSync } from 'node:fs';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature, merge } from 'topojson-client';
const atlas = JSON.parse(readFileSync(process.argv[2], 'utf8')), all = atlas.objects.countries.geometries.filter((g) => g.properties.name !== 'Antarctica');
const OURS = { 840: 'US', 124: 'CA', 484: 'MX', '076': 'BR', 170: 'CO', 826: 'GB', 250: 'FR', 276: 'DE', 616: 'PL', 643: 'RU', 682: 'SA', 818: 'EG', 566: 'NG', 404: 'KE', 356: 'IN', 156: 'CN', 392: 'JP', 410: 'KR', '036': 'AU' };
/** Where the marker stands: a central place that is not covered by a neighbor's marker. */
const AT = { US: [-98, 39], CA: [-106, 57], MX: [-102, 23.5], BR: [-52, -10], CO: [-73.5, 4], GB: [-2.5, 54], FR: [2, 46.5], DE: [10.3, 51.2], PL: [20, 52.3], RU: [98, 62], SA: [45, 24], EG: [30, 27], NG: [8, 9.5], KE: [38, 0.5], IN: [79, 22], CN: [104, 35], JP: [138.5, 37], KR: [127.8, 36.3], AU: [134, -25] };
const W = 1000, H = 470, proj = geoNaturalEarth1().rotate([-11, 0]).fitExtent([[4, -14], [W - 4, 560]], { type: 'Sphere' }), path = geoPath(proj).digits(1);
const r = (x) => Math.round(x * 10) / 10, at = (id) => proj(AT[id]).map(r);
const nations = all.filter((g) => OURS[g.id]).map((g) => ({ id: OURS[g.id], at: at(OURS[g.id]), d: path(feature(atlas, g)) })).sort((a, b) => (a.id < b.id ? -1 : 1));
writeFileSync('src/data/world.json', JSON.stringify({ meta: { source: 'Natural Earth 1:110m countries, from world-atlas 2.0.2', license: 'Public domain (Natural Earth); ISC (world-atlas)', width: W, height: H }, nations, rest: path(merge(atlas, all.filter((g) => !OURS[g.id]))) }));
console.log(nations.length, 'countries', nations.map((n) => `${n.id} ${n.at}`).join(' | '));
