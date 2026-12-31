import type { Ask, Building, FactionId, GameState, NameChoice, OrderId, Town } from './types.ts';
import { EngineError } from './types.ts';
import { isCongress, parts } from './calendar.ts';
import { clamp, int, peek, pick, roll } from './rng.ts';
import { area, interrupt, money, news, post, record, shiftOpinion, totalPop } from './core.ts';
import { areaName, campCash, cash, placeOf } from './place.ts';
import { areaApproval } from './opinion.ts';
import { racing } from './field.ts';
import { FIRST, LAST } from './content/names.ts';
import { BUILDING, BUILDINGS, FACTION_IDS, FACTIONS, JOBS, LIFE, ORDER, ORDERS, SMALL_TALK, type BuildingDef, type Condition, type From, type OrderDef } from './content/town.ts';

/** The town you build with your own hands: works you place, orders you sign, and six groups who notice.
 *  Each office opens more of the list, and what you leave standing follows you into the next race. */
export const SLOTS = 4, TOP_LEVEL = 3, MAX_PLEDGES = 3, MAX_ORDERS = 3, PLEDGE_DAYS = 730, EXTRA_CLOUT = 3, CLOUT_TOP = 10, ANGRY = -0.35;
const no = (text: string, code: 'invalid' | 'unavailable' | 'unauthorized' | 'not-found' = 'unavailable'): never => { throw new EngineError(code, text); };
export const newTown = (day: number): Town => ({ built: [], orders: [], mood: Object.fromEntries(FACTION_IDS.map((f) => [f, 0])) as Town['mood'], ask: null, nextAsk: day + 25, pledges: [], fund: { key: '', left: 0, extra: false }, kept: 0, broken: 0 });
const need = (s: GameState): Town => s.town ?? no('There is no town to build in a daily challenge.');

/** What you have learned to build. Nothing you unlock is ever taken away. */
export const reaches = (s: GameState, from: From) => from === 'start' || (from === 'mayor' ? s.office.id === 'mayor' || s.powers.held.includes('mayor') : beyond(s));
const beyond = (s: GameState) => [s.office.id, ...s.powers.held].some((x) => !['resident', 'council', 'mayor', 'chair'].includes(x));
export const LOCKED: Record<From, string> = { start: '', mayor: 'Opens when you become mayor.', state: 'Opens when you win a state office.' };
/** City money goes further with the council's blessing. A lawmaker spends the state's money instead. */
const YEARLY: Partial<Record<string, number>> = { council: 1_200_000, mayor: 3_400_000 }, STATE_YEARLY = 4_000_000, FLOOR = 9_000_000;
export const yearlyFund = (s: GameState) => (s.office.id === 'resident' ? 0 : cash(s, YEARLY[s.office.id] ?? STATE_YEARLY));
export const cityPays = (s: GameState) => s.office.id === 'mayor' || s.office.id === 'council';
export const fundName = (s: GameState) => (cityPays(s) ? 'Works fund' : 'State grant');
const fundKey = (s: GameState) => `${parts(s.day).y}/${s.office.id}`;
/** What is left to place this year, also before the first day has run. */
export const fundLeft = (s: GameState) => (s.town?.fund.key === fundKey(s) ? s.town.fund.left : yearlyFund(s));
function refill(s: GameState, t: Town) { const key = fundKey(s); if (t.fund.key !== key) t.fund = { key, left: yearlyFund(s), extra: false }; }

export const price = (s: GameState, b: BuildingDef, level = 1) => cash(s, Math.round((b.cost * (1 + (level - 1) * 0.35) * s.economy.costIndex) / 1000) * 1000);
export const upkeep = (s: GameState, b: Building) => cash(s, BUILDING[b.kind]!.upkeep * (b.open ? b.level : b.level - 1));
const orderCost = (s: GameState, o: OrderDef) => cash(s, o.yearly);
export const yearlyCost = (s: GameState) => { const t = s.town; return t ? t.built.reduce((n, b) => n + upkeep(s, b), 0) + t.orders.reduce((n, o) => n + orderCost(s, ORDER[o.id]!), 0) : 0; };
export const inArea = (s: GameState, areaId: string) => (s.town?.built ?? []).filter((b) => b.areaId === areaId);
export const freeSlots = (s: GameState, areaId: string) => Array.from({ length: SLOTS }, (_, i) => i).filter((i) => !inArea(s, areaId).some((b) => b.slot === i));
export const buildingName = (b: Building) => b.named ?? BUILDING[b.kind]!.name;
export const progress = (s: GameState, b: Building) => clamp((s.day - b.started) / Math.max(1, b.opens - b.started));

