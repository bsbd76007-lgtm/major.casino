import type { GameType } from '@major/shared';

export {
  BET_LIMITS,
  MINES,
  CHICKEN,
  CRASH,
  ROULETTE_RED,
  ROULETTE_WHEEL_ORDER,
  PLINKO_TABLES,
  PLINKO_ROWS,
  LIMBO,
  KENO_TILE_COUNT,
  KENO_DRAW_COUNT,
  KENO_MAX_PICKS,
  KENO_PAYTABLE,
  SLOTS_REELS,
  SLOTS_ROWS,
  SLOTS_SYMBOLS,
  SLOTS_WEIGHTS,
  SLOTS_PAYTABLE,
  SLOTS_PAYLINES,
  SLOTS_PAYLINE_NAMES,
} from '@major/shared';

export const HOUSE_EDGE: Record<GameType, number> = {
  CRASH: 0.15,
  MINES: 0.08,
  ROULETTE: 0,
  COINFLIP: 0.08,
  PLINKO: 0.08,
  DICE: 0.08,
  LIMBO: 0.08,
  KENO: 0.08,
  CHICKEN: 0.08,
  AVIA: 0.12,
  SLOTS: 0.1,
  // Card games: the edge each paytable in @major/shared cards.constants is
  // priced to (Three Card Poker's fixed Pair Plus table comes out at 12.29%).
  BACCARAT: 0.12,
  DRAGON_TIGER: 0.12,
  ANDAR_BAHAR: 0.12,
  THREE_CARD_POKER: 0.1229,
  CARD_FLIP: 0.12,
  BLACKJACK: 0.12,
  HIGHWAY: 0.1,
  BEAVER_DAM: 0.04,
};

export const ROULETTE_PAYOUTS = {
  straight: 36,
  color: 2,
  parity: 2,
  range: 2,
  dozen: 3,
  column: 3,
} as const;
