import { isCongress, isHigh } from './calendar.ts';
import { stateMap } from './statemap.ts';
import { usDesk } from './congress.ts';
import { desk } from './governor.ts';
import { pres } from './president.ts';
import { inSession } from './capitol.ts';
import { isQuiet } from './pace.ts';
import { bond, cityName } from './metro.ts';
import type { Candidate, Field, GameState, Moment, OrderType, Party, Unit } from './types.ts';
import { EngineError } from './types.ts';
import { areaName, campCash, payCash, placeOf } from './place.ts';
import { clamp, int, peek, pick, roll } from './rng.ts';
import { DIFF, area, interrupt, learn, money, newId, news, post, record, shiftOpinion, skill, staffEffect, turf } from './core.ts';
import { MOMENT, MOMENTS, type Fx, type MomentOption, type MomentTemplate } from './content/moments.ts';
import { areaApproval } from './opinion.ts';
import { reach } from './campaign.ts';
import { personName } from './people.ts';
import { castFoe, heat, opposes } from './cast.ts';
import { flight, freshNation, isUs } from './nation.ts';
import { bestStates, fieldNames, inPrimary, voted, worth } from './run.ts';

/** The live map. You, your volunteers and your staff are pieces that travel between neighborhoods. A rival works
 *  the same map, during a race and between elections. `ground` is who has the upper hand on the street in each
 *  area: 1 is all yours, -1 is all theirs. It is public knowledge, unlike voters' true intentions. */
