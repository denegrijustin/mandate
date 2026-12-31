import { StateWorkSheet } from './ui/screens/StateWorks.tsx';
import { useEffect, useState } from 'react';
import { advance, getApp, open, send, set, setSpeed, useApp, type Tab } from './app/store.ts';
import { fmtDate } from './engine/calendar.ts';
import { important, inbox } from './engine/briefing.ts';
import { money, pct } from './engine/core.ts';
import { openMoment } from './engine/field.ts';
import { estimatedApproval } from './engine/opinion.ts';
import type { CastRole, OfficeId, PresPostId } from './engine/types.ts';
import { Icon } from './assets/registry.tsx';
import { Btn, Note, type Look } from './ui/kit.tsx';
import { Title } from './ui/screens/Title.tsx';
import { Government, MapScreen, Office, Politics, World } from './ui/screens/Tabs.tsx';
import { DebateSheet, ElectionSheet, NightSheet } from './ui/screens/Race.tsx';
import { BatchSheet, InboxSheet, ProposalSheet } from './ui/screens/Decisions.tsx';
import { RoleSheet, TeamSheet } from './ui/screens/People.tsx';
import { BudgetSheet, BuilderSheet, DelegationSheet, FactsSheet, MemberSheet, ProjectSheet, StormSheet } from './ui/screens/City.tsx';
import { NewGameSheet } from './ui/screens/NewGame.tsx';
import { TodayBar, TodaySheet } from './ui/screens/Today.tsx';
import { AssistSheet } from './ui/screens/Assist.tsx';
import { CitySheet, PrizeSheet, RegionSheet, StadiumSheet } from './ui/screens/Metro.tsx';
import { GoalsSheet, PowersSheet } from './ui/screens/Goals.tsx';
import { BackersSheet, CompanySheet, DealSheet, OfferSheet } from './ui/screens/Backers.tsx';
import { views } from './ui/screens/Metro.tsx';
import { FactionsSheet, OrdersSheet, WorksSheet } from './ui/screens/Town.tsx';
import { CastSheet, PersonSheet, SceneSheet } from './ui/screens/Cast.tsx';
import { DailySheet } from './ui/screens/Daily.tsx';
import { BillSheet, BlocSheet, CapitolSheet, FloorSheet, NewBillSheet, ReviewSheet, StateBudgetSheet } from './ui/screens/Capitol.tsx';
import { CabinetSheet, DeskSheet, DisasterSheet, PlanSheet, StateBookSheet } from './ui/screens/Governor.tsx';
import { desk } from './engine/governor.ts';
import { usDesk } from './engine/congress.ts';
import { CongressSheet, FedSheet, HearingSheet, PanelSheet, SpendSheet, UsBillNew, UsBillSheet, UsBlocSheet, UsVoteSheet } from './ui/screens/Congress.tsx';
import { RunDebateSheet, RunFloorSheet, RunMateSheet, RunNight, RunSpeechSheet } from './ui/screens/Run.tsx';
import { statewide } from './engine/field.ts';
import { BankSheet, CourtSheet, LegacySheet, MailSheet, PresBillNew, PresBillSheet, PresBlocSheet, PresBookSheet, PresCabinetSheet, PresCongressSheet, PresOrdersSheet, PresPostSheet, PresStormSheet, PresWorkSheet, presTop } from './ui/screens/President.tsx';
import { CrisisSheet, MissionSheet, NationSheet, WorldAskSheet } from './ui/screens/WorldStage.tsx';
import { pres } from './engine/president.ts';
import { OathSheet } from './ui/screens/Run.tsx';
import { IssuesSheet } from './ui/screens/Issues.tsx';
import { BriefingSheet, CareerSheet, EventSheet, FileSheet, OpinionSheet, SettingsSheet, WithdrawSheet } from './ui/screens/More.tsx';

