import { describe, it, expect } from 'vitest';
import {
  ANDAR_BAHAR_HOUSE_CARDS,
  ANDAR_BAHAR_PAYS,
  BACCARAT_HOUSE_MARGIN,
  BACCARAT_PAYS,
  CARD_FLIP_PAYS,
  DRAGON_TIGER_PAYS,
  PAIR_PLUS_PAYS,
  cardFlipWins,
  cardRank,
  dealAndarBahar,
  dealBaccarat,
  dealThreeCard,
  pokerHand,
  type PokerHand,
} from '@major/shared';

import { HOUSE_EDGE } from '../config/game.config';
import * as cards from './cards.engine';
import type { SeedContext } from '../types/engine.types';

const ctx = (nonce: number): SeedContext => ({
  serverSeed: 'card-test-server-seed',
  clientSeed: 'card-test-client',
  nonce,
  hashedServerSeed: 'x',
});

// Exact baccarat odds for an endless shoe under the house rule (a hand won by
// one or two points goes to the house), by walking every card value.
function baccaratOdds() {
  const W = [4, 1, 1, 1, 1, 1, 1, 1, 1, 1].map((x) => x / 13);
  let P = 0;
  let B = 0;
  let T = 0;
  let H = 0;
  const settle = (p: number, b: number, w: number) => {
    const gap = Math.abs(p - b);
    if (gap === 0) T += w;
    else if (gap <= BACCARAT_HOUSE_MARGIN) H += w;
    else if (p > b) P += w;
    else B += w;
  };
  for (let p1 = 0; p1 < 10; p1++)
    for (let b1 = 0; b1 < 10; b1++)
      for (let p2 = 0; p2 < 10; p2++)
        for (let b2 = 0; b2 < 10; b2++) {
          const w = W[p1] * W[b1] * W[p2] * W[b2];
          const pt = (p1 + p2) % 10;
          const bt = (b1 + b2) % 10;
          if (pt >= 8 || bt >= 8) {
            settle(pt, bt, w);
            continue;
          }
          if (pt <= 5) {
            for (let p3 = 0; p3 < 10; p3++) {
              const pf = (pt + p3) % 10;
              const draws =
                bt <= 2 ||
                (bt === 3 && p3 !== 8) ||
                (bt === 4 && p3 >= 2 && p3 <= 7) ||
                (bt === 5 && p3 >= 4 && p3 <= 7) ||
                (bt === 6 && (p3 === 6 || p3 === 7));
              if (draws) for (let b3 = 0; b3 < 10; b3++) settle(pf, (bt + b3) % 10, w * W[p3] * W[b3]);
              else settle(pf, bt, w * W[p3]);
            }
          } else if (bt <= 5) {
            for (let b3 = 0; b3 < 10; b3++) settle(pt, (bt + b3) % 10, w * W[b3]);
          } else settle(pt, bt, w);
        }
  return { PLAYER: P, BANKER: B, TIE: T, HOUSE: H };
}

