import type { Headline, LocalTie } from '../engine/types.ts';
import { findTies, sort, type Found } from '../engine/agenda.ts';
import type { Level } from '../engine/content/themes.ts';
import type { Town } from './places.ts';
import type { NewsFile, Row } from './news-file.ts';

export type Stage = 'looking' | 'done' | 'failed';
export interface Search { stages: Record<Level, Stage>; found: Found; /** Towns whose stories fill in for a place with little news of its own. */ nearby: string[] }
/** Refreshed every day by `.github/workflows/news.yml`. A copy ships with the game, for when this one cannot be reached. */
const DAILY = 'https://raw.githubusercontent.com/denegrijustin/mandate/news-data/', PACKED = './news/', PATIENCE = 6_000, WANT = 5, REACH = 18;

const row = (r: unknown): r is Row => Array.isArray(r) && r.length === 3 && r.every((x) => typeof x === 'string') && r[0].length < 400 && /^https?:\/\/[^\s"'<>]{4,1500}$/i.test(r[1]) && /^\d{8}$/.test(r[2]);
const rows = (l: unknown): Row[] => (Array.isArray(l) ? l.filter(row).slice(0, 60) : []);
const lists = (o: unknown) => new Map(Object.entries(o && typeof o === 'object' ? o : {}).map(([k, l]) => [k, rows(l)] as const));
/** Reads a downloaded list as plain data. Anything that is not a title, a web link and a date is dropped. */
export function readNews(text: string) {
  const j = JSON.parse(text) as Partial<NewsFile>; if (typeof j.updated !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(j.updated)) throw new Error('Not a headline list'); return { updated: j.updated, towns: lists(j.towns), counties: lists(j.counties), state: rows(j.state) };
}
export type News = ReturnType<typeof readNews>;
const head = ([title, url, date]: Row): Headline => ({ title, url, date, site: new URL(url).hostname.replace(/^www\./, '').slice(0, 100) });
/** A town's own stories first, then its county's, then those of the closest towns, until there are enough subjects to campaign on. */
export function localNews(news: News, town: Pick<Town, 'name' | 'county' | 'state' | 'x' | 'y'>, towns: Town[]): { headlines: Headline[]; nearby: string[]; ties: LocalTie[] } {
  const out = (news.towns.get(town.name) ?? []).map(head), nearby: string[] = [], enough = () => sort(out, 'local').length >= WANT, add = (l: Row[] | undefined, from: string) => { if (l?.length && !enough()) { out.push(...l.map(head)); nearby.push(from); } };
  const county = `${town.county} ${town.state === 'LA' ? 'Parish' : 'County'}`, close = towns.filter((o) => o.state === town.state && o.name !== town.name && news.towns.has(o.name)).map((o) => ({ o, d: Math.hypot(o.x - town.x, o.y - town.y) })).filter((z) => z.d <= REACH).sort((a, b) => a.d - b.d); add(news.counties.get(town.county), county);
  for (const { o } of close) { if (enough()) break; if (!nearby.includes(o.name)) add(news.towns.get(o.name), o.name); }
  const from = (place: string, l: Row[] | undefined) => ({ place, headlines: (l ?? []).map(head) });
  return { headlines: out, nearby, ties: findTies([from(town.name, news.towns.get(town.name)), from(county, news.counties.get(town.county)), ...close.map(({ o }) => from(o.name, news.towns.get(o.name)))]) };
}
async function load(file: string, stop: AbortSignal): Promise<News> {
  const get = async (base: string) => { const r = await fetch(`${base}${file}.json`, { signal: AbortSignal.any([stop, AbortSignal.timeout(PATIENCE)]), credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(`status ${r.status}`); return readNews(await r.text()); };
  if (navigator.onLine) try { return await get(DAILY); } catch (e) { if (stop.aborted) throw e; } return get(PACKED);
}
const say = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
/** One search per career, at the start: the town, its state and the country. Reports as each answer arrives. */
export async function lookUp(town: Town, towns: Town[], stop: AbortSignal, tell: (s: Search) => void) {
  const s: Search = { stages: { local: 'looking', state: 'looking', federal: 'looking' }, found: { at: '', headlines: { local: [], state: [], federal: [] } }, nearby: [] }, show = () => { if (!stop.aborted) tell({ stages: { ...s.stages }, found: { at: s.found.at, headlines: { ...s.found.headlines }, ties: s.found.ties }, nearby: s.nearby }); };
  const done = (levels: Level[], n: News) => { for (const l of levels) s.stages[l] = s.found.headlines[l].length ? 'done' : 'failed'; s.found.at = say(n.updated); show(); }, fail = (levels: Level[]) => { for (const l of levels) s.stages[l] = 'failed'; show(); };
  show();
  await Promise.all([
    load(town.state, stop).then((n) => { const l = localNews(n, town, towns); s.found.headlines.local = l.headlines; s.found.ties = l.ties; s.nearby = l.nearby; s.found.headlines.state = n.state.map(head); done(['local', 'state'], n); }).catch(() => fail(['local', 'state'])),
    load('US', stop).then((n) => { s.found.headlines.federal = n.state.map(head); done(['federal'], n); }).catch(() => fail(['federal'])),
  ]);
}
