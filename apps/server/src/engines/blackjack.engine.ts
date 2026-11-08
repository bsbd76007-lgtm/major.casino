import { provableShuffle } from './provable';
import type { SeedContext } from '../types/engine.types';

// Blackjack from one deck shuffled by the round's seed. The deck is fixed the
// moment the bet lands; the player's choices only decide how many cards are
// taken from it. Dealer stands on all 17s. House rules, shown at the table: the
// dealer wins every tie, and a dealer total of exactly 22 also beats the player.
// No split or insurance.

// Played well, these rules and payouts return about 88%.
export const BLACKJACK_PAYS = { natural: 2.5, win: 2.25 } as const;

export interface BlackjackHandState {
  deck: number[];
  next: number;
  player: number[];
  dealer: number[];
}

const pointsOf = (card: number) => {
  const rank = Math.floor(card / 4) + 1;
  return rank === 1 ? 11 : Math.min(rank, 10);
};

export function handTotal(cards: readonly number[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    total += pointsOf(card);
    if (pointsOf(card) === 11) aces += 1;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 };
}

export const isNatural = (cards: readonly number[]) => cards.length === 2 && handTotal(cards).total === 21;

export function dealBlackjack(seed: SeedContext): BlackjackHandState {
  const deck = provableShuffle(52, seed.serverSeed, seed.clientSeed, seed.nonce);
  return { deck, next: 4, player: [deck[0], deck[2]], dealer: [deck[1], deck[3]] };
}

export function drawToPlayer(state: BlackjackHandState): number {
  const card = state.deck[state.next];
  state.next += 1;
  state.player.push(card);
  return card;
}

export function playDealer(state: BlackjackHandState): void {
  while (handTotal(state.dealer).total < 17) {
    state.dealer.push(state.deck[state.next]);
    state.next += 1;
  }
}

export type BlackjackOutcome = 'NATURAL' | 'WIN' | 'LOSE' | 'BUST' | 'TIE';

// The multiplier applies to the total staked, doubled stake included.
export function settleBlackjack(state: BlackjackHandState): { outcome: BlackjackOutcome; multiplier: number } {
  const player = handTotal(state.player).total;
  if (player > 21) return { outcome: 'BUST', multiplier: 0 };
  const dealer = handTotal(state.dealer).total;
  if (isNatural(state.player) && !isNatural(state.dealer)) {
    return { outcome: 'NATURAL', multiplier: BLACKJACK_PAYS.natural };
  }
  if (dealer === 22) return { outcome: 'LOSE', multiplier: 0 };
  if (dealer > 21 || player > dealer) return { outcome: 'WIN', multiplier: BLACKJACK_PAYS.win };
  return { outcome: player === dealer ? 'TIE' : 'LOSE', multiplier: 0 };
}
