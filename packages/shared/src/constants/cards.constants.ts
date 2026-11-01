// Card games. A card is an id 0–51: rank = floor(id / 4) + 1 (1 = ace,
// 11–13 = J Q K), suit = id % 4 (0 ♠, 1 ♥, 2 ♦, 3 ♣).
//
// Everything here is pure: each game takes a `draw(cursor)` that returns a
// provably fair float in [0, 1) for that cursor, so the server engine and a
// browser verifier deal the same cards from the same seed.
//
// Baccarat, Dragon Tiger, Andar Bahar and Card Flip deal from an endless
// shoe (every card drawn independently, as from a continuous shuffler);
// Three Card Poker deals three distinct cards from one shuffled deck.
// Every payout below is priced off those exact odds, not chosen by feel.
//
// House rules: each table has a published rule that hands some rounds to the
// house, the way the zero does in roulette, so a main bet wins about 20% of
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

// --- Baccarat --------------------------------------------------------------

export type BaccaratBet = 'PLAYER' | 'BANKER' | 'TIE';
export type BaccaratOutcome = BaccaratBet | 'HOUSE';

// House rule: a hand won by three points or fewer goes to the house, and a
// tie beats Player and Banker bets. Exact odds for an endless shoe: player
// 0.236010, banker 0.228893, tie 0.095426.
export const BACCARAT_HOUSE_MARGIN = 3;
export const BACCARAT_PAYS: Record<BaccaratBet, number> = {
  PLAYER: 3.81,
  BANKER: 3.93,
  TIE: 9.43,
};

function baccaratValue(card: number): number {
  const rank = cardRank(card);
  return rank >= 10 ? 0 : rank;
}

export interface BaccaratHand {
  player: number[];
  banker: number[];
  playerTotal: number;
  bankerTotal: number;
  winner: BaccaratOutcome;
}

export function dealBaccarat(draw: CardDraw): BaccaratHand {
  let cursor = 0;
  const next = () => shoeCard(draw, cursor++);
  const player = [next()];
  const banker = [next()];
  player.push(next());
  banker.push(next());
  const total = (cards: number[]) => cards.reduce((sum, c) => sum + baccaratValue(c), 0) % 10;

  let pt = total(player);
  let bt = total(banker);
  if (pt < 8 && bt < 8) {
    let third: number | null = null;
    if (pt <= 5) {
      const card = next();
      player.push(card);
      third = baccaratValue(card);
      pt = total(player);
    }
    const bankerDraws =
      third === null
        ? bt <= 5
        : bt <= 2 ||
          (bt === 3 && third !== 8) ||
          (bt === 4 && third >= 2 && third <= 7) ||
          (bt === 5 && third >= 4 && third <= 7) ||
          (bt === 6 && (third === 6 || third === 7));
    if (bankerDraws) {
      banker.push(next());
      bt = total(banker);
    }
  }
  const margin = Math.abs(pt - bt);
  const winner: BaccaratOutcome =
    margin === 0 ? 'TIE' : margin <= BACCARAT_HOUSE_MARGIN ? 'HOUSE' : pt > bt ? 'PLAYER' : 'BANKER';
  return { player, banker, playerTotal: pt, bankerTotal: bt, winner };
}

export function baccaratMultiplier(bet: BaccaratBet, winner: BaccaratOutcome): number {
  return bet === winner ? BACCARAT_PAYS[bet] : 0;
}

// --- Dragon Tiger -----------------------------------------------------------

export type DragonTigerBet = 'DRAGON' | 'TIGER' | 'TIE';
export type DragonTigerOutcome = DragonTigerBet | 'HOUSE';

// One card each, ace low. House rule: the higher card has to win by five
// ranks or more — closer than that the house takes it. Dragon or tiger wins
// 36/169 of the time, a tie 13/169.
export const DRAGON_TIGER_HOUSE_MARGIN = 4;
export const DRAGON_TIGER_PAYS: Record<DragonTigerBet, number> = {
  DRAGON: 4.22,
  TIGER: 4.22,
  TIE: 11.7,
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

// --- Andar Bahar -----------------------------------------------------------

export type AndarBaharBet = 'ANDAR' | 'BAHAR';
export type AndarBaharOutcome = AndarBaharBet | 'HOUSE';

// A joker card is turned, then cards go Andar, Bahar, Andar… until one
// matches its rank. House rule: a match within the first ten cards dealt
// goes to the house. Andar then wins 0.233551 of the time, Bahar 0.215586.
export const ANDAR_BAHAR_HOUSE_CARDS = 10;
export const ANDAR_BAHAR_PAYS: Record<AndarBaharBet, number> = {
  ANDAR: 3.85,
  BAHAR: 4.17,
};

// A match comes within a few dozen cards; the cap only bounds the loop
// (the chance of reaching it is below 1e-13).
export const ANDAR_BAHAR_MAX_CARDS = 400;

export function dealAndarBahar(draw: CardDraw) {
  const joker = shoeCard(draw, 0);
  const rank = cardRank(joker);
  const andar: number[] = [];
  const bahar: number[] = [];
  let winner: AndarBaharOutcome = 'BAHAR';
  for (let i = 0; i < ANDAR_BAHAR_MAX_CARDS; i += 1) {
    const card = shoeCard(draw, i + 1);
    const side: AndarBaharBet = i % 2 === 0 ? 'ANDAR' : 'BAHAR';
    (side === 'ANDAR' ? andar : bahar).push(card);
    if (cardRank(card) === rank) {
      winner = i < ANDAR_BAHAR_HOUSE_CARDS ? 'HOUSE' : side;
      break;
    }
  }
  return { joker, andar, bahar, winner };
}

// --- Three Card Poker (Pair Plus) ------------------------------------------

export type PokerHand = 'STRAIGHT_FLUSH' | 'TRIPS' | 'STRAIGHT' | 'FLUSH' | 'PAIR' | 'HIGH';

// Out of 22,100 three-card hands: 48 straight flushes, 52 trips, 720
// straights, 1,096 flushes, and 2,592 pairs of sixes or better (a lower pair
// counts as a high card). This table returns 90.32%.
export const PAIR_PLUS_MIN_PAIR = 6;
export const PAIR_PLUS_PAYS: Record<PokerHand, number> = {
  STRAIGHT_FLUSH: 40,
  TRIPS: 30,
  STRAIGHT: 6,
  FLUSH: 4,
  PAIR: 3,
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
    // Aces pair high here; a pair below sixes does not pay.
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

// House rule: eights and up — 8, 9, 10, J, Q, K — and aces are house cards;
// when one turns up, every bet loses. Only 2–7 can be called by rank or as an
// exact card. Against one card: colour 12/52, suit 6/52, rank 4/52, card 1/52.
export const CARD_FLIP_MAX_RANK = 7;
export const CARD_FLIP_PAYS = {
  COLOR: 3.9,
  SUIT: 7.8,
  RANK: 11.7,
  CARD: 46.8,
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
