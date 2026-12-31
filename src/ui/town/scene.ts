import { parts } from '../../engine/calendar.ts';
import { BUILDING, FACTION_IDS, FACTIONS } from '../../engine/content/town.ts';
import { active, foes, ground, racing } from '../../engine/field.ts';
import { areaApproval } from '../../engine/opinion.ts';
import { areaName, placeOf } from '../../engine/place.ts';
import { clamp, peek } from '../../engine/rng.ts';
import { ANGRY, feeling, freeSlots, inArea } from '../../engine/town.ts';
import type { AreaState, Building, ElectionNight, FactionId, GameState } from '../../engine/types.ts';
import { layout, type Layout } from './grid.ts';

/** Turns the game into what you see from above. Nothing here changes the game, and the same game always looks the same. */
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export type Sky = 'clear' | 'cloud' | 'rain' | 'snow' | 'storm';
/** Scores move slowly, so each is stretched over the range a career really covers. 0 is well kept and 1 is badly neglected. */
const worn = (score: number, good: number, bad: number) => clamp((good - score) / (good - bad));
export interface Neglect { roads: number; parks: number; safety: number; drains: number; homes: number; traffic: number }
export const neglect = (a: Pick<AreaState, 'roads' | 'parks' | 'safety' | 'stormwater' | 'affordability' | 'congestion'>): Neglect => ({ roads: worn(a.roads, 72, 42), parks: worn(a.parks, 76, 48), safety: worn(a.safety, 84, 56), drains: worn(a.stormwater, 70, 36), homes: worn(a.affordability, 56, 36), traffic: clamp((a.congestion - 34) / 32) });
export interface District { id: string; name: string; i: number; j: number; hub: boolean; homes: number; trees: number; tall: number; bad: Neglect; glad: number; /** Yard signs: above 0 yours, below 0 theirs. Null outside a campaign. */ signs: number | null; /** Storm damage not yet repaired, 0 to 1. */ damage: number; dark: boolean; works: Building[]; /** Who is marching here now. */ march: FactionId | null; fresh: boolean }
export interface Crowd { kind: 'angry' | 'glad' | 'rally' | 'theirs' | 'ribbon'; who: FactionId | null; n: number; at: 'hall' | string; id: string }
export interface Scene { grid: Layout; day: number; season: Season; sky: Sky; snowy: boolean; districts: District[]; crowds: Crowd[]; buses: number; cars: number; lateNight: boolean; treesOrder: boolean; patrol: boolean; trucks: boolean }

