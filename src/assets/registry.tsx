import type { ReactElement } from 'react';
/** Every replaceable visual has a stable ID here. The visual handoff exports this list, and final art
 *  replaces an entry by giving it a `src`. Components never import art files directly. */
export interface AssetSpec { id: string; category: 'portrait' | 'icon' | 'scene' | 'brand'; description: string; screen: string; width: number; height: number; transparent: boolean; formats: string[]; maxKB: number; priority: 1 | 2 | 3; hotspots?: string[]; safeCrop: string; src?: string;
  /** The picture in `src` is a cut from a concept board. It is good enough to play with, and final art should replace it. */ interim?: boolean;
  /** What and where the picture shows. A scene without this shows no particular place. */ where?: { title: string; town: string; state: string };
  /** CSS object-position, so the subject survives the wide crop. */ focus?: string }
/** Every scene is an interim cut from a concept board. */
const scene = (id: string, description: string, screen: string, priority: 1 | 2 | 3, focus = '50% 50%', where?: [title: string, town: string, state: string], hotspots?: string[]): AssetSpec => ({ id, category: 'scene', description, screen, width: 1600, height: 1200, transparent: false, formats: ['webp', 'avif'], maxKB: 220, priority, safeCrop: 'Keep the subject inside the middle half of the height', ...(hotspots ? { hotspots } : {}), src: `./art/${id}.webp`, interim: true, focus, ...(where ? { where: { title: where[0], town: where[1], state: where[2] } } : {}) });
const OLA = (title: string): [string, string, string] => [title, 'Olathe', 'KS'], DC = (title: string): [string, string, string] => [title, 'Washington', 'DC'], MT = (title: string, town: string): [string, string, string] => [title, town, 'MT'];
export const PORTRAITS = 12;
export const ASSETS: AssetSpec[] = [
  ...Array.from({ length: PORTRAITS }, (_, i): AssetSpec => ({ id: `portrait.${String(i).padStart(2, '0')}`, category: 'portrait', description: `Original fictional adult portrait ${i + 1} of ${PORTRAITS}`, screen: 'team, candidates, council, creation', width: 512, height: 600, transparent: false, formats: ['webp', 'avif'], maxKB: 45, priority: 1, safeCrop: 'Head and shoulders inside the middle 80%' })),
  ...['office', 'map', 'government', 'politics', 'world', 'inbox', 'settings'].map((k): AssetSpec => ({ id: `icon.${k}`, category: 'icon', description: `Navigation icon: ${k}`, screen: 'shell', width: 24, height: 24, transparent: true, formats: ['svg'], maxKB: 2, priority: 2, safeCrop: 'Full bounds' })),
  { id: 'brand.icon', category: 'brand', description: 'App icon', screen: 'home screen', width: 512, height: 512, transparent: false, formats: ['png'], maxKB: 60, priority: 1, safeCrop: 'Middle 80% circle' },
  scene('scene.office.mayor', 'Modest mayoral office at Olathe city hall', 'office', 1, '50% 62%', OLA('Mayor’s office'), ['desk: briefing', 'tv: news', 'wall-map: map', 'calendar: dates', 'cabinet: government', 'advisor: team', 'window: weather and season']),
  scene('scene.office.campaign', 'Borrowed storefront campaign office', 'office', 1, '50% 62%', OLA('Campaign headquarters'), ['desk: briefing', 'phone: race plan', 'wall-map: map']),
  scene('scene.office.home', 'Corner diner where a private citizen listens to neighbors', 'office', 2, '50% 70%', OLA('Corner diner'), ['table: career']),
  scene('scene.council', 'Council chamber with seven seats', 'government', 2, '50% 35%', OLA('Council chamber')),
  scene('scene.canvass', 'Volunteers on a residential street', 'race, when the week includes door knocking', 2, '50% 42%', OLA('Residential street')),
  // Close views with no skyline, emblem or landmark. They stand for any town.
  { ...scene('scene.any.mayor', 'Mayoral desk before a window on a town square', 'office, any town', 1), interim: false }, scene('scene.any.campaign', 'Campaign tables, close view', 'office, any town', 1), scene('scene.any.home', 'Diner booth, close view', 'office, any town', 2), scene('scene.any.council', 'Council floor and speaker’s stand, close view', 'government, any town', 2),
  scene('scene.election-night', 'Watch party crowd, with no results painted in', 'night', 1), scene('scene.storm', 'Storm shelter with cots and supplies', 'storm, proposal (emergency funding), issues', 2, '50% 60%'), scene('scene.debate', 'School gym set for a public forum', 'debate, issues', 2, '50% 62%'), scene('scene.neighborhood', 'Farmers market', 'proposal (neighborhood grants and events), issues', 3, '50% 55%'),
  scene('scene.crossing', 'Freight train at a street crossing', 'proposal (traffic), issues', 3, '50% 45%'), scene('scene.transit', 'Transit open house beside a bus', 'project (rapid bus), issues', 3, '50% 60%'), scene('scene.stadium', 'Stadium model on a meeting table', 'proposal (developer’s tickets)', 3, '50% 60%'),
  scene('scene.capitol', 'Podium on the capitol steps', 'title, and filing for the Montana statehouse', 2, '50% 45%', MT('State capitol', 'Helena')), scene('scene.union-hall', 'Hard hats on a union hall table', 'issues (jobs), proposal (layoffs)', 3, '50% 70%', MT('Union hall', 'Butte')),
  scene('scene.station', 'Passenger train at a prairie platform', 'issues (state roads and transit)', 3, '50% 55%', MT('Hi-Line station', 'Havre')), scene('scene.orchard', 'Cherry stand above a lake', 'race, Montana towns', 3, '50% 60%', MT('Cherry stand', 'Flathead Lake')),
  scene('scene.dam', 'Hydroelectric dam and power lines', 'issues (power and water bills)', 3, '50% 45%', MT('Missouri River dam', 'Great Falls')), scene('scene.tv-debate', 'Television debate stage', 'debate, Montana towns', 3, '50% 60%', MT('Television studio', 'Billings')),
  scene('scene.governor', 'Governor’s office', 'issues (state taxes), Montana towns', 3, '50% 60%', MT('Governor’s office', 'Helena')), scene('scene.statehouse', 'House chamber', 'office (Montana representative), issues (voting rules)', 3, '50% 55%', MT('House chamber', 'Helena')),
  scene('scene.stockyard', 'Livestock auction on dry range', 'issues (drought and water)', 3, '50% 65%', MT('Livestock auction', 'Miles City')), scene('scene.air-base', 'Wildfire air base', 'issues (wildfire)', 3, '50% 45%', MT('Wildfire air base', 'Missoula')), scene('scene.housing', 'Homes under construction', 'issues (housing), proposal (apartments)', 3, '50% 50%', MT('Housing site', 'Bozeman')),
  scene('scene.union-station', 'Travelers in a grand station', 'issues (federal infrastructure)', 3, '50% 70%', DC('Union Station')), scene('scene.capitol-hill', 'Row houses near the Capitol', 'issues (Social Security), race (Washington)', 3, '50% 60%', DC('Capitol Hill')), scene('scene.house-floor', 'House floor in session', 'issues (prices)', 3, '50% 55%', DC('House floor')),
  scene('scene.hearing', 'Senate hearing room', 'issues (health costs)', 3, '50% 60%', DC('Senate hearing room')), scene('scene.lobby-lunch', 'Restaurant booth in the rain', 'issues (technology)', 3, '50% 70%', DC('K Street')), scene('scene.press-club', 'Press conference', 'world', 3, '50% 65%', DC('National Press Club')),
  scene('scene.inauguration', 'Inauguration crowd', 'world, around January 20 after a presidential election', 3, '50% 60%', DC('Inauguration')), scene('scene.oval-office', 'Oval Office', 'issues (immigration)', 3, '50% 55%', DC('Oval Office')), scene('scene.situation-room', 'Security briefing', 'issues (defense)', 3, '50% 60%', DC('Situation Room')),
  scene('scene.rose-garden', 'Podium in the Rose Garden', 'issues (climate and energy)', 3, '50% 70%', DC('Rose Garden')), scene('scene.state-dinner', 'Table set for a state dinner', 'issues (trade)', 3, '50% 70%', DC('State Dining Room')), scene('scene.south-lawn', 'Helicopter on the South Lawn', 'title', 2, '50% 70%', DC('South Lawn')),
];
const ICON: Record<string, ReactElement> = {
  office: <path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6M2 20h20" />, map: <path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" />, government: <path d="M3 20h18M4 9h16L12 4zM6 9v8M10 9v8M14 9v8M18 9v8" />, politics: <path d="M5 21V4m0 0h13l-3 4 3 4H5" />,
  world: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>, inbox: <path d="M3 13 6 5h12l3 8v6H3zM3 13h5l1 3h6l1-3h5" />, settings: <path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4" />,
};
export const Icon = ({ id }: { id: string }) => <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON[id]}</svg>;
const SKIN = ['#8d5a3b', '#e5b794', '#c98f68', '#5e3b28', '#f0cba8', '#a9714c'], HAIR = ['#20180f', '#6b4423', '#b9b2a7', '#8a2f1d', '#d3a95c', '#3d2b1f'], COAT = ['#26405f', '#5c2435', '#2e5245', '#4a4a55'];
/** Placeholder portrait. It is drawn in code, so it adds no download. */
export function Portrait({ n, name, big, age = 0 }: { n: number; name: string; big?: boolean; /** Hair grays with the years. */ age?: number }) {
  const art = ASSETS.find((a) => a.id === `portrait.${String(n % PORTRAITS).padStart(2, '0')}`)?.src, cls = `portrait${big ? ' big' : ''}`; if (art) return <img className={cls} src={art} alt={`Portrait of ${name}`} />;
  const skin = SKIN[n % 6], hair = age >= 64 ? '#d8d4cc' : age >= 54 ? '#8f8a82' : HAIR[(n * 5 + 2) % 6], coat = COAT[n % 4], long = n % 3 === 1, bald = n % 6 === 5;
  return <svg className={cls} viewBox="0 0 60 70" role="img" aria-label={`Placeholder portrait of ${name}`}><rect width="60" height="70" fill={n % 2 ? '#3a5270' : '#4d5b52'} />{long && <path d="M15 30q0-20 15-20t15 20v20H15z" fill={hair} />}<path d="M6 70q2-20 17-22h14q15 2 17 22z" fill={coat} /><path d="m24 47 6 10 6-10z" fill="#f4eedd" /><rect x="25" y="38" width="10" height="12" fill={skin} /><ellipse cx="30" cy="29" rx="11" ry="14" fill={skin} />{!bald && <path d={n % 4 < 2 ? 'M18 28q-1-16 12-16t12 16q-3-9-9-9-8 1-15 9z' : 'M18 27q0-15 12-15t12 15q-6-7-24 0z'} fill={hair} />}{n % 5 === 2 && <path d="M21 30h7v4h-7zM32 30h7v4h-7zM28 31h4" fill="none" stroke="#20180f" />}</svg>;
}
/** Where a career happens. */
export interface Setting { state: string; town: string }
/** Pictures for each spot in the game, best match first: a town ("KS/Olathe"), a state ("MT"), then anywhere ("*").
 *  A picture of a known place shown elsewhere always carries a caption that says where it is. */
