import type { AreaState, Candidate, CastMember, CastRole, CastScene, CouncilMember, GameState, Interrupt, OpeningPick, Party, Story } from './types.ts';
import { EngineError } from './types.ts';
import { CLERK_TRUTH, FIRST_JOB, AGES, LINES, NAMES, SCENE, SCENES, type Ctx, type SceneFx, type SceneOption, type SceneTemplate } from './content/cast.ts';
import { OPENING } from './content/opening.ts';
import { areaName, placeOf } from './place.ts';
import { isState, parts } from './calendar.ts';
import { clamp, peek, roll } from './rng.ts';
import { interrupt, learn, newId, news, record, shiftOpinion, skill } from './core.ts';
import { fieldAreas, foes, push, racing } from './field.ts';

/** An aide, a rival and a reporter who stay for the whole career. They remember what you did, and it changes what they
 *  do next: how hard the rival fights, whether the aide holds you together, and what each scene says. */
export const ROLES: CastRole[] = ['aide', 'rival', 'reporter'];
const LOOKS: Record<CastRole, number[]> = { aide: [2, 5, 8, 11], rival: [3, 6, 9, 0], reporter: [1, 4, 7, 10] };
const START: Record<CastRole, number> = { aide: 0.4, rival: -0.25, reporter: 0 };
const YEAR = 365.25, MEMORIES = 90, SHOWN = 12;
/** The same three people for the same seed, so the opening can introduce them before the career exists. */
export function castFor(seed: string, day = 0): Record<CastRole, CastMember> {
  const one = (role: CastRole): CastMember => { const i = Math.floor(peek(seed, `cast/${role}`) * 4); return { role, name: NAMES[role][i]!, portrait: LOOKS[role][i]!, age: AGES[role], bond: START[role], job: FIRST_JOB[role], place: 'near', since: day }; };
  return { aide: one('aide'), rival: one('rival'), reporter: one('reporter') };
}
export const newStory = (seed: string, day: number): Story => ({ cast: castFor(seed, day), opening: null, facts: [], memories: [], scenes: [], lines: [], next: day + 3, mark: 0, counted: 0, calls: {} });
const other = (s: GameState): Party => (s.player.party === 'Democratic' ? 'Republican' : s.player.party === 'Republican' ? 'Democratic' : peek(s.seed, 'cast/party') < 0.5 ? 'Democratic' : 'Republican');
/** True while the rival holds the mayor's office. */
export const rivalSits = (s: GameState) => !!s.story && s.office.id !== 'mayor' && s.mayorName === s.story.cast.rival.name;
/** Still willing to work against you. Enough respect ends it. */
export const opposes = (s: GameState) => { const r = s.story?.cast.rival; return !!r && r.place === 'near' && r.bond < 0.35 && !rivalSits(s); };
/** The rival as a piece on the live map between elections. */
export function castFoe(s: GameState) { const r = s.story!.cast.rival; return { name: r.name, portrait: r.portrait, party: other(s), bio: r.job.toLowerCase() }; }
/** Puts the rival on the ballot against you in the races they would really enter. */
export function castRuns(s: GameState, c: Candidate, office: string, known: boolean): boolean {
  const st = s.story; if (!st || known || s.race?.candidates.some((x) => x.name === st.cast.rival.name)) return false; const r = st.cast.rival, city = office === 'mayor' || office === 'council';
  if (!(opposes(s) || (rivalSits(s) && office === 'mayor')) || (!city && (!isState(office) || r.bond > -0.15 || other(s) === s.player.party))) return false;
  Object.assign(c, { name: r.name, portrait: r.portrait, party: city ? other(s) : c.party, bio: `${r.job.toLowerCase()}, ${ageOf(s, r)}` }); return true;
}
/** How hard the rival presses each week, about 1. People you have wronged work harder. */
export const heat = (s: GameState, name: string) => (s.story && s.story.cast.rival.name === name ? clamp(1 - (s.story.cast.rival.bond + 0.25) * 0.6, 0.5, 1.5) : 1);
export const ageOf = (s: GameState, m: CastMember) => m.age + Math.floor((s.day - s.startDay) / YEAR);

