import type { RngState } from './rng.ts';
import type { Day } from './calendar.ts';
import type { PlaceSeed } from './place.ts';

/** Whole U.S. dollars. Every balance and ledger entry is an integer. */
export type Money = number;
export type CohortId = 'families' | 'renters' | 'trades' | 'professionals' | 'retirees';
export type IssueId = 'roads' | 'housing' | 'safety' | 'taxes' | 'growth' | 'parks' | 'storm' | 'transit';
export type SkillId = 'charisma' | 'trust' | 'negotiation' | 'administration' | 'crisis' | 'economics' | 'speaking' | 'endurance';
export type TraitId = 'competence' | 'integrity' | 'loyalty' | 'leadership' | 'communication' | 'experience' | 'crisis';
export type OfficeId = 'resident' | 'mayor' | 'council' | 'state-house' | 'state-senate' | 'governor' | 'us-house' | 'us-senate' | 'president';
export type UsOffice = 'us-house' | 'us-senate';
export type StateOffice = 'state-house' | 'state-senate';
export type Party = 'Democratic' | 'Republican' | 'Libertarian' | 'Independent';
export type Difficulty = 'civic' | 'politician' | 'statesman' | 'realism';
/** Tasks the player lets the game handle. The last four are standing approvals for real decisions. No preset turns them on. */
export type AssistId = 'week' | 'ads' | 'debates' | 'hiring' | 'spending' | 'council' | 'storms' | 'field' | 'metro' | 'answer' | 'hire' | 'budget' | 'repairs';
export type Assist = Record<AssistId, boolean>;
export type Funding = 'shoestring' | 'standard' | 'backed' | 'warchest';
/** Position on two axes, each from -1 to 1. tax: -1 keep taxes low, 1 invest more. growth: -1 preserve, 1 build. */
export type Position = { tax: number; growth: number };

export interface Player {
  name: string; age: number; hometown: string; portrait: number; education: string; profession: BackgroundId;
  family: string; party: Party; position: Position; priorities: IssueId[]; style: 'collaborative' | 'decisive' | 'analytical';
  ambition: 'local' | 'state' | 'national'; ethics: 'strict' | 'pragmatic';
  skills: Record<SkillId, number>; energy: number; stress: number;
  /** Meetings and interviews left this week. */
  attention: number;
}
export type BackgroundId = 'business' | 'healthcare' | 'teacher' | 'attorney' | 'veteran' | 'organizer';

export interface AreaState {
  id: string; pop: number; households: number; housing: number; jobs: number;
  roads: number; stormwater: number; parks: number; congestion: number; affordability: number; safety: number;
  turnout: number; cohorts: Record<CohortId, number>; lean: Position;
  /** Approval of the player, -1 to 1, by cohort. This is the true value. Views show an estimate. */
  approval: Record<CohortId, number>;
}
export interface Person {
  id: string; name: string; age: number; portrait: number; field: string; employer: string; bio: string; objective: string;
  traits: Record<TraitId, number>; ambition: number; confidence: number; ask: Money; floor: Money;
  conflict: string | null; conflictKnown: boolean; relationship: number; morale: number;
  status: 'available' | 'employed' | 'withdrawn' | 'elsewhere'; employment: { roleId: string; from: Day; to: Day | null }[];
}
export interface Seat { roleId: string; personId: string | null; salary: Money; since: Day | null; interim: boolean; pool: string[]; priority: HirePriority; rejected: string[] }
export type HirePriority = 'balance' | 'competence' | 'integrity' | 'loyalty' | 'experience' | 'cost';

export type ProposalStatus = 'draft' | 'staff-review' | 'pending' | 'approved' | 'external' | 'scheduled' | 'executing' | 'completed' | 'audited'
  | 'rejected' | 'deferred' | 'withdrawn' | 'expired' | 'blocked' | 'returned';
export type ProposalKind = 'appointment' | 'project' | 'emergency' | 'budget' | 'routine' | 'decision' | 'metro';
export type RoutineCategory = 'grants' | 'studies' | 'events';
export type Payload =
  | { kind: 'appointment'; roleId: string; personId: string; salary: Money; interim: boolean }
  | { kind: 'project'; terms: ProjectTerms }
  | { kind: 'emergency'; stormId: string; amount: Money; source: 'reserves' | 'bonds' }
  | { kind: 'budget'; draft: BudgetDraft }
  | { kind: 'routine'; category: RoutineCategory; vendor: string; amount: Money; risk: number; areaId: string | null; pledgeTo: string | null }
  | { kind: 'decision'; templateId: string; choice: string | null; areaId: string | null }
  | { kind: 'metro'; act: 'bid'; prizeId: string; offer: Offer }
  | { kind: 'metro'; act: 'join'; compactId: string; measure: MeasureId }
  | { kind: 'metro'; act: 'stadium'; terms: StadiumTerms };
export interface Approval { rev: number; hash: number; actor: string; authority: string; scope: string; day: Day; reason: string }
export interface Proposal {
  id: string; rev: number; kind: ProposalKind; title: string; summary: string; ownerId: string; created: Day; due: Day | null; status: ProposalStatus;
  payload: Payload; oneTime: Money; annual: Money; source: string; areaIds: string[];
  recommendation: string; dissent: string[]; evidence: string[]; risks: string[]; ifNothing: string; urgent: boolean; tagged: boolean;
  approval: Approval | null; external: { body: string; day: Day; vote: RollCall | null } | null; startDay: Day | null;
  /** Set once when execution commits. A second execution with the same key is refused. */
  executionKey: string | null; causeId: string | null; log: { day: Day; status: ProposalStatus; note: string }[];
}
export interface RollCall { yes: number; no: number; needed: number; passed: boolean; votes: { memberId: string; aye: boolean; reason: string; pivotal: boolean }[] }
export interface AuditEntry { id: string; day: Day; proposalId: string; rev: number; hash: number; action: string; actor: string; authority: string; note: string }
export interface DelegationPolicy { id: string; category: RoutineCategory; mode: 'personal' | 'recommend' | 'delegate'; perItem: Money; per90Days: Money; maxRisk: number; expires: Day; createdBy: string }