/** Why this cannot go up here now, or null when it can. */
export function whyNotBuild(s: GameState, kind: string, areaId: string): string | null {
  const b = BUILDING[kind], t = s.town; if (!b || !t) return 'Pick something from the list.';
  if (!reaches(s, b.from)) return LOCKED[b.from]; if (s.office.id === 'resident') return racing(s) ? 'You can promise it now and build it once you win.' : 'You need an office to build.';
  if (!freeSlots(s, areaId).length) return 'Every lot here is taken.'; if (inArea(s, areaId).some((x) => x.kind === kind)) return 'There is already one here. Add to it instead.'; if (kind === 'statue' && t.built.some((x) => x.kind === 'statue')) return 'One statue of you is plenty. Several people have said so.';
  return pays(s, price(s, b));
}
function pays(s: GameState, cost: number): string | null {
  const left = fundLeft(s);
  if (left < cost) return `Costs ${money(cost)}. The ${fundName(s).toLowerCase()} has ${money(left)} left until January.`;
  return cityPays(s) && s.finance.balances.general < cost + cash(s, FLOOR) ? 'City reserves are too low. The finance office will not sign until they recover.' : null;
}
function charge(s: GameState, t: Town, cost: number, label: string, cause: string) { refill(s, t); t.fund.left -= cost; if (cityPays(s)) { post(s, 'general', -cost, label, cause); s.finance.ytd.expense += cost; } }
function please(t: Town, who: FactionId, by: number) { t.mood[who] = clamp(t.mood[who] + by, -1, 1); }
const stir = (t: Town, m: Partial<Record<FactionId, number>>, times = 1) => { for (const [f, n] of Object.entries(m)) please(t, f as FactionId, n * times); };