const has = (st: Story, key: string) => st.facts.some((f) => f.startsWith(`${key}@`));
const note = (s: GameState, key: string) => { s.story!.facts.push(`${key}@${s.day}`); };
export function context(s: GameState): Ctx {
  const st = s.story!, race = racing(s), rival = st.cast.rival.name, mine = s.elections.filter((e) => e.playerRan && e.kind === 'general'), id = s.office.id;
  const when = (k: string) => { const f = st.facts.findLast((x) => x.startsWith(`${k}@`)); return f ? Number(f.slice(f.lastIndexOf('@') + 1)) : null; };
  return {
    s, open: st.opening, did: (k) => has(st, k), ago: (k) => { const d = when(k); return d === null ? -1 : (s.day - d) / YEAR; }, bond: (r) => st.cast[r].bond, near: (r) => st.cast[r].place === 'near' && !(r === 'rival' && rivalSits(s)),
    years: (s.day - s.startDay) / YEAR, day: s.day - s.startDay, tier: id === 'resident' ? 0 : id === 'mayor' || id === 'council' ? 1 : isState(id) ? 2 : 3, inOffice: id === 'resident' ? 0 : (s.day - s.office.since) / YEAR, racing: race, out: id === 'resident' && !race && !s.elected,
    foe: race && s.race!.candidates.some((c) => !c.isPlayer && !c.eliminated && c.name === rival), won: mine.filter((e) => e.winnerIds.includes('player')).length, lost: mine.filter((e) => !e.winnerIds.includes('player')).length + s.elections.filter((e) => e.playerRan && e.kind === 'primary' && !e.winnerIds.includes('player')).length,
    storms: s.storms.length, broken: s.promises.filter((p) => p.status === 'broken').length, kept: s.promises.filter((p) => p.status === 'kept').length, crossed: s.backers.deals.some((d) => d.status === 'broken'),
  };
}
const first = (n: string) => n.split(' ')[0]!;
/** Fills in names. The rival calls you "friend" until the day they do not. */
export function fill(s: GameState, text: string): string {
  const st = s.story!, p = placeOf(s), map: Record<string, string> = { aide: st.cast.aide.name, rival: st.cast.rival.name, reporter: st.cast.reporter.name, rivalFirst: first(st.cast.rival.name), rivalLast: st.cast.rival.name.split(' ').at(-1)!, aideFirst: first(st.cast.aide.name), reporterFirst: first(st.cast.reporter.name), name: s.player.name, first: first(s.player.name), friend: has(st, 'r-name') ? first(s.player.name) : 'friend', town: p.name, centerArea: areaName(s, st.center ?? centerArea(s.areas)), capital: p.info.capital, paper: p.outlets.ledger, quote: st.opening ? OPENING.quotes[st.opening.quote].line : '', clerk: st.opening ? CLERK_TRUTH[st.opening.podium] : '' };
  let out = text; for (let i = 0; i < 2; i++) out = out.replace(/\{(\w+)\}/g, (m, k: string) => map[k] ?? m); return out;
}
const say = (s: GameState, w: string | ((c: Ctx) => string)) => fill(s, typeof w === 'string' ? w : w(context(s)));
export function remember(s: GameState, who: CastRole, key: string, text: string, tone: 'good' | 'bad' | 'plain') { const st = s.story!; st.memories.push({ id: newId(s, 'mem'), day: s.day, who, key, text: fill(s, text), tone }); if (st.memories.length > MEMORIES) st.memories.splice(1, 1); }
export function warm(s: GameState, who: CastRole, by: number) { const m = s.story!.cast[who]; m.bond = clamp(m.bond + by * (1 - Math.max(0, m.bond * Math.sign(by)) * 0.6), -1, 1); }

