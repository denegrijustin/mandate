/** Builds the news searches and cleans up the answers. The game and the optional relay on the web server share this
 *  file, so both ask the same questions. Only the town, county and state names are ever sent. */
import type { Headline } from '../engine/types.ts';
import { STATES } from '../engine/content/states.ts';
export type Level = 'local' | 'state' | 'federal';
export interface Ask { level: Level; place: string; county: string; state: string }
export const SOURCE = 'GDELT Project';
const HOST = 'https://api.gdeltproject.org/api/v2/doc/doc', plain = (x: string) => x.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
/** The service rejects very short phrases, so a short name travels together with its state. */
const name = (x: string, state: string) => { const p = plain(x); return p.includes(' ') ? `"${p}"` : p.length < 5 ? `"${p} ${state}"` : p; };
const LOCAL = '("city council" OR mayor OR housing OR taxes OR schools OR roads OR police OR water OR zoning OR downtown)';
export function validAsk(a: Partial<Record<keyof Ask, string | null>>): Ask | null {
  const level = a.level as Level, state = a.state ?? '', place = plain(a.place ?? ''), county = plain(a.county ?? ''); if (!['local', 'state', 'federal'].includes(level) || !Object.hasOwn(STATES, state)) return null;
  return place.length > 60 || county.length > 60 || (level === 'local' && place.length < 2) ? null : { level, state, place, county };
}
/** Narrow search first. The second one widens to the county when a small town has little news. */
export function searches(a: Ask): string[] {
  const st = STATES[a.state]!.name, end = ' sourcecountry:US sourcelang:english', url = (q: string, span: string) => `${HOST}?${new URLSearchParams({ query: q + end, mode: 'artlist', format: 'json', maxrecords: '75', timespan: span, sort: 'hybridrel' })}`;
  if (a.level === 'federal') return [url('(congress OR senate OR "white house") (bill OR policy OR funding OR tariffs OR immigration OR medicare OR inflation)', '1week')];
  if (a.level === 'state') return [url(`${name(st, st)} (legislature OR lawmakers OR governor OR statehouse OR "state budget")`, '1month')];
  const out = [url(`${name(a.place, st)} ${plain(st) === plain(a.place) ? '' : `${name(st, st)} `}${LOCAL}`, '3months')]; if (a.county && plain(a.county) !== plain(a.place)) out.push(url(`"${plain(a.county)} County" ${name(st, st)} ${LOCAL}`, '3months')); return out;
}
const ENT: Record<string, string> = { amp: '&', quot: '"', apos: '’', '#39': '’', lt: '<', gt: '>', nbsp: ' ' };
/** Reads an answer as plain data. Anything that is not a normal web link with a title is dropped. */
export function read(text: string, a: Ask): Headline[] {
  let j: unknown; try { j = JSON.parse(text); } catch { throw new Error('The news service sent something unreadable.'); }
  const list = (j as { articles?: unknown }).articles; if (!Array.isArray(list)) return [];
  const out: Headline[] = []; for (const x of list as Record<string, unknown>[]) { if (typeof x?.title !== 'string' || typeof x.url !== 'string' || !/^https?:\/\/[^\s"'<>]+$/i.test(x.url) || x.url.length > 1500) continue;
    const title = x.title.replace(/&([a-z]+|#\d+);/gi, (m, k: string) => ENT[k.toLowerCase()] ?? m).replace(/\s+/g, ' ').replace(/ ([,.:;!?%’])/g, '$1').replace(/\s*\|.*$/, '').trim().slice(0, 300); if (title) out.push({ title, url: x.url, site: String(x.domain ?? new URL(x.url).hostname).replace(/^www\./, '').slice(0, 100), date: String(x.seendate ?? '').replace(/\D/g, '').slice(0, 8) }); }
  // Stories that name the town in the headline are the surest sign that they are about it.
  const p = plain(a.place).toLowerCase(), mine = (h: Headline) => a.level === 'local' && plain(h.title).toLowerCase().includes(p); return [...out.filter(mine), ...out.filter((h) => !mine(h))].slice(0, 75);
}
