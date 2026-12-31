/** Dates are whole days since 1970-01-01 in the America/Chicago civil calendar. No clock or time zone
 *  is read from the device, so a save replays the same way everywhere. */
export type Day = number;
/** Offices in the state legislature. */
export const isState = (office: string): office is 'state-house' | 'state-senate' => office === 'state-house' || office === 'state-senate';
/** Offices in Washington. */
export const isCongress = (office: string): office is 'us-house' | 'us-senate' => office === 'us-house' || office === 'us-senate';
/** Offices voters see as a party fight, with parties on the ballot. */
export const isHigh = (office: string) => isState(office) || office === 'governor' || isCongress(office) || office === 'president';
export const toDay = (y: number, m: number, d: number): Day => Math.round(Date.UTC(y, m - 1, d) / 86400000);
export function parts(day: Day) {
  const t = new Date(day * 86400000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: t.getUTCDay() };
}
const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const W = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const fmtDate = (day: Day) => { const p = parts(day); return `${M[p.m - 1]!.slice(0, 3)} ${p.d}, ${p.y}`; };
export const fmtLong = (day: Day) => { const p = parts(day); return `${W[p.dow]}, ${M[p.m - 1]} ${p.d}, ${p.y}`; };
/** nth weekday (0 = Sunday) of a month. */
export function nth(y: number, m: number, dow: number, n: number): Day {
  const first = toDay(y, m, 1);
  return first + ((dow - parts(first).dow + 7) % 7) + (n - 1) * 7;
}
/** First Tuesday in August. */
export const primaryDay = (y: number) => nth(y, 8, 2, 1);
/** Tuesday after the first Monday in November. */
export const generalDay = (y: number) => nth(y, 11, 1, 1) + 1;
/** Noon on June 1 or the next weekday. The engine treats the whole day as open. */
export function filingDay(y: number): Day { let d = toDay(y, 6, 1); while ([0, 6].includes(parts(d).dow)) d++; return d; }
/** Second Monday in January. */
export const termStart = (y: number) => nth(y, 1, 1, 2);
/** The day a term begins. Congress starts on January 3. */
export const startDay = (office: string, y: number) => (isCongress(office) ? toDay(y, 1, 3) : office === 'president' ? toDay(y, 1, 20) : termStart(y));
/** Regular council meetings: first and third Tuesday. The charter requires two a month; the weekdays are provisional. */
export function isCouncilDay(day: Day) { const p = parts(day); return p.dow === 2 && (p.d <= 7 || (p.d >= 15 && p.d <= 21)); }
export function nextCouncilDay(after: Day, minGap = 1): Day { let d = after + minGap; while (!isCouncilDay(d)) d++; return d; }
export const nextMonday = (after: Day): Day => { let d = after + 1; while (parts(d).dow !== 1) d++; return d; };
