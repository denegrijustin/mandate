import { describe, expect, it } from 'vitest';
import { campaign, days, office, refused } from '../helpers.ts';
import { metro, town, TOWNS } from '../town.ts';
import { must, playDays } from '../../src/engine/bot.ts';
import { BURNED, companies, crossDeal, dailyBackers, dealRequest, dealTemplate, keep, kindsHere, liveDeals, MAX_DEALS, newsFor, openAmount, promiseText, tie, tiesHere, whyNow } from '../../src/engine/backers.ts';
import { industriesFor, KIND, KINDS, PLEDGE, PLEDGES } from '../../src/engine/content/backers.ts';
import { reconcile } from '../../src/engine/core.ts';
import { checksum, fromText, toFile } from '../../src/engine/save.ts';
import { assistAll } from '../../src/engine/assist.ts';
import { createDaily, dailySpec } from '../../src/engine/daily.ts';
import { bigStory, findTies, makeAgenda } from '../../src/engine/agenda.ts';
import { STORIES } from '../../src/engine/content/stories.ts';
import type { Deal, GameState, Headline, OfficeId } from '../../src/engine/types.ts';

const balanced = (s: GameState) => Object.values(reconcile(s)).every((d) => d === 0);
/** Puts one offer on the table. */
const offered = (s: GameState, pledge = 'truck-route', backer = kindsHere(s).find((k) => KIND[k]!.pledges.includes(pledge)) ?? 'homes', amount = 10_000): GameState => { const n = structuredClone(s); n.backers.offers = [{ id: 'o1', backer, pledge, areaId: PLEDGE[pledge]!.area ? n.areas[0]!.id : null, amount, opened: n.day, expires: n.day + 14, pushed: false }]; return n; };
/** A mayor who owes a promise that falls due tomorrow. */
const owing = (pledge = 'truck-route', o: Partial<Deal> = {}, seed = 'owe'): GameState => { const s = structuredClone(office(seed)); s.backers.deals = [{ id: 'd1', backer: KINDS.find((k) => k.pledges.includes(pledge))?.id ?? 'club', pledge, areaId: PLEDGE[pledge]!.area ? s.areas[0]!.id : null, amount: 10_000, style: 'quiet', made: s.day - 200, raceId: 'old', call: s.day, stalled: false, status: 'open', ended: null, exposed: false, how: '', ...o }]; return s; };
const deal = (s: GameState) => s.backers.deals[0]!;
const answer = (s: GameState, choice: string) => { const p = dealRequest(s, deal(s))!; s = must(s, { type: 'proposal.modify', id: p.id, payload: { ...p.payload, choice } as never }); return must(s, { type: 'proposal.approve', id: p.id, rev: s.proposals[p.id]!.rev }); };
const until = (s: GameState, ok: (s: GameState) => boolean, max = 60) => { for (let i = 0; i < max && !ok(s); i++) s = days(s, 1); expect(ok(s)).toBe(true); return s; };

describe('local companies', () => {
  it('fit the place they are in', () => {
    const at = (n: string, st: string) => { const t = town(n, st); return industriesFor(st, t.lon, t.lat); };
    expect(at('Midland', 'TX')).toContain('oil'); expect(at('Detroit', 'MI')).toContain('autos'); expect(at('Las Vegas', 'NV')).toContain('casino'); expect(at('Napa', 'CA')).toContain('growers'); expect(kindsHere(campaign('ol'))).toContain('freight');
  });
  it('exist in every state, with every word filled in', () => {
    const seen = new Set<string>(); for (const [n, st, c] of TOWNS) { if (seen.has(st)) continue; seen.add(st); const s = campaign('all', { place: town(n, st, c), metro: metro(n, st, c) }), list = companies(s); expect(list.length).toBeGreaterThanOrEqual(6); expect(new Set(list.map((x) => x.name)).size).toBe(list.length); expect(new Set(list.map((x) => x.history)).size).toBe(list.length);
      for (const x of list) { expect(`${x.name}${x.about}${x.history}${x.from}${x.rep}`).not.toMatch(/[{}]|undefined/); for (const p of x.pledges) { const d = { id: 'd', backer: x.id, pledge: p, areaId: PLEDGE[p]!.area ? s.areas[0]!.id : null, amount: 1, style: 'quiet', made: s.day, raceId: '', call: null, stalled: false, status: 'called', ended: null, exposed: false, how: '' } as Deal; s.backers.deals = [d]; for (const kind of ['deal', 'story']) expect(JSON.stringify(dealTemplate(s, `${kind}:d`))).not.toMatch(/\{[a-z]+(:\d+)?\}|undefined/); expect(promiseText(s, d)).not.toMatch(/[{}]/); } } }
    expect(seen.size).toBe(51);
  }, 60_000);
  it('keep the same names for a whole career', () => { const a = campaign('x'), b = office('y'); expect(companies(a).map((c) => c.name)).toEqual(companies(b).map((c) => c.name)); });
  it('bring the state’s industries when you run for higher office', () => { const s = structuredClone(campaign('up')), low = kindsHere(s); s.race!.office = 'state-house'; expect(kindsHere(s)).toEqual(expect.arrayContaining(low)); });
  it('only name promises that exist', () => { for (const k of KINDS) { expect(k.pledges.length).toBeGreaterThan(0); for (const p of k.pledges) expect(PLEDGE[p]).toBeDefined(); } expect(new Set(PLEDGES.map((p) => p.id)).size).toBe(PLEDGES.length); });
});