describe('card games — paytables hold the configured edge', () => {
  it('baccarat: player and banker each win about 18% of hands', () => {
    const odds = baccaratOdds();
    const target = 1 - HOUSE_EDGE.BACCARAT;
    expect(odds.PLAYER).toBeGreaterThan(0.15);
    expect(odds.PLAYER).toBeLessThan(0.2);
    expect(odds.BANKER).toBeGreaterThan(0.15);
    expect(odds.BANKER).toBeLessThan(0.2);
    expect(Math.abs(odds.PLAYER * BACCARAT_PAYS.PLAYER - target)).toBeLessThan(0.005);
    expect(Math.abs(odds.BANKER * BACCARAT_PAYS.BANKER - target)).toBeLessThan(0.005);
    expect(Math.abs(odds.TIE * BACCARAT_PAYS.TIE - target)).toBeLessThan(0.005);
  });

  it('the dealt baccarat hands follow those odds', () => {
    const odds = baccaratOdds();
    const counts = { PLAYER: 0, BANKER: 0, TIE: 0, HOUSE: 0 };
    const N = 40_000;
    for (let n = 0; n < N; n++) {
      const seed = ctx(n);
      const hand = dealBaccarat(cards.cardDrawFor(seed));
      counts[hand.winner] += 1;
      expect(hand.player.length).toBeGreaterThanOrEqual(2);
      expect(hand.banker.length).toBeLessThanOrEqual(3);
    }
    for (const k of ['PLAYER', 'BANKER', 'TIE', 'HOUSE'] as const) {
      expect(Math.abs(counts[k] / N - odds[k])).toBeLessThan(0.012);
    }
  });

  it('dragon tiger: the higher card must win by six ranks', () => {
    let dragon = 0;
    for (let a = 1; a <= 13; a++) for (let b = 1; b <= 13; b++) if (a - b > 5) dragon += 1;
    expect(dragon).toBe(28);
    const target = 1 - HOUSE_EDGE.DRAGON_TIGER;
    expect(Math.abs((28 / 169) * DRAGON_TIGER_PAYS.DRAGON - target)).toBeLessThan(0.005);
    expect(Math.abs((13 / 169) * DRAGON_TIGER_PAYS.TIE - target)).toBeLessThan(0.005);
  });

  it('card flip: every bet, counted over the whole deck', () => {
    const flip = 1 - HOUSE_EDGE.CARD_FLIP;
    const rate = (bet: Parameters<typeof cardFlipWins>[0]) => {
      let wins = 0;
      for (let card = 0; card < 52; card++) if (cardFlipWins(bet, card)) wins += 1;
      return wins / 52;
    };
    expect(rate({ kind: 'COLOR', value: 'RED' })).toBeCloseTo(8 / 52, 6);
    expect(rate({ kind: 'COLOR', value: 'RED' }) * CARD_FLIP_PAYS.COLOR).toBeCloseTo(flip, 2);
    expect(rate({ kind: 'SUIT', value: 'S' }) * CARD_FLIP_PAYS.SUIT).toBeCloseTo(flip, 2);
    expect(rate({ kind: 'RANK', value: 3 }) * CARD_FLIP_PAYS.RANK).toBeCloseTo(flip, 2);
    expect(rate({ kind: 'CARD', value: 12 }) * CARD_FLIP_PAYS.CARD).toBeCloseTo(flip, 2);
  });

  it('andar bahar: a match in the first fourteen cards goes to the house', () => {
    const q = 12 / 13;
    let pAndar = 0;
    let pBahar = 0;
    for (let k = ANDAR_BAHAR_HOUSE_CARDS + 1; k < 3000; k++) {
      const w = q ** (k - 1) / 13;
      if (k % 2 === 1) pAndar += w;
      else pBahar += w;
    }
    const target = 1 - HOUSE_EDGE.ANDAR_BAHAR;
    expect(Math.abs(pAndar * ANDAR_BAHAR_PAYS.ANDAR - target)).toBeLessThan(0.006);
    expect(Math.abs(pBahar * ANDAR_BAHAR_PAYS.BAHAR - target)).toBeLessThan(0.006);
    let andar = 0;
    const N = 20_000;
    for (let n = 0; n < N; n++) {
      const seed = ctx(n);
      const hand = dealAndarBahar(cards.cardDrawFor(seed));
      const dealt = hand.andar.length + hand.bahar.length;
      const last = dealt % 2 === 1 ? hand.andar.at(-1)! : hand.bahar.at(-1)!;
      expect(cardRank(last)).toBe(cardRank(hand.joker));
      expect(hand.winner === 'HOUSE').toBe(dealt <= ANDAR_BAHAR_HOUSE_CARDS);
      if (hand.winner === 'ANDAR') andar += 1;
    }
    expect(Math.abs(andar / N - pAndar)).toBeLessThan(0.015);
  });

  it('three card poker: every one of the 22,100 hands, classified', () => {
    const tally: Record<PokerHand, number> = {
      STRAIGHT_FLUSH: 0,
      TRIPS: 0,
      STRAIGHT: 0,
      FLUSH: 0,
      PAIR: 0,
      HIGH: 0,
    };
    for (let a = 0; a < 52; a++)
      for (let b = a + 1; b < 52; b++)
        for (let c = b + 1; c < 52; c++) tally[pokerHand([a, b, c])] += 1;
    expect(tally).toEqual({
      STRAIGHT_FLUSH: 48,
      TRIPS: 52,
      STRAIGHT: 720,
      FLUSH: 1096,
      PAIR: 1440,
      HIGH: 18744,
    });
    let ev = 0;
    for (const hand of Object.keys(tally) as PokerHand[]) ev += tally[hand] * PAIR_PLUS_PAYS[hand];
    expect(Math.abs(ev / 22100 - (1 - HOUSE_EDGE.THREE_CARD_POKER))).toBeLessThan(0.001);
  });

  it('three card poker deals three different cards', () => {
    for (let n = 0; n < 2000; n++) {
      const dealt = dealThreeCard(cards.cardDrawFor(ctx(n)));
      expect(new Set(dealt).size).toBe(3);
      for (const card of dealt) expect(card >= 0 && card < 52).toBe(true);
    }
  });
});

describe('card games — engines', () => {
  it('are deterministic per seed', () => {
    expect(cards.playBaccarat({ bet: 'PLAYER' }, ctx(7))).toEqual(cards.playBaccarat({ bet: 'PLAYER' }, ctx(7)));
    expect(cards.playThreeCard({}, ctx(7))).toEqual(cards.playThreeCard({}, ctx(7)));
  });

  it('pay nothing on a house hand or, for a banker bet, a tie', () => {
    const seen = new Set<string>();
    for (let n = 0; n < 5000; n++) {
      const r = cards.playBaccarat({ bet: 'BANKER' }, ctx(n));
      const winner = String(r.resultData.winner);
      if (winner === 'HOUSE' || winner === 'TIE') {
        expect(r.multiplier).toBe(0);
        expect(r.win).toBe(false);
        seen.add(winner);
      }
    }
    expect(seen).toEqual(new Set(['HOUSE', 'TIE']));
  });

  it('refuse house cards on the card flip', () => {
    expect(cards.CARD_VALIDATORS.CARD_FLIP({ bet: { kind: 'RANK', value: 13 } })).toBe(false);
    expect(cards.CARD_VALIDATORS.CARD_FLIP({ bet: { kind: 'RANK', value: 1 } })).toBe(false);
    expect(cards.CARD_VALIDATORS.CARD_FLIP({ bet: { kind: 'CARD', value: 0 } })).toBe(false);
  });

  it('validate bets before anything is dealt', () => {
    expect(cards.CARD_VALIDATORS.BACCARAT({ bet: 'PLAYER' })).toBe(true);
    expect(cards.CARD_VALIDATORS.BACCARAT({ bet: 'DRAGON' })).toBe(false);
    expect(cards.CARD_VALIDATORS.CARD_FLIP({ bet: { kind: 'RANK', value: 14 } })).toBe(false);
    expect(cards.CARD_VALIDATORS.CARD_FLIP({ bet: { kind: 'SUIT', value: 'H' } })).toBe(true);
    expect(cards.CARD_VALIDATORS.ANDAR_BAHAR({ bet: 'andar' })).toBe(false);
  });
});