export const ORDERS: Record<OrderType, { name: string; office: string; about: string; aboutOffice: string; days: number; energy: number; cost: number }> = {
  canvass: { name: 'Knock on doors', office: 'Listen to residents', about: 'Wins ground and makes you known. Works less well each time in the same place.', aboutOffice: 'Wins ground and approval. Works less well each time in the same place.', days: 3, energy: 5, cost: 0 },
  rally: { name: 'Hold a rally', office: 'Hold a town hall', about: 'One big day. Only you can do it.', aboutOffice: 'One big evening. Only you can do it.', days: 1, energy: 11, cost: 700 },
  hold: { name: 'Hold the ground', office: 'Hold the ground', about: 'Blunts whatever a rival does here for as long as the team stays.', aboutOffice: 'Blunts whatever your rival does here for as long as the team stays.', days: 0, energy: 0, cost: 0 },
  scout: { name: 'Scout your rivals', office: 'Scout your rival', about: 'Shows where rivals will strike next, for three weeks.', aboutOffice: 'Shows where your rival will strike next, for three weeks.', days: 3, energy: 3, cost: 0 },
};
export const emptyField = (): Field => ({ ground: {}, tired: {}, units: [], rival: null, scouted: 0, moments: [], lastMoment: 0, log: [] });
export const racing = (s: GameState) => !!s.race && !s.race.candidates[0]!.eliminated && s.day < s.race.general;
export const active = (s: GameState) => !s.retired && (racing(s) || s.office.id !== 'resident');
/** Where orders can be given. A race for one district stays in that district until you hold another office. */
export const fieldAreas = (s: GameState): string[] => (racing(s) && (s.office.id === 'resident' || s.race!.office === 'governor' || s.race!.office === 'president' || isCongress(s.race!.office)) ? s.race!.areaIds : turf(s).map((a) => a.id));
/** True while the pieces stand on the map of the whole state. */
export const statewide = (s: GameState) => !!fieldAreas(s)[0]?.startsWith('rg-');
/** True while the pieces stand on the map of the country. */
export const nationwide = (s: GameState) => isUs(fieldAreas(s)[0] ?? '');
const mapOf = (id: string) => (id.startsWith('rg-') ? 'state' : isUs(id) ? 'us' : 'city'), mapNow = (s: GameState) => mapOf(fieldAreas(s)[0] ?? '');
const board = (s: GameState) => (nationwide(s) ? freshNation() : statewide(s) && s.gov ? s.gov.regions : s.areas);
export const ground = (s: GameState, id: string) => s.field.ground[id] ?? 0;
export const groundOverall = (s: GameState) => { const l = board(s); return l.reduce((n, a) => n + ground(s, a.id) * a.pop, 0) / l.reduce((n, a) => n + a.pop, 0); };
export const orderCost = (s: GameState, o: OrderType) => (ORDERS[o].cost ? (racing(s) ? campCash(s, ORDERS[o].cost) : payCash(s, ORDERS[o].cost)) : 0);
/** One day to a nearby area, two across town. */
export function travelDays(s: GameState, from: string, to: string): number {
  if (from === to) return 0; if (mapOf(from) !== mapOf(to)) return 1; if (isUs(from)) return flight(from, to); const list: { id: string; center: [number, number] }[] = from.startsWith('rg-') ? stateMap(placeOf(s).state)!.regions.map((r) => ({ id: r.id, center: r.at })) : placeOf(s).areas, k = from.startsWith('rg-') ? 1 : Math.cos((list[0]!.center[1] * Math.PI) / 180), d = (a: (typeof list)[number], b: (typeof list)[number]) => Math.hypot((a.center[0] - b.center[0]) * k, a.center[1] - b.center[1]);
  const A = list.find((x) => x.id === from), B = list.find((x) => x.id === to); if (!A || !B) return 1; const far = Math.max(...list.flatMap((a) => list.map((b) => d(a, b)))); return d(A, B) > far * 0.55 ? 2 : 1;
}
export interface Foe { id: string; name: string; portrait: number; at: string; next: string | null; note: string }
/** Everyone working against you on the map today. */
export function foes(s: GameState): Foe[] {
  if (racing(s)) return s.race!.candidates.filter((c) => !c.isPlayer && !c.eliminated).map((c) => ({ id: c.id, name: c.name, portrait: c.portrait, at: c.at ?? s.race!.areaIds[0]!, next: c.next ?? null, note: c.lastMove }));
  const r = s.field.rival; return r && active(s) ? [{ id: r.id, name: r.name, portrait: r.portrait, at: r.at, next: r.next, note: r.note }] : [];
}
export const scouting = (s: GameState) => s.day < s.field.scouted;
export const openMoment = (s: GameState): Moment | null => s.field.moments.find((m) => m.status === 'open') ?? null;
export const pulse = (s: GameState, areaId: string, tone: 'good' | 'bad' | 'plain', text: string) => { s.field.log.unshift({ id: newId(s, 'pulse'), day: s.day, areaId, tone, text }); s.field.log.length = Math.min(s.field.log.length, 14); };
export const push = (s: GameState, id: string, by: number) => { const g = ground(s, id); s.field.ground[id] = clamp(by > 0 ? g + by * (1 - Math.max(0, g)) : g + by * (1 + Math.min(0, g)), -1, 1); };
/** Your own campaign stops move your piece and win ground too. */
export function campaignStop(s: GameState, areaId: string, big: boolean) { const u = s.field.units.find((x) => x.kind === 'you'); if (u && !u.order) u.at = areaId; push(s, areaId, big ? 0.05 : 0.035); }
/** True while an order on the map takes your day, so the weekly plan waits. */
export const youAreBusy = (s: GameState) => !!s.field.units.find((u) => u.kind === 'you')?.order;
export const isHeld = (s: GameState, id: string) => s.field.units.some((u) => u.order === 'hold' && !u.to && u.at === id);
/** What a rival's work loses when a team of yours is dug in. */
export const block = (s: GameState, id: string) => (isHeld(s, id) ? 0.4 : 1);
export function foeWork(s: GameState, name: string, areaId: string, amount: number) {
  const held = isHeld(s, areaId); push(s, areaId, -amount * block(s, areaId)); if (scouting(s) || held || amount > 0.07) pulse(s, areaId, held ? 'plain' : 'bad', held ? `Your team held off ${name} in ${areaName(s, areaId)}` : `${name} gained ground in ${areaName(s, areaId)}`);
}