export const FACTION_COLOR: Record<FactionId, string> = { main: '#d99a2b', trades: '#e8772e', porch: '#c2557f', greens: '#3f9a5a', wallet: '#4f80c4', heritage: '#8f5f3a' };
const latitude = (s: GameState) => { const b = placeOf(s).bbox; return (b[1] + b[3]) / 2; };
export function seasonOf(s: GameState): Season { const { m } = parts(s.day); return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn'; }
/** A storm in the game is a storm on screen. Otherwise the sky changes every few days, by season and by how far north the town is. */
export function skyOf(s: GameState): Sky {
  const storm = s.storms.at(-1); if (storm && storm.stage === 'response' && s.day - storm.day < 6) return 'storm';
  const w = peek(s.seed, `sky/${Math.floor(s.day / 4)}`), season = seasonOf(s), cold = latitude(s) > 35; if (season === 'winter' && cold) return w < 0.34 ? 'snow' : w < 0.62 ? 'cloud' : 'clear'; return w < (season === 'spring' ? 0.3 : 0.18) ? 'rain' : w < 0.42 ? 'cloud' : 'clear';
}
const marchers = (s: GameState) => { const m: Record<string, FactionId> = {}; for (const e of s.history.slice(-80)) if (e.kind === 'town' && s.day - e.day < 14 && / protest in /.test(e.title)) { const who = FACTION_IDS.find((f) => e.title.startsWith(FACTIONS[f].name)); if (who) for (const a of e.areaIds) m[a] = who; } return m; };
export function sceneOf(s: GameState): Scene {
  const grid = layout(s), pop = Math.max(1, s.areas.reduce((n, a) => n + a.pop, 0)), rich = [...s.areas].sort((a, b) => b.jobs / Math.max(1, b.pop) - a.jobs / Math.max(1, a.pop)).slice(0, 2).map((a) => a.id), march = marchers(s), season = seasonOf(s), sky = skyOf(s), race = racing(s) && s.areas.some((a) => s.race!.areaIds.includes(a.id));
  const districts = s.areas.map((a): District => {
    const [i, j] = grid.spot[a.id]!, homes = Math.round(7 + Math.min(5, (a.pop / pop) * s.areas.length * 4)), storm = s.storms.find((x) => x.stage !== 'closed' && x.areas.some((y) => y.id === a.id)), hit = storm?.areas.find((x) => x.id === a.id), works = inArea(s, a.id);
    return { id: a.id, name: areaName(s, a.id), i, j, hub: rich.includes(a.id), homes, trees: Math.max(3, 16 - homes), tall: clamp(a.jobs / Math.max(1, a.pop), 0.2, 1.6), bad: neglect(a), glad: areaApproval(a), signs: race && s.race!.areaIds.includes(a.id) ? ground(s, a.id) : null, damage: hit ? clamp((1 - hit.repaired) * storm!.severity * 1.3) : 0, dark: !!hit && storm!.stage === 'response' && hit.outage > 0, works, march: march[a.id] ?? null, fresh: works.some((b) => b.open && b.level === 1 && s.day - b.opens < 20) };
  });
  const crowds: Crowd[] = [], t = s.town, here = (id: string) => districts.some((d) => d.id === id); if (t && s.office.id !== 'resident') {
    // The angrier a group, the more of them stand outside city hall. At most three groups, so there is room to walk.
    const cross = FACTION_IDS.filter((f) => t.mood[f] < ANGRY).sort((a, b) => t.mood[a] - t.mood[b]).slice(0, 3); cross.forEach((f) => crowds.push({ kind: 'angry', who: f, n: Math.round(8 + clamp((ANGRY - t.mood[f]) / 0.5) * 18), at: 'hall', id: `angry-${f}` }));
    const happy = FACTION_IDS.filter((f) => t.mood[f] > 0.5)[0]; if (happy && cross.length < 3) crowds.push({ kind: 'glad', who: happy, n: 9, at: 'hall', id: `glad-${happy}` });
  }
  for (const d of districts) { if (d.march) crowds.push({ kind: 'angry', who: d.march, n: 16, at: d.id, id: `march-${d.id}` }); const b = d.works.find((x) => x.open && x.level === 1 && s.day - x.opens < 20); if (b) crowds.push({ kind: 'ribbon', who: null, n: 12, at: d.id, id: `ribbon-${b.id}` }); }
  if (active(s)) { const you = s.field.units.find((u) => u.kind === 'you'); if (you && !you.to && you.order === 'rally' && here(you.at)) crowds.push({ kind: 'rally', who: null, n: 18, at: you.at, id: 'rally' }); for (const f of foes(s).slice(0, 2)) if (race && here(f.at)) crowds.push({ kind: 'theirs', who: null, n: 8, at: f.at, id: `foe-${f.id}` }); }
  const has = (id: string) => !!t?.orders.some((o) => o.id === id), stops = districts.reduce((n, d) => n + d.works.filter((b) => b.kind === 'busstop' && (b.open || b.level > 1)).length, 0), jam = districts.reduce((n, d) => n + d.bad.traffic, 0) / districts.length;
  return { grid, day: s.day, season, sky, snowy: season === 'winter' && latitude(s) > 35 && (sky === 'snow' || peek(s.seed, `cover/${Math.floor(s.day / 12)}`) < 0.6), districts, crowds, buses: Math.min(6, stops + (has('freebus') ? 3 : 0) + 1), cars: Math.round((14 + jam * 78) * (districts.length + 1) / 9), lateNight: has('nights'), treesOrder: has('trees'), patrol: has('patrol'), trucks: crowds.some((c) => c.kind === 'angry' && c.who === 'trades') };
}

export interface Sight { id: keyof Neglect | 'storm' | 'march' | 'glad'; tone: 'good' | 'bad'; text: string; /** A building that would help, when one is known and there is room. */ fix: string | null }
const SIGHTS: Record<keyof Neglect, { bad: string; good: string; fix: string }> = {
  roads: { bad: 'Potholes and cracked streets', good: 'Smooth, freshly painted streets', fix: 'depot' }, parks: { bad: 'Brown grass, dead trees and litter', good: 'Green lawns and healthy trees', fix: 'park' }, safety: { bad: 'Broken streetlights and boarded homes', good: 'Lights on and homes cared for', fix: 'crossing' },
  drains: { bad: 'Water stands in the street when it rains', good: 'Streets stay dry in the rain', fix: 'pond' }, homes: { bad: 'Tents on the empty lots', good: 'Families can afford to stay', fix: 'homes' }, traffic: { bad: 'Cars backed up at every light', good: 'Traffic moves freely', fix: 'busstop' },
};
/** What you would notice walking through one part of town, worst first, and what would change it. */
export function sights(s: GameState, areaId: string): Sight[] {
  const a = s.areas.find((x) => x.id === areaId); if (!a) return []; const n = neglect(a), out: Sight[] = [], d = sceneOf(s).districts.find((x) => x.id === areaId)!, room = freeSlots(s, areaId).length > 0, open = (k: string) => room && !inArea(s, areaId).some((b) => b.kind === k) && !!BUILDING[k];
  if (d.damage > 0.05) out.push({ id: 'storm', tone: 'bad', text: d.dark ? 'Storm damage, and the power is out' : 'Storm damage still being cleared', fix: null }); if (d.march) out.push({ id: 'march', tone: 'bad', text: `${FACTIONS[d.march].name} are marching here`, fix: null });
  const keys = (Object.keys(n) as (keyof Neglect)[]).sort((x, y) => n[y] - n[x]); for (const k of keys.filter((x) => n[x] >= 0.45).slice(0, 3)) out.push({ id: k, tone: 'bad', text: SIGHTS[k].bad, fix: open(SIGHTS[k].fix) ? SIGHTS[k].fix : null }); const best = keys.at(-1)!; if (n[best] < 0.3) out.push({ id: best, tone: 'good', text: SIGHTS[best].good, fix: null }); return out;
}
/** Why a group is standing outside city hall and what would send them home. */
export const grievance = (s: GameState, f: FactionId) => ({ name: FACTIONS[f].name, mood: feeling(s.town!.mood[f]), text: FACTIONS[f].angry, likes: Object.values(BUILDING).filter((b) => (b.mood[f] ?? 0) >= 0.12).map((b) => b.id) });

/** Election night on the town. True when every vote being counted was cast in the parts of town on screen. */
export const homeNight = (s: GameState, n: ElectionNight) => n.office !== 'president' && n.precincts.length > 0 && n.precincts.every((p) => s.areas.some((a) => a.id === p.areaId));
export interface Count { areaId: string; /** Null until a vote is in, and on a tie. */ leader: string | null; share: number; done: number; total: number; precincts: { id: string; leader: string | null; full: boolean; just: boolean }[] }
export function counts(n: ElectionNight, advanceAt: number): Count[] {
  const first = (v: Record<string, number>) => { const l = Object.entries(v).sort((a, b) => b[1] - a[1]); return l[0] && l[0][1] > 0 && l[0][1] !== l[1]?.[1] ? l[0][0] : null; };
  return [...new Set(n.precincts.map((p) => p.areaId))].map((areaId) => {
    const mine = n.precincts.filter((p) => p.areaId === areaId), sum: Record<string, number> = {}; const precincts = mine.map((p) => { const full = n.minute >= p.reportAt, v = full ? p.votes : n.minute >= advanceAt ? p.advance : {}; for (const [k, x] of Object.entries(v)) sum[k] = (sum[k] ?? 0) + x; return { id: p.id, leader: first(v), full, just: n.minute === p.reportAt }; });
    const all = Object.values(sum).reduce((x, y) => x + y, 0), leader = first(sum); return { areaId, leader, share: leader && all ? sum[leader]! / all : 0, done: precincts.filter((p) => p.full).length, total: mine.length, precincts };
  });
}