export interface CouncilMember {
  id: string; name: string; seat: string; ward: number | null; position: Position; safety: number; neighborhoods: number;
  relationship: number; nextElection: number; portrait: number; commitments: Record<string, number>; bio: string;
}
export type DeptId = 'police' | 'fire' | 'streets' | 'parks' | 'planning' | 'emergency' | 'general' | 'transfers';
export interface BudgetDraft { fy: number; mill: number; depts: Record<DeptId, Money> }
export type AccountId = 'general' | 'capital' | 'office' | 'campaign' | 'personal';
export interface LedgerEntry { id: string; day: Day; account: AccountId; amount: Money; label: string; causeId: string | null }
export interface Debt { id: string; label: string; principal: Money; original: Money; rate: number; annualPayment: Money; issued: Day; causeId: string | null }
export interface Finance {
  balances: Record<AccountId, Money>; opening: Record<AccountId, Money>; ledger: LedgerEntry[]; debts: Debt[]; budget: BudgetDraft;
  adopted: { fy: number; draft: BudgetDraft } | null; revenueBase: { property: Money; sales: Money; other: Money };
  years: { fy: number; revenue: Money; expense: Money; debtService: Money; endReserves: Money }[]; ytd: { revenue: Money; expense: Money; debtService: Money };
}
export interface Economy { growth: number; inflation: number; interest: number; unemployment: number; salesIndex: number; valueIndex: number; costIndex: number; confidence: number; history: { day: Day; growth: number; unemployment: number; inflation: number }[] }

export type Financing = 'bonds' | 'tif' | 'cash';
export interface ProjectTerms { template: string; site: string; scope: number; cityShare: number; financing: Financing; community: number }
export interface Project {
  id: string; name: string; terms: ProjectTerms; stage: 'negotiation' | 'council' | 'design' | 'construction' | 'open' | 'failed';
  rounds: number; patience: number; partner: string; lastReply: string; counter: ProjectTerms | null; agreed: boolean; proposalId: string | null;
  budget: Money; cityBudget: Money; spent: Money; citySpent: Money; progress: number; months: number; forecast: { cost: Money; months: number; jobs: number; homes: number; riders: number };
  started: Day | null; opened: Day | null; overrun: number; debtId: string | null; areaIds: string[]; actual: { jobs: number; homes: number; riders: number } | null; log: { day: Day; text: string }[];
}
export interface Storm {
  id: string; day: Day; kind: string; severity: number; areas: { id: string; damage: Money; repaired: number; homes: number; outage: number }[];
  injuries: number; responseHours: number; readiness: number; stage: 'response' | 'recovery' | 'closed'; actions: string[]; damage: Money; avoided: Money; funded: Money; proposalId: string | null; report: string[];
}

export type CampaignActionType = 'doors' | 'calls' | 'townhall' | 'press' | 'debate-prep' | 'endorsement' | 'volunteers' | 'rest';
export interface CampaignAction { type: CampaignActionType; areaId?: string; orgId?: string }
export interface Candidate {
  id: string; name: string; portrait: number; isPlayer: boolean; party: Party; position: Position; priorities: IssueId[]; bio: string; funds: Money; valence: number;
  known: Record<string, number>; persuasion: Record<string, number>; endorsements: string[]; strategy: 'ground' | 'money' | 'media'; volunteers: number; lastMove: string; eliminated: boolean; formerAideId: string | null; stances?: Record<string, string>;
  /** Where they are on the live map, and where they go next Monday. */ at?: string; next?: string;
}
export interface Race {
  id: string; office: OfficeId; title: string; year: number; phase: 'primary' | 'general'; primary: Day | null; general: Day; candidates: Candidate[];
  areaIds: string[]; nonpartisan: boolean; debates: { day: Day; done: boolean }[]; prep: number; plan: CampaignAction[]; adSpend: { areaId: string | 'all'; weekly: Money };
  orgs: { id: string; relations: Record<string, number>; decides: Day; choice: string | null }[]; polls: Poll[]; promises: IssueId[]; log: { day: Day; text: string }[];
}
export interface Poll { id: string; day: Day; field: string; sample: number; margin: number; shares: Record<string, number>; undecided: number; byArea: Record<string, Record<string, number>>; source: string }
export interface PrecinctResult { id: string; areaId: string; votes: Record<string, number>; ballots: number; reportAt: number; advance: Record<string, number> }
export interface ElectionNight {
  raceId: string; office: OfficeId; title: string; kind: 'primary' | 'general'; day: Day; minute: number; end: number; registered: number;
  precincts: PrecinctResult[]; candidateIds: string[]; names: Record<string, string>; calledFor: string | null; calledAt: number | null; speech: 'none' | 'victory' | 'concession'; finished: boolean;
}
export interface ElectionRecord {
  raceId: string; office: OfficeId; title: string; kind: 'primary' | 'general'; day: Day; totals: { id: string; name: string; votes: number }[]; byArea: Record<string, Record<string, number>>;
  turnout: number; registered: number; ballots: number; winnerIds: string[]; playerRan: boolean; certified: Day | null; recount: string | null;
}

export interface HistoryEvent { id: string; day: Day; kind: string; title: string; detail: string; causes: string[]; areaIds: string[]; money: Money; importance: 1 | 2 | 3 }
export interface OpinionShift { day: Day; label: string; delta: number; areaId: string | null; causeId: string | null }
export interface NewsItem { id: string; day: Day; outlet: string; headline: string; body: string; causeId: string | null; areaIds: string[] }
/** One headline kept from the start-of-career search. MANDATE did not write it and links to the source. */
export interface Headline { title: string; url: string; site: string; date: string }
export interface AgendaItem { theme: string; level: 'local' | 'state' | 'federal'; weight: number; count: number; sources: Headline[]; /** False for a general concern that did not come from the search. */ live: boolean }
/** A real local story that brings a company to the table. `place` is the town or county it is about. */
export interface LocalTie { story: string; place: string; headline: Headline }
export interface Agenda { searched: string | null; items: AgendaItem[]; surfaced: string[]; /** Missing in careers begun before 0.6.1. */ ties?: LocalTie[] }
export interface Interrupt { id: string; day: Day; level: 'urgent' | 'election' | 'emergency' | 'expiring' | 'result' | 'notice' | 'auto' | 'moment'; title: string; detail: string; link: string | null }
export interface PromiseRecord { id: string; issue: IssueId; text: string; made: Day; due: Day | null; start: number; status: 'open' | 'kept' | 'broken'; to: string }
export interface Pending { day: Day; type: 'opinion' | 'area' | 'news' | 'event'; areaId: string | null; amount: number; label: string; causeId: string | null; key?: string; cohorts?: Partial<Record<CohortId, number>> }

