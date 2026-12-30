import type { ReactElement } from 'react';
/** Every replaceable visual has a stable ID here. The visual handoff exports this list, and final art
 *  replaces an entry by giving it a `src`. Components never import art files directly. */
export interface AssetSpec { id: string; category: 'portrait' | 'icon' | 'scene' | 'brand'; description: string; screen: string; width: number; height: number; transparent: boolean; formats: string[]; maxKB: number; priority: 1 | 2 | 3; hotspots?: string[]; safeCrop: string; src?: string;
  /** The picture in `src` is a cut from a concept board. It is good enough to play with, and final art should replace it. */ interim?: boolean;
  /** Places a scene may stand for, as "STATE/Town". A scene never appears anywhere else. */ places?: string[];
  /** CSS object-position, so the subject survives the wide crop. */ focus?: string }
/** The current scenes show Olathe and its surroundings. */
const OLATHE_ONLY = ['KS/Olathe'];
const scene = (id: string, description: string, screen: string, priority: 1 | 2 | 3, hotspots?: string[], focus = '50% 50%'): AssetSpec => ({ id, category: 'scene', description, screen, width: 1600, height: 1200, transparent: false, formats: ['webp', 'avif'], maxKB: 220, priority, safeCrop: 'Keep faces, desk and window inside the middle 60% width', ...(hotspots?.length ? { hotspots } : {}), src: `./art/${id}.webp`, interim: true, places: OLATHE_ONLY, focus });
export const PORTRAITS = 12;
export const ASSETS: AssetSpec[] = [
  ...Array.from({ length: PORTRAITS }, (_, i): AssetSpec => ({ id: `portrait.${String(i).padStart(2, '0')}`, category: 'portrait', description: `Original fictional adult portrait ${i + 1} of ${PORTRAITS}`, screen: 'team, candidates, council, creation', width: 512, height: 600, transparent: false, formats: ['webp', 'avif'], maxKB: 45, priority: 1, safeCrop: 'Head and shoulders inside the middle 80%' })),
  ...['office', 'map', 'government', 'politics', 'world', 'inbox', 'settings'].map((k): AssetSpec => ({ id: `icon.${k}`, category: 'icon', description: `Navigation icon: ${k}`, screen: 'shell', width: 24, height: 24, transparent: true, formats: ['svg'], maxKB: 2, priority: 2, safeCrop: 'Full bounds' })),
  { id: 'brand.icon', category: 'brand', description: 'App icon', screen: 'home screen', width: 512, height: 512, transparent: false, formats: ['png'], maxKB: 60, priority: 1, safeCrop: 'Middle 80% circle' },
  scene('scene.office.mayor', 'Modest mayoral office at Olathe city hall', 'office', 1, ['desk: briefing', 'tv: news', 'wall-map: map', 'calendar: dates', 'cabinet: government', 'advisor: team', 'window: weather and season'], '50% 62%'),
  scene('scene.office.campaign', 'Borrowed storefront campaign office', 'office', 1, ['desk: briefing', 'phone: race plan', 'wall-map: map'], '50% 62%'),
  scene('scene.office.home', 'Corner diner where a private citizen listens to neighbors', 'office', 2, ['table: career'], '50% 70%'),
  scene('scene.election-night', 'Watch party crowd, with no results painted in', 'night', 1), scene('scene.storm', 'Storm shelter with cots and supplies', 'storm, proposal (emergency funding)', 2, [], '50% 60%'), scene('scene.council', 'Council chamber with seven seats', 'government', 2, [], '50% 35%'),
  scene('scene.canvass', 'Volunteers on a residential street', 'race, when the week includes door knocking', 2, [], '50% 42%'), scene('scene.debate', 'School gym set for a public forum', 'debate', 2, [], '50% 62%'), scene('scene.neighborhood', 'Farmers market', 'proposal (neighborhood grants and events)', 3, [], '50% 55%'),
  scene('scene.crossing', 'Freight train at a street crossing', 'proposal (traffic)', 3, [], '50% 45%'), scene('scene.transit', 'Transit open house beside a bus', 'project (rapid bus)', 3, [], '50% 60%'),
];
const ICON: Record<string, ReactElement> = {
  office: <path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6M2 20h20" />, map: <path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" />, government: <path d="M3 20h18M4 9h16L12 4zM6 9v8M10 9v8M14 9v8M18 9v8" />, politics: <path d="M5 21V4m0 0h13l-3 4 3 4H5" />,
  world: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>, inbox: <path d="M3 13 6 5h12l3 8v6H3zM3 13h5l1 3h6l1-3h5" />, settings: <path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4" />,
};
export const Icon = ({ id }: { id: string }) => <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON[id]}</svg>;
const SKIN = ['#8d5a3b', '#e5b794', '#c98f68', '#5e3b28', '#f0cba8', '#a9714c'], HAIR = ['#20180f', '#6b4423', '#b9b2a7', '#8a2f1d', '#d3a95c', '#3d2b1f'], COAT = ['#26405f', '#5c2435', '#2e5245', '#4a4a55'];
/** Placeholder portrait. It is drawn in code, so it adds no download. */
export function Portrait({ n, name, big }: { n: number; name: string; big?: boolean }) {
  const art = ASSETS.find((a) => a.id === `portrait.${String(n % PORTRAITS).padStart(2, '0')}`)?.src, cls = `portrait${big ? ' big' : ''}`; if (art) return <img className={cls} src={art} alt={`Portrait of ${name}`} />;
  const skin = SKIN[n % 6], hair = HAIR[(n * 5 + 2) % 6], coat = COAT[n % 4], long = n % 3 === 1, bald = n % 6 === 5;
  return <svg className={cls} viewBox="0 0 60 70" role="img" aria-label={`Placeholder portrait of ${name}`}><rect width="60" height="70" fill={n % 2 ? '#3a5270' : '#4d5b52'} />{long && <path d="M15 30q0-20 15-20t15 20v20H15z" fill={hair} />}<path d="M6 70q2-20 17-22h14q15 2 17 22z" fill={coat} /><path d="m24 47 6 10 6-10z" fill="#f4eedd" /><rect x="25" y="38" width="10" height="12" fill={skin} /><ellipse cx="30" cy="29" rx="11" ry="14" fill={skin} />{!bald && <path d={n % 4 < 2 ? 'M18 28q-1-16 12-16t12 16q-3-9-9-9-8 1-15 9z' : 'M18 27q0-15 12-15t12 15q-6-7-24 0z'} fill={hair} />}{n % 5 === 2 && <path d="M21 30h7v4h-7zM32 30h7v4h-7zM28 31h4" fill="none" stroke="#20180f" />}</svg>;
}
/** Where a scene happens. The start-anywhere map will supply other places. */
export interface Setting { state: string; town: string }
export const OLATHE: Setting = { state: 'KS', town: 'Olathe' };
/** Illustrated background. Shows nothing when there is no art for that exact place, so one town's picture never
 *  stands in for another. Art is decoration only. Every action in a scene also exists as an ordinary control. */
export function Scene({ id, at = OLATHE }: { id: string | null; at?: Setting }) {
  const a = ASSETS.find((x) => x.id === id); if (!a?.src || !a.places?.includes(`${at.state}/${at.town}`)) return null;
  return <div className="scene" data-asset={a.id}><img src={a.src} alt="" decoding="async" style={{ objectPosition: a.focus }} /></div>;
}