export function build(s: GameState, kind: string, areaId: string, slot: number): string {
  const t = need(s); area(s, areaId); refill(s, t); const why = whyNotBuild(s, kind, areaId); if (why) no(why, reaches(s, BUILDING[kind]?.from ?? 'start') ? 'unavailable' : 'unauthorized');
  if (!freeSlots(s, areaId).includes(slot)) no('That lot is taken.', 'invalid');
  const d = BUILDING[kind]!, cost = price(s, d), ev = record(s, { kind: 'town', title: `Work starts: ${d.name}, ${areaName(s, areaId)}`, areaIds: [areaId], money: -cost });
  charge(s, t, cost, `Building ${d.name}`, ev.id); t.built.push({ id: `works-${s.nextId++}`, kind, areaId, slot, level: 1, started: s.day, opens: s.day + d.days, open: false, cost, named: null });
  const said = settle(s, t, 'build', kind, areaId); return `${d.name} started in ${areaName(s, areaId)}. It opens in ${d.days} days.${said}`;
}
export const whyNotAdd = (s: GameState, b: Building): string | null => (!s.town ? 'Not here.' : s.office.id === 'resident' ? 'You need an office to build.' : !b.open ? 'It is still being built.' : b.level >= TOP_LEVEL ? 'It is as grand as it gets.' : b.kind === 'statue' ? 'Nine feet is enough.' : pays(s, price(s, BUILDING[b.kind]!, b.level + 1)));
const find = (t: Town, id: string) => t.built.find((b) => b.id === id) ?? no('That building is not there.', 'not-found');
export function addTo(s: GameState, id: string): string {
  const t = need(s), b = find(t, id); refill(s, t); const why = whyNotAdd(s, b); if (why) no(why); const d = BUILDING[b.kind]!, cost = price(s, d, b.level + 1), days = Math.round(d.days * 0.7);
  const ev = record(s, { kind: 'town', title: `An addition starts: ${buildingName(b)}`, areaIds: [b.areaId], money: -cost }); charge(s, t, cost, `Adding to ${d.name}`, ev.id);
  b.level++; b.open = false; b.started = s.day; b.opens = s.day + days; b.cost += cost; return `Work starts on a bigger ${d.name.toLowerCase()}. It opens in ${days} days.`;
}
/** Takes a building down. What it did for the area goes with it, and so do some friends. */
export function clear(s: GameState, id: string): string {
  const t = need(s), b = find(t, id); if (!cityPays(s)) no('Only city hall can clear a lot.', 'unauthorized'); if (!b.open) no('Wait until the crews are done.');
  const d = BUILDING[b.kind]!; bump(s, d, b.areaId, -b.level * 0.8); stir(t, d.mood, -0.8); t.built = t.built.filter((x) => x !== b);
  const ev = record(s, { kind: 'town', title: `Torn down: ${buildingName(b)}, ${areaName(s, b.areaId)}`, areaIds: [b.areaId], importance: 2 }); shiftOpinion(s, b.areaId, b.kind === 'statue' ? 0.03 : -0.04, `${d.name} torn down`, ev.id);
  return b.kind === 'statue' ? 'The statue is gone. The pigeon has filed a complaint.' : `${d.name} is gone. The lot is free.`;
}
export const paired = (s: GameState, b: { kind: string; areaId: string }) => { const p = BUILDING[b.kind]!.pair; return !!p && inArea(s, b.areaId).some((x) => x.kind === p && (x.open || x.level > 1)); };
function bump(s: GameState, d: BuildingDef, areaId: string, times: number) {
  const a = area(s, areaId); for (const [k, n] of Object.entries(d.does) as [Condition, number][]) if (k === 'jobs') a.jobs = Math.max(0, a.jobs + Math.round(n * placeOf(s).count * times)); else a[k] = clamp(a[k] + n * times, 0, 100);
}
function openUp(s: GameState, t: Town, b: Building) {
  const d = BUILDING[b.kind]!, first = b.level === 1, times = (first ? 1 : 0.7) * (paired(s, b) ? 1.4 : 1), where = areaName(s, b.areaId); b.open = true; bump(s, d, b.areaId, times); stir(t, d.mood, first ? 1 : 0.6);
  const ev = record(s, { kind: 'town', title: `${first ? 'Now open' : 'Bigger and better'}: ${buildingName(b)}, ${where}`, detail: first ? d.opens : 'The new wing opened with cake.', areaIds: [b.areaId], importance: 2 });
  if (b.kind === 'statue') for (const c of s.race?.candidates.slice(0, 1) ?? []) for (const a of s.race!.areaIds) c.known[a] = clamp((c.known[a] ?? 0) + 0.04, 0, 0.97);
  shiftOpinion(s, b.areaId, b.kind === 'statue' ? -0.01 : 0.035 * times, `${d.name} opened in ${where}`, ev.id); news(s, 'ledger', ev.title, `${ev.detail}${paired(s, b) ? ` ${d.pairNote}` : ''}`, ev.id, [b.areaId]);
  if (first && s.office.id !== 'resident') interrupt(s, 'result', `${d.name} opens in ${where}`, `${d.opens} Cut the ribbon and give it a name.`, `works:${b.id}`);
}
const LOCALS = (s: GameState, b: Building) => `${FIRST[Math.floor(peek(s.seed, `honor/${b.id}/f`) * FIRST.length)]} ${LAST[Math.floor(peek(s.seed, `honor/${b.id}/l`) * LAST.length)]}`;
/** The three names on offer at a ribbon cutting, and what each one does. */
export function nameChoices(s: GameState, b: Building): { id: NameChoice; label: string; about: string }[] {
  const d = BUILDING[b.kind]!, last = s.player.name.trim().split(' ').at(-1)!, gift = Math.round(b.cost * 0.2), title = d.name.split(' ').map((w) => (w === 'of' ? w : w[0]!.toUpperCase() + w.slice(1))).join(' ');
  return [{ id: 'local', label: `The ${LOCALS(s, b)} ${title}`, about: 'For a crossing guard who retired after 41 years. Old Town and the families approve.' }, { id: 'you', label: `The ${last} ${title}`, about: 'People will know your name. Penny Watch will know why.' }, { id: 'sponsor', label: `The SnackBarn ${title}`, about: `A snack company pays the city ${money(gift)}. There is a mascot.` }];
}
export function nameIt(s: GameState, id: string, name: NameChoice): string {
  const t = need(s), b = find(t, id), c = nameChoices(s, b).find((x) => x.id === name) ?? no('Pick one of the names.', 'invalid'); if (b.named) no('It already has a name.'); if (!b.open) no('Wait for the ribbon.'); b.named = c.label;
  if (name === 'local') { please(t, 'heritage', 0.08); please(t, 'porch', 0.05); shiftOpinion(s, b.areaId, 0.015, `${c.label} named`); }
  if (name === 'you') { please(t, 'wallet', -0.08); please(t, 'heritage', -0.04); shiftOpinion(s, null, 0.008, 'Your name on a building'); const me = racing(s) ? s.race!.candidates[0]! : null; if (me) for (const a of s.race!.areaIds) me.known[a] = clamp((me.known[a] ?? 0) + 0.02, 0, 0.97); }
  if (name === 'sponsor') { post(s, 'general', Math.round(b.cost * 0.2), `Naming rights: ${c.label}`); please(t, 'main', 0.05); please(t, 'greens', -0.06); please(t, 'porch', -0.05); }
  return `${c.label} it is.`;
}