export type OrderType = 'canvass' | 'rally' | 'hold' | 'scout';
/** One piece on the live map. `to` is set while it travels. */
export interface Unit { id: string; kind: 'you' | 'crew' | 'aide'; name: string; at: string; to: string | null; left: Day | null; arrives: Day | null; order: OrderType | 'answer' | 'away' | null; until: Day | null; /** The player gave this order, so helpers leave it alone. */ mine: boolean }
/** The opponent who works against you between elections. */
export interface Rival { id: string; name: string; portrait: number; party: Party; bio: string; at: string; next: string; note: string; truce: Day; asked: Day; courting: string | null; courtedOn: Day }
export interface Moment { id: string; template: string; areaId: string; /** The neighboring city, for metro moments. */ cityId?: string; rival: string; opened: Day; expires: Day; status: 'open' | 'going' | 'won' | 'lost' | 'lapsed'; choice: string | null; result: string; auto: boolean }
export interface Pulse { id: string; day: Day; areaId: string; tone: 'good' | 'bad' | 'plain'; text: string }
export interface Field { ground: Record<string, number>; tired: Record<string, number>; units: Unit[]; rival: Rival | null; scouted: Day; moments: Moment[]; lastMoment: Day; log: Pulse[] }

/** Metro government. `home` always means your own city. */
export type MayorStyle = 'builder' | 'guardian' | 'dealmaker' | 'showman';
export type WantId = 'land' | 'taxes' | 'workers' | 'roads' | 'living';
export type MeasureId = 'crews' | 'watershed' | 'transit' | 'housing' | 'truce' | 'sports';
/** The fixed facts of a real neighboring town. */
export interface MetroTown { id: string; name: string; label: string; state: string; county: string; pop: number; lon: number; lat: number; shape: string[] }
/** The moving parts of a neighboring city. Marks run 0 to 100 and are what employers compare. */
export interface MetroCity { id: string; mayor: string; portrait: number; style: MayorStyle; /** How they feel about you, -1 to 1. */ tie: number; pop: number; jobs: number; marks: Record<WantId, number>; /** You promised to vote for the next idea they bring. */ owed: boolean; scouted: Day; note: string }
export type TripTask = 'visit' | 'court' | 'scout';
export interface Trip { unitId: string; cityId: string; task: TripTask; prizeId: string | null; left: Day; arrives: Day; until: Day; done: boolean }
export interface Offer { amount: Money; clawback: boolean; areaId: string; partner: string | null }
/** An employer choosing a home. `at` is where their people can be met. */
export interface Prize { id: string; template: string; name: string; at: string; moving: boolean; jobs: number; ask: Money; opened: Day; closes: Day; bids: Record<string, Money>; /** Your live offer, once authorized. */ offer: Offer | null; held: Money; proposalId: string | null; visits: number; passed: boolean; status: 'open' | 'won' | 'lost' | 'gone'; winner: string | null; check: Day | null; actual: number | null; result: string }
export interface MayorVote { cityId: string; aye: boolean; weight: number; reason: string }
export interface Table { measure: MeasureId; sponsor: string; opened: Day; day: Day; lobby: Record<string, number>; vote: boolean | null }
export interface MetroResult { measure: MeasureId; day: Day; yes: number; no: number; passed: boolean; votes: MayorVote[] }
export interface Compact { id: string; measure: MeasureId; since: Day; until: Day; members: string[]; joined: boolean; settled: boolean; annual: Money; proposalId: string | null; opened: boolean }
export interface StadiumTerms { host: string; publicShare: number; years: number; upkeep: 'team' | 'public'; rights: 'team' | 'city' }
export interface Stadium { team: string; home: string; cost: Money; leaseEnds: Day; talks: Day; decides: Day; stage: 'quiet' | 'talks' | 'building' | 'open' | 'settled'; hosts: string[]; rivalShare: number; terms: StadiumTerms | null; agreed: boolean; counter: StadiumTerms | null; patience: number; reply: string; proposalId: string | null; authorized: boolean; visits: number; winner: string | null; progress: number; note: string }
export interface MetroNote { id: string; day: Day; cityId: string; tone: 'good' | 'bad' | 'plain'; text: string }
export interface Metro { towns: MetroTown[]; lines: string[]; cities: MetroCity[]; trips: Trip[]; prizes: Prize[]; nextPrize: Day; table: Table | null; meets: Day; results: MetroResult[]; compacts: Compact[]; chair: string; running: boolean; stadium: Stadium | null; log: MetroNote[] }

