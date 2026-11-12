import {
  CARD_FLIP_PAYS,
  DRAGON_TIGER_PAYS,
  PAIR_PLUS_PAYS,
  cardFlipWins,
  dealDragonTiger,
  dealThreeCard,
  isCardFlipBet,
  pokerHand,
  shoeCard,
  type CardDraw,
  type CardFlipBet,
  type DragonTigerBet,
} from '@major/shared';

import { floatAt } from './provable';
import type { EngineResult, SeedContext } from '../types/engine.types';

// The provably fair float for each cursor of a round, as cards are dealt.
export function cardDrawFor(seed: SeedContext): CardDraw {
  return (cursor) => floatAt(seed.serverSeed, seed.clientSeed, seed.nonce, cursor);
}

const oneOf =
  <T extends string>(options: readonly T[]) =>
  (value: unknown): value is T =>
    typeof value === 'string' && (options as readonly string[]).includes(value);

const isDragonTigerBet = oneOf<DragonTigerBet>(['DRAGON', 'TIGER', 'TIE']);

// Each validator runs before the stake is taken, so a malformed bet is
// refused without touching the balance.
export const CARD_VALIDATORS = {
  DRAGON_TIGER: (p: Record<string, unknown>) => isDragonTigerBet(p.bet),
  THREE_CARD_POKER: () => true,
  CARD_FLIP: (p: Record<string, unknown>) => isCardFlipBet(p.bet),
} as const;

export function playDragonTiger(params: { bet: DragonTigerBet }, seed: SeedContext): EngineResult {
  if (!isDragonTigerBet(params.bet)) throw new Error('dragon tiger: bet must be DRAGON, TIGER or TIE');
  const hand = dealDragonTiger(cardDrawFor(seed));
  const multiplier = hand.winner === params.bet ? DRAGON_TIGER_PAYS[params.bet] : 0;
  return { win: multiplier > 0, multiplier, resultData: { ...hand, bet: params.bet } };
}

export function playThreeCard(_params: Record<string, unknown>, seed: SeedContext): EngineResult {
  const cards = dealThreeCard(cardDrawFor(seed));
  const hand = pokerHand(cards);
  const multiplier = PAIR_PLUS_PAYS[hand];
  return { win: multiplier > 0, multiplier, resultData: { cards, hand } };
}

export function playCardFlip(params: { bet: CardFlipBet }, seed: SeedContext): EngineResult {
  if (!isCardFlipBet(params.bet)) throw new Error('card flip: invalid bet');
  const card = shoeCard(cardDrawFor(seed), 0);
  const multiplier = cardFlipWins(params.bet, card) ? CARD_FLIP_PAYS[params.bet.kind] : 0;
  return { win: multiplier > 0, multiplier, resultData: { card, bet: params.bet } };
}
