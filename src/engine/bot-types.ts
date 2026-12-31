import type { GameState, OfficeId } from './types.ts';
import type { Style } from './bot.ts';
export type { Command, GameState } from './types.ts';
export interface NewCareerOptions { /** Build and sign in town each week. */ town?: boolean; style?: Style; staff?: boolean; projects?: boolean; run?: boolean; metro?: boolean; capitol?: boolean; /** Take every company offer, then keep each promise or turn on it. */ deals?: 'keep' | 'cross'; office?: OfficeId; stopAtResult?: boolean; check?: (s: GameState) => void }