export const openScene = (s: GameState): CastScene | null => s.story?.scenes.find((x) => x.status === 'open') ?? null;
const chance = (s: GameState, o: SceneOption) => (o.test ? clamp(0.3 + skill(s, o.test) * 0.6 + (o.ease ?? 0), 0.1, 0.95) : 1);
export function sceneView(s: GameState, x: CastScene) {
  const t = SCENE[x.template]!, c = context(s), m = s.story!.cast[t.who];
  return { who: t.who, person: m, title: fill(s, t.title), text: x.status === 'open' ? say(s, t.text) : '', options: t.options.filter((o) => x.choice === o.id || !o.if || o.if(c)).map((o) => ({ id: o.id, label: fill(s, o.label), detail: fill(s, o.detail), test: o.test ?? null, chance: chance(s, o) })) };
}
function apply(s: GameState, fx: SceneFx, why: string) {
  const st = s.story!, me = racing(s) ? s.race!.candidates[0]! : null;
  for (const r of ROLES) if (fx[r]) warm(s, r, fx[r]!);
  if (fx.people) { if (me) me.valence = clamp(me.valence + fx.people, -0.4, 0.5); if (s.office.id !== 'resident' || !me) shiftOpinion(s, null, fx.people, why); }
  const street = (by: number) => { for (const a of fieldAreas(s)) push(s, a, by); }; if (fx.street) street(fx.street);
  if (fx.foe) { const f = me ? s.race!.candidates.find((c) => !c.isPlayer && !c.eliminated && c.name === st.cast.rival.name) : undefined; if (f) f.valence = clamp(f.valence + fx.foe, -0.4, 0.5); else street(-fx.foe); }
  if (fx.volunteers && me) me.volunteers = Math.max(0, me.volunteers + fx.volunteers);
  if (fx.energy) s.player.energy = clamp(s.player.energy + fx.energy, 0, 100); if (fx.stress) s.player.stress = clamp(s.player.stress + fx.stress, 0, 100);
  if (fx.job) st.cast[fx.job[0]].job = fx.job[1]; if (fx.place) Object.assign(st.cast[fx.place[0]], { place: fx.place[1], since: s.day });
  if (fx.heir) { const a = st.cast.aide; Object.assign(a, { before: a.name, name: `Josie ${a.name.split(' ').at(-1)}`, portrait: LOOKS.aide[(LOOKS.aide.indexOf(a.portrait) + 1) % 4], age: 9, bond: Math.max(0.3, a.bond), job: 'Chief adviser', since: s.day }); note(s, 'heir'); }
}
/** Room to breathe between scenes: close together at first, then a few each year. */
function gap(s: GameState): number { const d = s.day - s.startDay, y = d / YEAR, j = 0.8 + peek(s.seed, `cast/gap/${s.day}`) * 0.4; return Math.round((s.story!.opening && d < 45 ? 6 : racing(s) ? 17 : y < 3 ? 65 : y < 8 ? 110 : y < 14 ? 160 : 215) * j); }
function close(s: GameState, x: CastScene, status: 'done' | 'lapsed', result: string) { x.status = status; x.result = result; s.interrupts = s.interrupts.filter((i) => i.link !== `scene:${x.id}`); s.story!.next = s.day + gap(s); }
export function answerScene(s: GameState, id: string, choice: string): string {
  const x = s.story?.scenes.find((y) => y.id === id); if (!x || x.status !== 'open') throw new EngineError('stale', 'That moment has passed.');
  const t = SCENE[x.template]!, o = t.options.find((y) => y.id === choice && (!y.if || y.if(context(s)))); if (!o) throw new EngineError('invalid', 'Pick one of the options.');
  const good = !o.test || roll(s.rng, 'cast') < chance(s, o), title = fill(s, t.title), fx = good ? o.fx : (o.bad ?? {}), result = say(s, good ? o.text : (o.badText ?? o.text)), mine = fx[t.who] ?? 0;
  note(s, t.id); note(s, `${t.id}:${o.id}`); remember(s, t.who, `${t.id}:${o.id}`, good ? o.mem : (o.badMem ?? o.mem), mine > 0.02 ? 'good' : mine < -0.02 ? 'bad' : 'plain');
  apply(s, fx, title); if (o.test) learn(s, o.test, 0.8); x.choice = o.id; close(s, x, 'done', result);
  record(s, { kind: 'moment', title, detail: result, importance: t.id === 'r-name' || t.id === 'a-folder' || t.id === 'r-pen' || t.id === 'a-photos' ? 3 : 1 }); return result;
}
function openNext(s: GameState) {
  const st = s.story!; if (openScene(s) || s.day < st.next || (s.night && !s.night.finished) || s.retired) return;
  const c = context(s), storm = s.storms.some((x) => x.stage === 'response'), heir = c.did('heir');
  const list = SCENES.filter((t) => !c.did(t.id) && !(heir && t.id.startsWith('a-')) && (!storm || t.id === 'r-storm') && (t.id !== 'r-lost' && t.id !== 'r-call' ? !s.race || s.race.general - s.day > 3 || !c.racing : true) && t.when(c));
  if (!list.length) { st.next = s.day + (racing(s) ? 3 : 10); return; }
  const t = list.sort((a, b) => (b.rank ?? 30) - (a.rank ?? 30) || peek(s.seed, `cast/${a.id}`) - peek(s.seed, `cast/${b.id}`))[0]!;
  const x: CastScene = { id: newId(s, 'scene'), template: t.id, opened: s.day, expires: s.day + (racing(s) ? 9 : 21), status: 'open', choice: null, result: '' }; st.scenes.unshift(x); st.scenes.length = Math.min(st.scenes.length, 8);
  interrupt(s, 'notice', fill(s, t.title), `${st.cast[t.who].name} is here.`, `scene:${x.id}`);
}
/** A word from one of them about something that just happened. It never stops the clock. */
function speak(s: GameState, key: string, prefer?: CastRole) {
  const st = s.story!, set = LINES[key]!, who = ROLES.filter((r) => set[r] && st.cast[r].place === 'near' && !(r === 'rival' && (rivalSits(s) || st.cast.rival.bond > 0.35))); if (!who.length) return;
  const r = prefer && who.includes(prefer) ? prefer : who[Math.floor(peek(s.seed, `cast/line/${key}/${s.day}`) * who.length)]!; st.lines.unshift({ id: newId(s, 'line'), day: s.day, who: r, text: say(s, set[r]!) }); st.lines.length = Math.min(st.lines.length, SHOWN);
}
const num = (id: string) => Number(id.slice(id.indexOf('-') + 1));
function react(s: GameState) {
  const st = s.story!, rival = st.cast.rival.name;
  for (const e of s.elections.slice(st.counted)) if (e.playerRan) {
    const won = e.winnerIds.includes('player'), them = e.totals.find((t) => t.name === rival); st.next = Math.min(st.next, s.day);
    if (e.kind === 'primary') speak(s, won ? 'primary-won' : 'primary-lost', 'aide'); else { speak(s, won ? 'won' : 'lost', 'aide'); }
    if (them && won && !e.winnerIds.includes(them.id)) { note(s, 'beat'); remember(s, 'rival', 'beat', 'You beat me. I know the numbers by heart.', 'plain'); } else if (them && !won && e.winnerIds.includes(them.id)) { note(s, 'beaten'); remember(s, 'rival', 'beaten', 'I beat you. It was closer than I told anyone.', 'plain'); }
    if (e.kind === 'general') remember(s, 'aide', won ? 'won' : 'lost', won ? `We won: ${placeOf(s).offices[e.office]}. You called me before you called anyone.` : 'We lost. You stayed to thank every single person.', won ? 'good' : 'plain');
  }
  st.counted = s.elections.length; let top = st.mark; const fresh = []; for (let i = s.history.length - 1; i >= 0; i--) { const e = s.history[i]!, n = num(e.id); if (n <= st.mark) break; top = Math.max(top, n); fresh.push(e); } st.mark = top;
  for (const e of fresh.reverse()) {
    if (e.kind === 'career' && e.title.startsWith('You take office')) { speak(s, 'oath'); st.next = Math.min(st.next, s.day + 14); }
    else if (e.kind === 'storm' && e.importance === 3) { speak(s, 'storm'); if (!has(st, 'r-storm')) st.next = Math.min(st.next, s.day + 2); }
    else if (e.kind === 'promise' && e.title.startsWith('Promise kept')) { speak(s, 'kept'); warm(s, 'aide', 0.03); warm(s, 'reporter', 0.03); }
    else if (e.kind === 'promise' && e.title.startsWith('Promise broken')) { speak(s, 'broken'); warm(s, 'aide', -0.03); warm(s, 'reporter', -0.03); remember(s, 'reporter', 'broken', `You made a promise and did not keep it: ${e.title.slice(16)}.`, 'bad'); }
    else if (e.kind === 'deal' && e.title.startsWith('You double-cross')) { speak(s, 'crossed'); warm(s, 'reporter', -0.04); }
    else if (e.kind === 'law' && e.title.startsWith('Your bill is now law')) speak(s, 'law');
    else if (e.kind === 'scandal') { speak(s, 'scandal'); warm(s, 'reporter', -0.05); }
    else if (e.kind === 'project' && e.title.startsWith('Now open')) speak(s, 'opened');
    else if (e.kind === 'moment' && e.title.endsWith('agree to a truce') && s.field.rival?.name === rival) { warm(s, 'rival', 0.1); remember(s, 'rival', 'truce', 'You offered me a truce, and you kept it.', 'good'); }
  }
}
/** Older careers meet their cast the next day. The rival they already know keeps the part. */
export function ensureStory(s: GameState) {
  if (s.story || s.challenge) return; const st = s.story = newStory(s.seed, s.startDay); st.next = s.day + 20; st.counted = s.elections.length; st.mark = s.history.length ? num(s.history.at(-1)!.id) : 0;
  const r = s.field.rival; if (r && r.name !== s.mayorName) Object.assign(st.cast.rival, { name: r.name, portrait: r.portrait, job: r.bio ? r.bio[0]!.toUpperCase() + r.bio.slice(1) : 'Your opponent' });
}
export function dailyCast(s: GameState) {
  ensureStory(s); const st = s.story; if (!st) return; const r = st.cast.rival, sits = `Mayor of ${placeOf(s).name}`; react(s);
  if (rivalSits(s)) r.job = sits; else if (r.job === sits) r.job = 'Former mayor'; else if (s.office.id === 'mayor' && r.job === FIRST_JOB.rival) r.job = 'Out of city hall, for now';
  // A steady friend makes the weeks easier, and a bitter one makes them harder.
  if (parts(s.day).dow === 1 && st.cast.aide.place === 'near') { const b = st.cast.aide.bond; s.player.stress = clamp(s.player.stress - b * 0.8, 0, 100); s.player.energy = clamp(s.player.energy + b, 0, 100); }
  const x = openScene(s); if (x && s.day > x.expires) { const t = SCENE[x.template]!, mine = t.lapse[t.who] ?? 0; note(s, t.id); note(s, `${t.id}:lapse`); remember(s, t.who, `${t.id}:lapse`, t.lapseMem, mine < 0 ? 'bad' : 'plain'); apply(s, t.lapse, fill(s, t.title)); close(s, x, 'lapsed', say(s, t.lapseText)); record(s, { kind: 'moment', title: fill(s, t.title), detail: x.result }); }
  openNext(s);
}
export const CALL_EVERY = 30;
export function whyNotCall(s: GameState, who: CastRole): string | null {
  const m = s.story?.cast[who]; if (!m) return 'There is nobody to call.'; if (s.retired) return 'You have retired.'; if (m.place === 'gone') return `${m.name} has left public life.`; const last = s.story!.calls[who];
  if (last !== undefined && s.day - last < CALL_EVERY) return `You spoke recently. Try again in ${CALL_EVERY - (s.day - last)} days.`; return s.player.attention < 1 ? 'You have no meetings left this week. They reset on Monday.' : null;
}
export const CALLS: Record<CastRole, { label: string; about: string }> = { aide: { label: 'Ask for the truth', about: 'Where you are weakest on the street, and a calmer head.' }, reporter: { label: 'Buy a coffee', about: 'What your rivals are doing next, if you are on good terms.' }, rival: { label: 'Pick up the phone', about: 'It may thaw things a little. It may not.' } };
/** One meeting, once a month with each of them. */
export function callCast(s: GameState, who: CastRole): string {
  const no = whyNotCall(s, who); if (no) throw new EngineError('limit', no); const st = s.story!, m = st.cast[who]; s.player.attention--; st.calls[who] = s.day;
  if (who === 'aide') { const low = [...fieldAreas(s)].sort((a, b) => (s.field.ground[a] ?? 0) - (s.field.ground[b] ?? 0) || (a < b ? -1 : 1))[0]!; warm(s, 'aide', 0.03); s.player.stress = clamp(s.player.stress - 5, 0, 100); push(s, low, 0.05); return `“You are weakest in ${areaName(s, low)},” says ${m.name}. “I made some calls there. Now go home and sleep.”`; }
  if (who === 'reporter') { if (m.bond < -0.1) { warm(s, 'reporter', 0.04); return `${m.name} takes the coffee and tells you nothing. It is still a start.`; } warm(s, 'reporter', 0.02); s.field.scouted = Math.max(s.field.scouted, s.day + 21); const f = foes(s)[0]; return f ? `“You did not hear it from me,” says ${m.name}. “${f.name} is heading for ${areaName(s, f.next ?? f.at)}.” You can see your rivals’ plans for three weeks.` : `${m.name} talks about baseball for an hour. It is a good hour.`; }
  if (roll(s.rng, 'cast') < clamp(0.35 + skill(s, 'negotiation') * 0.4 + m.bond * 0.3, 0.1, 0.9)) { warm(s, 'rival', 0.07); return fill(s, m.bond > 0 ? '“You again,” says {rival}, almost warmly. You talk for twenty minutes about people you both cannot stand.' : '“This had better be good, {friend},” says {rival}. It is not, but nobody hangs up.'); }
  warm(s, 'rival', -0.02); return fill(s, '“I am in the middle of something,” says {rival}. You can hear a television.');
}
/** In plain words, how they feel about you. */
export function feeling(m: CastMember): string {
  const b = m.bond, i = b > 0.6 ? 0 : b > 0.3 ? 1 : b > 0 ? 2 : b > -0.35 ? 3 : 4;
  return ({ aide: ['Would walk through a wall for you', 'Loyal, and honest with you', 'Still here', 'Hurt, and keeping count', 'Close to leaving'], rival: ['Would never say so, but proud of you', 'Respects you', 'Finds you less annoying than before', 'Wants you gone', 'Will not forgive you'], reporter: ['Trusts your word', 'Thinks you are honest', 'Watching with interest', 'Doubts what you say', 'Checks everything you say twice'] } as const)[m.role][i]!;
}

