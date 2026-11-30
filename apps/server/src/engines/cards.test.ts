import { describe, it, expect } from 'vitest';
import {
  CARD_FLIP_PAYS,
  PAIR_PLUS_PAYS,
  cardFlipWins,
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

describe('card games — paytables hold the configured edge', () => {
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
    expect(cards.playThreeCard({}, ctx(7))).toEqual(cards.playThreeCard({}, ctx(7)));
  });

  it('refuse house cards on the card flip', () => {
    expect(cards.CARD_VALIDATORS.CARD_FLIP({ bet: { kind: 'RANK', value: 13 } })).toBe(false);
    expect(cards.CARD_VALIDATORS.CARD_FLIP({ bet: { kind: 'RANK', value: 1 } })).toBe(false);
    expect(cards.CARD_VALIDATORS.CARD_FLIP({ bet: { kind: 'CARD', value: 0 } })).toBe(false);
  });

  it('validate bets before anything is dealt', () => {
    expect(cards.CARD_VALIDATORS.CARD_FLIP({ bet: { kind: 'RANK', value: 14 } })).toBe(false);
    expect(cards.CARD_VALIDATORS.CARD_FLIP({ bet: { kind: 'SUIT', value: 'H' } })).toBe(true);
  });
});