export type GoalKind = 'race' | Exclude<OfficeId, 'resident'>;
export interface Goal { id: string; template: string; /** The area, person, city or employer it is about. */ ref: string | null; start: number; target: number; status: 'open' | 'met' }
/** This month's goals. `mark` is the next ID when they were set, so anything numbered from there on is new. */
export interface Goals { kind: GoalKind | null; opened: Day; until: Day; mark: number; items: Goal[]; swapped: boolean; last: string[]; met: number; sweeps: number }
export type PowerId = 'work-floor' | 'line' | 'push' | 'donors' | 'answer' | 'open-door' | 'colleague' | 'address' | 'fix-week' | 'favor' | 'convene' | 'grant' | 'pulpit' | 'mansion' | 'order' | 'sunday' | 'casework' | 'hold' | 'delegation' | 'oval' | 'retreat' | 'hotline';
export interface Powers { clout: number; held: (Exclude<OfficeId, 'resident'> | 'chair')[]; used: Partial<Record<PowerId, Day>> }
/** The statehouse. Lawmakers act in groups, so you bargain with a dozen of them and never with 125 people. */
export type CommitteeId = 'money' | 'schools' | 'safety' | 'roads' | 'homes';
export type ExtraId = 'phase' | 'sunset' | 'towns' | 'cap';
export type AskId = 'roads' | 'schools' | 'drains' | 'safety' | 'buses' | 'cash';
export type PressId = 'quiet' | 'trade' | 'public';
export interface Bloc { id: string; seats: number; leader: string; portrait: number; /** How they feel about you, -1 to 1. */ tie: number; /** You promised to vote for the next bill they bring. */ owed: boolean }
export interface Tally { yes: number; no: number; needed: number; passed: boolean; rows: { id: string; yes: number; no: number }[] }
/** A bill that carries your name. `moved` is what your bargaining has added with each group. */
export interface Bill { id: string; theme: string; approach: string; extras: ExtraId[]; /** A group from the other party that shares the credit. */ partner: string | null; filed: Day; stage: 'committee' | 'floor' | 'other' | 'governor' | 'law' | 'dead'; day: Day; moved: Record<string, number>; met: Record<string, number>; push: { other: number; governor: number }; tally: Tally | null; note: string }
/** Someone else's bill, up for a vote. `aye` is null until you decide. */
export interface FloorVote { id: string; theme: string; approach: string; sponsor: string; opened: Day; day: Day; aye: boolean | null; owed: boolean; tally: Tally | null }
export interface StateBudget { year: number; day: Day; ask: AskId | null; press: PressId | null; areaId: string | null; won: boolean | null; paid: boolean; note: string }
export interface Law { theme: string; approach: string; day: Day; chamber: StateOffice }
export interface Capitol {
  chamber: StateOffice; /** False once you leave. The record stays. */ seated: boolean; majority: 'Democratic' | 'Republican'; blocs: Bloc[]; governor: { name: string; portrait: number; party: 'Democratic' | 'Republican'; position: Position; tie: number };
  opens: Day; closes: Day; committee: CommitteeId | null; terms: number; filed: number; bills: Bill[]; votes: FloorVote[]; nextVote: Day; budget: StateBudget | null; laws: Law[]; /** Days served in each chamber, for term limits. */ served: Record<StateOffice, number>; heir: string | null; log: Pulse[];
}
/** The governor's office. Regions stand in for neighborhoods, and lawmakers of both chambers vote in the same groups. */
export type PostId = 'money' | 'schools' | 'health' | 'roads' | 'safety' | 'jobs';
export type ServiceId = 'schools' | 'health' | 'roads' | 'safety';
export type DisasterCall = 'declare' | 'aid' | 'speak';
export interface Secretary { id: string; name: string; portrait: number; kind: 'expert' | 'ally' | 'bridge'; party: 'Democratic' | 'Republican'; skill: number; bio: string }
/** One cabinet job. `named` waits for the Senate to vote on `day`. */
export interface Post { holder: Secretary | null; slate: Secretary[]; named: { id: string; day: Day } | null }
export interface StateBloc extends Bloc { house: number; senate: number }
/** What you have done to win votes for a plan or a budget. */
export interface Push { moved: Record<string, number>; met: Record<string, number> }
export interface TwoTally { house: Tally | null; senate: Tally | null }
export interface StatePlan extends Push { id: string; theme: string; approach: string; extras: ExtraId[]; filed: Day; day: Day; stage: 'talks' | 'law' | 'dead'; toured: string[]; tally: TwoTally | null; note: string }
export interface StateBook extends Push { year: number; levels: Record<ServiceId, number>; tax: number; stage: 'draft' | 'sent' | 'law' | 'theirs'; day: Day; tally: TwoTally | null; note: string }
/** A bill lawmakers passed. `call` is your answer. An override needs a set share of each chamber. */
export interface DeskBill { id: string; theme: string; approach: string; sponsor: string; opened: Day; day: Day; owed: boolean; tally: TwoTally; call: 'sign' | 'veto' | 'pass' | null; result: 'law' | 'stopped' | 'overridden' | null; note: string }
export interface Disaster { id: string; day: Day; kind: string; severity: number; hits: { id: string; need: number; crews: number; homes: number }[]; crews: number; calls: DisasterCall[]; aid: { day: Day; won: boolean | null } | null; cost: Money; share: number | null; stage: 'response' | 'rebuild' | 'closed'; ends: Day; note: string }
export interface Governorship {
  regions: AreaState[]; /** False until sworn in and after you leave. The record stays. */ seated: boolean; /** Terms in a row, and in all. */ row: number; terms: number; left: Day | null; blocs: StateBloc[]; majority: { house: 'Democratic' | 'Republican' | null; senate: 'Democratic' | 'Republican' };
  posts: Record<PostId, Post>; marks: Record<ServiceId, number>; ready: number; reserve: Money; levels: Record<ServiceId, number>; tax: number; book: StateBook | null; plan: StatePlan | null; plans: number; desk: DeskBill[]; nextBill: Day; opens: Day; closes: Day;
  disaster: Disaster | null; past: { kind: string; day: Day; note: string }[]; laws: { theme: string; approach: string; day: Day; mine: boolean }[]; /** Voters have chosen new lawmakers, who arrive when the session opens. */ fresh: boolean; vetoes: number; log: Pulse[];
  /** State buildings, two sites a region. Each year has its own money to place. */ works: { built: Building[]; year: number; left: Money; extra: boolean; ask: StateAsk | null; nextAsk: Day };
}
/** A region that wants something built. */
export interface StateAsk { areaId: string; kind: string; opened: Day; due: Day }
/** Congress. The same kind of groups as at the statehouse, with a home that stays on the map. */
export type BlocId = string;
export type PanelId = 'money' | 'health' | 'works' | 'trade' | 'justice' | 'defense';
export type RhythmId = 'washington' | 'split' | 'home';
export type HearingWay = 'facts' | 'press' | 'listen';
export interface UsBill extends Push { id: string; theme: string; approach: string; extras: ExtraId[]; partner: string | null; filed: Day; stage: 'committee' | 'floor' | 'other' | 'president' | 'law' | 'dead'; day: Day; asks: { other: number; president: number }; tally: Tally | null; note: string }
/** `lift` is what leaders have already lined up. `there` means you promised to be on the floor. */
export interface UsVote { id: string; theme: string; approach: string; sponsor: string; opened: Day; day: Day; lift: number; aye: boolean | null; owed: boolean; there: boolean; held: 'won' | 'lost' | null; tally: Tally | null; note: string }
export interface Hearing { id: string; topic: string; witness: string; portrait: number; opened: Day; day: Day; rounds: { tell: string; way: HearingWay | null }[] }
/** The yearly spending bill. Money for projects at home rides on it. */
export interface SpendingBill { year: number; day: Day; press: PressId | null; stage: 'open' | 'shut' | 'done'; since: Day | null; stand: 'deal' | 'fight' | null; share: number | null; note: string }
export interface Congress {
  chamber: UsOffice; seated: boolean; /** Regions you answer to. */ district: string[]; blocs: StateBloc[]; majority: { house: 'Democratic' | 'Republican'; senate: 'Democratic' | 'Republican' };
  /** How the president feels about you, and who that was. */ president: { name: string; tie: number }; panel: PanelId | null; rank: number; /** 0 to 100: standing with your party, how close people at home feel to you, and how well the country knows you. */ party: number; touch: number; name: number; rhythm: RhythmId;
  terms: number; served: Record<UsOffice, number>; filed: number; bills: UsBill[]; votes: UsVote[]; nextVote: Day; missed: number; holds: number; /** Votes you cast for higher taxes. */ taxed: number; spending: SpendingBill | null; hearing: Hearing | null; nextHearing: Day; hearings: number; laws: { theme: string; approach: string; day: Day; mine: boolean }[];
  works: { built: Building[]; left: Money; ask: StateAsk | null; nextAsk: Day }; log: Pulse[];
}
export type DealStyle = 'quiet' | 'open';
/** Campaign money from a local company, in return for a promise. */
export interface BackerOffer { id: string; backer: string; pledge: string; areaId: string | null; amount: Money; opened: Day; expires: Day; pushed: boolean }
/** A promise made for money. `call` is the day they come to collect, once you hold office. */
export interface Deal { id: string; backer: string; pledge: string; areaId: string | null; amount: Money; style: DealStyle; made: Day; raceId: string; call: Day | null; stalled: boolean; status: 'open' | 'called' | 'kept' | 'broken' | 'void'; ended: Day | null; /** Voters know about it. */ exposed: boolean; how: string }
export interface Fallout { id: string; deal: string; kind: 'found' | 'story' | 'proof' | 'rival' | 'leak' | 'jobs' | 'council' | 'ads'; day: Day }
/** `word` is how far companies trust your promises, 0 to 100. */
export interface Backers { word: number; ties: Record<string, number>; offers: BackerOffer[]; deals: Deal[]; fallout: Fallout[]; nextOffer: Day }
/** The people who stay with you for a whole career. `bond` runs from -1 to 1. */
export type CastRole = 'aide' | 'rival' | 'reporter';
export interface CastMember { role: CastRole; name: string; portrait: number; /** Age on the first day. */ age: number; bond: number; job: string; /** 'gone' has left public life for good. */ place: 'near' | 'away' | 'gone'; since: Day; /** Who held the part before. */ before?: string }
/** What you did on the night before the race. */
export interface OpeningPick { podium: 'memo' | 'trap' | 'people'; hall: 'purse' | 'neighbors' | 'deal'; quote: 'fight' | 'serve' | 'dare' }
export interface CastMemory { id: string; day: Day; who: CastRole; key: string; text: string; tone: 'good' | 'bad' | 'plain' }
export interface CastScene { id: string; template: string; opened: Day; expires: Day; status: 'open' | 'done' | 'lapsed'; choice: string | null; result: string }
export interface CastLine { id: string; day: Day; who: CastRole; text: string }
/** `facts` lists every scene seen and choice made. `mark` and `counted` say how much of the record they have already reacted to. */
export interface Story { cast: Record<CastRole, CastMember>; opening: OpeningPick | null; /** The part of town whose community center you stood up for. */ center?: string; facts: string[]; memories: CastMemory[]; scenes: CastScene[]; lines: CastLine[]; next: Day; mark: number; counted: number; calls: Partial<Record<CastRole, Day>> }
export type ChallengeKind = 'primary' | 'hundred';
export type TwistId = 'broke' | 'tough' | 'late' | 'tired' | 'cold' | 'doubt' | 'storm' | 'rival';
export interface Challenge { date: string; kind: ChallengeKind; twist: TwistId; end: Day; result: { score: number; parts: { label: string; points: number; of: number }[] } | null }