/** Why this order cannot be signed now, or null. */
export function whyNotSign(s: GameState, id: OrderId): string | null {
  const o = ORDER[id], t = s.town; if (!o || !t) return 'Pick an order from the list.'; if (!reaches(s, o.from)) return LOCKED[o.from]; if (s.office.id !== 'mayor') return 'Only the mayor signs city orders.';
  if (t.orders.some((x) => x.id === id)) return 'Already in force.'; if (o.not && t.orders.some((x) => x.id === o.not)) return `Clashes with ${ORDER[o.not]!.name}.`; return t.orders.length >= MAX_ORDERS ? `You can keep ${MAX_ORDERS} orders at once. End one first.` : null;
}
export function setOrder(s: GameState, id: OrderId, on: boolean): string {
  const t = need(s), o = Object.hasOwn(ORDER, id) ? ORDER[id]! : no('Pick an order from the list.', 'invalid');
  if (on) { const why = whyNotSign(s, id); if (why) no(why, s.office.id === 'mayor' && reaches(s, o.from) ? 'unavailable' : 'unauthorized'); t.orders.push({ id, since: s.day }); stir(t, o.mood); record(s, { kind: 'town', title: `You signed: ${o.name}`, detail: o.about, importance: 2 }); return `${o.name} is in force.${settle(s, t, 'sign', id, null)}`; }
  const was = t.orders.find((x) => x.id === id) ?? no('That order is not in force.'); if (s.office.id !== 'mayor') no('Only the mayor signs city orders.', 'unauthorized'); if (s.day - was.since < 30) no('Give it a month before you change your mind.');
  t.orders = t.orders.filter((x) => x !== was); stir(t, o.mood, -0.9); record(s, { kind: 'town', title: `You ended: ${o.name}` }); return `${o.name} has ended.${settle(s, t, 'stop', id, null)}`;
}

