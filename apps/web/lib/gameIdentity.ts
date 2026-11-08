import type { GameSlug } from '@/components/icons';

export type GameEngineType =
  | 'CRASH'
  | 'MINES'
  | 'ROULETTE'
  | 'COINFLIP'
  | 'PLINKO'
  | 'DICE'
  | 'LIMBO'
  | 'KENO'
  | 'CHICKEN'
  | 'SLOTS'
  | 'AVIA'
  | 'BACCARAT'
  | 'DRAGON_TIGER'
  | 'ANDAR_BAHAR'
  | 'THREE_CARD_POKER'
  | 'CARD_FLIP'
  | 'BLACKJACK'
  | 'HIGHWAY';

interface GameIdentity {
  slug: GameSlug;
  name: string;
}

const IDENTITY: Record<GameEngineType, GameIdentity> = {
  CRASH: { slug: 'crash', name: 'Crash' },
  MINES: { slug: 'mines', name: 'Mines' },
  ROULETTE: { slug: 'roulette', name: 'Roulette' },
  COINFLIP: { slug: 'coinflip', name: 'Coinflip' },
  PLINKO: { slug: 'plinko', name: 'Plinko' },
  DICE: { slug: 'dice', name: 'Dice' },
  LIMBO: { slug: 'limbo', name: 'Limbo' },
  KENO: { slug: 'keno', name: 'Keno' },
  CHICKEN: { slug: 'chicken', name: 'Chicken Road' },
  SLOTS: { slug: 'slots', name: 'Slots' },
  AVIA: { slug: 'avia-masters', name: 'Avia Masters' },
  BACCARAT: { slug: 'baccarat', name: 'Baccarat' },
  DRAGON_TIGER: { slug: 'dragon-tiger', name: 'Dragon Tiger' },
  ANDAR_BAHAR: { slug: 'andar-bahar', name: 'Andar Bahar' },
  THREE_CARD_POKER: { slug: 'three-card-poker', name: 'Three Card Poker' },
  CARD_FLIP: { slug: 'card-flip', name: 'Card Flip' },
  BLACKJACK: { slug: 'blackjack', name: 'Blackjack' },
  HIGHWAY: { slug: 'highway', name: 'Highway' },
};

const UNKNOWN: GameIdentity = { slug: 'crash', name: 'Unknown' };

export function gameIdentity(gameType: string): GameIdentity {
  return IDENTITY[gameType as GameEngineType] ?? UNKNOWN;
}

export function gameName(gameType: string): string {
  return gameIdentity(gameType).name;
}

export function gameHref(gameType: string): string | null {
  const known = IDENTITY[gameType as GameEngineType];
  return known ? `/games/${known.slug}` : null;
}