export type FactionId = 'main' | 'trades' | 'porch' | 'greens' | 'wallet' | 'heritage';
export type OrderId = 'trucks' | 'freebus' | 'permits' | 'quiet' | 'nights' | 'trees' | 'pause' | 'patrol' | 'books' | 'local' | 'match' | 'charter';
export type NameChoice = 'you' | 'local' | 'sponsor';
/** One thing you put up in town. `opens` is the day it is finished, or the day its current addition is. */
export interface Building { id: string; kind: string; areaId: string; slot: number; level: number; started: Day; opens: Day; open: boolean; cost: Money; /** What it is called, once you choose. */ named: string | null }
/** Something a group wants from you. An answered one waits until it is done or the day passes. */
export interface Ask { id: string; who: FactionId; want: 'build' | 'sign' | 'stop'; ref: string; areaId: string | null; opened: Day; due: Day; promised: boolean }
export interface TownPledge { building: string; areaId: string; made: Day; /** Set on the day you take office. */ due: Day | null }
export interface Town { built: Building[]; orders: { id: OrderId; since: Day }[]; mood: Record<FactionId, number>; ask: Ask | null; nextAsk: Day; pledges: TownPledge[]; /** Money the council lets you place without a vote, renewed each January and with each new office. */ fund: { key: string; left: Money; extra: boolean }; kept: number; broken: number }