// The opening night. Everything here can be worked out before the career exists, from the same town and seed.
/** The part of town that would lose its community center: the one with the least to spare. */
export const centerArea = (areas: Pick<AreaState, 'id' | 'affordability'>[]) => [...areas].sort((a, b) => a.affordability - b.affordability || (a.id < b.id ? -1 : 1))[0]!.id;
export interface Vote { id: string; name: string; seat: string; save: boolean; swing: boolean }
/** The two members who might still listen: one who counts dollars and one who counts neighbors. */
export function listeners(council: CouncilMember[]): { purse: CouncilMember; neighbors: CouncilMember } {
  const neighbors = [...council].sort((a, b) => b.neighborhoods - a.neighborhoods)[0]!, purse = [...council].filter((c) => c !== neighbors).sort((a, b) => a.position.tax - b.position.tax)[0]!; return { purse, neighbors };
}
/** The roll call, in the order it is read. The person you spoke to votes last. */
export function rollCall(council: CouncilMember[], mayor: string, pick: Pick<OpeningPick, 'podium' | 'hall'>): Vote[] {
  const { purse, neighbors } = listeners(council), last = pick.hall === 'neighbors' ? neighbors : purse, rest = council.filter((c) => c !== last).sort((a, b) => a.neighborhoods - b.neighborhoods), no = new Set(pick.hall === 'deal' ? [] : rest.slice(0, pick.podium === 'memo' ? 1 : 2).map((c) => c.id));
  const vote = (c: CouncilMember, swing = false): Vote => ({ id: c.id, name: c.name, seat: c.seat, save: swing || !no.has(c.id), swing }), against = rest.filter((c) => no.has(c.id)).map((c) => vote(c)), saved = rest.filter((c) => !no.has(c.id)).map((c) => vote(c)), them: Vote = { id: 'mayor', name: mayor, seat: 'Mayor', save: pick.hall === 'deal', swing: false }, out: Vote[] = [];
  const nos = [...against, them]; while (nos.length || saved.length) { if (nos.length) out.push(nos.shift()!); if (saved.length) out.push(saved.shift()!); } return [...out, vote(last, true)];
}
export const tallyOf = (v: Vote[]) => `${v.filter((x) => x.save).length} to ${v.filter((x) => !x.save).length}`;
/** Carries the night into the career: what people saw, and what three of them will not forget. */
export function applyOpening(s: GameState, pick: OpeningPick) {
  const st = s.story; if (!st) return; const O = OPENING, p = O.podiums[pick.podium], h = O.halls[pick.hall], q = O.quotes[pick.quote]; if (!p || !h || !q) throw new EngineError('invalid', 'That is not one of the choices.');
  st.opening = { ...pick }; st.center = centerArea(s.areas); const me = s.race?.candidates[0], foe = s.race?.candidates.find((c) => c.name === st.cast.rival.name), at = centerArea(s.areas), votes = rollCall(s.council, s.mayorName, pick), k = tallyOf(votes), bond = (r: CastRole, by: number) => { st.cast[r].bond = clamp(st.cast[r].bond + by, -1, 1); };
  if (me) { const lift = (kind: 'known' | 'persuasion', by: number) => { for (const a of s.race!.areaIds) me[kind][a] = clamp((me[kind][a] ?? 0) + by * (a === at ? 2 : 1), -0.4, 0.92); }; if (pick.podium === 'memo') lift('known', 0.03); if (pick.podium === 'people') lift('persuasion', 0.025); if (pick.quote === 'serve') lift('persuasion', 0.02); if (pick.quote === 'dare') lift('known', 0.025); if (pick.quote === 'fight') me.volunteers += 5; push(s, at, 0.2); }
  if (foe) foe.valence += pick.podium === 'memo' ? -0.04 : pick.podium === 'trap' ? -0.03 : 0; if (foe && pick.hall === 'deal') foe.valence -= 0.02;
  if (pick.podium === 'memo') { bond('rival', -0.35); bond('aide', 0.05); bond('reporter', 0.15); st.cast.aide.job = 'Your first volunteer'; } if (pick.podium === 'trap') { bond('rival', -0.15); bond('aide', 0.1); bond('reporter', 0.22); } if (pick.podium === 'people') { bond('rival', 0.05); bond('aide', 0.15); bond('reporter', 0.08); }
  const l = listeners(s.council), friend = pick.hall === 'purse' ? l.purse : pick.hall === 'neighbors' ? l.neighbors : null; if (friend) friend.relationship = clamp(friend.relationship + 0.25, -1, 1); else { bond('rival', 0.08); bond('reporter', -0.08); }
  if (pick.quote === 'dare') bond('rival', -0.08);
  const words = (x: string) => fill(s, x).replaceAll('{area}', areaName(s, at)).replaceAll('{member}', friend?.name ?? '').replaceAll('{tally}', k), day = s.day - 1, before = (e: { day: number }) => { e.day = day; };
  const ev = record(s, { kind: 'moment', title: words(h.headline), detail: words(`${p.after} ${h.after}`), areaIds: [at], importance: 3 }); before(ev); news(s, 'ledger', ev.title, `${ev.detail} ${words('Asked about running for mayor, {name} said: {quote}')}`, ev.id, [at]);
  for (const [who, text, tone] of [['aide', p.aide, 'good'], ['rival', p.rival, pick.podium === 'people' ? 'plain' : 'bad'], ['reporter', `You told me: ${q.line}`, 'plain']] as const) remember(s, who, 'opening', words(text), tone);
  if (pick.hall === 'deal') remember(s, 'rival', 'opening-deal', 'We shook hands on a deal. You filed against me the next morning.', 'bad'); for (const m of st.memories) m.day = day;
  s.careerLog.unshift({ day, text: words(h.log) }); st.next = s.day + 2;
}
/** Alerts that open one of these scenes. */
export const isScene = (i: Pick<Interrupt, 'link'>) => !!i.link?.startsWith('scene:');
export type { SceneTemplate };
