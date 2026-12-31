import type { Building, GameState, Governorship, Money, NameChoice, StateAsk } from './types.ts';
import { EngineError } from './types.ts';
import { parts } from './calendar.ts';
import { clamp, int, peek, pick } from './rng.ts';
import { area, interrupt, money, news, record, shiftOpinion } from './core.ts';
import { areaName, placeOf } from './place.ts';
import { homeRegion } from './statemap.ts';
import { BLOC } from './content/capitol.ts';
import { FIRST, LAST } from './content/names.ts';
import { STATE_WORK, STATE_WORKS, type StateMark, type StateWork } from './content/works.ts';

/** What the governor builds. Each region has two sites. Lawmakers let you place some money every year, and every group of
 *  them has a view on where it went. Regions ask for things, and the ones you pass over notice. */
export const SITES = 2, WORKS_CLOUT = 3, WORKS_YEARLY = 11;
const ST = 'state-works', no = (text: string, code: 'invalid' | 'unavailable' | 'unauthorized' | 'not-found' = 'unavailable'): never => { throw new EngineError(code, text); };
const desk = (s: GameState): Governorship | null => (s.office.id === 'governor' && s.gov?.seated ? s.gov : null);
const need = (s: GameState): Governorship => desk(s) ?? no('Only the governor can do this.', 'unauthorized');
/** One part in a thousand of what the state spends in a year. */
const slice = (s: GameState) => s.gov!.regions.reduce((n, r) => n + r.pop, 0) * 4.3, round = (n: number) => Math.round(n / 1e5) * 1e5;
export const newWorks = (day: number): Governorship['works'] => ({ built: [], year: 0, left: 0, extra: false, ask: null, nextAsk: day + 80 });
export const workCost = (s: GameState, w: StateWork): Money => round(slice(s) * w.cost * s.economy.costIndex);
export const workUpkeep = (s: GameState, w: StateWork): Money => round(slice(s) * w.upkeep);
export const worksRun = (s: GameState): Money => s.gov!.works.built.reduce((n, b) => n + (b.open ? workUpkeep(s, STATE_WORK[b.kind]!) : 0), 0);
export const worksYearly = (s: GameState): Money => round(slice(s) * WORKS_YEARLY * s.economy.costIndex);
export const worksLeft = (s: GameState): Money => (s.gov!.works.year === parts(s.day).y ? s.gov!.works.left : worksYearly(s));
const refill = (s: GameState) => { const w = s.gov!.works, y = parts(s.day).y; if (w.year !== y) Object.assign(w, { year: y, left: worksYearly(s), extra: false }); };
export const worksIn = (g: Governorship, areaId: string) => g.works.built.filter((b) => b.areaId === areaId);
export const freeSites = (g: Governorship, areaId: string) => Array.from({ length: SITES }, (_, i) => i).filter((i) => !worksIn(g, areaId).some((b) => b.slot === i));
export const workName = (b: Building) => b.named ?? STATE_WORK[b.kind]!.name;
export const workPaired = (g: Governorship, kind: string, areaId: string) => worksIn(g, areaId).some((b) => b.open && b.kind === STATE_WORK[kind]!.pair);

export function whyNotWork(s: GameState, kind: string, areaId: string): string | null {
  const g = desk(s), w = STATE_WORK[kind]; if (!g) return 'Only the governor can do this.'; if (!w) return 'Pick something from the list.';
  if (worksIn(g, areaId).some((b) => b.kind === kind)) return 'This region already has one.'; if (!freeSites(g, areaId).length) return 'Both sites here are taken.';
  const c = workCost(s, w), left = worksLeft(s); return left < c ? `Costs ${money(c)}. You have ${money(left)} left to place until January.` : null;
}
/** Which groups of lawmakers gain or lose from this one. */
export const cheers = (g: Governorship, w: StateWork) => ({ up: g.blocs.filter((b) => BLOC[b.id]!.cares.some((i) => w.likes.includes(i))), down: g.blocs.filter((b) => { const c = BLOC[b.id]!.cares; return !c.some((i) => w.likes.includes(i)) && c.some((i) => w.minds.includes(i)); }) });
/** True when your home region would get a second work while another region has none. */
export const favors = (s: GameState, areaId: string) => { const g = s.gov!, p = placeOf(s); return areaId === homeRegion(p.state, p.county) && worksIn(g, areaId).length > 0 && g.regions.some((r) => !worksIn(g, r.id).length); };