/** A state's result on a primary night. */
export interface StateTally { shares: Record<string, number>; delegates: Record<string, number>; winner: string }
export interface Contest { day: Day; name: string; states: Record<string, StateTally> }
export interface RunMate { id: string; kind: string; name: string; portrait: number; state: string; /** Never shown. Only a check into their past hints at it. */ risk: number; checks: number; found: string | null }
export interface RunDebate { day: Day; kind: 'primary' | 'general'; foe: string; rounds: { opening: string; way: string | null; hit: boolean | null }[]; done: boolean; note: string }
/** People who decide when nobody has a majority: another candidate's delegates, or states in the House. */
export interface RunGroup { id: string; name: string; leader: string; votes: number; tie: number; ask: string; met: number; promised: boolean }
export type RunStage = 'early' | 'primaries' | 'mate' | 'floor' | 'general' | 'count' | 'house' | 'won' | 'lost';
export interface Run {
  year: number; party: Party; stage: RunStage; filed: Day; /** Other party's nominee, waiting for the fall. */ foe: Candidate | null; /** Your party's nominee after you lost or left. */ beat: Candidate | null; clinched: Day | null;
  delegates: Record<string, number>; contests: Contest[]; momentum: Record<string, number>; /** Rivals who left, and whom they back. */ gone: { id: string; day: Day; backs: string | null; asked: Day }[];
  offices: Record<string, number>; targets: string[]; weekly: Money; rhythm: string; leaders: Record<string, { by: string | null; work: number }>; /** Independents only: signatures gathered toward each state's ballot, 0 to 1. */ ballots: Record<string, number> | null;
  mates: RunMate[]; mate: RunMate | null; speech: string | null; scandal: Day | null; debates: RunDebate[]; owed: { who: string; job: string; day: Day }[]; groups: RunGroup[]; dinners: number;
  electors: Record<string, number> | null; winners: Record<string, string>; popular: Record<string, number>; winner: string | null; note: string; calls: Record<string, { to: string; at: number }>;
}
/** The presidency. Lines are what Washington spends money on, and how well each is going, 0 to 100. */
export type PresLine = 'health' | 'schools' | 'defense' | 'justice' | 'science';
export type PresPostId = 'state' | 'treasury' | 'defense' | 'justice' | 'un' | 'homeland';
export type PresRhythm = 'desk' | 'road' | 'hill' | 'world';
export type ViceTask = 'senate' | 'road' | 'abroad' | 'rest';
export interface Aide { id: string; name: string; portrait: number; kind: 'expert' | 'ally' | 'bridge' | 'promised'; party: Party; skill: number; bio: string }
/** `owed` is the person you promised this job to during the campaign. */
export interface PresPost { holder: Aide | null; slate: Aide[]; named: { id: string; day: Day } | null; owed: string | null; trouble: string | null }
/** A bill of yours, moving through the House and then the Senate. */
export interface PresBill extends Push { id: string; theme: string; approach: string; extras: ExtraId[]; partner: string | null; filed: Day; day: Day; stage: 'house' | 'senate' | 'law' | 'dead'; toured: string[]; tally: TwoTally; note: string }
/** A bill Congress wrote and sent to you. */
export interface PresMail { id: string; theme: string; approach: string; sponsor: string; opened: Day; day: Day; call: 'sign' | 'veto' | 'pass' | null; result: 'law' | 'stopped' | 'override' | null; tally: TwoTally | null }
export interface PresOrder { id: string; signed: Day; ruling: Day | null; status: 'live' | 'safe' | 'struck' | 'pulled' }
export interface Justice { id: string; name: string; portrait: number; age: number; position: Position; mine: boolean; skill: number }
export interface PresBook extends Push { year: number; levels: Record<PresLine, number>; tax: number; stage: 'draft' | 'sent' | 'law' | 'stuck'; day: Day; tally: TwoTally | null; note: string }
export interface PresStorm { id: string; kind: string; hits: { id: string; need: number; crews: number }[]; crews: number; started: Day; ends: Day; calls: string[]; stage: 'response' | 'over'; score: number; fund: number | null }
export type DealKind = 'trade' | 'security' | 'science';
export interface NationState { leader: string; portrait: number; style: string; since: Day; tie: number; calm: number; /** 0 none, 1 some, 2 steep. */ tariff: number; theirs: number; sanction: boolean; aid: boolean; deals: DealKind[]; talk: { deal: DealKind; at: number; day: Day } | null; met: Day; visits: number }
/** `heat` is danger, or suffering in a disaster. `will` is how far the other side is from giving way, or how much help is still needed. */
export interface Crisis { id: string; template: string; nation: string; second: string | null; heat: number; will: number; opened: Day; next: Day; used: string[]; last: string[]; proof: number; suspect: string | null; truth: string | null; blamed: string | null; stage: 'open' | 'over'; result: string; good: boolean | null }
/** Troops abroad against an armed group. Never against a country. */
export interface Mission { id: string; nation: string; since: Day; size: number; progress: number; hurt: number; cost: Money; vote: 'none' | 'asked' | 'yes' | 'no'; day: Day | null }
export interface WorldAsk { id: string; nation: string; template: string; opened: Day; due: Day }
export interface World { nations: Record<string, NationState>; crisis: Crisis | null; nextCrisis: Day; mission: Mission | null; trip: { to: string; back: Day } | null; ask: WorldAsk | null; nextAsk: Day; standing: number; past: { id: string; template: string; nation: string; day: Day; good: boolean; text: string }[] }
export interface Presidency {
  seated: boolean; terms: number; left: Day | null; states: AreaState[]; rhythm: PresRhythm; blocs: StateBloc[]; majority: { house: 'Democratic' | 'Republican'; senate: 'Democratic' | 'Republican' };
  vice: { name: string; portrait: number; kind: string; state: string; tie: number; task: ViceTask }; posts: Record<PresPostId, PresPost>; marks: Record<PresLine, number>; levels: Record<PresLine, number>; tax: number; debt: Money; gap: Money; book: PresBook | null; shut: Day | null;
  bank: { name: string; portrait: number; lean: number; free: number; until: Day; slate: Aide[]; asked: Day }; bills: PresBill[]; filed: number; mail: PresMail[]; nextMail: Day; orders: PresOrder[]; court: Justice[]; seat: { left: string; opened: Day; slate: Justice[]; named: { id: string; day: Day } | null } | null; nextSeat: Day;
  storm: PresStorm | null; nextStorm: Day; works: { built: Building[]; left: Money }; world: World; laws: { theme: string; approach: string; day: Day }[]; vetoes: number; deeds: { day: Day; text: string; tone: 'good' | 'bad' | 'plain' }[]; log: Pulse[]; library: string | null;
}
/** Presidents who won a race the player was in. They replace the invented ones from that term on. */
export interface Chief { name: string; portrait: number; party: Party; position: Position; term: number; since: number }
export interface GameState {
  schema: number; gameVersion: string; dataVersion: string; seed: string; rng: RngState; nextId: number;
  day: Day; startDay: Day; lastBriefing: Day; difficulty: Difficulty; ironman: boolean; assist: Assist; funding: Funding;
  alerts: { urgent: boolean; expiring: boolean; elections: boolean; emergencies: boolean; notices: boolean; /** Tell the player about each decision the game makes for them. */ auto: boolean };
  player: Player; office: { id: OfficeId; since: Day; until: Day | null }; pursuit: PursuitId | null;
  /** The chosen town, or null for the guided Olathe scenario. */ place: PlaceSeed | null; agenda: Agenda | null; /** Your answer on each subject, by theme. */ stances: Record<string, string>;
  areas: AreaState[]; people: Record<string, Person>; seats: Record<string, Seat>; council: CouncilMember[]; mayorName: string; managerName: string; clerkName: string;
  proposals: Record<string, Proposal>; policies: DelegationPolicy[]; audit: AuditEntry[];
  finance: Finance; economy: Economy; projects: Record<string, Project>; storms: Storm[]; readiness: number;
  race: Race | null; elected: { office: OfficeId; start: Day; areaIds: string[] } | null; incoming: { name: string; start: Day } | null; innerCircle: { personId: string; from: string }[]; night: ElectionNight | null; elections: ElectionRecord[];
  opinionShifts: OpinionShift[]; approvalHistory: { day: Day; value: number }[]; promises: PromiseRecord[]; cooldowns: Record<string, Day>;
  history: HistoryEvent[]; news: NewsItem[]; interrupts: Interrupt[]; pendingEffects: Pending[]; world: { region: { city: string; note: string; day: Day }[] };
  careerLog: { day: Day; text: string }[]; retired: boolean; /** How this career began. */ origin: { office: Exclude<OfficeId, 'resident' | 'council'>; start: 'campaign' | 'office' };
  /** Quiet years roll small news into one review each season. */ pace: { quiet: boolean; held: Interrupt[] }; /** The statehouse, from the first day you serve there. */ capitol: Capitol | null; /** The state, from the first day you run for governor or Congress. */ gov: Governorship | null; /** From the first day you serve in Congress. */ congress: Congress | null; /** Your latest race for president. */ run: Run | null; chiefs: Chief[]; /** From your first day in the White House. */ pres: Presidency | null; field: Field; metro: Metro; goals: Goals; powers: Powers; backers: Backers; /** Set only in a daily challenge. */ challenge: Challenge | null;
  /** Missing in daily challenges, and in careers begun before 0.9.0 until their next day. */ story?: Story;
  /** What you built and signed in town. Missing in daily challenges, and in careers begun before 0.10.0 until their next day. */ town?: Town;
}
export type PursuitId = 'nonprofit' | 'consultant' | 'commentator' | 'planning';

