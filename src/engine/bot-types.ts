import type { GameState, OfficeId } from './types.ts';
import type { Style } from './bot.ts';
export type { Command, GameState } from './types.ts';
export interface NewCareerOptions { style?: Style; staff?: boolean; projects?: boolean; run?: boolean; metro?: boolean; capitol?: boolean; office?: OfficeId; stopAtResult?: boolean; check?: (s: GameState) => void }