export function buildWork(s: GameState, kind: string, areaId: string, slot: number): string {
  const g = need(s); if (!g.regions.some((r) => r.id === areaId)) no('Pick a region of the state.', 'not-found'); const why = whyNotWork(s, kind, areaId); if (why) no(why); if (!freeSites(g, areaId).includes(slot)) no('That site is taken.', 'invalid');
  refill(s); const w = STATE_WORK[kind]!, cost = workCost(s, w), where = areaName(s, areaId), pet = favors(s, areaId), { up, down } = cheers(g, w); g.works.left -= cost;
  const ev = record(s, { kind: 'works', title: `Work starts: ${w.name}, ${where} region`, detail: w.about, areaIds: [areaId], importance: 2 });
  g.works.built.push({ id: `state-${s.nextId++}`, kind, areaId, slot, level: 1, started: s.day, opens: s.day + w.days, open: false, cost, named: null });
  for (const b of up) b.tie = clamp(b.tie + 0.05, -1, 1); for (const b of down) b.tie = clamp(b.tie - 0.03, -1, 1); shiftOpinion(s, areaId, 0.01, `Work starts on ${w.a}`, ev.id);
  if (pet) { shiftOpinion(s, null, -0.012, 'Two works at home while others wait', ev.id); news(s, 'prairie', 'Governor builds at home again', `The ${where} region gets a second state project. Some regions have none.`, ev.id, [areaId]); }
  let said = ''; const a = g.works.ask; if (a && a.areaId === areaId && a.kind === kind) { g.works.ask = null; shiftOpinion(s, areaId, 0.035, 'You gave the region what it asked for', ev.id); s.powers.clout = Math.min(Math.max(10, s.powers.clout), s.powers.clout + 1); s.interrupts = s.interrupts.filter((i) => i.link !== ST); said = ' They asked for this one, and you earn 1 clout.'; }
  return `${w.name} started in the ${where} region. It opens in ${w.days} days.${said}${pet ? ' Other regions noticed where you live.' : ''}`;
}
/** Points this would add now, with the better result beside its pair. */
export const workEffect = (g: Governorship, kind: string, areaId: string) => (workPaired(g, kind, areaId) ? 1.4 : 1);
function openWork(s: GameState, g: Governorship, b: Building) {
  const w = STATE_WORK[b.kind]!, k = workEffect(g, b.kind, b.areaId), r = g.regions.find((x) => x.id === b.areaId)!, where = areaName(s, b.areaId); b.open = true;
  for (const [m, n] of Object.entries(w.does) as [StateMark, number][]) if (m === 'jobs') r.jobs += Math.round((n * k * r.pop) / 100_000); else r[m] = clamp(r[m] + n * k, 0, 100);
  if (w.mark) { const [m, n] = w.mark; if (m === 'ready') g.ready = clamp(g.ready + n * k, 0, 100); else g.marks[m] = clamp(g.marks[m] + n * k, 0, 100); }
  const ev = record(s, { kind: 'works', title: `Now open: ${w.name}, ${where} region`, detail: w.opens, areaIds: [b.areaId], importance: 2 }); shiftOpinion(s, b.areaId, 0.03 * k, `${w.name} opened`, ev.id); news(s, 'prairie', ev.title, `${w.opens}${k > 1 ? ` ${w.pairNote}` : ''}`, ev.id, [b.areaId]);
  if (g.seated) interrupt(s, 'result', `${w.name} opens near ${where}`, `${w.opens} Cut the ribbon and give it a name.`, `state-work:${b.id}`);
}
export function workNames(s: GameState, b: Building): { id: NameChoice; label: string; about: string }[] {
  const last = s.player.name.trim().split(' ').at(-1)!, title = STATE_WORK[b.kind]!.name.replace(/ \w/g, (x) => x.toUpperCase()), hero = `${FIRST[Math.floor(peek(s.seed, `honor/${b.id}/f`) * FIRST.length)]} ${LAST[Math.floor(peek(s.seed, `honor/${b.id}/l`) * LAST.length)]}`;
  return [{ id: 'local', label: `The ${hero} ${title}`, about: 'For a school bus driver who never missed a snow day. The region approves.' }, { id: 'you', label: `The Governor ${last} ${title}`, about: 'The whole state learns your name. Lawmakers roll their eyes.' }, { id: 'sponsor', label: `The SnackBarn ${title}`, about: `A snack company pays the state ${money(round(b.cost * 0.15))}. The mascot attends.` }];
}
export function nameWork(s: GameState, id: string, name: NameChoice): string {
  const g = need(s), b = g.works.built.find((x) => x.id === id) ?? no('That work is not there.', 'not-found'), c = workNames(s, b).find((x) => x.id === name) ?? no('Pick one of the names.', 'invalid'); if (b.named) no('It already has a name.'); if (!b.open) no('Wait for the ribbon.'); b.named = c.label;
  if (name === 'local') shiftOpinion(s, b.areaId, 0.025, `${c.label} named`); else if (name === 'you') { shiftOpinion(s, null, 0.006, 'Your name on a state project'); for (const x of g.blocs) x.tie = clamp(x.tie - 0.02, -1, 1); } else { g.reserve += round(b.cost * 0.15); shiftOpinion(s, b.areaId, -0.015, 'A snack company’s name on a state project'); }
  s.interrupts = s.interrupts.filter((i) => i.link !== `state-work:${b.id}`); return `${c.label} it is.`;
}
export const whyNotMore = (s: GameState): string | null => { const g = desk(s); return !g ? 'Only the governor can do this.' : g.works.year === parts(s.day).y && g.works.extra ? 'You already asked this year.' : s.powers.clout < WORKS_CLOUT ? `Needs ${WORKS_CLOUT} clout. You have ${s.powers.clout}.` : null; };
export function moreWorks(s: GameState): string { const g = need(s), why = whyNotMore(s); if (why) no(why); refill(s); const n = round(worksYearly(s) * 0.4); s.powers.clout -= WORKS_CLOUT; g.works.left += n; g.works.extra = true; return `Lawmakers owe you one fewer favor. You have ${money(n)} more to place this year.`; }