describe('offers', () => {
  it('arrive in a race and never between races', () => { let s = campaign('come'), seen = 0; for (let i = 0; i < 60; i++) { s = days(s, 1); seen += s.backers.offers.length; } expect(seen).toBeGreaterThan(0); expect(days(office('none'), 60).backers.offers).toHaveLength(0); });
  it('pay in full in secret and less in the open', () => {
    const s = offered(campaign('pay')), was = s.finance.balances.campaign, quiet = must(s, { type: 'backer.accept', id: 'o1', style: 'quiet' }), open = must(s, { type: 'backer.accept', id: 'o1', style: 'open' });
    expect(quiet.finance.balances.campaign - was).toBe(10_000); expect(open.finance.balances.campaign - was).toBe(openAmount(10_000)); expect(deal(quiet).exposed).toBe(false); expect(deal(open).exposed).toBe(true); expect(open.race!.candidates[0]!.valence).toBeLessThan(quiet.race!.candidates[0]!.valence); expect(balanced(quiet) && balanced(open)).toBe(true); expect(refused(quiet, { type: 'backer.accept', id: 'o1', style: 'quiet' })).toBe('not-found');
  });
  it('stop at three promises a race', () => { let s = campaign('cap'); const id = s.race!.id; s = offered(s); s.backers.deals = Array.from({ length: MAX_DEALS }, (_, i) => ({ ...deal(owing()), id: `x${i}`, raceId: id, call: null })); expect(refused(s, { type: 'backer.accept', id: 'o1', style: 'quiet' })).toBe('limit'); });
  it('can be pushed once', () => { const ends = new Set<string>(); for (let i = 0; i < 24; i++) { const s = must(offered(campaign(`push${i}`)), { type: 'backer.push', id: 'o1' }), o = s.backers.offers[0]; ends.add(!o ? 'gone' : o.amount > 10_000 ? 'more' : 'same'); if (o) expect(refused(s, { type: 'backer.push', id: 'o1' })).toBe('limit'); } expect(ends).toEqual(new Set(['gone', 'more', 'same'])); });
  it('go to a rival after a public no, and not after a quiet one', () => { const s = offered(campaign('no')), funds = (x: GameState) => x.race!.candidates.filter((c) => !c.isPlayer).reduce((n, c) => n + c.funds, 0), loud = must(s, { type: 'backer.decline', id: 'o1', loud: true }), soft = must(s, { type: 'backer.decline', id: 'o1', loud: false }); expect(funds(loud)).toBeGreaterThan(funds(s)); expect(funds(soft)).toBe(funds(s)); expect(loud.race!.candidates[0]!.valence).toBeGreaterThan(s.race!.candidates[0]!.valence); });
  it('get bigger when your word is good', () => { const ask = (word: number) => { let n = 0; for (let i = 0; i < 12; i++) { const s = structuredClone(campaign(`w${i}`)); s.backers.word = word; s.backers.nextOffer = s.day; dailyBackers(s); n += s.backers.offers[0]?.amount ?? 0; } return n; }; expect(ask(90)).toBeGreaterThan(ask(10) * 1.5); });
  it('never come from a company you crossed', () => { const s = structuredClone(campaign('burn')), id = kindsHere(s)[0]!; s.backers.ties[id] = -1; expect(refused(s, { type: 'backer.meet', id })).toBe('unavailable'); expect(refused(s, { type: 'backer.meet', id: 'constructor' })).toBe('not-found'); });
  it('cost one meeting to go looking for', () => { const s = campaign('meet'), id = kindsHere(s)[0]!, n = must(s, { type: 'backer.meet', id }); expect(n.player.attention).toBe(s.player.attention - 1); expect(tie(n, id)).toBeGreaterThan(0); });
  it('stay out of the daily challenge', () => { const d = Array.from({ length: 30 }, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`).find((x) => dailySpec(x).kind === 'primary')!; let s = createDaily(d, town('Boise', 'ID'), metro('Boise', 'ID')); s = days(s, 30); expect(s.backers.offers).toHaveLength(0); expect(refused(s, { type: 'backer.meet', id: kindsHere(s)[0]! })).toBe('unavailable'); });
});

describe('promises come due', () => {
  it('for every promise, with a real answer each way', () => {
    for (const p of PLEDGES.filter((x) => x.id !== 'stadium')) for (const how of ['keep', 'cross']) { let s = days(owing(p.id), 1); expect(deal(s).status, p.id).toBe('called'); s = answer(s, how); s = until(s, (x) => liveDeals(x).length === 0, 90); expect(balanced(s), p.id).toBe(true); if (how === 'cross') expect(deal(s).status, p.id).toBe('broken'); else expect(['kept', 'broken'], p.id).toContain(deal(s).status); }
  }, 120_000);
  it('keeping your word warms them and lifts your name', () => { let s = answer(days(owing(), 1), 'keep'); s = until(s, (x) => deal(x).status !== 'called'); expect(deal(s).status).toBe('kept'); expect(s.backers.word).toBe(64); expect(tie(s, deal(s).backer)).toBeCloseTo(0.35); });
  it('asking for time works once', () => { let s = answer(days(owing(), 1), 'stall'); s = until(s, (x) => deal(x).stalled); expect(deal(s).status).toBe('open'); s.backers.deals[0]!.call = s.day; s = days(s, 1); const t = dealTemplate(s, 'deal:d1')!; expect(t.options.map((o) => o.id)).toEqual(['keep', 'cross']); });
  it('silence breaks a promise', () => { const s = until(days(owing(), 1), (x) => deal(x).status !== 'called', 40); expect(deal(s).status).toBe('broken'); expect(deal(s).how).toMatch(/deadline/); });
  it('no helper ever answers for you', () => { const s = structuredClone(owing()); s.assist = assistAll(true); const n = days(s, 10); expect(deal(n).status).toBe('called'); expect(dealRequest(n, deal(n))!.approval ?? null).toBeNull(); });
  it('another decision can break one', () => { const s = owing('tax-freeze'), n = structuredClone(s); n.backers.deals[0]!.call = n.day + 400; return import('../../src/engine/backers.ts').then(({ settleDecision }) => { settleDecision(n, 'budget', 'raise', 'x'); expect(deal(n).status).toBe('broken'); }); });
  it('leaving office breaks what you still owe', () => { const s = owing(); s.office = { ...s.office, id: 'resident' }; s.elected = null; dailyBackers(s); expect(deal(s).status).toBe('broken'); expect(deal(s).how).toMatch(/left office/); });
  it('losing the race settles the debt', () => { const s = owing('truck-route', { call: null }); s.office = { ...s.office, id: 'resident' }; dailyBackers(s); expect(deal(s).status).toBe('void'); expect(s.backers.word).toBe(50); });
  it('follow you to a higher office', () => { for (const id of ['council', 'state-house'] as OfficeId[]) { let s = owing(); s.office = { ...s.office, id }; s = days(s, 1); expect(deal(s).status).toBe('called'); s = until(answer(s, 'keep'), (x) => deal(x).status !== 'called', 90); expect(balanced(s)).toBe(true); } });
  it('waits for the real stadium talks while you are mayor', () => { const s = owing('stadium'); expect(s.metro.stadium!.stage).toBe('quiet'); dailyBackers(s); expect(deal(s).status).toBe('open'); expect(deal(s).call).toBeGreaterThan(s.day); const n = owing('stadium', { status: 'called' }); n.metro.stadium!.stage = 'settled'; dailyBackers(n); expect(deal(n).status).toBe('broken'); });
});

describe('the double-cross', () => {
  const crossed = (o: Partial<Deal> = {}, seed = 'owe', pledge = 'truck-route') => must(owing(pledge, o, seed), { type: 'deal.cross', id: 'd1' });
  it('keeps the money, ruins your word and makes an enemy', () => { const a = owing(), s = crossed(); expect(s.finance.balances.campaign).toBe(a.finance.balances.campaign); expect(deal(s).status).toBe('broken'); expect(s.backers.word).toBe(20); expect(tie(s, deal(s).backer)).toBeLessThan(BURNED); for (const k of kindsHere(s)) expect(tie(s, k)).toBeLessThan(0); expect(refused(s, { type: 'deal.cross', id: 'd1' })).toBe('stale'); });
  it('plans a rival’s money and one more blow', () => { for (const k of KINDS) { const s = crossed({ backer: k.id }, 'owe', k.pledges[0]!); expect(s.backers.fallout.map((f) => f.kind)).toContain('rival'); expect(s.backers.fallout).toHaveLength(2); } });
  it('hurts when each blow lands', () => { for (const kind of ['leak', 'jobs', 'council', 'ads'] as const) { const s = structuredClone(crossed()), n = structuredClone(s); n.backers.fallout = [{ id: 'f', deal: 'd1', kind, day: n.day }]; dailyBackers(n); expect(n.backers.fallout).toHaveLength(0); expect(n.history.length).toBeGreaterThan(s.history.length); if (kind === 'leak') expect(deal(n).exposed).toBe(true); if (kind === 'jobs') expect(n.areas.reduce((a, x) => a + x.jobs, 0)).toBeLessThan(s.areas.reduce((a, x) => a + x.jobs, 0)); if (kind === 'council') expect(n.council.reduce((a, x) => a + x.relationship, 0)).toBeLessThan(s.council.reduce((a, x) => a + x.relationship, 0)); expect(balanced(n)).toBe(true); } });
  it('pays for your opponent in the next race, however long that takes', () => { const s = structuredClone(campaign('later')); s.backers.deals = [{ ...deal(owing()), status: 'broken', made: s.day - 3000 }]; s.backers.fallout = [{ id: 'f', deal: 'd1', kind: 'rival', day: s.day - 2000 }]; const was = s.race!.candidates.filter((c) => !c.isPlayer).map((c) => c.funds); dailyBackers(s); expect(s.race!.candidates.filter((c) => !c.isPlayer).reduce((n, c, i) => n + c.funds - was[i]!, 0)).toBe(20_000); const o = structuredClone(office('wait')); o.backers.deals = [{ ...deal(owing()), status: 'broken' }]; o.backers.fallout = [{ id: 'f', deal: 'd1', kind: 'rival', day: o.day }]; dailyBackers(o); expect(o.backers.fallout).toHaveLength(1); });
  it('refuses once you have signed an answer', () => { const s = answer(days(owing(), 1), 'keep'); if (deal(s).status === 'called') expect(() => crossDeal(structuredClone(s), 'd1')).toThrow(/already signed/); });
  it('a kept secret can still come out, and the answers differ', () => { for (const choice of ['own', 'deny', 'rule']) { let s = structuredClone(owing()); keep(s, deal(s), null); s.backers.fallout = [{ id: 'f', deal: 'd1', kind: 'story', day: s.day }]; dailyBackers(s); const p = Object.values(s.proposals).find((x) => x.payload.kind === 'decision' && x.payload.templateId === 'story:d1')!; s = must(s, { type: 'proposal.modify', id: p.id, payload: { ...p.payload, choice } as never }); s = must(s, { type: 'proposal.approve', id: p.id, rev: s.proposals[p.id]!.rev }); s = days(s, 3); expect(deal(s).exposed).toBe(choice === 'own'); expect(balanced(s)).toBe(true); } });
});

describe('saves', () => {
  const back = (s: GameState) => fromText(JSON.stringify(toFile(s))).state;
  it('carry offers, promises and grudges', () => { const s = must(offered(owing()), { type: 'deal.cross', id: 'd1' }); expect(back(s).backers).toEqual(s.backers); });
  it('from 0.5.0 open with no debts', () => { const f = JSON.parse(JSON.stringify(toFile(office('old')))); delete f.state.backers; f.schema = 7; if ('schema' in f.state) f.state.schema = 7; f.checksum = checksum(f.state); const s = fromText(JSON.stringify(f)).state; expect(s.backers.deals).toEqual([]); expect(s.backers.word).toBe(50); expect(days(s, 3).day).toBe(s.day + 3); });
  it('with a broken promise list are refused', () => { for (const harm of [(s: GameState) => { deal(s).pledge = 'constructor'; }, (s: GameState) => { deal(s).backer = 'nobody'; }, (s: GameState) => { deal(s).amount = NaN; }, (s: GameState) => { deal(s).status = 'x' as never; }, (s: GameState) => { s.backers.fallout = [{ id: 'f', deal: 'none', kind: 'zap' as never, day: 1 }]; }]) { const s = owing(); harm(s); expect(() => back(s)).toThrow(); } });
  it('replay the same way', () => { const go = () => playDays(campaign('same'), 120, { deals: 'cross', projects: false }); expect(go().backers).toEqual(go().backers); });
});


describe('real local news', () => {
  const h = (title: string, i = 0): Headline => ({ title, url: `https://site${i}.example/${i}`, site: `site${i}.example`, date: '20261229' });
  const place = town('Boise', 'ID'), made = (...t: string[]) => makeAgenda(place, { at: 'December 29, 2026', headlines: { local: t.map(h), state: [], federal: [] } }), start = (...t: string[]) => campaign('news', { place, metro: metro('Boise', 'ID'), agenda: made(...t) });
  it('spots projects a company would pay for, and leaves the rest', () => {
    for (const [t, id] of [['City council weighs $575 million for football stadium', 'stadium'], ['County approves permit for data center', 'data'], ['Planners vote on 400-unit apartment complex', 'homes'], ['Residents oppose landfill expansion near creek', 'landfill'], ['Developer plans $70 million entertainment district', 'district'], ['Public hearing set on casino proposal downtown', 'casino'], ['Company to host meetings on transmission line route', 'line']] as const) expect(bigStory(t), t).toBe(id);
    for (const t of ['Tornado damages homes and power lines overnight', 'Quarterback signs new deal before home opener', 'Library hours may shrink next year', 'Man arrested near downtown stadium on Friday']) expect(bigStory(t), t).toBeNull();
  });
  it('takes the closest place first and one story of each kind', () => { const t = findTies([{ place: 'A', headlines: [h('A council weighs data center rules'), h('A board debates second data center', 1)] }, { place: 'B', headlines: [h('B voters approve stadium bond plan', 2), h('B delays data center vote', 3)] }]); expect(t.map((x) => [x.story, x.place])).toEqual([['data', 'A'], ['stadium', 'B']]); });
  it('brings in a company that the story is about', () => { const plain = start('Library hours may shrink in the spring'), s = start('Public hearing set on casino proposal near river'); expect(kindsHere(plain)).not.toContain('casino'); expect(kindsHere(s)).toContain('casino'); expect(kindsHere(s).slice(0, kindsHere(plain).length)).toEqual(kindsHere(plain)); expect(newsFor(s, 'gaming-floor')!.headline.title).toMatch(/casino/); });
  it('makes that company call first, about that', () => { let hits = 0; for (let i = 0; i < 20; i++) { const s = structuredClone(start('Public hearing set on casino proposal near river')); s.rng = structuredClone(campaign(`r${i}`).rng); s.backers.nextOffer = s.day; dailyBackers(s); if (s.backers.offers[0]?.backer === 'casino') { hits++; expect(s.backers.offers[0].pledge).toBe('gaming-floor'); expect(whyNow(s, 'gaming-floor')).toMatch(/Boise are already arguing about a casino/); } } expect(hits).toBeGreaterThan(3); });
  it('goes stale after two years', () => { const s = structuredClone(start('Public hearing set on casino proposal near river')); s.day += 800; expect(newsFor(s, 'gaming-floor')).toBeNull(); expect(kindsHere(s)).toContain('casino'); });
  it('reads the headlines an older career already saved', () => { const s = structuredClone(start('Council weighs rezoning for data center')); delete s.agenda!.ties; expect(tiesHere(s)[0]!.story).toBe('data'); expect(fromText(JSON.stringify(toFile(s))).state.agenda!.ties).toBeUndefined(); });
  it('survives a save, and refuses a damaged one', () => { const s = structuredClone(start('Council weighs rezoning for data center')); expect(fromText(JSON.stringify(toFile(s))).state.agenda).toEqual(s.agenda); s.agenda!.ties![0]!.headline.url = 'javascript:alert(1)'; expect(() => fromText(JSON.stringify(toFile(s)))).toThrow(); s.agenda!.ties![0]!.headline.url = 'https://a.example'; s.agenda!.ties![0]!.story = 'constructor'; expect(() => fromText(JSON.stringify(toFile(s)))).toThrow(); });
  it('points every story at a real promise its company makes', () => { for (const x of STORIES) { expect(KIND[x.kind], x.id).toBeDefined(); for (const p of x.pledges) expect(PLEDGE[p], x.id).toBeDefined(); expect(x.pledges.some((p) => KIND[x.kind]!.pledges.includes(p)), x.id).toBe(true); } });
});