type Pick = [where: string, art: string];
const any = (art: string): Pick[] => [['*', art]];
export const SPOTS: Record<string, Pick[]> = {
  mayor: [['KS/Olathe', 'office.mayor'], ['*', 'any.mayor']], campaign: [['KS/Olathe', 'office.campaign'], ['*', 'any.campaign']], home: [['KS/Olathe', 'office.home'], ['*', 'any.home']], council: [['KS/Olathe', 'council'], ['*', 'any.council']],
  canvass: [['KS/Olathe', 'canvass'], ['DC/Washington', 'capitol-hill'], ['MT', 'orchard'], ['*', 'neighborhood']], debate: [['MT', 'tv-debate'], ['*', 'debate']], night: any('election-night'), storm: any('storm'), neighborhood: any('neighborhood'), transit: any('transit'),
  statehouse: [['MT', 'statehouse']], capitol: [['MT', 'capitol'], ['*', 'any.campaign']], news: any('press-club'), inauguration: any('inauguration'), oval: any('oval-office'), situation: any('situation-room'), dinner: any('state-dinner'), rose: any('rose-garden'), hill: any('house-floor'),
  // Subjects people raise, by theme ID.
  'street-repair': any('canvass'), 'safe-streets': any('crossing'), 'property-tax': [['KS/Olathe', 'office.mayor'], ['*', 'any.mayor']], 'parks-libraries': any('neighborhood'), traffic: any('crossing'), buses: any('transit'), rent: any('housing'), zoning: any('housing'), homelessness: any('storm'), flooding: any('storm'), 'budget-gap': [['KS/Olathe', 'council'], ['*', 'any.council']], jobs: any('union-hall'), downtown: any('neighborhood'),
  'utility-bills': any('dam'), 'data-centers': any('dam'), schools: any('debate'), water: any('stockyard'), wildfire: any('air-base'),
  'st-school-funding': any('debate'), 'st-housing': any('housing'), 'st-energy': any('dam'), 'st-roads': any('station'), 'st-water': any('stockyard'), 'st-property-tax': [['MT', 'governor']], 'st-voting': [['MT', 'statehouse']],
  'us-prices': any('house-floor'), 'us-immigration': any('oval-office'), 'us-health': any('hearing'), 'us-tariffs': any('state-dinner'), 'us-social-security': any('capitol-hill'), 'us-climate': any('rose-garden'), 'us-infrastructure': any('union-station'), 'us-defense': any('situation-room'), 'us-tech': any('lobby-lunch'),
  // Decisions, by event ID.
  'signal-timing': any('crossing'), apartments: any('housing'), 'crowded-schools': any('debate'), 'house-school-funding': [['MT', 'statehouse'], ['*', 'debate']], 'house-water': any('stockyard'), layoffs: any('union-hall'), 'data-center': any('dam'), gift: any('stadium'), siren: any('storm'), 'council-rezoning': [['KS/Olathe', 'council'], ['*', 'any.council']], 'council-budget': [['KS/Olathe', 'council'], ['*', 'any.council']],
};
export function artFor(spot: string | null, at: Setting): AssetSpec | undefined {
  if (!spot || !Object.hasOwn(SPOTS, spot)) return undefined; const list = SPOTS[spot]!, hit = [`${at.state}/${at.town}`, at.state, '*'].flatMap((w) => list.filter(([x]) => x === w))[0];
  return hit && ASSETS.find((a) => a.id === `scene.${hit[1]}`);
}
/** Illustrated background. Art is decoration only. Every action in a scene also exists as an ordinary control. */
export function Scene({ id, at }: { id: string | null; at: Setting }) {
  const a = artFor(id, at); if (!a?.src) return null; const w = a.where, away = w && (w.state !== at.state || w.town !== at.town);
  return <figure className="scene" data-asset={a.id}><img src={a.src} alt="" decoding="async" loading="lazy" style={{ objectPosition: a.focus }} />{away && <figcaption>{w.title}, {w.town}, {w.state}</figcaption>}</figure>;
}
/** Small square version for lists, with a plain icon where no art fits. */
export const Thumb = ({ id, at }: { id: string; at: Setting }) => { const a = artFor(id, at); return a?.src ? <img className="thumb" src={a.src} alt="" decoding="async" loading="lazy" style={{ objectPosition: a.focus }} /> : <span className="thumb"><Icon id="government" /></span>; };
/** The road from a storefront to the White House, for the title page. */
export const Road = () => <div className="road" aria-hidden="true">{['office.home'].map((x) => { const a = ASSETS.find((y) => y.id === `scene.${x}`)!; return <img key={x} src={a.src} alt="" decoding="async" style={{ objectPosition: a.focus }} />; })}</div>;
