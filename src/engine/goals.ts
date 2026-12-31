import type { AreaState, Goal, GameState, GoalKind, Goals } from './types.ts';
import { EngineError } from './types.ts';
import { parts, toDay } from './calendar.ts';
import { clamp, pick, roll } from './rng.ts';
import { area, money, record } from './core.ts';
import { areaName, campCash } from './place.ts';
import { fieldAreas, ground, racing } from './field.ts';
import { cityName } from './metro.ts';
import { BLOC } from './content/capitol.ts';
import { whyNotFile } from './capitol.ts';
import { POST_IDS } from './content/governor.ts';
import { desk } from './governor.ts';
import { alive, pres, whyNoPres, workTip } from './president.ts';
import { POST_US_IDS } from './content/president.ts';
import { NATION_KEYS, NATION_US } from './content/world.ts';
import { fedTip, groupName, usDesk, whyNoBill } from './congress.ts';
import { rolesFor } from './content/roles.ts';

/** Three short goals for each month. Meeting one earns clout, which pays for the abilities in powers.ts.
 *  Missing one costs nothing. Everything a goal measures is something the player can already see. */
export const CLOUT_CAP = 10, SWEEP = 1;
export const emptyGoals = (): Goals => ({ kind: null, opened: 0, until: 0, mark: 0, items: [], swapped: false, last: [], met: 0, sweeps: 0 });
export const goalKind = (s: GameState): GoalKind | null => (s.retired ? null : racing(s) ? 'race' : s.office.id === 'resident' ? null : s.office.id);

type Offer = { ref?: string; start: number; target: number };
interface Template {
  id: string; kinds: GoalKind[]; clout: number; street?: boolean;
  /** What to ask for this month, or null when it makes no sense now. */ offer: (s: GameState, used: string[]) => Offer | null;
  /** Where things stand. Null when the person or place is gone. */ now: (s: GameState, g: Goal) => number | null;
  title: (s: GameState, g: Goal) => string; how: (s: GameState, g: Goal) => string; show: (n: number, g: Goal) => string; link: string | ((g: Goal) => string);
}
const STATE: GoalKind[] = ['state-house', 'state-senate'], US: GoalKind[] = ['us-house', 'us-senate'], ALL: GoalKind[] = ['race', 'mayor', 'council', 'governor', 'president', ...STATE, ...US];
const count = (n: number) => `${Math.round(n)}`;
const side = (n: number) => { const v = Math.round(n * 100); return v > 5 ? `yours +${v}` : v < -5 ? `theirs +${-v}` : 'even'; };
/** IDs rise by one, so anything numbered from `mark` on happened under the current goals. */
const since = (s: GameState, id: string) => Number(id.slice(id.lastIndexOf('-') + 1)) >= s.goals.mark;
/** Ledger entries of this month, read from the end so long careers stay quick. */
function entries(s: GameState, ok: (label: string, account: string, amount: number) => boolean) { let n = 0, sum = 0; const l = s.finance.ledger; for (let i = l.length - 1; i >= 0 && since(s, l[i]!.id); i--) if (ok(l[i]!.label, l[i]!.account, l[i]!.amount)) { n++; sum += l[i]!.amount; } return { n, sum }; }
const held = (s: GameState) => fieldAreas(s).filter((id) => ground(s, id) > 0.05).length;
const mine = (s: GameState) => rolesFor('mayor', false).filter((r) => r.appointer !== 'manager');
const seated = (s: GameState) => POST_IDS.filter((k) => s.gov?.posts[k].holder).length;
const filled = (s: GameState) => mine(s).filter((r) => s.seats[r.id]?.personId).length;

