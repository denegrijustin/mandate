import rows from '../../data/regions.json' with { type: 'json' };
/** Illustrative visual direction for 412 places, supplied with the artwork. It holds no coordinates, boundaries,
 *  populations or office rules, and `issue` is a sample storyline, not a report of what residents want. */
export interface RegionProfile { id: string; state: string; name: string; region: string; town: string; show: string; issue: string; avoid: string }
export type RegionMatch = { status: 'brief'; profile: RegionProfile } | { status: 'ambiguous' | 'unmapped'; options: string[] };
export const REGIONS: readonly RegionProfile[] = rows;
const norm = (x: string | undefined) => (x ?? '').trim().toLowerCase();
/** Finds the profile for an exact town, or for a region ID. It never guesses a nearby place: two towns with one
 *  name give 'ambiguous' and their IDs, and a town that is not listed gives 'unmapped'. */
export function resolveRegion({ state, town, regionId }: { state: string; town?: string; regionId?: string }): RegionMatch {
  const hits = REGIONS.filter((r) => norm(r.state) === norm(state) && (regionId ? r.id === regionId : !!norm(town) && norm(r.town) === norm(town)));
  return hits.length === 1 ? { status: 'brief', profile: hits[0]! } : { status: hits.length ? 'ambiguous' : 'unmapped', options: hits.map((r) => r.id) };
}