/** One thing a group wants. It always names something you can do now. */
export function askLine(s: GameState, a: Ask): string {
  const what = a.want === 'build' ? `Build ${BUILDING[a.ref]!.pledge} in ${areaName(s, a.areaId!)}.` : a.want === 'sign' ? `Sign “${ORDER[a.ref]!.name}”.` : `End “${ORDER[a.ref]!.name}”.`; return `${FACTIONS[a.who].ask} ${what}`;
}
function settle(s: GameState, t: Town, want: Ask['want'], ref: string, areaId: string | null): string {
  let said = ''; const p = areaId && want === 'build' ? t.pledges.find((x) => x.building === ref && x.areaId === areaId) : undefined;
  if (p) { t.pledges = t.pledges.filter((x) => x !== p); t.kept++; gain(s, 1); const ev = record(s, { kind: 'promise', title: `Promise kept: ${BUILDING[ref]!.pledge} for ${areaName(s, areaId!)}`, areaIds: [areaId!], importance: 2 }); shiftOpinion(s, areaId, 0.07, ev.title, ev.id); said += ' You promised this one, and they noticed.'; }
  const a = t.ask; if (a && a.want === want && a.ref === ref && a.areaId === areaId) { please(t, a.who, 0.28); please(t, FACTIONS[a.who].foe, -0.16); t.ask = null; t.kept++; gain(s, 1); said += ` ${FACTIONS[a.who].name} got what they asked for. You earn 1 clout. ${FACTIONS[FACTIONS[a.who].foe].name} noticed.`; }
  return said;
}
const gain = (s: GameState, n: number) => { s.powers.clout = Math.min(Math.max(CLOUT_TOP, s.powers.clout), s.powers.clout + n); };
export function answerAsk(s: GameState, promise: boolean): string {
  const t = need(s), a = t.ask ?? no('Nobody is waiting for an answer.'); if (a.promised) no('You already gave your word.'); const f = FACTIONS[a.who];
  if (promise) { a.promised = true; a.due = s.day + 180; please(t, a.who, 0.08); return `You gave ${f.name} your word. You have six months.`; }
  t.ask = null; please(t, a.who, -0.2); please(t, FACTIONS[a.who].foe, 0.06); return `You said no to ${f.name}. They took it about as well as you would expect.`;
}
function newAsk(s: GameState, t: Town): Ask | null {
  const mayor = s.office.id === 'mayor', list: { a: Pick<Ask, 'who' | 'want' | 'ref' | 'areaId'>; w: number }[] = [];
  for (const who of FACTION_IDS) {
    for (const b of BUILDINGS) if ((b.mood[who] ?? 0) >= 0.1 && reaches(s, b.from) && yearlyFund(s) >= price(s, b)) { const at = needy(s, b).find((id) => freeSlots(s, id).length && !inArea(s, id).some((x) => x.kind === b.id)); if (at) list.push({ a: { who, want: 'build', ref: b.id, areaId: at }, w: 1 }); }
    if (mayor) for (const o of ORDERS) { const m = o.mood[who] ?? 0, on = t.orders.some((x) => x.id === o.id); if (on && m <= -0.1) list.push({ a: { who, want: 'stop', ref: o.id, areaId: null }, w: 2 }); else if (!on && m >= 0.12 && !whyNotSign(s, o.id)) list.push({ a: { who, want: 'sign', ref: o.id, areaId: null }, w: 1 }); }
  }
  if (!list.length) return null; let n = roll(s.rng, 'town') * list.reduce((x, y) => x + y.w, 0); const got = list.find((x) => (n -= x.w) <= 0) ?? list[0]!; return { id: `ask-${s.nextId++}`, ...got.a, opened: s.day, due: s.day + 45, promised: false };
}
/** Areas ordered by how much this building would help there. */
export function needy(s: GameState, b: BuildingDef): string[] { return [...s.areas].sort((x, y) => worth(s, b, y.id) - worth(s, b, x.id)).map((a) => a.id); }
export function worth(s: GameState, b: BuildingDef, areaId: string): number {
  const a = area(s, areaId), share = 0.4 + (a.pop / totalPop(s)) * s.areas.length * 0.6; let n = 0;
  for (const [k, v] of Object.entries(b.does) as [Condition, number][]) n += k === 'jobs' ? (v / 90) * (1.1 - clamp(a.jobs / Math.max(1, a.pop))) : k === 'congestion' ? (-v * a.congestion) / 55 : (v * (100 - a[k])) / 40;
  return n * share * (paired(s, { kind: b.id, areaId }) ? 1.4 : 1);
}
export interface Tip { text: string; kind?: string; areaId?: string; link?: string }
/** What a good aide would point at next. Reads the town and never changes it. */
export function tip(s: GameState): Tip | null {
  const t = s.town; if (!t || s.retired) return null; const open = t.built.find((b) => b.open && !b.named && b.level === 1 && s.day - b.opens < 120);
  if (open && s.office.id !== 'resident') return { text: `${BUILDING[open.kind]!.name} still has no name. There is a ribbon and everything.`, link: `works:${open.id}` };
  if (racing(s) && s.office.id === 'resident') return s.race!.office !== 'mayor' ? null : t.pledges.length < MAX_PLEDGES ? { text: 'Point at an empty lot and promise something. Then we have to build it, so let’s mean it.', ...best(s, true) } : { text: 'Three promises is plenty. Now go win.' };
  if (s.office.id === 'resident') return { text: 'We are tourists here until you win something.' };
  const sad = FACTION_IDS.reduce((a, b) => (t.mood[a] < t.mood[b] ? a : b)); if (t.ask) return { text: `${FACTIONS[t.ask.who].name} are waiting on you.`, ...(t.ask.want === 'build' ? { kind: t.ask.ref, areaId: t.ask.areaId! } : {}) };
  const b = best(s, false); if (b) return { text: `${areaName(s, b.areaId)} could use ${BUILDING[b.kind]!.pledge}${paired(s, b) ? `. It goes well with the ${BUILDING[BUILDING[b.kind]!.pair!]!.name.toLowerCase()}` : ''}.`, ...b };
  if (s.office.id === 'mayor' && !t.orders.length) return { text: 'Your pen is right there. Sign something small and see who claps.' }; return t.mood[sad] < -0.3 ? { text: `${FACTIONS[sad].name} are cross with us. Find something they like before the next election.` } : { text: 'The fund is spent and the cranes are busy. This is what winning looks like.' };
}
function best(s: GameState, promise: boolean): { kind: string; areaId: string } | null {
  let top: { kind: string; areaId: string } | null = null, w = 0;
  for (const b of BUILDINGS) if (b.id !== 'statue' && (promise ? b.from !== 'state' : true)) for (const a of s.areas) { if (promise ? whyNotPledge(s, b.id, a.id) : whyNotBuild(s, b.id, a.id)) continue; const n = worth(s, b, a.id) / Math.sqrt(b.cost / 1e6); if (n > w) { w = n; top = { kind: b.id, areaId: a.id }; } }
  return top;
}