const floors = (s: GameState) => Object.values(s.run?.offices ?? {}).reduce((a, b) => a + b, 0), friends = (s: GameState) => Object.values(s.run?.leaders ?? {}).filter((l) => l.by === 'player').length;
const chairs = (s: GameState) => POST_US_IDS.filter((k) => s.pres?.posts[k].holder).length, pacts = (s: GameState) => Object.values(s.pres?.world.nations ?? {}).reduce((n, x) => n + x.deals.length, 0);
export const TEMPLATES: Template[] = [
  { id: 'gain', kinds: ALL, clout: 1, street: true, link: 'map',
    offer: (s, used) => { const list = fieldAreas(s).filter((id) => ground(s, id) < 0.5 && !used.includes(id)).sort((a, b) => weight(area(s, b), ground(s, b)) - weight(area(s, a), ground(s, a))).slice(0, 4); if (!list.length) return null; const ref = pick(s.rng, 'goals', list), start = ground(s, ref); return { ref, start, target: clamp(Math.round((start + 0.14) * 20) / 20, -0.7, 0.6) }; },
    now: (s, g) => (fieldAreas(s).includes(g.ref!) || s.areas.some((a) => a.id === g.ref) ? ground(s, g.ref!) : null), title: (s, g) => `Gain ground in ${areaName(s, g.ref!)}`, how: (_s, g) => `Send a team there and keep them at it. The goal is ${side(g.target)}.`, show: side },
  { id: 'lead', kinds: ALL, clout: 2, street: true, link: 'map',
    offer: (s) => { const n = held(s), all = fieldAreas(s).length; return n < all ? { start: n, target: Math.min(all, n + (all > 4 ? 2 : 1)) } : null; },
    now: held, title: (s, g) => `Lead the street in ${g.target} ${s.race?.office === 'president' || s.office.id === 'president' ? 'states' : 'areas'}`, how: () => 'Spread your teams out. A place counts once it leans your way on the map.', show: count },
  { id: 'scout', kinds: ['race', 'mayor', 'council', 'governor', 'president', ...US], clout: 1, link: 'map',
    offer: () => ({ start: 0, target: 1 }), now: (s) => (s.field.scouted >= s.goals.opened + 21 ? 1 : 0), title: () => 'Find out where rivals go next', how: () => 'Give a team the scouting order. It takes three days.', show: count },
  { id: 'money', kinds: ['race'], clout: 1, link: 'race',
    offer: (s) => ({ start: 0, target: Math.max(500, Math.round(campCash(s, s.race?.office === 'president' ? 6_000 * (s.race.phase === 'general' ? 2.4 : 1) : 9_000) / 500) * 500) }), now: (s) => entries(s, (_l, a, n) => a === 'campaign' && n > 0).sum, title: (_s, g) => `Raise ${money(g.target)}`, how: (s) => (s.race?.office === 'president' ? 'Host a donor dinner, plan a week with donors, or hire a fundraiser.' : 'Put calls to donors in your week, or hire a fundraiser.'), show: money },
  { id: 'crew', kinds: ['race'], clout: 1, link: 'race',
    offer: (s) => { if (s.race!.office === 'president') return null; const n = s.race!.candidates[0]!.volunteers; return { start: n, target: n + 6 }; }, now: (s) => s.race?.candidates[0]!.volunteers ?? null, title: (_s, g) => `Grow to ${g.target} volunteers`, how: () => 'Add volunteer recruiting to your week. More volunteers win ground faster.', show: count },
  { id: 'backing', kinds: ['race'], clout: 2, link: 'race',
    offer: (s) => { const n = s.race!.candidates[0]!.endorsements.length; return s.race!.orgs.some((o) => !o.choice && o.decides < s.goals.until - 1) ? { start: n, target: n + 1 } : null; }, now: (s) => s.race?.candidates[0]!.endorsements.length ?? null, title: () => 'Win an endorsement', how: () => 'Meet with a group before it decides. Groups back candidates who share their top issue.', show: count },
  { id: 'us-office', kinds: ['race'], clout: 1, link: 'race',
    offer: (s) => { if (s.race!.office !== 'president') return null; const n = floors(s); return { start: n, target: n + 2 }; }, now: (s) => (s.run ? floors(s) : null), title: () => 'Open or enlarge two campaign offices', how: () => 'Pick a state on the map. An office works every week, long after you leave.', show: count },
  { id: 'us-leader', kinds: ['race'], clout: 2, link: 'map',
    offer: (s) => { if (s.race!.office !== 'president') return null; const n = friends(s); return { start: n, target: n + 1 }; }, now: (s) => (s.run ? friends(s) : null), title: () => 'Win over a state leader', how: () => 'Pick a state and ask for a meeting. Two or three usually do it, unless a rival gets there first.', show: count },
  { id: 'moment', kinds: ['race'], clout: 2, link: 'map',
    offer: () => ({ start: 0, target: 1 }), now: (s) => s.field.moments.filter((m) => m.status === 'won' && since(s, m.id)).length, title: () => 'Turn a sudden moment your way', how: () => 'When something breaks on the map, answer it and have it go well. A team nearby helps your odds.', show: count },
  { id: 'crowds', kinds: ['race', 'mayor', 'governor', 'president', ...US], clout: 1, link: 'map',
    offer: () => ({ start: 0, target: 2 }), now: (s) => entries(s, (l) => l === 'Rally' || l === 'Town hall').n, title: (s) => (racing(s) ? 'Hold two rallies' : 'Hold two town halls'), how: () => 'Send yourself to an area on the map and draw a crowd.', show: count },
  { id: 'friend', kinds: ['mayor'], clout: 1, link: (g) => `member:${g.ref}`,
    offer: (s) => { const l = s.council.filter((m) => m.relationship < 0.4); if (!l.length) return null; const m = pick(s.rng, 'goals', l); return { ref: m.id, start: m.relationship, target: m.relationship + 0.15 }; },
    now: (s, g) => s.council.find((m) => m.id === g.ref)?.relationship ?? null, title: (s, g) => `Build trust with ${s.council.find((m) => m.id === g.ref)?.name ?? 'a council member'}`, how: () => 'Two meetings spent listening usually do it.', show: () => '' },
  { id: 'staff', kinds: ['mayor'], clout: 1, link: 'team',
    offer: (s) => { const n = filled(s); return mine(s).length - n >= 2 ? { start: n, target: n + 2 } : null; }, now: filled, title: () => 'Fill two jobs in your office', how: () => 'Pick people or review recommendations. They start after you approve them.', show: count },
  { id: 'votes', kinds: ['mayor'], clout: 2, link: 'government',
    offer: () => ({ start: 0, target: 1 }), now: (s) => Object.values(s.proposals).filter((p) => p.external?.vote?.passed && p.external.day >= s.goals.opened).length, title: () => 'Win a council vote', how: () => 'Sign something that needs the council, then line up four votes.', show: count },
  { id: 'build', kinds: ['mayor'], clout: 3, link: 'builder',
    offer: (s) => (Object.values(s.projects).some((p) => ['negotiation', 'council', 'design', 'construction'].includes(p.stage)) ? null : { start: 0, target: 1 }), now: (s) => Object.values(s.projects).filter((p) => ['design', 'construction'].includes(p.stage)).length, title: () => 'Get a new project approved', how: () => 'Agree on terms with a partner, sign, and win the council vote.', show: count },
  { id: 'neighbor', kinds: ['mayor'], clout: 1, link: 'metro',
    offer: (s) => { const l = s.metro.cities.filter((c) => c.tie < 0.4); if (!l.length) return null; const c = pick(s.rng, 'goals', l); return { ref: c.id, start: c.tie, target: c.tie + 0.1 }; },
    now: (s, g) => s.metro.cities.find((c) => c.id === g.ref)?.tie ?? null, title: (s, g) => `Win over the mayor of ${cityName(s, g.ref!)}`, how: () => 'Visit from the metro map. Going yourself counts for more than sending an aide.', show: () => '' },
  { id: 'employer', kinds: ['mayor'], clout: 3, link: (g) => `prize:${g.ref}`,
    offer: (s) => { const p = s.metro.prizes.find((x) => x.status === 'open' && !x.passed && x.closes > s.day + 12 && x.closes < s.goals.until); return p ? { ref: p.id, start: 0, target: 1 } : null; },
    now: (s, g) => { const p = s.metro.prizes.find((x) => x.id === g.ref); return p ? Number(p.status === 'won') : null; }, title: (s, g) => `Land ${s.metro.prizes.find((x) => x.id === g.ref)?.name ?? 'the employer'}`, how: () => 'Make a pitch, then visit or sweeten it before they choose a city.', show: count },
  { id: 'bill', kinds: STATE, clout: 3, link: 'government',
    offer: (s) => { const b = s.capitol?.bills.find((x) => x.stage === 'floor' && x.day < s.goals.until - 1); return b ? { ref: b.id, start: 0, target: 1 } : null; }, now: (s, g) => { const b = s.capitol?.bills.find((x) => x.id === g.ref); return b ? Number(!!b.tally?.passed) : null; }, title: () => 'Pass your bill on the floor', how: () => 'Meet with split groups, change the bill or trade a vote before the day comes.', show: count },
  { id: 'file', kinds: STATE, clout: 1, link: 'government',
    offer: (s) => (whyNotFile(s) ? null : { start: s.capitol!.filed, target: s.capitol!.filed + 1 }), now: (s) => s.capitol?.filed ?? null, title: () => 'File a bill', how: () => 'Pick a subject people care about and an answer enough groups can live with.', show: count },
  { id: 'group', kinds: STATE, clout: 1, link: (g) => `bloc:${g.ref}`,
    offer: (s) => { const l = (s.capitol?.blocs ?? []).filter((b) => b.tie < 0.4).sort((a, b) => b.seats - a.seats).slice(0, 5); if (!l.length) return null; const b = pick(s.rng, 'goals', l); return { ref: b.id, start: b.tie, target: b.tie + 0.12 }; },
    now: (s, g) => s.capitol?.blocs.find((b) => b.id === g.ref)?.tie ?? null, title: (_s, g) => `Build trust with the ${BLOC[g.ref!]?.name.replace(/^First/, 'first') ?? 'group'}`, how: () => 'Two meetings spent listening usually do it.', show: () => '' },
  { id: 'cabinet', kinds: ['governor'], clout: 2, link: 'cabinet',
    offer: (s) => { const n = seated(s), open = POST_IDS.length - n; return open ? { start: n, target: n + Math.min(2, open) } : null; }, now: seated, title: (_s, g) => (g.target - g.start > 1 ? 'Get two cabinet picks confirmed' : 'Fill the last cabinet job'), how: () => 'Name someone. Lawmakers vote about two weeks later, and safe names pass more often.', show: count },
  { id: 'desk', kinds: ['governor'], clout: 1, link: 'government',
    offer: (s) => { const g = desk(s); return g && s.day >= g.opens && s.day < g.closes - 20 ? { start: 0, target: 1 } : null; }, now: (s) => s.gov?.desk.filter((b) => b.call && b.result && b.day >= s.goals.opened).length ?? null, title: () => 'Answer a bill on your desk', how: () => 'Sign it, veto it or let it pass, before the ten days run out.', show: count },
  { id: 'tour', kinds: ['governor'], clout: 2, link: 'government',
    offer: (s) => { const p = desk(s)?.plan; return p?.stage === 'talks' && p.toured.length < 3 && p.day > s.goals.until - 5 ? { ref: p.id, start: p.toured.length, target: p.toured.length + 1 } : null; }, now: (s, g) => (s.gov?.plan?.id === g.ref ? s.gov!.plan!.toured.length : null), title: () => 'Take your plan to another region', how: () => 'Open your plan and pick a region. Lawmakers hear about it from home.', show: count },
  { id: 'allies', kinds: ['governor'], clout: 1, link: (g) => `bloc:${g.ref}`,
    offer: (s) => { const l = [...(desk(s)?.blocs ?? [])].filter((b) => b.tie < 0.4).sort((a, b) => b.seats - a.seats).slice(0, 5); if (!l.length) return null; const b = pick(s.rng, 'goals', l); return { ref: b.id, start: b.tie, target: b.tie + 0.12 }; },
    now: (s, g) => s.gov?.blocs.find((b) => b.id === g.ref)?.tie ?? null, title: (_s, g) => `Build trust with the ${BLOC[g.ref!]?.name.replace(/^First/, 'first') ?? 'group'}`, how: () => 'Two meetings spent listening usually do it.', show: () => '' },
  { id: 'us-close', kinds: US, clout: 1, link: 'congress',
    offer: (s) => { const c = usDesk(s); return c && c.touch < 80 ? { start: c.touch, target: Math.min(85, Math.round(c.touch + 4)) } : null; }, now: (s) => s.congress?.touch ?? null, title: () => 'Get closer to home', how: () => 'Spend more weeks at home, cut ribbons, and answer the regions that ask for something.', show: count },
  { id: 'us-place', kinds: US, clout: 2, link: 'us-works',
    offer: (s) => { const c = usDesk(s), t = c && fedTip(s); return t?.kind ? { start: c!.works.built.length, target: c!.works.built.length + 1 } : null; }, now: (s) => s.congress?.works.built.length ?? null, title: () => 'Start a project at home', how: () => 'You have federal money to place. Pick a site on the state map.', show: count },
  { id: 'us-carry', kinds: US, clout: 1, link: 'government',
    offer: (s) => (whyNoBill(s) ? null : { start: s.congress!.filed, target: s.congress!.filed + 1 }), now: (s) => s.congress?.filed ?? null, title: () => 'File a bill in Congress', how: () => 'Pick a subject you want your name on and an answer enough groups can live with.', show: count },
  { id: 'us-group', kinds: US, clout: 1, link: (g) => `us-bloc:${g.ref}`,
    offer: (s) => { const l = [...(usDesk(s)?.blocs ?? [])].filter((b) => b.tie < 0.4).sort((a, b) => b.seats - a.seats).slice(0, 6); if (!l.length) return null; const b = pick(s.rng, 'goals', l); return { ref: b.id, start: b.tie, target: b.tie + 0.12 }; },
    now: (s, g) => s.congress?.blocs.find((b) => b.id === g.ref)?.tie ?? null, title: (_s, g) => `Build trust with the ${BLOC[g.ref!] ? groupName({ id: g.ref! }) : 'group'}`, how: () => 'Two meetings spent listening usually do it.', show: () => '' },
  { id: 'pr-cabinet', kinds: ['president'], clout: 2, link: 'pres-cabinet',
    offer: (s) => { const n = chairs(s), open = POST_US_IDS.length - n; return open ? { start: n, target: n + Math.min(2, open) } : null; }, now: chairs, title: (_s, g) => (g.target - g.start > 1 ? 'Get two cabinet picks confirmed' : 'Fill the last cabinet job'), how: () => 'Name someone. The Senate votes about two and a half weeks later.', show: count },
  { id: 'pr-bill', kinds: ['president'], clout: 1, link: 'government',
    offer: (s) => (whyNoPres(s) ? null : { start: s.pres!.filed, target: s.pres!.filed + 1 }), now: (s) => s.pres?.filed ?? null, title: () => 'Ask Congress for a law', how: () => 'You can ask for two big things a year. Pick one you can count votes for.', show: count },
  { id: 'pr-tour', kinds: ['president'], clout: 2, link: 'government',
    offer: (s) => { const b = pres(s)?.bills.find((x) => alive(x) && x.toured.length < 3 && x.day > s.goals.until - 12); return b ? { ref: b.id, start: b.toured.length, target: b.toured.length + 1 } : null; }, now: (s, g) => s.pres?.bills.find((b) => b.id === g.ref)?.toured.length ?? null, title: () => 'Take your bill to another state', how: () => 'Open the bill and pick a state. Members hear about it from home.', show: count },
  { id: 'pr-work', kinds: ['president'], clout: 2, link: 'map',
    offer: (s) => (workTip(s) ? { start: s.pres!.works.built.length, target: s.pres!.works.built.length + 1 } : null), now: (s) => s.pres?.works.built.length ?? null, title: () => 'Start a national project', how: () => 'Pick a state on the map and choose what to build there.', show: count },
  { id: 'pr-leader', kinds: ['president'], clout: 1, link: (g) => `nation:${g.ref}`,
    offer: (s) => { const w = pres(s)?.world, l = NATION_KEYS.filter((k) => w && w.nations[k]!.tie < 0.45 && w.nations[k]!.tie > -0.3); if (!l.length) return null; const id = pick(s.rng, 'goals', l), t = w!.nations[id]!.tie; return { ref: id, start: t, target: t + 0.08 }; }, now: (s, g) => s.pres?.world.nations[g.ref!]?.tie ?? null, title: (s, g) => `Win over ${s.pres?.world.nations[g.ref!]?.leader ?? 'a leader'} of ${NATION_US[g.ref!]?.the ?? 'a country'}`, how: () => 'Call twice, or go there once.', show: () => '' },
  { id: 'pr-talks', kinds: ['president'], clout: 2, link: 'world',
    offer: (s) => { const n = pacts(s); return { start: n, target: n + 1 }; }, now: pacts, title: () => 'Sign a deal abroad', how: () => 'Open talks with a country that wants what you want, press them each week, then sign.', show: count },
  { id: 'pr-group', kinds: ['president'], clout: 1, link: (g) => `pres-bloc:${g.ref}`,
    offer: (s) => { const l = [...(pres(s)?.blocs ?? [])].filter((b) => b.tie < 0.4).sort((a, b) => b.seats - a.seats).slice(0, 6); if (!l.length) return null; const b = pick(s.rng, 'goals', l); return { ref: b.id, start: b.tie, target: b.tie + 0.12 }; }, now: (s, g) => s.pres?.blocs.find((b) => b.id === g.ref)?.tie ?? null, title: (_s, g) => `Build trust with the ${BLOC[g.ref!] ? groupName({ id: g.ref! }) : 'group'}`, how: () => 'Two meetings spent listening usually do it.', show: () => '' },
];
export const GOAL: Record<string, Template> = Object.assign(Object.create(null), Object.fromEntries(TEMPLATES.map((t) => [t.id, t])));
/** Areas where many people live and a rival has the upper hand come first. */
const weight = (a: AreaState, g: number) => a.pop * (1.2 - g);

