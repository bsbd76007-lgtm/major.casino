import type { SlotGameConfig } from '../types';
import { HEARTS_OF_AURORA } from './heartsOfAurora';

export { HEARTS_OF_AURORA };

/** Every framework slot, by id. Adding a game is a config file plus an entry here. */
export const SLOT_GAMES: Readonly<Record<string, SlotGameConfig>> = {
  [HEARTS_OF_AURORA.id]: HEARTS_OF_AURORA,
};

/** The Prisma GameType each game settles as → its config. */
export const SLOT_GAMES_BY_TYPE: Readonly<Record<string, SlotGameConfig>> = Object.fromEntries(
  Object.values(SLOT_GAMES).map((g) => [g.gameType, g])
);
