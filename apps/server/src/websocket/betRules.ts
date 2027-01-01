import { Prisma } from '@prisma/client';
import { AVIA } from '@major/shared';

import { avia, blackjack, cards } from '../engines';
import type { BlackjackHandState } from '../engines/blackjack.engine';

// Bet rules shared by the real handlers (socket.server.ts) and the demo ones
// (demo.ts), so a demo round can never accept, charge or show anything the
// real game would not.

const D = Prisma.Decimal;

/** Only medium is offered; the other modes stay in the engine for old rounds. */
export const CHICKEN_OPEN_MODES: ReadonlySet<string> = new Set(['medium']);

export type InstantBetCheck =
  | { ok: true; charged: string; params: Record<string, unknown> }
  | { ok: false; code: string; message: string };

/** Checks a single-step bet and works out what it costs (stake plus any fee). */
export function checkInstantBet(
  gameType: string,
  amount: string,
  raw: Record<string, unknown>
): InstantBetCheck {
  let charged = amount;
  let params = raw;

  if (gameType === 'AVIA') {
    const mode = params.mode ?? 'fast';
    if (!avia.isAviaMode(mode)) {
      return { ok: false, code: 'BAD_REQUEST', message: `Unknown Avia mode: ${String(mode)}` };
    }
    const safe = params.safe === true;
    if (safe) {
      const cap = avia.safeLandingMaxStake(mode);
      let stake: Prisma.Decimal;
      try {
        stake = new D(amount);
      } catch {
        return { ok: false, code: 'BAD_REQUEST', message: 'Invalid bet amount' };
      }
      if (stake.gt(cap)) {
        return {
          ok: false,
          code: 'SAFE_LANDING_LIMIT',
          message: `Safe landing covers bets up to $${cap.toFixed(2)} at this speed`,
        };
      }
      charged = stake.plus(AVIA.safeLanding.fee).toFixed(2);
    }
    params = { mode, safe };
  }

  const validate = cards.CARD_VALIDATORS[gameType as keyof typeof cards.CARD_VALIDATORS];
  if (validate && !validate(params)) {
    return { ok: false, code: 'BAD_PARAMS', message: 'Invalid bet for this table' };
  }
  return { ok: true, charged, params };
}

/** What the player may see of a hand in play. */
export function blackjackView(hand: BlackjackHandState) {
  return {
    gameType: 'BLACKJACK',
    player: hand.player,
    // Only the up-card: the hole card and the deck stay on the server.
    dealerUp: hand.dealer[0],
    total: blackjack.handTotal(hand.player).total,
    canDouble: hand.player.length === 2,
  };
}