/** Matches the pieces to the people you have today. */
export function syncField(s: GameState) {
  const f = s.field, places = fieldAreas(s);
  if (!active(s)) { f.units = []; for (const m of f.moments) if (m.status === 'open' || m.status === 'going') settle(s, m, 'lapsed', ''); return; }
  // Changing maps ends whatever was still open on the old one.
  for (const m of f.moments) if ((m.status === 'open' || m.status === 'going') && mapOf(m.areaId) !== mapNow(s)) settle(s, m, 'lapsed', '');
  const race = racing(s), staff = race ? ['campaign-manager', 'field-director'] : ['chief-of-staff', 'communications'], want: Pick<Unit, 'id' | 'kind' | 'name'>[] = [{ id: 'you', kind: 'you', name: 'You' }, { id: 'crew-1', kind: 'crew', name: race ? 'Volunteers A' : 'Volunteers' }];
  if (race) want.push({ id: 'crew-2', kind: 'crew', name: 'Volunteers B' }); else if (pres(s)) { want[1]!.name = 'Advance team'; want.push({ id: 'crew-2', kind: 'crew', name: 'Cabinet on tour' }); }
  if (staff.some((r) => s.seats[r]?.personId)) want.push({ id: 'aide', kind: 'aide', name: race ? 'Field staff' : 'Your aides' });
  const top = race && s.race!.office === 'president' ? bestStates(s, 4) : [], big = top.length ? top : [...places].sort((a, b) => area(s, b).pop - area(s, a).pop);
  f.units = want.map((w, i) => { const old = f.units.find((u) => u.id === w.id), at = old && places.includes(old.at) ? old.at : big[i % big.length]!; return old ? { ...old, ...w, at, ...(old.to && !places.includes(old.to) ? { to: null, order: null, until: null, arrives: null } : {}) } : { ...w, at, to: null, left: null, arrives: null, order: null, until: null, mine: false }; });
  if (race) { const lead = s.race!.candidates.filter((c) => !c.isPlayer && !c.eliminated).sort((a, b) => b.valence - a.valence || (a.id < b.id ? -1 : 1))[0]; for (const c of s.race!.candidates) if (!c.isPlayer && !c.at) { c.at = pick(s.rng, 'field', s.race!.areaIds); c.next = pick(s.rng, 'field', s.race!.areaIds); } if (lead && (!isHigh(s.race!.office) || lead.name === f.rival?.name)) f.rival = shadow(f.rival, lead); }
  else if (s.story && opposes(s) && f.rival?.name !== s.story.cast.rival.name) f.rival = { id: 'rival', ...castFoe(s), at: big[1 % big.length]!, next: big[2 % big.length]!, note: 'Looking for an opening', truce: 0, asked: 0, courting: null, courtedOn: f.rival?.courtedOn ?? 0 };
  else if (!f.rival || f.rival.name === s.mayorName || (f.rival.name === s.story?.cast.rival.name && !opposes(s))) f.rival = { id: 'rival', name: personName(s), portrait: int(s.rng, 'field', 0, 11), party: s.player.party === 'Republican' ? 'Democratic' : 'Republican', bio: pick(s.rng, 'field', pres(s) ? ['former governor with a podcast', 'retired general', 'loudest voice in the Senate', 'owner of eleven hotels'] : ['former council member', 'radio host', 'restaurant owner', 'retired judge']), at: big[1 % big.length]!, next: big[2 % big.length]!, note: 'Looking for an opening', truce: 0, asked: 0, courting: null, courtedOn: 0 };
  if (!race && f.rival) { if (!places.includes(f.rival.at)) f.rival.at = big[1 % big.length]!; if (!places.includes(f.rival.next)) f.rival.next = big[2 % big.length]!; }
}
const shadow = (old: Field['rival'], c: Candidate): Field['rival'] => ({ id: 'rival', name: c.name, portrait: c.portrait, party: c.party as Party, bio: c.bio, at: c.at!, next: c.next ?? c.at!, note: c.lastMove, truce: old?.name === c.name ? old.truce : 0, asked: 0, courting: null, courtedOn: old?.courtedOn ?? 0 });
/** The rival you have been fighting becomes the front-runner against you, and keeps the ground they won. */
export function rivalRuns(s: GameState, c: Candidate, areaIds: string[]) {
  const r = s.field.rival; if (!r || s.office.id === 'resident') return false; c.name = r.name; c.portrait = r.portrait; c.party = r.party; c.bio = r.bio; r.truce = 0;
  for (const id of areaIds) { const g = Math.max(0, -ground(s, id)); c.known[id] = clamp((c.known[id] ?? 0) + 0.08 + g * 0.25); c.persuasion[id] = clamp((c.persuasion[id] ?? 0) + g * 0.15, -1, 0.75); } return true;
}