export function whyNotPledge(s: GameState, kind: string, areaId: string): string | null {
  const b = BUILDING[kind], t = s.town; if (!b || !t) return 'Pick something from the list.'; if (!racing(s) || s.race!.office !== 'mayor' || s.office.id !== 'resident') return 'You promise buildings while you run for mayor.'; if (b.from === 'state' || kind === 'statue') return kind === 'statue' ? 'Do not promise them a statue.' : LOCKED.state;
  if (price(s, b) > cash(s, YEARLY.mayor!)) return 'Too big to promise.'; if (t.pledges.some((p) => p.areaId === areaId)) return 'You already made a promise here.'; return t.pledges.length >= MAX_PLEDGES ? 'Three promises is the limit. You will have to keep them.' : null;
}
export function pledge(s: GameState, kind: string, areaId: string): string {
  const t = need(s); area(s, areaId); const why = whyNotPledge(s, kind, areaId); if (why) no(why); t.pledges.push({ building: kind, areaId, made: s.day, due: null }); const me = s.race!.candidates[0]!;
  me.persuasion[areaId] = clamp((me.persuasion[areaId] ?? 0) + 0.035, -0.4, 0.75); me.known[areaId] = clamp((me.known[areaId] ?? 0) + 0.02, 0, 0.97); record(s, { kind: 'promise', title: `You promised ${areaName(s, areaId)} ${BUILDING[kind]!.pledge}`, areaIds: [areaId] });
  return `${areaName(s, areaId)} heard you. Win, and you have two years to build it.`;
}
/** Spends goodwill at city hall for one more round of building this year. */
export const whyNotExtra = (s: GameState) => (!s.town || !yearlyFund(s) ? 'You need an office first.' : s.town.fund.key === fundKey(s) && s.town.fund.extra ? 'You already asked this year.' : s.powers.clout < EXTRA_CLOUT ? `Needs ${EXTRA_CLOUT} clout. You have ${s.powers.clout}.` : null);
export function askExtra(s: GameState): string { const t = need(s), why = whyNotExtra(s); if (why) no(why); refill(s, t); const n = Math.round(yearlyFund(s) * 0.4); s.powers.clout -= EXTRA_CLOUT; t.fund.left += n; t.fund.extra = true; return `You called in favors. ${money(n)} more to build with this year.`; }

