import { NOISE, STORIES, STORY } from './content/stories.ts';
import type { Agenda, AgendaItem, Candidate, CohortId, GameState, Headline, IssueId, LocalTie, OfficeId, Party, Position, Race } from './types.ts';
import { EngineError } from './types.ts';
import { THEME, THEMES, type Approach, type Level, type Theme } from './content/themes.ts';
import { ISSUES } from './content/scenario.ts';
import { placeFrom, placeOf, type PlaceSeed } from './place.ts';
import { interrupt, learn, news, record, shiftOpinion } from './core.ts';
import { clamp } from './rng.ts';
import { isCongress, isHigh, parts } from './calendar.ts';
import { area } from './core.ts';
import { mood } from './congress.ts';

export const LEVEL_IDS: Level[] = ['local', 'state', 'federal'];
const KEEP: Record<Level, number> = { local: 6, state: 5, federal: 5 };
const test = new Map(THEMES.map((t) => [t.id, new RegExp(`\\b(?:${t.words.join('|')})\\b`, 'gi')]));
/** Stories about one crime, a game or an obituary say little about what a town wants from its leaders. */
const SKIP = /\b(obituar|arrested|charged with|sentenced|convicted|indicted|stabb|shot dead|shooting victim|murder|homicide|killed in|dies|died|dead|funeral|crash|scores?|vs\.?|playoffs?|touchdown|quarterback|coach|basketball|football|baseball|soccer|hockey|recipe|horoscope|lottery|concert|movie|box office|real estate listings?|homes? for sale|stocks?|shares of|earnings|nyse|nasdaq)/i;
export const usable = (title: string) => title.length >= 18 && title.length <= 220 && !SKIP.test(title);
/** A real project that companies would pay to shape, or null. A stadium story may name the sport. */
export function bigStory(title: string): string | null {
  if (NOISE.test(title)) return null; const x = STORIES.find((q) => q.test.test(title) && !q.not?.test(title)); return x && usable(x.id === 'stadium' ? title.replace(/\b(football|baseball|basketball|soccer|hockey)\b/gi, 'sports') : title) ? x.id : null;
}
export const MAX_TIES = 4;
/** One headline for each kind of project, closest place first. */
export function findTies(groups: { place: string; headlines: Headline[] }[]): LocalTie[] {
  const out: LocalTie[] = []; for (const g of groups) { const here = g.headlines.flatMap((h) => { const story = bigStory(h.title); return story ? [{ story, place: g.place, headline: h }] : []; }).sort((a, b) => STORIES.indexOf(STORY[a.story]!) - STORIES.indexOf(STORY[b.story]!) || (a.headline.date < b.headline.date ? 1 : -1)); for (const x of here) if (out.length < MAX_TIES && !out.some((y) => y.story === x.story)) out.push(x); } return out;
}
/** The subject a headline is most about at one level of government, or null. */
export function subject(title: string, level: Level): string | null {
  let best: string | null = null, top = 0;
  for (const t of THEMES) { if (t.level !== level) continue; const hits = title.match(test.get(t.id)!); if (!hits) continue; const score = new Set(hits.map((h) => h.toLowerCase())).size + hits.reduce((n, h) => n + h.length, 0) / 60; if (score > top) { top = score; best = t.id; } }
  return best;
}
const key = (title: string) => title.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter((w) => w.length > 3).slice(0, 7).join(' ');
/** Groups headlines by subject. More separate stories from more outlets rank a subject higher. */
export function sort(list: Headline[], level: Level): AgendaItem[] {
  const groups = new Map<string, Headline[]>(), seen = new Set<string>();
  for (const h of list) { if (!usable(h.title)) continue; const k = key(h.title); if (!k || seen.has(k)) continue; seen.add(k); const id = subject(h.title, level); if (id) groups.set(id, [...(groups.get(id) ?? []), h]); }
  const ranked = [...groups].map(([theme, hs]) => ({ theme, hs, score: Math.log2(1 + hs.length) + new Set(hs.map((h) => h.site)).size * 0.25 })).sort((x, y) => y.score - x.score || (x.theme < y.theme ? -1 : 1)), top = ranked[0]?.score ?? 1, issues = new Set<IssueId>(), out: AgendaItem[] = [];
  // At the local level each voter concern appears once, so the list covers different parts of life.
  for (const r of ranked) { const i = THEME[r.theme]!.issue; if (level === 'local' && issues.has(i)) continue; issues.add(i); out.push({ theme: r.theme, level, weight: Math.round((0.6 + 0.9 * (r.score / top)) * 100) / 100, count: r.hs.length, sources: r.hs.slice(0, 3), live: true }); if (out.length >= KEEP[level]) break; }
  return out;
}
/** Common concerns for a town of this kind. Used offline, when the search finds little, and always labeled as general. */
export function typical(place: PlaceSeed | null, level: Level): string[] {
  if (level !== 'local') return THEMES.filter((t) => t.level === level).slice(0, KEEP[level]).map((t) => t.id);
  const p = placeFrom(place), pop = p.popStart, st = p.info.storm, wet = st === 'monsoon' ? 'water' : st === 'river' ? 'wildfire' : 'flooding';
  return pop < 10_000 ? ['street-repair', 'water', 'downtown', 'emergency-care', 'property-tax', 'schools'] : pop < 60_000 ? ['street-repair', 'property-tax', 'zoning', wet, 'rent', 'policing'] : pop < 300_000 ? ['rent', 'traffic', 'policing', 'property-tax', wet, 'zoning'] : ['rent', 'policing', 'buses', 'budget-gap', wet, 'safe-streets'];
}
export interface Found { headlines: Record<Level, Headline[]>; at: string; ties?: LocalTie[] }
/** Turns one search into what the save keeps. Gaps are filled with general concerns, marked as not from the search. */
export function makeAgenda(place: PlaceSeed | null, found: Found | null): Agenda {
  const items: AgendaItem[] = [];
  for (const level of LEVEL_IDS) {
    const live = found ? sort(found.headlines[level], level) : [], want = level === 'local' ? 5 : 4, issues = new Set(live.map((x) => THEME[x.theme]!.issue)); items.push(...live);
    for (const id of typical(place, level)) { if (items.filter((x) => x.level === level).length >= want) break; if (items.some((x) => x.theme === id) || (level === 'local' && issues.has(THEME[id]!.issue))) continue; issues.add(THEME[id]!.issue); items.push({ theme: id, level, weight: live.length ? 0.55 : 0.9, count: 0, sources: [], live: false }); }
  }
  return { searched: found?.at ?? null, items, surfaced: items.filter((x) => x.level === 'local').map((x) => x.theme), ties: found ? found.ties ?? findTies([{ place: place?.name ?? 'Olathe', headlines: found.headlines.local }]) : [] };
}
export const itemOf = (s: GameState, theme: string) => s.agenda?.items.find((x) => x.theme === theme);
export const approachOf = (theme: string, id: string | null | undefined): Approach | undefined => (id ? THEME[theme]?.approaches.find((x) => x.id === id) : undefined);
/** How much more, or less, voters care about each concern than usual. Averages to 1. */
const loud = new WeakMap<object, Record<IssueId, number>>();
export function salience(s: GameState): Record<IssueId, number> | null {
  if (!s.agenda) return null; const was = loud.get(s.agenda); if (was) return was;
  const w = Object.fromEntries(Object.keys(ISSUES).map((i) => [i, 0.8])) as Record<IssueId, number>; for (const x of s.agenda.items) if (x.level === 'local') w[THEME[x.theme]!.issue] += x.weight * 0.6;
  const mean = Object.values(w).reduce((a, b) => a + b, 0) / 8; for (const i of Object.keys(w) as IssueId[]) w[i] /= mean; loud.set(s.agenda, w); return w;
}
/** Subjects voters judge in a race. Statehouse voters also weigh state subjects. */
export const inPlay = (s: GameState, office: OfficeId): AgendaItem[] => (s.agenda?.items ?? []).filter((x) => (isCongress(office) || office === 'president' ? x.level === 'federal' : isHigh(office) ? x.level === 'state' : x.level === 'local'));
const apart = (p: Position, q: Position) => Math.hypot(p.tax - q.tax, p.growth - q.growth);
/** A stance that clashes with someone's overall views is only half believed. */
export const believed = (p: Position, a: Approach) => (apart(p, a.position) > 0.95 ? 0.5 : 1);
export function stanceAppeal(s: GameState, r: Race, c: Candidate, k: CohortId): number {
  if (!s.agenda) return 0; const mine = c.isPlayer ? s.stances : (c.stances ?? {}); let n = 0;
  for (const x of inPlay(s, r.office)) { const a = approachOf(x.theme, mine[x.theme]); if (a) n += a.likes[k] * x.weight * 0.11 * believed(c.position, a) + 0.012; }
  return n;
}
/** Rivals take the answer closest to their own views on the subjects people raise most. */
export function rivalStances(s: GameState, r: Pick<Race, 'office'>, c: Candidate) { const out: Record<string, string> = {}; for (const x of [...inPlay(s, r.office)].sort((a, b) => b.weight - a.weight).slice(0, 3)) out[x.theme] = [...THEME[x.theme]!.approaches].sort((a, b) => apart(a.position, c.position) - apart(b.position, c.position))[0]!.id; return out; }
export const MAX_STANCES = 4;
export function takeStance(s: GameState, theme: string, approach: string | null): string {
  const x = itemOf(s, theme), t = THEME[theme], r = s.race; if (!x || !t || !Object.hasOwn(THEME, theme)) throw new EngineError('not-found', 'Voters here are not raising that subject.');
  if (!r || r.candidates[0]!.eliminated) throw new EngineError('invalid', 'You take campaign positions while you are running.');
  if (!inPlay(s, r.office).includes(x)) throw new EngineError('invalid', 'That subject is not part of this race.');
  const was = Object.hasOwn(s.stances, theme) ? s.stances[theme] : undefined, a = approachOf(theme, approach);
  if (approach !== null && !a) throw new EngineError('invalid', 'Pick one of the listed answers.');
  if (was === (approach ?? undefined)) return 'That is already your position.';
  if (a && !was && inPlay(s, r.office).filter((y) => s.stances[y.theme]).length >= MAX_STANCES) throw new EngineError('limit', `Voters remember up to ${MAX_STANCES} positions. Drop one first.`);
  if (a) s.stances[theme] = a.id; else delete s.stances[theme];
  // The first week is for making up your mind. After that, changing sides costs you.
  if (was && s.day > s.startDay + 7) { r.candidates[0]!.valence -= 0.035; r.log.push({ day: s.day, text: `You changed your position on ${t.name.toLowerCase()}. Rivals noticed.` }); return `Position changed on ${t.name.toLowerCase()}. Some voters will call it a flip.`; }
  return a ? `Your position on ${t.name.toLowerCase()}: ${a.label.toLowerCase()}.` : `You dropped your position on ${t.name.toLowerCase()}.`;
}
/** Party still matters when the ballot does not show it. City races carry about half the weight of a statehouse race. */
export function partyPull(s: GameState, office: OfficeId, party: Party, areaId: string, tax: number): number {
  const both = party === 'Democratic' ? 1 : party === 'Republican' ? -1 : 0, lean = placeOf(s).seeds[areaId]?.lean.tax ?? 0, now = areaId.startsWith('rg-') ? area(s, areaId).lean.tax : s.areas.find((a) => a.id === areaId)?.lean.tax ?? lean;
  // People who vote lean low-tax on average, so a statewide race measures views from the middle of the electorate.
  if (office === 'governor') return both === 0 ? -0.2 : both * (now * 0.8 + (tax + 0.14) * 0.35);
  // Races for Congress follow the national parties more closely, and the national mood.
  if (isCongress(office)) return both === 0 ? -0.26 : both * (now * 1.05 + (tax + 0.14) * 0.35 + mood(s, s.race ? s.race.year : parts(s.day).y + (parts(s.day).y % 2)));
  if (office === 'president') return 0;
  if (isHigh(office)) return both === 0 ? -0.5 : both * (now * 0.8 + tax * 0.35);
  return both * (now * 0.8 + tax * 0.35) * (placeOf(s).olathe && !s.agenda ? 0 : 0.5);
}
/** Later subjects arrive as the career rises: state ones after a season in office or in a statehouse race,
 *  national ones after a year or once you serve in the statehouse. */