export function goalView(s: GameState, g: Goal) {
  const t = GOAL[g.template]!, now = t.now(s, g), done = g.status === 'met', n = done ? g.target : now ?? g.start, span = g.target - g.start;
  return { id: g.id, status: g.status, clout: t.clout, title: t.title(s, g), how: t.how(s, g), link: typeof t.link === 'string' ? t.link : t.link(g), progress: done ? 1 : clamp(span ? (n - g.start) / span : 0), text: t.show(n, g) ? `${t.show(n, g)[0]!.toUpperCase()}${t.show(n, g).slice(1)} now, ${t.show(g.target, g)} needed` : '' };
}
export const daysLeft = (s: GameState) => Math.max(0, s.goals.until - s.day);
const make = (t: Template, o: Offer): Goal => ({ id: `${t.id}:${o.ref ?? ''}`, template: t.id, ref: o.ref ?? null, start: o.start, target: o.target, status: 'open' });
/** Goals worth offering now that are not already on the list. */
function choose(s: GameState, street: boolean | null, avoid: string[]): Goal | null {
  const g = s.goals, used = g.items.map((x) => x.template), refs = g.items.map((x) => x.ref ?? ''), list = TEMPLATES.filter((t) => t.kinds.includes(g.kind!) && !used.includes(t.id) && (street === null || !!t.street === street));
  while (list.length) { const fresh = list.filter((t) => !avoid.includes(t.id)), t = pick(s.rng, 'goals', fresh.length ? fresh : list), o = t.offer(s, refs); if (o) return make(t, o); list.splice(list.indexOf(t), 1); }
  // Offices with few other duties get a second neighborhood.
  const o = GOAL.gain!.offer(s, refs); return o ? make(GOAL.gain!, o) : null;
}
function begin(s: GameState, kind: GoalKind | null) {
  const last = s.goals.items.map((x) => x.template); Object.assign(s.goals, { kind, opened: s.day, until: 0, mark: s.nextId, items: [], swapped: false, last }); const g = s.goals; if (!kind) return;
  const { y, m } = parts(s.day), first = (n: number) => toDay(y + Math.floor((m - 1 + n) / 12), ((m - 1 + n) % 12) + 1, 1); g.until = first(1) - s.day < 14 ? first(2) : first(1);
  const r = kind === 'race' ? s.race : null, vote = r ? (r.phase === 'primary' && r.primary !== null && s.day < r.primary ? r.primary : r.general) : null;
  // The last days before a vote belong to the vote.
  if (vote !== null && vote < g.until) { g.until = vote; if (vote - s.day < 14) { g.until = vote + 1; return; } }
  for (const street of [true, false, roll(s.rng, 'goals') < 0.3 ? null : false]) { const x = choose(s, street, last); if (x) g.items.push(x); }
}
/** Pays out any goal that has been reached. Safe to run as often as you like. */
export function checkGoals(s: GameState) {
  const g = s.goals; if (!g.kind || s.day >= g.until) return;
  for (const x of g.items) {
    if (x.status !== 'open') continue; const t = GOAL[x.template]!, n = t.now(s, x); if (n === null || n < x.target - 1e-9) continue;
    x.status = 'met'; g.met++; earn(s, t.clout); record(s, { kind: 'goal', title: `Goal met: ${t.title(s, x)}`, detail: `You earned ${t.clout} clout.` });
    if (g.items.length > 1 && g.items.every((z) => z.status === 'met')) { g.sweeps++; earn(s, SWEEP); }
  }
}
const earn = (s: GameState, n: number) => { s.powers.clout = Math.min(CLOUT_CAP, s.powers.clout + n); };
/** Runs once a day, after everything else that could move a goal. */
export function dailyGoals(s: GameState) { checkGoals(s); const kind = goalKind(s); if (kind !== s.goals.kind || (kind && s.day >= s.goals.until)) begin(s, kind); }
/** Trades one goal for another, once a month. */
export function swapGoal(s: GameState, id: string): string {
  const g = s.goals, i = g.items.findIndex((x) => x.id === id), old = g.items[i]; if (!old) throw new EngineError('not-found', 'That goal is no longer on your list.');
  if (old.status !== 'open') throw new EngineError('invalid', 'You already met that goal.'); if (g.swapped) throw new EngineError('limit', 'You can trade one goal a month.');
  const next = choose(s, null, [old.template]); if (!next || next.id === old.id) throw new EngineError('unavailable', 'There is nothing better to aim for right now.');
  g.items[i] = next; g.swapped = true; return `New goal: ${GOAL[next.template]!.title(s, next).replace(/^./, (c) => c.toLowerCase())}.`;
}
