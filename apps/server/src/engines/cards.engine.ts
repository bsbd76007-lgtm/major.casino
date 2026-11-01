import {
  ANDAR_BAHAR_PAYS,
  BACCARAT_PAYS,
  CARD_FLIP_PAYS,
  DRAGON_TIGER_PAYS,
  PAIR_PLUS_PAYS,
  baccaratMultiplier,
  cardFlipWins,
  dealAndarBahar,
  dealBaccarat,
  dealDragonTiger,
  dealThreeCard,
  isCardFlipBet,
  pokerHand,
  shoeCard,
  type AndarBaharBet,
  type BaccaratBet,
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

const isBaccaratBet = oneOf<BaccaratBet>(['PLAYER', 'BANKER', 'TIE']);
const isDragonTigerBet = oneOf<DragonTigerBet>(['DRAGON', 'TIGER', 'TIE']);
const isAndarBaharBet = oneOf<AndarBaharBet>(['ANDAR', 'BAHAR']);

// Each validator runs before the stake is taken, so a malformed bet is
// refused without touching the balance.
export const CARD_VALIDATORS = {
  BACCARAT: (p: Record<string, unknown>) => isBaccaratBet(p.bet),
  DRAGON_TIGER: (p: Record<string, unknown>) => isDragonTigerBet(p.bet),
  ANDAR_BAHAR: (p: Record<string, unknown>) => isAndarBaharBet(p.bet),
  THREE_CARD_POKER: () => true,
  CARD_FLIP: (p: Record<string, unknown>) => isCardFlipBet(p.bet),
} as const;

export function playBaccarat(params: { bet: BaccaratBet }, seed: SeedContext): EngineResult {
  if (!isBaccaratBet(params.bet)) throw new Error('baccarat: bet must be PLAYER, BANKER or TIE');
  const hand = dealBaccarat(cardDrawFor(seed));
  const multiplier = baccaratMultiplier(params.bet, hand.winner);
  return {
    win: multiplier > 1,
    multiplier,
    resultData: { ...hand, bet: params.bet, pays: BACCARAT_PAYS[params.bet] },
  };
}

export function playDragonTiger(params: { bet: DragonTigerBet }, seed: SeedContext): EngineResult {
  if (!isDragonTigerBet(params.bet)) throw new Error('dragon tiger: bet must be DRAGON, TIGER or TIE');
  const hand = dealDragonTiger(cardDrawFor(seed));
  const multiplier = hand.winner === params.bet ? DRAGON_TIGER_PAYS[params.bet] : 0;
  return { win: multiplier > 0, multiplier, resultData: { ...hand, bet: params.bet } };
}

export function playAndarBahar(params: { bet: AndarBaharBet }, seed: SeedContext): EngineResult {
  if (!isAndarBaharBet(params.bet)) throw new Error('andar bahar: bet must be ANDAR or BAHAR');
  const hand = dealAndarBahar(cardDrawFor(seed));
  const multiplier = hand.winner === params.bet ? ANDAR_BAHAR_PAYS[params.bet] : 0;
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
