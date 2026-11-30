import {
  CARD_FLIP_PAYS,
  PAIR_PLUS_PAYS,
  cardFlipWins,
  dealThreeCard,
  isCardFlipBet,
  pokerHand,
  shoeCard,
  type CardDraw,
  type CardFlipBet,
} from '@major/shared';

import { floatAt } from './provable';
import type { EngineResult, SeedContext } from '../types/engine.types';

// The provably fair float for each cursor of a round, as cards are dealt.
export function cardDrawFor(seed: SeedContext): CardDraw {
  return (cursor) => floatAt(seed.serverSeed, seed.clientSeed, seed.nonce, cursor);
}

// Each validator runs before the stake is taken, so a malformed bet is
// refused without touching the balance.
export const CARD_VALIDATORS = {
  THREE_CARD_POKER: () => true,
  CARD_FLIP: (p: Record<string, unknown>) => isCardFlipBet(p.bet),
} as const;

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