export type Actor = 'player' | `staff:${string}` | 'system';
export type Command =
  | { type: 'time.advance'; days: number; untilInterrupt: boolean }
  | { type: 'interrupt.clear'; id: string }
  | { type: 'briefing.read' }
  | { type: 'alerts.set'; alerts: GameState['alerts'] }
  | { type: 'assist.set'; assist: Assist }
  | { type: 'proposal.approve'; id: string; rev: number; reason?: string }
  | { type: 'proposal.reject'; id: string; reason?: string }
  | { type: 'proposal.defer'; id: string; days: number }
  | { type: 'proposal.return'; id: string }
  | { type: 'proposal.tag'; id: string }
  | { type: 'proposal.modify'; id: string; payload: Payload }
  | { type: 'proposal.opinion'; id: string }
  | { type: 'batch.approve'; items: { id: string; rev: number }[]; expectedAnnual: Money; expectedOneTime: Money; confirm: boolean }
  | { type: 'staff.autofill'; roleIds?: string[] }
  | { type: 'staff.select'; roleId: string; personId: string; salary?: Money; interim?: boolean }
  | { type: 'staff.interview'; personId: string }
  | { type: 'staff.priority'; roleId: string; priority: HirePriority }
  | { type: 'staff.reopen'; roleId: string }
  | { type: 'staff.dismiss'; roleId: string }
  | { type: 'staff.raise'; roleId: string; salary: Money }
  | { type: 'delegation.set'; category: RoutineCategory; mode: DelegationPolicy['mode']; perItem: Money; per90Days: Money; maxRisk: number; days: number }
  | { type: 'council.meet'; memberId: string; proposalId: string | null; approach: 'listen' | 'persuade' | 'pledge' }
  | { type: 'project.open'; terms: ProjectTerms }
  | { type: 'project.offer'; projectId: string; terms: ProjectTerms }
  | { type: 'project.submit'; projectId: string }
  | { type: 'project.drop'; projectId: string }
  | { type: 'budget.revise'; draft: BudgetDraft }
  | { type: 'storm.act'; stormId: string; action: StormAction }
  | { type: 'field.order'; unitId: string; areaId: string; order: OrderType }
  | { type: 'field.recall'; unitId: string }
  | { type: 'field.deal' }
  | { type: 'moment.answer'; id: string; choice: string }
  | { type: 'goal.swap'; id: string }
  | { type: 'power.use'; id: PowerId; target: string | null }
  | { type: 'backer.accept'; id: string; style: DealStyle }
  | { type: 'backer.push'; id: string }
  | { type: 'backer.decline'; id: string; loud: boolean }
  | { type: 'backer.meet'; id: string }
  | { type: 'deal.cross'; id: string }
  | { type: 'metro.survey'; towns: MetroTown[]; lines: string[] }
  | { type: 'metro.send'; unitId: string; cityId: string; task: TripTask }
  | { type: 'metro.bid'; prizeId: string; offer: Offer }
  | { type: 'cast.answer'; id: string; choice: string }
  | { type: 'cast.call'; who: CastRole }
  | { type: 'town.build'; kind: string; areaId: string; slot: number }
  | { type: 'town.add'; id: string }
  | { type: 'town.clear'; id: string }
  | { type: 'town.name'; id: string; name: NameChoice }
  | { type: 'town.order'; order: OrderId; on: boolean }
  | { type: 'town.answer'; promise: boolean }
  | { type: 'town.pledge'; kind: string; areaId: string }
  | { type: 'town.extra' }
  | { type: 'goal.pass'; prizeId: string }
  | { type: 'metro.table'; measure: MeasureId }
  | { type: 'metro.lobby'; cityId: string; approach: 'persuade' | 'trade' }
  | { type: 'metro.vote'; aye: boolean }
  | { type: 'metro.run'; running: boolean }
  | { type: 'metro.stadium'; terms: StadiumTerms }
  | { type: 'metro.stadium-submit' }
  | { type: 'race.file'; office: OfficeId }
  | { type: 'run.office'; areaId: string }
  | { type: 'run.ads'; targets: string[]; weekly: Money }
  | { type: 'run.rhythm'; id: string }
  | { type: 'run.leader'; areaId: string }
  | { type: 'run.dinner' }
  | { type: 'run.sign'; areaId: string }
  | { type: 'run.call'; id: string; job: string | null }
  | { type: 'run.debate'; way: string }
  | { type: 'run.check'; id: string }
  | { type: 'run.mate'; id: string }
  | { type: 'run.speech'; id: string }
  | { type: 'run.group'; id: string; job: string | null }
  | { type: 'race.plan'; plan: CampaignAction[] }
  | { type: 'race.ads'; areaId: string | 'all'; weekly: Money }
  | { type: 'race.poll'; sample: number }
  | { type: 'race.debate'; approach: 'policy' | 'contrast' | 'personal' }
  | { type: 'race.stance'; theme: string; approach: string | null }
  | { type: 'race.withdraw' }
  | { type: 'pace.set'; quiet: boolean }
  | { type: 'pace.read' }
  | { type: 'capitol.committee'; id: CommitteeId }
  | { type: 'capitol.file'; theme: string; approach: string; extras: ExtraId[] }
  | { type: 'capitol.amend'; billId: string; extras: ExtraId[] }
  | { type: 'capitol.share'; billId: string; blocId: string }
  | { type: 'capitol.meet'; blocId: string; billId: string | null; approach: 'listen' | 'persuade' | 'trade' }
  | { type: 'capitol.push'; billId: string; to: 'other' | 'governor' }
  | { type: 'capitol.drop'; billId: string }
  | { type: 'capitol.vote'; voteId: string; aye: boolean }
  | { type: 'capitol.ask'; ask: AskId; press: PressId }
  | { type: 'gov.name'; post: PostId; id: string }
  | { type: 'gov.dismiss'; post: PostId }
  | { type: 'gov.plan'; theme: string; approach: string; extras: ExtraId[] }
  | { type: 'gov.amend'; extras: ExtraId[] }
  | { type: 'gov.tour'; areaId: string }
  | { type: 'gov.meet'; blocId: string; on: 'plan' | 'budget' | null; approach: 'listen' | 'persuade' | 'trade' }
  | { type: 'gov.budget'; levels: Record<ServiceId, number>; tax: number }
  | { type: 'gov.bill'; billId: string; call: 'sign' | 'veto' | 'pass' }
  | { type: 'gov.crews'; areaId: string; crews: number }
  | { type: 'gov.call'; call: DisasterCall }
  | { type: 'gov.rebuild'; share: number }
  | { type: 'gov.build'; kind: string; areaId: string; slot: number }
  | { type: 'gov.ribbon'; id: string; name: NameChoice }
  | { type: 'gov.more' }
  | { type: 'pres.rhythm'; id: PresRhythm }
  | { type: 'pres.vice'; task: ViceTask }
  | { type: 'pres.name'; post: PresPostId; id: string }
  | { type: 'pres.fire'; post: PresPostId }
  | { type: 'pres.stand'; post: PresPostId }
  | { type: 'pres.file'; theme: string; approach: string; extras: ExtraId[] }
  | { type: 'pres.amend'; billId: string; extras: ExtraId[] }
  | { type: 'pres.share'; billId: string; blocId: string }
  | { type: 'pres.tour'; billId: string; areaId: string }
  | { type: 'pres.drop'; billId: string }
  | { type: 'pres.meet'; blocId: string; on: string | null; approach: 'listen' | 'persuade' | 'trade' }
  | { type: 'pres.mail'; id: string; call: 'sign' | 'veto' | 'pass' }
  | { type: 'pres.order'; id: string; on: boolean }
  | { type: 'pres.budget'; levels: Record<PresLine, number>; tax: number }
  | { type: 'pres.shut'; way: 'deal' | 'hold' }
  | { type: 'pres.judge'; id: string }
  | { type: 'pres.bank'; way: 'press' | 'praise' }
  | { type: 'pres.chair'; id: string }
  | { type: 'pres.crews'; areaId: string; crews: number }
  | { type: 'pres.storm'; call: string }
  | { type: 'pres.build'; kind: string; areaId: string; slot: number }
  | { type: 'pres.ribbon'; id: string; name: NameChoice }
  | { type: 'pres.library'; id: string }
  | { type: 'world.call'; nation: string }
  | { type: 'world.visit'; nation: string }
  | { type: 'world.talks'; nation: string; deal: DealKind }
  | { type: 'world.press'; nation: string }
  | { type: 'world.sign'; nation: string }
  | { type: 'world.tariff'; nation: string; level: number }
  | { type: 'world.sanction'; nation: string; on: boolean }
  | { type: 'world.aid'; nation: string; on: boolean }
  | { type: 'world.answer'; yes: boolean }
  | { type: 'world.act'; way: string; target: string | null; /** Must be true for anything that sends ships or troops. */ sure: boolean }
  | { type: 'world.mission'; way: 'more' | 'less' | 'congress' | 'home'; sure: boolean }
  | { type: 'us.panel'; id: PanelId }
  | { type: 'us.rhythm'; id: RhythmId }
  | { type: 'us.file'; theme: string; approach: string; extras: ExtraId[] }
  | { type: 'us.amend'; billId: string; extras: ExtraId[] }
  | { type: 'us.share'; billId: string; blocId: string }
  | { type: 'us.meet'; blocId: string; billId: string | null; approach: 'listen' | 'persuade' | 'trade' }
  | { type: 'us.push'; billId: string; to: 'other' | 'president' }
  | { type: 'us.drop'; billId: string }
  | { type: 'us.vote'; voteId: string; aye: boolean }
  | { type: 'us.there'; voteId: string }
  | { type: 'us.hold'; voteId: string }
  | { type: 'us.spend'; press: PressId }
  | { type: 'us.stand'; stand: 'deal' | 'fight' }
  | { type: 'us.ask'; way: HearingWay }
  | { type: 'us.party' }
  | { type: 'us.build'; kind: string; areaId: string; slot: number }
  | { type: 'us.grow'; id: string }
  | { type: 'us.ribbon'; id: string; name: NameChoice }
  | { type: 'metro.pass'; prizeId: string }
  | { type: 'night.advance'; minutes: number }
  | { type: 'night.speech' }
  | { type: 'career.pursue'; pursuit: PursuitId | null }
  | { type: 'career.retire' };
export type StormAction = 'declare' | 'shelters' | 'mutual-aid' | 'public-briefing';
export type Result = { ok: true; state: GameState; message: string } | { ok: false; state: GameState; error: string; code: ErrorCode };
export type ErrorCode = 'unauthorized' | 'invalid' | 'stale' | 'funds' | 'unavailable' | 'not-found' | 'limit';
export class EngineError extends Error { code: ErrorCode; constructor(code: ErrorCode, message: string) { super(message); this.code = code; } }