/** How much a region would gain from this, for the aide's advice and for requests. */
export function workWorth(s: GameState, w: StateWork, areaId: string): number {
  const g = s.gov!, a = area(s, areaId); let n = 0; for (const [m, v] of Object.entries(w.does) as [StateMark, number][]) n += m === 'jobs' ? v / 120 : m === 'congestion' ? (-v * a.congestion) / 55 : (v * (100 - a[m])) / 40;
  if (w.mark) n += (w.mark[1] * (100 - (w.mark[0] === 'ready' ? g.ready : g.marks[w.mark[0]]))) / 25; return n * workEffect(g, w.id, areaId) * (worksIn(g, areaId).length ? 0.7 : 1);
}
export function workTip(s: GameState): { text: string; kind?: string; areaId?: string; link?: string } | null {
  const g = desk(s); if (!g) return null; const rib = g.works.built.find((b) => b.open && !b.named); if (rib) return { text: `The ${STATE_WORK[rib.kind]!.name.toLowerCase()} near ${areaName(s, rib.areaId)} needs a name. I brought scissors.`, link: `state-work:${rib.id}` };
  const a = g.works.ask; if (a && !whyNotWork(s, a.kind, a.areaId)) return { text: `The ${areaName(s, a.areaId)} region keeps asking for ${STATE_WORK[a.kind]!.a}. They are watching the calendar.`, kind: a.kind, areaId: a.areaId };
  let top: { kind: string; areaId: string } | null = null, best = 0; for (const w of STATE_WORKS) for (const r of g.regions) { if (whyNotWork(s, w.id, r.id) || favors(s, r.id)) continue; const n = workWorth(s, w, r.id) / Math.sqrt(w.cost); if (n > best) { best = n; top = { kind: w.id, areaId: r.id }; } }
  return top ? { text: `The ${areaName(s, top.areaId)} region could use ${STATE_WORK[top.kind]!.a}${workPaired(g, top.kind, top.areaId) ? `. It goes well with the ${STATE_WORK[STATE_WORK[top.kind]!.pair]!.name.toLowerCase()}` : ''}.`, ...top } : null;
}
function newAsk(s: GameState, g: Governorship): StateAsk | null {
  const list = g.regions.filter((r) => freeSites(g, r.id).length).sort((x, y) => worksIn(g, x.id).length - worksIn(g, y.id).length).slice(0, 4); if (!list.length) return null; const r = pick(s.rng, ST, list), w = STATE_WORKS.filter((x) => !worksIn(g, r.id).some((b) => b.kind === x.id) && workCost(s, x) <= worksYearly(s)).sort((x, y) => workWorth(s, y, r.id) / Math.sqrt(y.cost) - workWorth(s, x, r.id) / Math.sqrt(x.cost)).slice(0, 3);
  return { areaId: r.id, kind: pick(s.rng, ST, w).id, opened: s.day, due: s.day + 200 };
}
export const askText = (s: GameState, a: StateAsk) => `Mayors in the ${areaName(s, a.areaId)} region want ${STATE_WORK[a.kind]!.a}.`;
export function dailyWorks(s: GameState) {
  const g = s.gov; if (!g) return; for (const b of g.works.built) if (!b.open && s.day >= b.opens) openWork(s, g, b); if (!g.seated) return; const w = g.works, a = w.ask; refill(s);
  if (a && (s.day >= a.due || !freeSites(g, a.areaId).length)) { w.ask = null; if (s.day >= a.due) { const ev = record(s, { kind: 'works', title: `You passed over the ${areaName(s, a.areaId)} region`, detail: `They asked for ${STATE_WORK[a.kind]!.a} and waited all season.`, areaIds: [a.areaId] }); shiftOpinion(s, a.areaId, -0.04, ev.title, ev.id); } s.interrupts = s.interrupts.filter((i) => i.link !== ST); }
  if (!w.ask && s.day >= w.nextAsk) { w.nextAsk = s.day + int(s.rng, ST, 240, 330); w.ask = newAsk(s, g); if (w.ask) interrupt(s, 'notice', `The ${areaName(s, w.ask.areaId)} region wants a word`, `${askText(s, w.ask)} They will wait 200 days.`, ST); }
}
export const leaveWorks = (g: Governorship) => { g.works.ask = null; };
