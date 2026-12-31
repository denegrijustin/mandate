// Checks packaged data. Usage: npm run validate:data
import { readFileSync } from 'node:fs';
import { GEO } from '../src/engine/content/geo.ts';
import { FACTS, ORGS, ISSUES } from '../src/engine/content/scenario.ts';
import { ROLES } from '../src/engine/content/roles.ts';
import { PROJECTS } from '../src/engine/content/projects.ts';
import { EVENTS } from '../src/engine/content/events.ts';
import { MEASURES, PRIZES } from '../src/engine/content/metro.ts';
import { ALL_ELECTORS, AT, calendar, CLOSES, CODES, ELECTORS, partOf } from '../src/engine/content/run.ts';
import { HOUSE_SEATS, SENATE_CLASS } from '../src/engine/content/congress.ts';
import { CRISES, NATIONS, WAYS_W } from '../src/engine/content/world.ts';
import { fromText } from '../src/engine/save.ts';
const KC = JSON.parse(readFileSync('src/data/metro-kc.json', 'utf8')) as { towns: { shape: string[]; pop: number }[]; lines: string[] }, borders = JSON.parse(readFileSync('src/data/us/borders.json', 'utf8'));
const bad: string[] = [], ok = (c: unknown, m: string) => { if (!c) bad.push(m); }, uniq = (l: string[], w: string) => ok(new Set(l).size === l.length, `Duplicate ${w}`);
const geo = JSON.parse(readFileSync('src/data/olathe-geo.json', 'utf8')), ids: string[] = GEO.areas.map((a) => a.id), [x0, y0, x1, y1] = geo.bbox as number[];
const walk = (c: unknown, f: (p: number[]) => void): void => { if (Array.isArray(c)) { if (typeof c[0] === 'number') f(c as number[]); else c.forEach((x) => walk(x, f)); } };
ok(geo.meta.license === 'ODbL-1.0' && geo.meta.attribution, 'Map license or credit is missing'); uniq(ids, 'area id'); uniq(GEO.precincts.map((p) => p.id), 'precinct id');
ok(Math.abs(geo.areas.reduce((n: number, a: { popShare: number }) => n + a.popShare, 0) - 1) < 0.01, 'Area population shares do not add to 1');
for (const a of geo.areas) { for (const n of a.adjacent) { ok(ids.includes(n), `${a.id}: unknown neighbor ${n}`); ok(geo.areas.find((b: { id: string }) => b.id === n)?.adjacent.includes(a.id), `${a.id} and ${n} disagree about being neighbors`); } ok(GEO.precincts.some((p) => p.area === a.id), `${a.id} has no precincts`); walk(a.geometry.coordinates, ([x, y]) => ok(x! >= x0! - 0.01 && x! <= x1! + 0.01 && y! >= y0! - 0.01 && y! <= y1! + 0.01, `${a.id} has a point outside the map`)); }
for (const p of GEO.precincts) ok(ids.includes(p.area), `${p.id}: unknown area`);
uniq(FACTS.map((f) => f.id), 'fact id'); for (const f of FACTS) ok(f.source && f.claim, `${f.id}: no source`); uniq(ROLES.map((r) => r.id), 'role id'); for (const o of Object.values(ORGS)) ok(Object.hasOwn(ISSUES, o.issue), `${o.name}: unknown issue`);
for (const d of PROJECTS) { uniq(d.sites.map((s) => s.id), `${d.id} site`); ok(d.minCityShare <= d.maxCityShare && d.scopeRange[0] <= d.defaultScope && d.defaultScope <= d.scopeRange[1], `${d.id}: bad ranges`); for (const s of d.sites) ok(s.at[0] > x0! && s.at[0] < x1! && s.at[1] > y0! && s.at[1] < y1!, `${s.id}: site is off the map`); }
uniq(EVENTS.map((t) => t.id), 'event id'); for (const t of EVENTS) { ok(t.options.length >= 2, `${t.id}: needs two options`); uniq(t.options.map((o) => o.id), `${t.id} option`); for (const o of t.options) ok(o.upside && o.downside, `${t.id}/${o.id}: no upside or downside`); }
for (const f of ['before-the-vote', 'half-hired', 'metro', 'town', 'congress', 'president', 'white-house']) try { fromText(readFileSync(`static/demos/${f}.json`, 'utf8')); } catch (e) { bad.push(`${f}: ${(e as Error).message}`); }
ok(KC.towns.length === 11 && KC.towns.every((t) => t.shape.length && t.pop > 0) && KC.lines.length, 'The Kansas City metro is incomplete'); ok(borders.lines.length > 20 && borders.license, 'State borders are missing');
uniq(PRIZES.map((p) => p.id), 'employer'); for (const p of PRIZES) ok(Math.abs(Object.values(p.wants).reduce((n, x) => n + x!, 0) - 1) < 0.001, `${p.id}: wants do not add to 1`); uniq(MEASURES.map((m) => m.id), 'measure');
ok(CODES.length === 51 && CODES.reduce((a, c) => a + ELECTORS[c]!, 0) === ALL_ELECTORS && CODES.every((c) => AT[c] && CLOSES[c] !== undefined && partOf(c)), 'Electoral votes, map points, closing times or regions are wrong'); ok(calendar(2028).flatMap((c) => c.states).sort().join() === [...CODES].sort().join(), 'Every state needs one primary');
ok(Object.keys(HOUSE_SEATS).length === 50 && Object.values(HOUSE_SEATS).reduce((a, n) => a + n, 0) === 435, 'House seats do not add to 435 across 50 states'); { const all = Object.values(SENATE_CLASS).flatMap((x) => x.split(' ')); ok(all.length === 100 && Object.keys(HOUSE_SEATS).every((x) => all.filter((y) => y === x).length === 2), 'Every state needs two senators in the class lists'); }
const WORLD = JSON.parse(readFileSync('src/data/world.json', 'utf8')) as { nations: { id: string; d: string; at: number[] }[]; meta: { license: string } }; uniq(NATIONS.map((x) => x.id), 'country'); ok(WORLD.meta.license, 'The world map has no license'); for (const x of NATIONS) { ok(WORLD.nations.some((n) => n.id === x.id && n.d && n.at.length === 2), `${x.name}: missing from the world map`); ok(x.states.length && x.states.every((c) => CODES.includes(c)), `${x.name}: names an unknown state`); }
for (const k of new Set(CRISES.map((c) => c.kind))) ok(WAYS_W.filter((w) => w.kinds.includes(k) && !w.force).length >= 3, `${k}: a crisis needs three answers without force`); uniq(CRISES.map((c) => c.id), 'crisis');
if (bad.length) { console.error(bad.join('\n')); process.exit(1); } console.log(`Data is valid: ${ids.length} areas, ${GEO.precincts.length} precincts, ${ROLES.length} roles, ${EVENTS.length} events, ${FACTS.length} sourced or labeled claims, ${KC.towns.length} metro neighbors, 7 demonstration saves.`);
