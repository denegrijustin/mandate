/** The headline files that `tools/news/build.ts` writes and the game reads. */
export type Row = [title: string, url: string, date: string];
export interface NewsFile { updated: string; /** Which kinds of story the lists hold. 2 adds local projects such as stadiums. */ holds?: number; towns: Record<string, Row[]>; counties: Record<string, Row[]>; state: Row[] }
export const KEEP_DAYS = 60;
const ENT: Record<string, string> = { amp: '&', quot: '"', apos: '’', lt: '<', gt: '>', nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };
/** Decodes web codes and drops the outlet's name from the end of a headline. */
export function cleanTitle(x: string): string {
  const t = x.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, k: string) => { if (k[0] !== '#') return ENT[k.toLowerCase()] ?? m; const n = k[1]!.toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : Number(k.slice(1)); return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : ' '; }).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.:;!?%’])/g, '$1');
  const cut = t.split(/ [|•»] /)[0]!, parts = cut.split(/ [-–—] /); return (parts.length > 1 && parts[0]!.length >= 25 && parts.at(-1)!.length <= 45 ? parts.slice(0, -1).join(' – ') : cut).trim();
}
