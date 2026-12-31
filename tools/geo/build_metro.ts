// Builds src/data/us/borders.json (state lines) and src/data/metro-kc.json (the Olathe metro). Usage: node tools/geo/build_metro.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { mesh } from 'topojson-client';
import { clipLines, encodeLine, pickMetro, toTown } from '../../src/engine/metro-pick.ts';
import { decodeRing } from '../../src/engine/place.ts';
const topo = JSON.parse(readFileSync('node_modules/us-atlas/states-10m.json', 'utf8')), lines = (mesh(topo, topo.objects.states, (a, b) => a !== b) as unknown as { coordinates: [number, number][][] }).coordinates.map(encodeLine);
writeFileSync('src/data/us/borders.json', JSON.stringify({ source: 'us-atlas 3.0.1, U.S. Census Bureau cartographic boundaries', license: 'Public domain data, ISC package', lines }));
const ix = JSON.parse(readFileSync('src/data/us/index.json', 'utf8')) as { meta: { source: string; license: string; attribution: string }; places: [string, string, string, number, number, number][] };
const towns = ix.places.map(([name, state, county, pop, x, y]) => ({ name, state, county, pop, x, y })), me = towns.find((t) => t.name === 'Olathe' && t.state === 'KS')!, list = pickMetro(towns, me);
const shapes = Object.fromEntries(['KS', 'MO'].map((s) => [s, JSON.parse(readFileSync(`src/data/us/shapes/${s}.json`, 'utf8'))])) as Record<string, Record<string, [number, number, ...string[]]>>;
const out = list.map((t) => toTown(t, shapes[t.state]![`${t.name}|${t.county}`]!, list)); if (out.length !== 11) throw new Error('A Kansas City town is missing');
writeFileSync('src/data/metro-kc.json', JSON.stringify({ source: `${ix.meta.source}; state line from us-atlas (U.S. Census Bureau)`, license: ix.meta.license, attribution: ix.meta.attribution, towns: out, lines: clipLines(lines.map((l) => decodeRing(l)), out).map(encodeLine) }));
console.log(out.map((t) => `${t.label} ${t.pop}`).join(', '));