/** What your town says about you when you ask for a bigger job: a small lift for each work and each happy group. */
export const hometown = (s: GameState) => { const t = s.town; if (!t) return 0; const works = t.built.filter((b) => b.kind !== 'statue').reduce((n, b) => n + b.level, 0), mood = FACTION_IDS.reduce((n, f) => n + t.mood[f], 0) / FACTION_IDS.length; return clamp(works * 0.004, 0, 0.06) + mood * 0.06; };
export const feeling = (n: number) => (n > 0.5 ? 'Devoted' : n > 0.15 ? 'Friendly' : n >= -0.15 ? 'Watching' : n >= -0.5 ? 'Grumbling' : 'Furious');

export function dailyTown(s: GameState) {
  if (!s.town) { if (s.challenge) return; s.town = newTown(s.day); } const t = s.town, { d } = parts(s.day); refill(s, t);
  for (const b of t.built) if (!b.open && s.day >= b.opens) openUp(s, t, b);
  if (t.orders.length && s.office.id !== 'mayor') { record(s, { kind: 'town', title: 'City hall lets your orders lapse', detail: t.orders.map((o) => ORDER[o.id]!.name).join(', ') }); t.orders = []; }
  if (t.pledges.length) {
    if (s.office.id === 'mayor') for (const p of t.pledges) p.due ??= s.day + PLEDGE_DAYS; else if (!s.race && !s.elected) t.pledges = [];
    for (const p of t.pledges.filter((x) => x.due !== null && s.day >= x.due)) { t.pledges = t.pledges.filter((x) => x !== p); t.broken++; const ev = record(s, { kind: 'promise', title: `Promise broken: ${BUILDING[p.building]!.pledge} for ${areaName(s, p.areaId)}`, areaIds: [p.areaId], importance: 2 }); shiftOpinion(s, p.areaId, -0.12, ev.title, ev.id); please(t, 'porch', -0.12); news(s, 'ledger', ev.title, 'Neighbors put a chair on the empty lot and a sign on the chair.', ev.id, [p.areaId]); }
  }
  const a = t.ask; if (a && a.areaId && a.want === 'build' && !freeSlots(s, a.areaId).length) t.ask = null; else if (a && s.day >= a.due) { t.ask = null; please(t, a.who, a.promised ? -0.5 : -0.3); if (a.promised) { t.broken++; const ev = record(s, { kind: 'promise', title: `You broke your word to ${FACTIONS[a.who].name}`, detail: FACTIONS[a.who].broke, importance: 2 }); shiftOpinion(s, null, -0.015, ev.title, ev.id); interrupt(s, 'notice', ev.title, ev.detail, 'factions'); } }
  if (!t.ask && s.day >= t.nextAsk) { t.nextAsk = s.day + int(s.rng, 'town', 60, 100); if (s.office.id !== 'resident' && s.office.id !== 'governor' && s.office.id !== 'president' && !isCongress(s.office.id)) { t.ask = newAsk(s, t); if (t.ask) interrupt(s, 'notice', `${FACTIONS[t.ask.who].name} want a word`, askLine(s, t.ask), 'factions'); } }
  if (d === 1) monthly(s, t);
}
function monthly(s: GameState, t: Town) {
  const f = s.finance; let run = 0; for (const b of t.built) run += upkeep(s, b); for (const o of t.orders) { const def = ORDER[o.id]!; run += orderCost(s, def); for (const a of s.areas) for (const [k, n] of Object.entries(def.does) as [Exclude<Condition, 'jobs'>, number][]) a[k] = clamp(a[k] + n, 0, 100); }
  const c = Math.round(run / 12); if (c) { post(s, 'general', -c, c > 0 ? 'Running town works and orders' : 'Savings from town works and orders'); f.ytd.expense += c; }
  for (const id of FACTION_IDS) {
    const m = t.mood[id]; t.mood[id] = m * 0.955; if (s.office.id === 'resident') continue; if (Math.abs(m) > 0.12) for (const at of s.office.id === 'governor' || s.office.id === 'president' || isCongress(s.office.id) ? s.areas.map((x) => x.id) : [null]) shiftOpinion(s, at, m * 0.009, `${FACTIONS[id].name}: ${feeling(m).toLowerCase()}`, null, FACTIONS[id].cohorts);
    if (m > 0.4 && racing(s)) post(s, 'campaign', campCash(s, 1_200), `Bake sale: ${FACTIONS[id].name}`);
    if (m < ANGRY && s.day >= (s.cooldowns[`march-${id}`] ?? 0) && roll(s.rng, 'town') < 0.4) { s.cooldowns[`march-${id}`] = s.day + 150; const at = pick(s.rng, 'town', s.areas), ev = record(s, { kind: 'town', title: `${FACTIONS[id].name} protest in ${areaName(s, at.id)}`, detail: FACTIONS[id].angry, areaIds: [at.id], importance: 2 }); shiftOpinion(s, at.id, -0.05, ev.title, ev.id); news(s, 'ledger', ev.title, ev.detail, ev.id, [at.id]); interrupt(s, 'notice', ev.title, ev.detail, 'factions'); }
  }
}