const TABS: [Tab, string][] = [['office', 'Office'], ['map', 'Map'], ['government', 'Government'], ['politics', 'Politics'], ['world', 'World']];
/** The look of each tab. The bar and the tabs stay the same everywhere. */
const LOOK: Record<Tab, Look> = { office: 'hall', map: 'ops', government: 'hall', politics: 'hall', world: 'desk' };
const SPEEDS = [1, 2, 5, 10];
/** Every screen above the tabs has a short address. This is the one list of them. */
export const ROUTES = ['inbox', 'batch', 'team', 'briefing', 'builder', 'budget', 'delegation', 'facts', 'opinion', 'career', 'settings', 'night', 'debate', 'result', 'withdraw', 'race', 'issues', 'assist', 'today', 'newgame', 'region', 'stadium', 'goals', 'factions', 'orders', 'works:<id>', 'state-work:<id>', 'cast', 'person:<aide|rival|reporter>', 'scene:<id>', 'powers[:<area>]', 'daily', 'backers', 'company:<id>', 'offer:<id>', 'deal:<id>', 'capitol', 'state-budget', 'review', 'bill:new', 'bill:<id>', 'bloc:<id>[:<bill>]', 'floor:<id>', 'cabinet', 'state-book', 'plan', 'desk:<id>', 'disaster', 'congress', 'us-panel', 'us-bill:new', 'us-bill:<id>', 'us-bloc:<id>[:<bill>]', 'us-vote:<id>', 'us-spend', 'us-work:<id>', 'hearing', 'run-debate', 'run-mate', 'run-speech', 'run-floor', 'oath', 'pres-cabinet', 'pres-post:<id>', 'pres-court', 'pres-bank', 'pres-bill:new', 'pres-bill:<id>', 'pres-bloc:<id>[:<bill|budget>]', 'pres-mail:<id>', 'pres-orders', 'pres-book', 'pres-storm', 'pres-work:<id>', 'pres-congress', 'pres-legacy', 'nation:<id>', 'world-ask', 'crisis', 'mission', 'prize:<id>', 'city:<id>', 'proposal:<id>', 'role:<id>', 'project:<id>', 'storm:<id>', 'member:<id>[:<proposal>]', 'event:<id>', 'election:<index>', 'file:<office>'] as const;
function Route({ link }: { link: string }) {
  const app = useApp(), [k, a, b] = link.split(':') as [string, string | undefined, string | undefined];
  switch (k) {
    case 'inbox': return <InboxSheet />; case 'batch': return <BatchSheet />; case 'team': return <TeamSheet />; case 'briefing': return <BriefingSheet />; case 'builder': return <BuilderSheet />; case 'budget': return <BudgetSheet key={app.game!.finance.budget.fy} />; case 'delegation': return <DelegationSheet />; case 'facts': return <FactsSheet />; case 'opinion': return <OpinionSheet />; case 'career': return <CareerSheet />; case 'settings': return <SettingsSheet />; case 'night': return app.game!.night?.office === 'president' && app.game!.run ? <RunNight /> : <NightSheet />; case 'debate': return <DebateSheet />; case 'withdraw': return <WithdrawSheet />;
    case 'assist': return <AssistSheet />; case 'today': return <TodaySheet />; case 'newgame': return <NewGameSheet />; case 'issues': return <IssuesSheet />; case 'result': return <ElectionSheet i={app.game!.elections.length - 1} />; case 'election': return <ElectionSheet i={Number(a)} />; case 'proposal': return <ProposalSheet id={a!} />; case 'role': return <RoleSheet id={a!} />; case 'project': return <ProjectSheet id={a!} />; case 'storm': return <StormSheet id={a!} />; case 'member': return <MemberSheet id={a!} about={b} />; case 'event': return <EventSheet id={a!} />; case 'file': return <FileSheet office={a as OfficeId} />;
    case 'region': return <RegionSheet />; case 'stadium': return <StadiumSheet />; case 'prize': return <PrizeSheet id={a!} />; case 'city': return <CitySheet id={a!} />;
    case 'factions': return <FactionsSheet />; case 'orders': return <OrdersSheet />; case 'works': return <WorksSheet id={a!} />;
    case 'cast': return <CastSheet />; case 'person': return <PersonSheet who={a as CastRole} />; case 'scene': return <SceneSheet id={a!} />;
    case 'goals': return <GoalsSheet />; case 'powers': return <PowersSheet at={a} />; case 'daily': return <DailySheet />;
    case 'capitol': return <CapitolSheet />; case 'state-budget': return <StateBudgetSheet />; case 'review': return <ReviewSheet />; case 'bill': return a === 'new' ? <NewBillSheet /> : <BillSheet id={a!} />; case 'bloc': return <BlocSheet id={a!} about={b} />; case 'floor': return <FloorSheet id={a!} />;
    case 'cabinet': return <CabinetSheet />; case 'state-book': return <StateBookSheet key={app.game!.gov?.book?.year} />; case 'plan': return <PlanSheet />; case 'desk': return <DeskSheet id={a!} />; case 'disaster': return <DisasterSheet />; case 'state-work': return <StateWorkSheet id={a!} />;
    case 'congress': return <CongressSheet />; case 'us-panel': return <PanelSheet />; case 'us-bill': return a === 'new' ? <UsBillNew /> : <UsBillSheet id={a!} />; case 'us-bloc': return <UsBlocSheet id={a!} about={b} />; case 'us-vote': return <UsVoteSheet id={a!} />; case 'us-spend': return <SpendSheet />; case 'us-work': return <FedSheet id={a!} />; case 'hearing': return <HearingSheet />;
    case 'run-debate': return <RunDebateSheet />; case 'run-mate': return <RunMateSheet />; case 'run-speech': return <RunSpeechSheet />; case 'run-floor': return <RunFloorSheet />;
    case 'oath': return <OathSheet />; case 'pres-cabinet': return <PresCabinetSheet />; case 'pres-post': return <PresPostSheet id={a as PresPostId} />; case 'pres-court': return <CourtSheet />; case 'pres-bank': return <BankSheet />; case 'pres-bill': return a === 'new' ? <PresBillNew /> : <PresBillSheet id={a!} />; case 'pres-bloc': return <PresBlocSheet id={a!} about={b} />; case 'pres-mail': return <MailSheet id={a!} />; case 'pres-orders': return <PresOrdersSheet />; case 'pres-book': return <PresBookSheet key={app.game!.pres?.book?.year} />; case 'pres-storm': return <PresStormSheet />; case 'pres-work': return <PresWorkSheet id={a!} />; case 'pres-congress': return <PresCongressSheet />; case 'pres-legacy': return <LegacySheet />;
    case 'nation': return <NationSheet id={a!} />; case 'world-ask': return <WorldAskSheet />; case 'crisis': return <CrisisSheet />; case 'mission': return <MissionSheet />;
    case 'backers': return <BackersSheet />; case 'company': return <CompanySheet id={a!} />; case 'offer': return <OfferSheet id={a!} />; case 'deal': return <DealSheet id={a!} />;
    default: return null;
  }
}
/** Opens a link from an alert, sending race links to the Politics tab. */
const follow = (link: string) => (link === 'race' ? set({ tab: 'politics', stack: [] }) : open(link));
export function App() {
  const { game: s, tab, stack, speed, saveError, prefs, updateReady, mapView } = useApp(), [pace, setPace] = useState(1);
  useEffect(() => { const h = document.documentElement; h.classList.toggle('contrast', prefs.contrast); h.classList.toggle('calm', prefs.motion); h.style.fontSize = prefs.text === 1 ? '' : `${prefs.text * 100}%`; }, [prefs]);
  const urgent = !!s && !!openMoment(s);
  useEffect(() => { if (!speed || !s) return; const t = setInterval(() => { if (!getApp().stack.length) advance(1); }, urgent ? 3600 : 1100 / speed); return () => clearInterval(t); }, [speed, !s, urgent]);
  useEffect(() => { scrollTo(0, 0); }, [tab, !s]);
  if (!s) return <>{updateReady && <Update />}<Title /><Note /></>;
  const box = inbox(s), next = important(s)[0], ap = estimatedApproval(s), alerts = s.interrupts.filter((i) => i.level !== 'moment'), alert = alerts.at(-1), link = stack.at(-1), nightLive = !!s.night && !s.night.finished, resident = s.office.id === 'resident';
  const town = tab === 'map' && mapView === 'town' && views(s).includes('town');
  return <div className={`app${town ? ' in-town' : ''}`} data-look={LOOK[tab]}><header className="top" data-look="hall"><div className="top-row"><div className="grow"><div className="date">{fmtDate(s.day)}</div><div className="soft nowrap">{next ? `${next.date === s.day ? 'Today' : `${next.date - s.day} day${next.date - s.day === 1 ? '' : 's'}`}: ${next.text}` : 'No dates ahead'}</div></div><div className="soft hide-s" style={{ textAlign: 'right' }}>{resident || s.race?.office === 'president' ? (s.race ? money(s.finance.balances.campaign) : '') : `${pct(ap.approve)} approve`}<br />{resident || s.race?.office === 'president' ? (s.race ? 'campaign money' : '') : desk(s) ? `${money(s.gov!.reserve)} in savings` : pres(s) ? presTop(s) : usDesk(s) ? `${money(s.congress!.works.left)} to place` : `${money(s.finance.balances.general)} reserves`}</div>
      <button type="button" className="icon-btn" aria-label={`Inbox, ${box.length} waiting`} onClick={() => open('inbox')}><Icon id="inbox" />{box.length > 0 && <span className="badge">{box.length}</span>}</button><button type="button" className="icon-btn" aria-label="Saves and settings" onClick={() => open('settings')}><Icon id="settings" /></button></div>
    <div className="top-row"><div className="clock" role="group" aria-label="Clock">{nightLive ? <button type="button" onClick={() => open('night')}>Go to election night</button> : <><button type="button" className="play" aria-label={speed ? 'Pause' : 'Play'} aria-pressed={speed > 0} onClick={() => setSpeed(speed ? 0 : pace)}>{speed ? '❙❙' : '▶'}</button><button type="button" aria-label={`Speed ${pace} times. Change speed`} onClick={() => { const n = SPEEDS[(SPEEDS.indexOf(pace) + 1) % SPEEDS.length]!; setPace(n); if (speed) setSpeed(n); }}>{pace}×</button><button type="button" aria-label="Advance one day" onClick={() => advance(1)}>Day</button><button type="button" aria-label="Advance one week" onClick={() => advance(7)}>Week</button><button type="button" aria-label="Advance one month" onClick={() => advance(30)}>Month</button><button type="button" aria-label="Advance to the next important event" onClick={() => advance(120)}>Next event</button></>}</div></div>{tab !== 'office' && !nightLive && <TodayBar />}</header>
    {saveError && <p className="note bad" role="alert" style={{ margin: '0' }}>{saveError}</p>}{updateReady && <Update />}
    {tab === 'office' ? <Office /> : tab === 'map' ? <MapScreen /> : tab === 'government' ? <Government /> : tab === 'politics' ? <Politics /> : <World />}
    {alert && !link && <div className={`alerts ${alert.level === 'emergency' ? 'emergency' : ''}`} role="alertdialog" aria-label={alert.title}><b>{alert.title}</b><p>{alert.detail}</p><div className="actions" style={{ marginTop: '.6rem' }}>{alert.link && <Btn kind="gold" onClick={() => { send({ type: 'interrupt.clear', id: alert.id }, true); follow(alert.link!); }}>Open</Btn>}<Btn onClick={() => send({ type: 'interrupt.clear', id: alert.id }, true)}>{alert.link ? 'Not now' : 'OK'}</Btn>{alerts.length > 1 && <Btn kind="link" onClick={() => alerts.forEach((i) => send({ type: 'interrupt.clear', id: i.id }, true))}>Clear all {alerts.length}</Btn>}</div></div>}
    <nav className="tabs" data-look="hall" aria-label="Main">{TABS.map(([k, n]) => <button type="button" key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => set({ tab: k, ...(k === 'map' && tab !== 'map' && statewide(s) ? { mapView: 'auto' as const } : {}) })}><Icon id={k} />{n}</button>)}</nav>
    {link ? <Route key={link} link={link} /> : <Note />}</div>;
}
const Update = () => <p className="note" style={{ margin: 0 }}>A new version is ready. Your saves are safe. <Btn kind="link" onClick={() => void navigator.serviceWorker.getRegistration().then((r) => r?.waiting?.postMessage('update'))}>Update now</Btn></p>;