export function surface(s: GameState) {
  const g = s.agenda; if (!g) return; const held = s.careerLog.some((c) => c.text.startsWith('Sworn in') || c.text.startsWith('Began ')), time = s.office.id === 'resident' ? 0 : s.day - s.office.since, first = s.history.find((h) => h.kind === 'career')?.day ?? s.day, years = held ? s.day - first : 0;
  const open = (level: Level) => (level === 'state' ? time >= 120 || isHigh(s.race?.office ?? '') || isHigh(s.office.id) : level === 'federal' ? s.race?.office === 'president' || isCongress(s.race?.office ?? '') || isCongress(s.office.id) || (years >= 400 && s.office.id !== 'resident') || (isHigh(s.office.id) && time >= 90) : true);
  for (const level of ['state', 'federal'] as const) {
    const fresh = g.items.filter((x) => x.level === level && !g.surfaced.includes(x.theme)); if (!fresh.length || !open(level)) continue;
    g.surfaced.push(...fresh.map((x) => x.theme)); const names = fresh.slice(0, 3).map((x) => THEME[x.theme]!.name), title = level === 'state' ? `${placeOf(s).stateName} issues reach your desk` : 'National issues reach your town';
    const ev = record(s, { kind: 'issues', title, detail: `People now ask you about ${names.join(', ').toLowerCase()}.`, importance: 2 }); news(s, 'prairie', title, ev.detail, ev.id); interrupt(s, 'notice', title, ev.detail, 'issues');
  }
}
/** Compares what you did with what you said. */
export function settleStance(s: GameState, theme: string, choice: string, causeId: string | null) {
  const said = Object.hasOwn(s.stances, theme) ? s.stances[theme] : undefined, t = THEME[theme]; if (!t) return;
  if (said === choice) { shiftOpinion(s, null, 0.025, `You kept your word on ${t.name.toLowerCase()}`, causeId); learn(s, 'trust', 1); }
  else if (said) { shiftOpinion(s, null, -0.04, `You went back on your position: ${t.name.toLowerCase()}`, causeId); s.player.skills.trust = clamp(s.player.skills.trust - 2, 0, 100); record(s, { kind: 'promise', title: `You changed course on ${t.name.toLowerCase()}`, detail: `You had promised to ${approachOf(theme, said)!.label.toLowerCase()}.`, causes: [causeId], importance: 2 }); }
  s.stances[theme] = choice;
}
export type { Theme };