export function giveOrder(s: GameState, unitId: string, areaId: string, order: OrderType, mine = true): string {
  const u = s.field.units.find((x) => x.id === unitId); if (!u) throw new EngineError('not-found', 'That team is not available right now.');
  if (!Object.hasOwn(ORDERS, order)) throw new EngineError('invalid', 'Pick one of the listed orders.'); if (!fieldAreas(s).includes(areaId)) throw new EngineError('invalid', 'You cannot send a team there.'); if (isUs(areaId) && inPrimary(s) && voted(s, areaId.slice(3))) throw new EngineError('unavailable', `${areaName(s, areaId)} has already voted. Come back in the fall.`);
  if (order === 'rally' && u.kind !== 'you') throw new EngineError('unauthorized', 'Only you can draw a crowd. Send yourself.');
  if (u.order === 'away') throw new EngineError('unavailable', u.kind === 'you' ? 'You are out of town. You can take orders when you get back.' : `${u.name} are out of town.`);
  if (u.order === 'answer') throw new EngineError('unavailable', 'You are already on your way to answer people. That comes first.');
  if (u.kind === 'you' && s.player.energy < ORDERS[order].energy + 10) throw new EngineError('limit', 'You are too tired. Rest for a few days first.');
  const cost = orderCost(s, order), from = racing(s) ? 'campaign' : 'office'; if (cost && s.finance.balances[from] < cost) throw new EngineError('funds', `This costs ${money(cost)}. You have ${money(s.finance.balances[from])}.`);
  if (cost) post(s, from, -cost, racing(s) ? 'Rally' : 'Town hall');
  if (u.kind === 'you') s.player.energy = clamp(s.player.energy - ORDERS[order].energy, 0, 100);
  send(s, u, areaId, order, mine); const d = travelDays(s, u.at, areaId);
  return `${u.name}: ${label(s, order).toLowerCase()} in ${areaName(s, areaId)}. ${d ? `Arriving in ${d} day${d > 1 ? 's' : ''}.` : 'Starting now.'}`;
}
export const label = (s: GameState, o: OrderType) => (racing(s) ? ORDERS[o].name : ORDERS[o].office);
function send(s: GameState, u: Unit, areaId: string, order: OrderType | 'answer', mine: boolean) {
  const d = travelDays(s, u.at, areaId); Object.assign(u, { order, mine, left: d ? s.day : null, to: d ? areaId : null, arrives: d ? s.day + d : null, until: order === 'hold' || order === 'answer' ? null : s.day + d + ORDERS[order].days });
}
export function recall(s: GameState, unitId: string): string {
  const u = s.field.units.find((x) => x.id === unitId); if (!u?.order) throw new EngineError('invalid', 'That team has no orders.'); if (u.order === 'answer') throw new EngineError('unavailable', 'People are expecting you. You cannot turn back.');
  if (u.to && u.arrives! - s.day < 2) u.at = u.to; stop(u); return u.kind === 'you' ? 'You are free for new orders.' : `${u.name} are free for new orders.`;
}
const stop = (u: Unit) => Object.assign(u, { order: null, until: null, to: null, left: null, arrives: null });
/** How much a piece gets done, about 1 for you on a good day. */
function strength(s: GameState, u: Unit): number {
  if (u.kind === 'you') return (0.5 + 0.5 * clamp(s.player.energy / 70)) * (0.75 + skill(s, 'charisma') * 0.5);
  if (u.kind === 'aide') return 0.45 + 0.4 * Math.max(staffEffect(s, racing(s) ? 'field-director' : 'communications'), staffEffect(s, racing(s) ? 'campaign-manager' : 'chief-of-staff'));
  return 0.4 + Math.sqrt(racing(s) ? s.race!.candidates[0]!.volunteers : 14) / 14;
}
function finish(s: GameState, u: Unit) {
  const id = u.at, o = u.order as OrderType, p = strength(s, u), fresh = 1 - 0.75 * (s.field.tired[id] ?? 0), me = racing(s) && s.race!.areaIds.includes(id) ? s.race!.candidates[0]! : null, office = s.office.id !== 'resident', where = areaName(s, id);
  if (o === 'canvass' || o === 'rally') {
    const big = o === 'rally' ? 1.7 : 1; push(s, id, 0.07 * p * fresh * big); const wide = isUs(id) ? (u.kind === 'you' && s.run?.rhythm === 'road' ? 2.6 : 1.9) : 1; if (me) reach(me, id, 0.026 * p * fresh * big * wide, 0.02 * p * fresh * big * wide); if (o === 'canvass') fieldNames(s, id); if (office) shiftOpinion(s, id, 0.011 * p * fresh * big * (isUs(id) ? 1.5 : 1), isUs(id) ? 'Time spent around the country' : statewide(s) ? 'Time spent around the state' : 'Time spent in neighborhoods');
    s.field.tired[id] = clamp((s.field.tired[id] ?? 0) + (o === 'rally' ? 0.4 : 0.22)); if (u.kind === 'you') learn(s, o === 'rally' ? 'speaking' : 'charisma', 0.3); pulse(s, id, 'good', o === 'rally' ? `Your ${me ? 'rally' : 'town hall'} drew a crowd in ${where}` : `${u.name} won ground in ${where}`);
  }
  if (o === 'scout') { s.field.scouted = s.day + 21; const f = foes(s); pulse(s, id, 'plain', f.length === 1 ? `${f[0]!.name} is heading for ${areaName(s, f[0]!.next ?? f[0]!.at)}` : 'You can see where your rivals are heading'); }
  // Teams keep at it until told otherwise. You go back to your own week, and nobody works while exhausted.
  if (o === 'canvass' && (u.kind !== 'you' || (!racing(s) && s.player.energy > 45))) { u.until = s.day + ORDERS.canvass.days; if (u.kind === 'you') s.player.energy = clamp(s.player.energy - ORDERS.canvass.energy, 0, 100); } else stop(u);
}

