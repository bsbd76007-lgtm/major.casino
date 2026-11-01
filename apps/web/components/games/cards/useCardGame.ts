'use client';

import { useCallback, useRef, useState } from 'react';

import type { GameType } from '@major/shared/types';

import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useGameRound } from '@/hooks/useGameRound';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

import { CARD_CSS, CARD_STYLE_ID } from './styles';
import { useDeal } from './useDeal';

export interface CardRound<T> {
  id: number;
  data: T;
  win: boolean;
  payout: string | null;
  multiplier: number;
  stake: string;
}

// The round loop every card table shares: place the bet, take the settled
// hand from the server, pace its reveal with `schedule(data)` and only then
// release the controls and show the result.
export function useCardGame<T>(gameType: GameType, schedule: (data: T) => readonly number[]) {
  useInjectedStyles(CARD_STYLE_ID, CARD_CSS);
  const { balance } = useGameSocket();
  const [amount, setAmount] = useState('1.00');
  const [round, setRound] = useState<CardRound<T> | null>(null);
  const [complete, setComplete] = useState(false);
  const seq = useRef(0);
  const stakeRef = useRef('1.00');
  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;

  const settleRef = useRef<() => void>(() => {});
  const deal = useDeal(() => {
    setComplete(true);
    settleRef.current();
  });

  const { busy, bet, settle } = useGameRound<T>(gameType, {
    autoSettle: false,
    onResult: ({ result, win, payout, raw }) => {
      if (!result) {
        settle();
        return;
      }
      seq.current += 1;
      setComplete(false);
      setRound({
        id: seq.current,
        data: result,
        win,
        payout,
        multiplier: typeof raw.multiplier === 'number' ? raw.multiplier : 0,
        stake: stakeRef.current,
      });
      deal.play(scheduleRef.current(result));
    },
    onError: () => deal.reset(),
  });
  settleRef.current = settle;

  const place = useCallback(
    (params: Record<string, unknown>) => {
      stakeRef.current = amount;
      setRound(null);
      setComplete(false);
      deal.reset();
      bet('BET', { amount, currency: balance.currency, params });
    },
    [amount, balance.currency, bet, deal]
  );

  return { amount, setAmount, round, complete, shown: deal.shown, busy, place, balance };
}
