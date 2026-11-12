// Card games. A card is an id 0–51: rank = floor(id / 4) + 1 (1 = ace,
// 11–13 = J Q K), suit = id % 4 (0 ♠, 1 ♥, 2 ♦, 3 ♣).
//
// Everything here is pure: each game takes a `draw(cursor)` that returns a
// provably fair float in [0, 1) for that cursor, so the server engine and a
// browser verifier deal the same cards from the same seed.
//
// Dragon Tiger and Card Flip deal from an endless
// shoe (every card drawn independently, as from a continuous shuffler);
// Three Card Poker deals three distinct cards from one shuffled deck.
// Every payout below is priced off those exact odds, not chosen by feel.
//
// House rules: each table has a published rule that hands some rounds to the
// house, the way the zero does in roulette, so a main bet wins about 15–18% of
// the time. The rule is shown at the table and is part of the dealt result —
// the cards themselves are never skewed.

export type CardDraw = (cursor: number) => number;

export const CARD_SUITS = ['S', 'H', 'D', 'C'] as const;
export type CardSuit = (typeof CARD_SUITS)[number];

export function cardRank(card: number): number {
  return Math.floor(card / 4) + 1;
}

export function cardSuit(card: number): CardSuit {
  return CARD_SUITS[card % 4];
}

export function isRedCard(card: number): boolean {
  const suit = card % 4;
  return suit === 1 || suit === 2;
}

export function shoeCard(draw: CardDraw, cursor: number): number {
  return Math.min(51, Math.floor(draw(cursor) * 52));
}

// --- Dragon Tiger -----------------------------------------------------------

export type DragonTigerBet = 'DRAGON' | 'TIGER' | 'TIE';
export type DragonTigerOutcome = DragonTigerBet | 'HOUSE';

// One card each, ace low. House rule: the higher card has to win by six
// ranks or more — closer than that the house takes it. Dragon or tiger wins
// 28/169 of the time, a tie 13/169.
export const DRAGON_TIGER_HOUSE_MARGIN = 5;
export const DRAGON_TIGER_PAYS: Record<DragonTigerBet, number> = {
  DRAGON: 5.31,
  TIGER: 5.31,
  TIE: 11.44,
};

export function dealDragonTiger(draw: CardDraw) {
  const dragon = shoeCard(draw, 0);
  const tiger = shoeCard(draw, 1);
  const d = cardRank(dragon);
  const t = cardRank(tiger);
  const gap = Math.abs(d - t);
  const winner: DragonTigerOutcome =
    gap === 0 ? 'TIE' : gap <= DRAGON_TIGER_HOUSE_MARGIN ? 'HOUSE' : d > t ? 'DRAGON' : 'TIGER';
  return { dragon, tiger, winner };
}

// --- Three Card Poker (Pair Plus) ------------------------------------------

export type PokerHand = 'STRAIGHT_FLUSH' | 'TRIPS' | 'STRAIGHT' | 'FLUSH' | 'PAIR' | 'HIGH';

// Out of 22,100 three-card hands: 48 straight flushes, 52 trips, 720
// straights, 1,096 flushes, and 1,440 pairs of tens or better (a lower pair
// counts as a high card). This table returns 87.71%.
export const PAIR_PLUS_MIN_PAIR = 10;
export const PAIR_PLUS_PAYS: Record<PokerHand, number> = {
  STRAIGHT_FLUSH: 40,
  TRIPS: 30,
  STRAIGHT: 6,
  FLUSH: 4,
  PAIR: 5,
  HIGH: 0,
};

export function pokerHand(cards: readonly number[]): PokerHand {
  const ranks = cards.map(cardRank).sort((a, b) => a - b);
  const flush = cards.every((c) => c % 4 === cards[0] % 4);
  const trips = ranks[0] === ranks[2];
  const pair = !trips && (ranks[0] === ranks[1] || ranks[1] === ranks[2]);
  const distinct = !trips && !pair;
  // A plays low (A-2-3) and high (Q-K-A).
  const straight =
    distinct &&
    ((ranks[2] - ranks[0] === 2) || (ranks[0] === 1 && ranks[1] === 12 && ranks[2] === 13));
  if (straight && flush) return 'STRAIGHT_FLUSH';
  if (trips) return 'TRIPS';
  if (straight) return 'STRAIGHT';
  if (flush) return 'FLUSH';
  if (pair) {
    // Aces pair high here; a pair below tens does not pay.
    const paired = ranks[0] === ranks[1] ? ranks[0] : ranks[1];
    const value = paired === 1 ? 14 : paired;
    return value >= PAIR_PLUS_MIN_PAIR ? 'PAIR' : 'HIGH';
  }
  return 'HIGH';
}

// Three distinct cards: a seeded Fisher–Yates over one deck, first three.
export function dealThreeCard(draw: CardDraw): number[] {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 48; i -= 1) {
    const j = Math.floor(draw(51 - i) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return [deck[51], deck[50], deck[49]];
}

// --- Card Flip --------------------------------------------------------------

export type CardFlipBet =
  | { kind: 'COLOR'; value: 'RED' | 'BLACK' }
  | { kind: 'SUIT'; value: CardSuit }
  | { kind: 'RANK'; value: number }
  | { kind: 'CARD'; value: number };

// House rule: sixes and up and aces are house cards; when one turns up, every
// bet loses. Only 2–5 can be called by rank or as an exact card. Against one
// card: colour 8/52, suit 4/52, rank 4/52, card 1/52.
export const CARD_FLIP_MAX_RANK = 5;
export const CARD_FLIP_PAYS = {
  COLOR: 5.72,
  SUIT: 11.44,
  RANK: 11.44,
  CARD: 45.76,
} as const;

export function isHouseCard(card: number): boolean {
  const rank = cardRank(card);
  return rank === 1 || rank > CARD_FLIP_MAX_RANK;
}

export function cardFlipWins(bet: CardFlipBet, card: number): boolean {
  if (isHouseCard(card)) return false;
  switch (bet.kind) {
    case 'COLOR':
      return isRedCard(card) === (bet.value === 'RED');
    case 'SUIT':
      return cardSuit(card) === bet.value;
    case 'RANK':
      return cardRank(card) === bet.value;
    case 'CARD':
      return card === bet.value;
  }
}

export function isCardFlipBet(value: unknown): value is CardFlipBet {
  if (!value || typeof value !== 'object') return false;
  const { kind, value: v } = value as { kind?: unknown; value?: unknown };
  if (kind === 'COLOR') return v === 'RED' || v === 'BLACK';
  if (kind === 'SUIT') return typeof v === 'string' && (CARD_SUITS as readonly string[]).includes(v);
  if (kind === 'RANK') return Number.isInteger(v) && (v as number) >= 2 && (v as number) <= CARD_FLIP_MAX_RANK;
  if (kind === 'CARD') {
    return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 51 && !isHouseCard(v as number);
  }
  return false;
}
