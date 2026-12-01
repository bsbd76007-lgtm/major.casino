'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import { roundNet, useRoundSession } from '@/components/games/RoundSession';
import { useStageFx } from '@/components/games/StageFx';
import { fromUnits, isDecimalString } from '@/lib/decimal';

// What a settled round does after its result is on the board. There is no
// result card any more — neither the win card nor the "no luck" card: the
// board itself shows the outcome and the header balance shows the money.
// Mounting this still counts the round once toward the session tally and
// plays its win or loss sound. The props are unchanged so every game page
// keeps passing the same round data.

export interface RoundResultProps {
  win: boolean;
  payout?: string | null;
  /** The stake, so the session tally records payout − stake. */
  stake?: string | null;
  currency?: string;
  multiplier?: number | null;
  /** Kept for the callers' sake; nothing is rendered. */
  detail?: ReactNode;
  badge?: ReactNode;
  title?: string;
  bust?: boolean;
}

/** The pocket number as a coloured ball — a roulette page may still pass it as `badge`. */
export function RouletteBall({ pocket, color }: { pocket: number; color: string }) {
  return (
    <span data-color={color} aria-label={`${pocket} ${color.toLowerCase()}`}>
      {pocket}
    </span>
  );
}

export function RoundResult({ win, payout = null, stake = null, currency, multiplier = null }: RoundResultProps) {
  const hasStake = Boolean(stake && isDecimalString(stake));
  const net = roundNet(hasStake ? stake : null, payout);
  const won = win && net >= 0n;

  // Every settled round counts once toward the session tally. The ref keeps a
  // StrictMode double effect from counting it twice.
  const session = useRoundSession();
  const recordedRef = useRef(false);
  useEffect(() => {
    if (recordedRef.current || !session || !hasStake) return;
    recordedRef.current = true;
    session.record(stake, payout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mounting is the reveal: the page mounts this once the result is on screen.
  const playFx = useStageFx();
  useEffect(() => {
    playFx({ win: won, amount: won ? payout : net < 0n ? fromUnits(-net) : null, currency, multiplier });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}

export default RoundResult;
