export interface WorldShape { meta: { source: string; license: string; width: number; height: number }; nations: { id: string; at: [number, number]; d: string }[]; rest: string }
/** Where trips begin. */
export const usPlace = (d: WorldShape): [number, number] => d.nations.find((x) => x.id === 'US')!.at;