/** Parts of town where people marched in the last two weeks. */
export const marching = (s: GameState) => new Set(s.history.slice(-80).filter((e) => e.kind === 'town' && s.day - e.day < 14 && / protest in /.test(e.title)).flatMap((e) => e.areaIds));
export interface Resident { id: string; name: string; job: string; says: string; glad: number }
/** Five people you can stop on the street. What they say comes from how their part of town is doing. */
export function residents(s: GameState, areaId: string): Resident[] {
  const a = area(s, areaId), t = s.town, month = Math.floor(s.day / 30), glad = areaApproval(a), marks = (Object.keys(LIFE) as (keyof typeof LIFE)[]).map((k) => ({ k, n: (k === 'congestion' ? 100 - a[k] : a[k]) - (k === 'affordability' || k === 'congestion' ? 48 : k === 'safety' ? 72 : k === 'stormwater' ? 57 : 64) })).sort((x, y) => x.n - y.n), here = inArea(s, areaId), works = here.filter((b) => b.open), dig = here.find((b) => !b.open), used = new Set<string>();
  return Array.from({ length: 5 }, (_, i) => {
    const r = (k: string) => peek(s.seed, `folk/${areaId}/${i}/${k}`), at = <T,>(l: readonly T[], k: string) => l[Math.floor(r(k) * l.length)]!, now = `says/${month}`, options: string[] = [];
    const low = marks[i % 2]!, high = marks.at(-1)!; if (i < 2) options.push(...LIFE[low.k][low.n < 4 ? 'bad' : 'good']); if (i === 2) options.push(...(works.length ? works.map((b) => `${buildingName(b)}? ${b.kind === 'statue' ? 'It follows me with its eyes.' : BUILDING[b.kind]!.opens}`) : LIFE[high.k].good));
    if (i === 3) options.push(...(dig ? [`They are building something on the corner. I heard ${BUILDING[dig.kind]!.pledge}. I also heard a volcano.`] : t?.orders.length ? t.orders.map((o) => ORDER[o.id]!.street) : SMALL_TALK)); if (i === 4) options.push(...SMALL_TALK);
    const fresh = options.filter((x) => !used.has(x)), says = (fresh.length ? fresh : options)[Math.floor(r(now) * (fresh.length || options.length))]!; used.add(says);
    return { id: `${areaId}/${i}`, name: `${at(FIRST, 'f')} ${at(LAST, 'l')}`, job: at(JOBS, 'j'), says, glad: clamp(glad + (r('g') - 0.5) * 0.7 + (i < 2 ? clamp(low.n / 80, -0.3, 0.2) : 0.1), -1, 1) };
  });
}
