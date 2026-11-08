'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import {
  CrashCanvas,
  elapsedSecondsFor,
  multiplierAtSeconds,
  type CrashPhase,
} from '@/components/canvas/CrashCanvas';
import { BetControls } from '@/components/games/BetControls';
import { GameShell } from '@/components/games/GameShell';
import { RoundResult } from '@/components/games/RoundResult';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { gameErrorKey, useGameRound } from '@/hooks/useGameRound';
import { sfx } from '@/lib/sound';

// How far the local clock may run past the last server tick before it waits
// for the next one — a stalled socket must not fly the rocket past a bust.
const MAX_LEAD_SECONDS = 0.25;

export default function CrashPage() {
  const { socket, balance, send, crashRounds } = useGameSocket();
  const { t } = useLanguage();


  const [amount, setAmount] = useState('1.00');
  const [phase, setPhase] = useState<CrashPhase>('IDLE');
  const [multiplier, setMultiplier] = useState(1);
  const [crashPoint, setCrashPoint] = useState<number | null>(null);
  const [cashedOutAt, setCashedOutAt] = useState<number | null>(null);
  const [hasBet, setHasBet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [afterFlight, setAfterFlight] = useState<{ from: number; to: number } | null>(null);
  // The player's own settlement, shown the moment it lands: on cashout while
  // the rocket flies on, or on the bust.
  const [outcome, setOutcome] = useState<{
    id: number;
    win: boolean;
    payout: string | null;
    stake: string;
    multiplier: number | null;
  } | null>(null);
  const outcomeSeq = useRef(0);

  // One clock drives both the live flight and the post-cashout flight, so the
  // rocket keeps the same speed and frame rate either side of a cashout.
  // `anchorRef` is the local performance.now() at which the round hit 1.00×,
  // taken from the least-delayed tick so the display never steps backwards.
  const anchorRef = useRef<number | null>(null);
  const lastTickRef = useRef<{ at: number; seconds: number } | null>(null);

  const { busy, begin, settle, bet } = useGameRound('CRASH', {
    on: {
      CRASH_ROUND_START: () => {
        setPhase('RUNNING');
        setMultiplier(1);
        setCrashPoint(null);
        setCashedOutAt(null);
        setAfterFlight(null);
        setOutcome(null);
        anchorRef.current = performance.now();
        lastTickRef.current = { at: performance.now(), seconds: 0 };
        settle();
      },
      CRASH_TICK: (data) => {
        if (typeof data.multiplier !== 'number') return;
        const now = performance.now();
        const seconds = elapsedSecondsFor(data.multiplier);
        const anchor = now - seconds * 1000;
        anchorRef.current =
          anchorRef.current === null ? anchor : Math.min(anchorRef.current, anchor);
        lastTickRef.current = { at: now, seconds };
      },
      CRASH_ROUND_END: (data) => {
        setHasBet(false);
        settle();

        if (data.cashedOut) {
          setPhase('CASHED_OUT');
          if (typeof data.multiplier === 'number') {
            setCashedOutAt(data.multiplier);
            const flyingOn =
              typeof data.crashPoint === 'number' && data.crashPoint > data.multiplier;
            // While the rocket flies on, the shared clock keeps the display;
            // snapping to the server's cashout value would step it backwards.
            if (!flyingOn) setMultiplier(data.multiplier);
            if (typeof data.crashPoint === 'number') {
              setCrashPoint(data.crashPoint);
              if (flyingOn) {
                setAfterFlight({ from: data.multiplier, to: data.crashPoint });
              }
            }
          }
          return;
        }

        setPhase('CRASHED');
        if (hasBet) sfx('explode');
        if (typeof data.crashPoint === 'number') {
          setCrashPoint(data.crashPoint);
          setMultiplier(data.crashPoint);
        }
      },
      BET_ACCEPTED: (data) => {
        setHasBet(true);
        setError(null);
        settle();
        if (typeof data.amount === 'string') setAmount(data.amount);
      },
      RESUME_NONE: () => {
      },
    },
    onError: ({ code }) => {
      setError(t(gameErrorKey(code)));
    },
    onResult: ({ win, raw, payout }) => {
      if (win && typeof raw.multiplier === 'number') {
        setCashedOutAt(raw.multiplier);
      }
      outcomeSeq.current += 1;
      setOutcome({
        id: outcomeSeq.current,
        win,
        payout,
        stake: amount,
        multiplier: win && typeof raw.multiplier === 'number' ? raw.multiplier : null,
      });
    },
  });

  useEffect(() => {
    const flying = phase === 'RUNNING' || (phase === 'CASHED_OUT' && afterFlight !== null);
    if (!flying) return;
    let frame = 0;
    const step = (now: number) => {
      const anchor = anchorRef.current;
      if (anchor !== null) {
        let seconds = (now - anchor) / 1000;
        if (phase === 'RUNNING') {
          const tick = lastTickRef.current;
          if (tick) seconds = Math.min(seconds, tick.seconds + MAX_LEAD_SECONDS);
          setMultiplier(multiplierAtSeconds(seconds));
        } else if (afterFlight) {
          const m = Math.max(afterFlight.from, multiplierAtSeconds(seconds));
          if (m >= afterFlight.to) {
            setMultiplier(afterFlight.to);
            setPhase('CRASHED');
            setAfterFlight(null);
            return;
          }
          setMultiplier(m);
        }
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [afterFlight, phase]);

  useEffect(() => {
    if (!socket.isOpen) return;
    send('RESUME', 'CRASH');
  }, [socket.isOpen, send]);

  const history = useMemo(
    () =>
      crashRounds.map((round) => ({
        id: round.id,
        multiplier: round.crashPoint,
        gameType: 'CRASH' as const,
      })),
    [crashRounds]
  );

  const hasCashedOut = cashedOutAt !== null;
  const roundOver = phase === 'CRASHED' || phase === 'CASHED_OUT';
  const canBet = !hasBet && (phase === 'IDLE' || roundOver);
  const canCashout = phase === 'RUNNING' && hasBet && !hasCashedOut;

  return (
    <GameShell
      gameType="CRASH"
      title={t('games.crash.name')}
      subtitle={t('games.crash.subtitle')}
      history={history}
      rules={['rules_ui.crash1', 'rules_ui.crash2', 'rules_ui.crash3']}
      stage={
        <>
          <CrashCanvas
            phase={phase}
            multiplier={multiplier}
            crashPoint={crashPoint}
            cashedOutAt={cashedOutAt}
            height={360}
          />
          {outcome && (
            <RoundResult
              key={outcome.id}
              win={outcome.win}
              payout={outcome.payout}
              stake={outcome.stake}
              currency={balance.currency}
              multiplier={outcome.multiplier}
            />
          )}
        </>
      }
      panel={
        <>
          <div className="opt">
            <span className="opt__label">{t('game.round')}</span>
            <div className="opt__stat">
              <span>{t('game.phase')}</span>
              <b>{phase}</b>
            </div>
            <div className="opt__stat">
              <span>{t('game.yourBet')}</span>
              <b>{hasBet ? `${amount} in play` : '—'}</b>
            </div>
            {cashedOutAt !== null && (
              <div className="opt__stat">
                <span>{t('game.cashedOut')}</span>
                <b style={{ color: 'var(--mj-gold)' }}>{cashedOutAt.toFixed(2)}×</b>
              </div>
            )}
            {cashedOutAt !== null && crashPoint !== null && (
              <div className="opt__stat">
                <span>{t('game.rocketFlewTo')}</span>
                <b style={{ color: phase === 'CRASHED' ? 'var(--mj-red)' : 'var(--mj-text)' }}>
                  {(phase === 'CRASHED' ? crashPoint : multiplier).toFixed(2)}×
                </b>
              </div>
            )}
          </div>

          {error && (
            <p className="game__banner" role="alert">
              {error}
            </p>
          )}

          <BetControls
            amount={amount}
            onAmountChange={setAmount}
            balance={balance.balance}
            currency={balance.currency}
            canCashout={canCashout}
            cashoutTone="accent"
            cashoutMultiplier={canCashout ? multiplier : null}
            cashoutAmount={
              canCashout ? (Number(amount) * multiplier).toFixed(2) : null
            }
            onBet={() => {
              setError(null);
              bet('BET', { amount, currency: balance.currency });
            }}
            onCashout={() => {
              begin();
              send('CASHOUT', 'CRASH');
            }}
            disabled={!canBet && !canCashout}
            busy={busy}
            betLabel={canBet ? t('game.placeBet') : t('game.roundInProgress')}
          />
        </>
      }
    />
  );
}