const fill = (s: GameState, m: Pick<Moment, 'areaId' | 'rival' | 'cityId'>, x: string) => { const y = x.replaceAll('{area}', areaName(s, m.areaId)).replaceAll('{rival}', m.rival); return m.cityId ? y.replaceAll('{city}', cityName(s, m.cityId)).replaceAll('{mayor}', s.metro.cities.find((c) => c.id === m.cityId)?.mayor ?? 'The mayor') : y; };
/** The words of a moment, with names filled in. */
export function momentView(s: GameState, m: Moment) { const t = MOMENT[m.template]!; return { title: fill(s, m, t.title), text: fill(s, m, t.text), tone: t.tone, options: t.options.map((o) => ({ ...o, label: fill(s, m, o.label), detail: fill(s, m, o.detail), price: priceOf(s, o), chance: odds(s, m, o), blocked: blocked(s, m, o) })) }; }
const priceOf = (s: GameState, o: MomentOption) => (o.cost ? (racing(s) ? campCash(s, o.cost) : payCash(s, o.cost)) : 0);
/** Chance that it goes well. A team already in the area helps. */
export function odds(s: GameState, m: Moment, o: MomentOption): number { return o.test ? clamp(0.28 + skill(s, o.test) * 0.6 + (o.ease ?? 0) + (s.field.units.some((u) => u.kind !== 'you' && !u.to && u.at === m.areaId) ? 0.12 : 0), 0.1, 0.95) : 1; }
function blocked(s: GameState, m: Moment, o: MomentOption): string | null {
  if (o.go) { const u = s.field.units.find((x) => x.kind === 'you'); if (!u || u.order === 'away') return u ? 'You are out of town.' : 'You are not available.'; if (s.day + travelDays(s, u.at, m.areaId) > m.expires) return 'You are too far away to get there in time.'; if (s.player.energy < 15) return 'You are too tired to go.'; }
  const c = priceOf(s, o); return c && s.finance.balances[racing(s) ? 'campaign' : 'office'] < c ? 'There is not enough money for this.' : null;
}
export function answerMoment(s: GameState, id: string, choice: string, mine = true): string {
  const m = s.field.moments.find((x) => x.id === id); if (!m || m.status !== 'open') throw new EngineError('stale', 'That moment has passed.');
  const o = MOMENT[m.template]!.options.find((x) => x.id === choice); if (!o) throw new EngineError('invalid', 'Pick one of the options.'); const no = blocked(s, m, o); if (no) throw new EngineError('unavailable', no);
  m.choice = o.id; m.auto = !mine; s.interrupts = s.interrupts.filter((i) => i.link !== `moment:${m.id}`); const c = priceOf(s, o); if (c) post(s, racing(s) ? 'campaign' : 'office', -c, fill(s, m, o.label));
  if (o.go) { const u = s.field.units.find((x) => x.kind === 'you')!, d = travelDays(s, u.at, m.areaId); s.player.energy = clamp(s.player.energy - 6, 0, 100); if (d) { m.status = 'going'; send(s, u, m.areaId, 'answer', mine); return `You are on your way to ${areaName(s, m.areaId)}. ${d === 1 ? 'You arrive tomorrow.' : `You arrive in ${d} days.`}`; } stop(u); }
  return resolve(s, m, o);
}
function apply(s: GameState, areaId: string, fx: Fx, why: string, cityId?: string) {
  const near = cityId && fx.tie ? s.metro.cities.find((c) => c.id === cityId) : undefined; if (near) bond(near, fx.tie!);
  const me = racing(s) ? s.race!.candidates[0]! : null, foe = me ? s.race!.candidates.filter((c) => !c.isPlayer && !c.eliminated).sort((a, b) => b.valence - a.valence)[0] : undefined;
  if (fx.ground) push(s, areaId, fx.ground);
  if (me && s.race!.areaIds.includes(areaId)) { if (fx.known) me.known[areaId] = clamp((me.known[areaId] ?? 0) + fx.known, 0, 0.97); if (fx.like) me.persuasion[areaId] = clamp((me.persuasion[areaId] ?? 0) + fx.like, -0.4, 0.75); }
  if (me) { if (fx.standing) me.valence = clamp(me.valence + fx.standing, -0.4, 0.5); if (fx.volunteers) me.volunteers += fx.volunteers; if (foe && fx.rival) foe.valence += fx.rival; }
  if (s.office.id !== 'resident') { if (fx.here) shiftOpinion(s, areaId, fx.here, why); if (fx.city) shiftOpinion(s, null, fx.city, why); if (fx.council) { const g = pres(s) ?? desk(s) ?? usDesk(s); if (g) for (const b of g.blocs) b.tie = clamp(b.tie + fx.council, -1, 1); else for (const c of s.council) c.relationship = clamp(c.relationship + fx.council, -1, 1); } }
  if (fx.energy) s.player.energy = clamp(s.player.energy + fx.energy, 0, 100);
}
function resolve(s: GameState, m: Moment, o: MomentOption): string {
  const good = !o.test || roll(s.rng, 'moments') < odds(s, m, o), v = fill(s, m, MOMENT[m.template]!.title); apply(s, m.areaId, good ? o.good : (o.bad ?? {}), v, m.cityId); if (o.test) learn(s, o.test, 0.8);
  return settle(s, m, good ? 'won' : 'lost', fill(s, m, good ? o.goodText : (o.badText ?? o.goodText)));
}
function settle(s: GameState, m: Moment, status: 'won' | 'lost' | 'lapsed', result: string): string {
  m.status = status; m.result = result; s.interrupts = s.interrupts.filter((i) => i.link !== `moment:${m.id}`); if (!result) return '';
  const title = fill(s, m, MOMENT[m.template]!.title); pulse(s, m.areaId, status === 'won' ? 'good' : 'bad', result); record(s, { kind: 'moment', title, detail: result, areaIds: [m.areaId] }); return result;
}
function openNew(s: GameState) {
  const f = s.field; if (f.moments.some((m) => m.status === 'open' || m.status === 'going')) return;
  const race = racing(s), storm = !race && s.office.id === 'mayor' ? s.storms.find((x) => x.stage === 'response') : undefined, gap = storm ? 2 : race ? 6 : 16, start = Math.max(f.lastMoment, race || s.office.id === 'resident' ? 0 : s.office.since);
  if (s.day - start < gap || (race && s.race!.general - s.day < 4)) return; if (roll(s.rng, 'moments') > (storm ? 0.5 : race ? 0.16 : 0.055)) return;
  const kind = storm ? 'storm' : race ? (nationwide(s) ? 'us-race' : statewide(s) ? 'state-race' : 'race') : isCongress(s.office.id) ? 'us' : pres(s) ? 'pres' : statewide(s) ? 'state' : 'office'; if ((kind === 'state' && desk(s)?.disaster) || (kind === 'pres' && (pres(s)?.storm?.stage === 'response' || pres(s)?.world.trip)) || (!race && !storm && (inSession(s) || (isQuiet(s) && roll(s.rng, 'moments') < 0.5)))) return;
  const used = f.moments.map((m) => m.template), foe = [...foes(s)].sort((a, b) => (a.id < b.id ? -1 : 1)); if (!foe.length) return;
  const list = MOMENTS.filter((t) => (t.when === kind || (t.when === 'metro' && kind === 'office' && s.office.id === 'mayor' && s.metro.cities.length > 0)) && !used.slice(0, storm ? 1 : 5).includes(t.id) && (s.office.id === 'mayor' || !race || kind === 'race' || kind === 'state-race' || kind === 'us-race')); if (!list.length) return;
  const t: MomentTemplate = pick(s.rng, 'moments', list), rival = race && !nationwide(s) ? s.field.rival?.name ?? foe[0]!.name : foe[0]!.name, places = storm ? storm.areas.map((a) => a.id) : race ? (nationwide(s) ? bestStates(s, 12) : s.race!.areaIds) : pres(s) ? [...fieldAreas(s)].sort((a, b) => area(s, b).pop - area(s, a).pop).slice(0, 28) : fieldAreas(s), areaId = pick(s.rng, 'moments', places.length ? places : fieldAreas(s));
  const m: Moment = { id: newId(s, 'moment'), template: t.id, areaId, ...(t.when === 'metro' ? { cityId: pick(s.rng, 'moments', s.metro.cities).id } : {}), rival: s.race?.candidates.some((c) => c.name === rival && !c.eliminated) || !race ? rival : foe[0]!.name, opened: s.day, expires: s.day + t.days, status: 'open', choice: null, result: '', auto: false };
  f.moments.unshift(m); f.moments.length = Math.min(f.moments.length, 16); f.lastMoment = s.day; interrupt(s, 'moment', fill(s, m, t.title), fill(s, m, t.text), `moment:${m.id}`);
}
/** Runs before the day's campaign stops. */
export function dailyField(s: GameState) {
  syncField(s); if (!active(s)) return; const f = s.field;
  for (const u of f.units) { if (u.to && s.day >= u.arrives!) { u.at = u.to; Object.assign(u, { to: null, left: null, arrives: null }); if (u.order === 'answer') { stop(u); const m = f.moments.find((x) => x.status === 'going'); if (m) resolve(s, m, MOMENT[m.template]!.options.find((o) => o.id === m.choice)!); } } if (u.order && !u.to && u.until !== null && s.day >= u.until) finish(s, u); }
  const m = openMoment(s);
  if (m && s.assist.field && s.day >= m.expires) { const o = momentView(s, m).options.filter((x) => !x.blocked).sort((a, b) => (b.chance + (b.go ? -0.1 : 0)) - (a.chance + (a.go ? -0.1 : 0)))[0]; if (o) answerMoment(s, m.id, o.id, false); }
  if (m?.status === 'open' && s.day > m.expires) { const t = MOMENT[m.template]!; apply(s, m.areaId, t.lapse, fill(s, m, t.title), m.cityId); settle(s, m, 'lapsed', fill(s, m, t.lapseText)); }
  openNew(s);
}
/** Runs each Monday, after rivals in a race have moved. */
export function weeklyField(s: GameState) {
  const f = s.field; for (const id of Object.keys(f.ground)) f.ground[id] = f.ground[id]! * 0.975; for (const id of Object.keys(f.tired)) f.tired[id] = f.tired[id]! * 0.72;
  if (!active(s)) return; if (!racing(s)) rivalWeek(s); if (s.assist.field) fieldHelp(s);
}
function rivalWeek(s: GameState) {
  const f = s.field, r = f.rival; if (!r) return; const lvl = DIFF[s.difficulty].rival * (isHigh(s.office.id) ? 0.6 : 1) * heat(s, r.name); if (s.day < r.truce) { r.note = 'Keeping to your truce'; return; }
  r.at = r.next; const cut = block(s, r.at); foeWork(s, r.name, r.at, 0.1 * lvl); shiftOpinion(s, r.at, -0.009 * lvl * cut, `${r.name} campaigning against you`); r.note = cut < 1 ? `Met your team in ${areaName(s, r.at)}` : `Worked ${areaName(s, r.at)}`;
  // They go where many people live, where you are weak, and where nobody has worked the street lately.
  const v = (id: string) => area(s, id).pop * (0.7 - areaApproval(area(s, id)) + Math.max(0, 1 + ground(s, id)) * 0.35) * (0.75 + peek(s.seed, `rival/${id}/${s.day}`) * 0.5); r.next = fieldAreas(s).filter((id) => id !== r.at).sort((a, b) => v(b) - v(a))[0]!;
  const c = r.courting ? s.council.find((m) => m.id === r.courting) : undefined;
  if (r.courting && (!c || s.day - r.courtedOn > 42)) { r.courting = null; } else if (c) c.relationship = clamp(c.relationship - 0.035 * lvl, -1, 1);
  else if (s.office.id === 'mayor' && s.council.length && s.day - r.courtedOn > 150 && roll(s.rng, 'field') < 0.12) { const t = [...s.council].sort((a, b) => a.relationship - b.relationship)[int(s.rng, 'field', 0, Math.min(2, s.council.length - 1))]!; r.courting = t.id; r.courtedOn = s.day; news(s, 'ledger', `${r.name} seen with ${t.name}`, 'The two have met twice this month. Neither would say what about.'); interrupt(s, 'notice', `${r.name} is courting ${t.name}`, 'Their support for you will slip each week until you meet with them.', `member:${t.id}`); }
}
/** Sitting down with a council member ends a rival's quiet campaign to win them over. */
export function metWith(s: GameState, memberId: string) { const r = s.field.rival; if (r?.courting === memberId) { r.courting = null; r.note = 'Lost a friend on the council'; } }
export const DEAL = { days: 60, meetings: 2, wait: 120 };
export function deal(s: GameState): string {
  const r = s.field.rival; if (!r || racing(s) || !['mayor', 'governor', 'us-house', 'us-senate', 'president'].includes(s.office.id)) throw new EngineError('unauthorized', 'You can only make a deal between elections, as mayor, governor, president or a member of Congress.');
  if (s.day < r.truce) throw new EngineError('limit', 'You already have a truce.'); if (r.asked && s.day - r.asked < DEAL.wait) throw new EngineError('limit', `${r.name} will not talk again so soon.`); if (s.player.attention < DEAL.meetings) throw new EngineError('limit', 'This takes two meetings. They reset on Monday.');
  s.player.attention -= DEAL.meetings; r.asked = s.day; learn(s, 'negotiation', 1); if (roll(s.rng, 'field') > dealOdds(s)) { r.note = 'Turned down a truce'; return `${r.name} listened, smiled and said no.`; }
  r.truce = s.day + DEAL.days; r.courting = null; r.note = 'Keeping to your truce'; for (const id of fieldAreas(s)) push(s, id, -0.05); record(s, { kind: 'moment', title: `You and ${r.name} agree to a truce`, detail: 'You gave them credit for an idea of theirs. They will stand down for two months.', importance: 2 }); return `Done. ${r.name} stands down for two months, and you share some credit.`;
}
export const dealOdds = (s: GameState) => clamp(0.25 + skill(s, 'negotiation') * 0.6, 0.1, 0.9);
/** Moves idle teams for a player who asked for help. Never you, and never a team you sent yourself. */
export function fieldHelp(s: GameState) {
  const free = s.field.units.filter((u) => u.kind !== 'you' && u.order !== 'away' && (!u.order || !u.mine)); const taken = new Set(s.field.units.filter((u) => u.order && u.mine).map((u) => u.to ?? u.at));
  for (const u of free) { const best = fieldAreas(s).filter((id) => !taken.has(id) && (!isUs(id) || !racing(s) || worth(s, id) > 0)).sort((a, b) => need(s, b) - need(s, a))[0]; if (!best) continue; taken.add(best); if ((u.to ?? u.at) !== best || !u.order) giveOrder(s, u.id, best, u.kind === 'aide' && ground(s, best) < -0.25 ? 'hold' : 'canvass', false); }
}
const need = (s: GameState, id: string) => (isUs(id) && racing(s) ? worth(s, id) : isUs(id) ? Math.sqrt(area(s, id).pop) * (1 - areaApproval(area(s, id)) * 0.5) : area(s, id).pop) * (1.1 - ground(s, id)) * (1 - (s.field.tired[id] ?? 0) * 0.6);
