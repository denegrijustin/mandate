/** Builds the headline lists the game reads when a career starts: one file per state and one for the country.
 *  Source: the GDELT Project's open Global Knowledge Graph files, published every 15 minutes, free to use with credit.
 *  Usage: node tools/news/build.ts <output folder> [days, default 2] [folder with an earlier output to add to] [end this many days ago, default 0] */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { unzipSync, strFromU8 } from 'fflate';
import { subject, usable } from '../../src/engine/agenda.ts';
import { STATES } from '../../src/engine/content/states.ts';
import { cleanTitle, KEEP_DAYS, type NewsFile, type Row } from '../../src/app/news-file.ts';

/** Sites that repost or invent stories, or list automatic weather alerts. */
const POOR = /^(cedarnews\.net|el-balad\.com|islands\.com|247wallst\.com|msn\.com|benzinga\.com|naturalnews\.com)$/;
const HOST = 'https://storage.googleapis.com/data.gdeltproject.org/gdeltv2', BY_NAME = new Map(Object.entries(STATES).map(([id, s]) => [s.name.toLowerCase(), id]));
const fold = (x: string) => x.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'.]/g, '').replace(/\bst\b/g, 'saint').replace(/[^a-z0-9]+/g, ' ').trim();
/** Words that show a headline is about government at that level, not only about the subject. */
const STATEHOUSE = /\b(legislat\w*|lawmakers?|governor|gov\.|gov|statehouse|state senate|state house|senate bill|house bill|state budget|statewide|state law|supreme court|attorney general|bill|ballot|state agency|state officials)\b/i;
/** The state a headline names. "other" means it names several, so it belongs to none. Washington is left out because it usually means the capital. */
const SHORT: Record<string, string> = { 'N.J.': 'NJ', NJ: 'NJ', 'N.Y.': 'NY', NY: 'NY', 'N.H.': 'NH', NH: 'NH', 'N.C.': 'NC', NC: 'NC', 'S.C.': 'SC', SC: 'SC', 'N.D.': 'ND', ND: 'ND', 'S.D.': 'SD', SD: 'SD', 'N.M.': 'NM', NM: 'NM', 'W.Va.': 'WV', WV: 'WV', 'R.I.': 'RI', RI: 'RI', 'Pa.': 'PA', PA: 'PA', KY: 'KY', 'Ky.': 'KY', TN: 'TN', 'Tenn.': 'TN', CT: 'CT', 'Conn.': 'CT', TX: 'TX', KS: 'KS', 'Calif.': 'CA', 'Fla.': 'FL', 'Mass.': 'MA', 'Del.': 'DE', 'Md.': 'MD', 'Mich.': 'MI', 'Minn.': 'MN', 'Wis.': 'WI' };
const stateNamed = (t: string): string | null => { let x = ` ${fold(t.replace(/[’']s\b/g, '')).replace(/\b(kansas city|new york city|washington county|oklahoma city|iowa city|nevada county|delaware county|indiana county|wyoming county|ohio county|texas county)\b/g, '')} `; const got = new Set<string>(); for (const [id, s] of Object.entries(STATES).sort((a, b) => b[1].name.length - a[1].name.length)) { if (id === 'WA' || id === 'DC') continue; const n = ` ${fold(s.name)} `; if (x.includes(n)) { got.add(id); x = x.replaceAll(n, ' '); } } for (const w of t.split(/[\s,;:()'’]+/)) if (SHORT[w]) got.add(SHORT[w]); return got.size > 1 ? 'other' : [...got][0] ?? null; };
/** Household bills are not bills before a legislature. */
const statehouse = (t: string) => STATEHOUSE.test(t.replace(/\b(water|sewer|tax|utility|electric|electricity|energy|power|gas|heating|hospital|medical|grocery) bills?\b/gi, ''));
const CONGRESS = /\b(congress\w*|senate|senators?|u\.?s\.? house|house republicans|house democrats|white house|president|administration|federal|supreme court|national|u\.s\.|americans?|nationwide|pentagon|washington)\b/i;
/** Words that show a local headline is about public life, and words that show it is about one person, an event or the weather. */
const CIVIC = /\b(city|county|town|village|borough|township|council\w*|mayor|commission\w*|supervisors?|residents|neighbors|neighborhoods?|school board|districts?|schools|plans?|planned|proposals?|proposed|projects?|budgets?|tax\w*|rates?|fees?|fund\w*|grants?|bonds?|vot\w+|ballot|ordinance|zoning|rezon\w+|developer\w*|development|housing|officials|departments?|chief|transit|bus|roads?|streets?|bridges?|water|sewer|utilit\w+|hospitals?|shelters?|homeless\w*|data centers?|librar\w+|lawsuit|moratorium|shortage|clos\w+|cuts?|approv\w+|reject\w+|oppos\w+|debate\w*)\b/i;
const PERSONAL = /\b(man|woman|teen|teenager|boy|girl|toddler|children hit|suspect|victims?|driver|missing|rescued|airlifted|adopt\w*|dogs?|cats?|puppy|zoo|festival|christmas|holiday|santa|new year\S*|parade|exhibit\w*|skating|skiing|hiker|restaurant|menu|chef|fiesta|fireworks|advisory|flood watch|warning issued|weather|forecast|snow totals|for sale|homes sold|real estate|seeks|class of|alumni|honou?r\w*|award\w*|graduat\w+|birthday|wedding|gravestone|anniversary|marks \d+ years|roundup|round-up|photos|in pictures|best of|top stories|biggest stories|things to do|news today|podcast|opinion|letter|editorial|sheriff's log|blotter|pleads?|guilty|jury|trial|charges|lottery|derail\w*|measles|museum|theat\w+|band|choir|knicks|blazers|game day|(tornado|flood|storm|frost|heat) warning|seized|threats?|charged|assault|shop with|cash prizes?|power the pantry)\b/i;
interface Found { t: string; u: string; s: string; d: string; at: [string, string, number][] }
interface Part { rows: Found[]; outlets: Record<string, Record<string, number>>; read: number; missed: number }

async function readOne(stamp: string, out: Part) {
  let zip: Uint8Array | null = null; for (let i = 0; i < 3 && !zip; i++) try { const r = await fetch(`${HOST}/${stamp}.gkg.csv.zip`, { signal: AbortSignal.timeout(60_000) }); if (r.status === 404) break; if (r.ok) zip = new Uint8Array(await r.arrayBuffer()); } catch { /* Try again. */ }
  if (!zip) { out.missed++; return; } let text: string; try { text = strFromU8(Object.values(unzipSync(zip))[0]!, false); } catch { out.missed++; return; } out.read++; const own = (x: string) => Buffer.from(x).toString(); // A plain slice would keep the whole file in memory.
  for (const line of text.split('\n')) {
    const c = line.split('\t'); if (c.length < 27) continue; const m = /<PAGE_TITLE>(.*?)<\/PAGE_TITLE>/.exec(c[26]!), url = c[4]!, site = own(c[3]!.toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '')); if (!m || !/^https?:\/\/[^\s"'<>]+$/i.test(url) || url.length > 400 || POOR.test(site)) continue;
    const at = new Map<string, [string, string, number]>(), home = (out.outlets[site] ??= {});
    for (const l of c[10]!.split(';')) { const f = l.split('#'); if (f[0] === '4' || f[0] === '5' || (f[0] === '1' && f[2] !== 'US')) { home.XX = (home.XX ?? 0) + 1; continue; } if (f[0] !== '2' && f[0] !== '3') continue; const p = f[1]!.split(', '), st = BY_NAME.get((f[0] === '3' ? p[1] : p[0])?.toLowerCase() ?? ''); if (!st) continue; home[st] = (home[st] ?? 0) + 1; const town = f[0] === '3' ? own(fold(p[0]!)) : '', k = `${st}/${town}`, was = at.get(k); if (was) was[2]++; else at.set(k, [st, town, 1]); }
    const t = own(cleanTitle(m[1]!)); if (!usable(t) || !(subject(t, 'local') || subject(t, 'state') || subject(t, 'federal')) || (!at.size && !CONGRESS.test(t))) continue; out.rows.push({ t, u: own(url), s: site, d: own(c[1]!.slice(0, 8)), at: [...at.values()] });
  }
}
if (!isMainThread) { const out: Part = { rows: [], outlets: {}, read: 0, missed: 0 }; for (const s of workerData as string[]) await readOne(s, out); parentPort!.postMessage(out); }
else {
  const [dir = 'news', days = '2', from, ago = '0'] = process.argv.slice(2), now = Math.floor(Date.now() / 900_000) * 900_000 - 1_800_000, end = now - Number(ago) * 86_400_000, stamps = Array.from({ length: Math.round(Number(days) * 96) }, (_, i) => new Date(end - i * 900_000).toISOString().replace(/\D/g, '').slice(0, 14)), n = 4;
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => new Promise<Part>((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: stamps.filter((_, j) => j % n === i) }); w.once('message', ok); w.once('error', no); })));
  const read = parts.reduce((a, p) => a + p.read, 0), missed = parts.reduce((a, p) => a + p.missed, 0); if (read < stamps.length * 0.7) { console.error(`Only ${read} of ${stamps.length} files could be read. Nothing was written.`); process.exit(1); }
  const old = (f: string) => (from && existsSync(`${from}/${f}`) ? JSON.parse(readFileSync(`${from}/${f}`, 'utf8')) : null), outlets: Record<string, Record<string, number>> = old('outlets.json') ?? {}; for (const p of parts) for (const [s, m] of Object.entries(p.outlets)) { const o = (outlets[s] ??= {}); for (const [k, v] of Object.entries(m)) o[k] = (o[k] ?? 0) + v; }
  /** An outlet belongs to a state when most of the places it writes about are there. */
  const homeOf = (s: string) => { const m = outlets[s] ?? outlets[`www.${s}`]; if (!m) return null; const e = Object.entries(m).sort((a, b) => b[1] - a[1]), all = e.reduce((a, x) => a + x[1], 0); return e[0] && e[0][0] !== 'XX' && all >= 15 && e[0][1] / all >= 0.4 ? e[0][0] : null; }, american = (s: string) => { const m = outlets[s] ?? outlets[`www.${s}`] ?? {}, all = Object.values(m).reduce((a, b) => a + b, 0); return all >= 15 && (m.XX ?? 0) / all < 0.4; };
  const rows = parts.flatMap((p) => p.rows), copies = new Map<string, Set<string>>(), key = (t: string) => fold(t).slice(0, 60); for (const r of rows) { const k = key(r.t); copies.set(k, (copies.get(k) ?? new Set()).add(r.s)); }
  const index = JSON.parse(readFileSync('src/data/us/index.json', 'utf8')).places as [string, string, string, number][], town = new Map<string, string>(), county = new Map<string, string>(); for (const [name, st, co] of index) { const k = `${st}/${fold(name)}`; if (!town.has(k)) town.set(k, name); if (co) county.set(`${st}/${fold(co)} ${st === 'LA' ? 'parish' : 'county'}`, co); }
  const blank = (): NewsFile => ({ updated: '', towns: {}, counties: {}, state: [] }), files: Record<string, NewsFile> = Object.fromEntries([...Object.keys(STATES), 'US'].map((k) => [k, old(`${k}.json`) ?? blank()])), put = (l: Row[] | undefined, r: Found): Row[] => [...(l ?? []), [r.t, r.u, r.d]];
  for (const r of rows) {
    const home = homeOf(r.s), title = ` ${fold(r.t)} `, wide = copies.get(key(r.t))!.size > 3, all = r.at.reduce((a, x) => a + x[2], 0);
    if (!american(r.s) || PERSONAL.test(r.t)) continue;
    if (subject(r.t, 'federal') && CONGRESS.test(r.t)) files.US!.state = put(files.US!.state, r);
    const named = stateNamed(r.t), where = named ?? home; if (where && files[where] && where !== 'US' && subject(r.t, 'state') && statehouse(r.t) && !/\b(congress\w*|white house|president|federal|u\.s\.)\b/i.test(r.t)) files[where].state = put(files[where].state, r);
    if (!home && wide) continue;
    const st = home ?? r.at.sort((a, b) => b[2] - a[2])[0]?.[0]; if (!st) continue; const f = files[st]!;
    if (!subject(r.t, 'local') || wide || !CIVIC.test(r.t)) continue;
    for (const [s, name, m] of r.at) { if (s !== st || !name) continue; const k = `${s}/${name}`, named = title.includes(` ${name} `), main = !!home && m / all >= 0.6; if (!named && !main) continue; const T = town.get(k), C = county.get(k); if (T && T !== STATES[st]!.name) f.towns[T] = put(f.towns[T], r); else if (T && named) f.towns[T] = put(f.towns[T], r); else if (C) f.counties[C] = put(f.counties[C], r); }
  }
  /** Newest first, no repeats, and no single subject crowding out the rest. */
  const oldest = new Date(now - KEEP_DAYS * 86_400_000).toISOString().replace(/\D/g, '').slice(0, 8), trim = (l: Row[], level: 'local' | 'state' | 'federal', max: number, each: number) => { const seen = new Set<string>(), n = new Map<string, number>(), sites = new Map<string, number>(); return l.filter((r) => r[2] >= oldest).sort((a, b) => (a[2] < b[2] ? 1 : a[2] > b[2] ? -1 : a[1] < b[1] ? -1 : 1)).filter((r) => { const k = key(r[0]), t = subject(r[0], level), s = new URL(r[1]).hostname; if (!t || !usable(r[0]) || seen.has(k) || (n.get(t) ?? 0) >= each || (sites.get(s + t) ?? 0) >= 3) return false; seen.add(k); n.set(t, (n.get(t) ?? 0) + 1); sites.set(s + t, (sites.get(s + t) ?? 0) + 1); return true; }).slice(0, max); };
  mkdirSync(dir, { recursive: true }); const updated = [new Date(end).toISOString().slice(0, 10), (old('US.json') as NewsFile | null)?.updated ?? ''].sort().at(-1)!; let towns = 0, lines = 0;
  for (const [id, f] of Object.entries(files)) { const tidy = (m: Record<string, Row[]>, max: number) => Object.fromEntries(Object.entries(m).map(([k, l]) => [k, trim(l, 'local', max, 4)] as const).filter(([, l]) => l.length).sort((a, b) => (a[0] < b[0] ? -1 : 1))); const o: NewsFile = { updated, towns: tidy(f.towns, 16), counties: tidy(f.counties, 10), state: trim(f.state, id === 'US' ? 'federal' : 'state', 45, 8) }; towns += Object.keys(o.towns).length; lines += o.state.length + Object.values(o.towns).flat().length; writeFileSync(`${dir}/${id}.json`, JSON.stringify(o)); }
  writeFileSync(`${dir}/outlets.json`, JSON.stringify(Object.fromEntries(Object.entries(outlets).filter(([, m]) => Object.values(m).reduce((a, b) => a + b, 0) >= 5))));
  console.log(`${updated}: ${read} files read, ${missed} missing, ${rows.length} headlines, ${towns} towns, ${lines} kept`);
}
