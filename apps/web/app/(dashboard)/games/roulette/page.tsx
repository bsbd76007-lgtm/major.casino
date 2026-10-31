'use client';

import { useRef, useState } from 'react';

import {
  RouletteCanvas,
  pocketColor,
  type RoulettePhase,
} from '@/components/canvas/RouletteCanvas';
import { BetControls } from '@/components/games/BetControls';
import { GameShell } from '@/components/games/GameShell';
import { RoundResult, RouletteBall } from '@/components/games/RoundResult';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useGameRound } from '@/hooks/useGameRound';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STRAIGHT_PAYS = 36;
const RECENT_LIMIT = 14;

// The felt layout: three rows of twelve, highest row on top, as on a table.
const BOARD_ROWS = [3, 2, 1].map((offset) =>
  Array.from({ length: 12 }, (_, column) => column * 3 + offset)
);

const STYLE_ID = 'mj-roulette-page-styles';
const CSS = `
.rlt-felt { display: grid; grid-template-columns: 30px repeat(12, minmax(0, 1fr)); gap: 2px;
  padding: 6px; background: #0e3a2a; border: 2px solid #8c6a24; border-radius: var(--mj-r); }
.rlt-felt button { min-width: 0; height: 30px; padding: 0; font: inherit; font-family: var(--mj-num);
  font-size: 12px; font-weight: 700; color: #f7f3ea; border: 1px solid rgba(255,255,255,.12);
  border-radius: 2px; cursor: pointer; }
.rlt-felt button:disabled { cursor: not-allowed; opacity: .6; }
.rlt-felt button[aria-pressed="true"] { outline: 2px solid #f0d58c; outline-offset: -2px; }
.rlt-felt .rlt-zero { grid-row: span 3; height: auto; }
.rlt-n--RED { background: #b3202f; }
.rlt-n--BLACK { background: #17171c; }
.rlt-n--GREEN { background: #0f8a4f; }
.rlt-chip--red { border-left: 4px solid #b3202f !important; }
.rlt-chip--black { border-left: 4px solid #17171c !important; }
.rlt-recent { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
.rlt-recent::-webkit-scrollbar { display: none; }
.rlt-recent span { flex: none; display: grid; place-items: center; width: 26px; height: 26px;
  font-family: var(--mj-num); font-size: 11px; font-weight: 700; color: #f7f3ea; border-radius: 50%; }
.rlt-recent span:first-child { width: 30px; height: 30px; font-size: 12px; box-shadow: 0 0 0 2px #f0d58c; }
.rlt-recent__empty { font-size: 12px; color: var(--mj-muted); }
@media (max-width: 480px) {
  .rlt-felt { grid-template-columns: 24px repeat(12, minmax(0, 1fr)); padding: 4px; gap: 2px; }
  .rlt-felt button { height: 26px; font-size: 10px; }
}
`;

const POSITIONS: Array<{ id: string; label: string; pays: string }> = [
  { id: 'red', label: 'Red', pays: '2×' },
  { id: 'black', label: 'Black', pays: '2×' },
  { id: 'odd', label: 'Odd', pays: '2×' },
  { id: 'even', label: 'Even', pays: '2×' },
  { id: 'low', label: '1–18', pays: '2×' },
  { id: 'high', label: '19–36', pays: '2×' },
  { id: 'dozen:1', label: '1st 12', pays: '3×' },
  { id: 'dozen:2', label: '2nd 12', pays: '3×' },
  { id: 'dozen:3', label: '3rd 12', pays: '3×' },
  { id: 'column:1', label: 'Col 1', pays: '3×' },
  { id: 'column:2', label: 'Col 2', pays: '3×' },
  { id: 'column:3', label: 'Col 3', pays: '3×' },
];

export default function RoulettePage() {
  const { balance } = useGameSocket();
  const { t } = useLanguage();
  useInjectedStyles(STYLE_ID, CSS);
  const [recent, setRecent] = useState<number[]>([]);

  const [amount, setAmount] = useState('1.00');
  // The stake of the round on screen, fixed when it was placed — the field
  // can be edited for the next bet while this result is still showing.
  const [roundStake, setRoundStake] = useState('1.00');
  const [position, setPosition] = useState('red');
  const [straight, setStraight] = useState('');
  const [phase, setPhase] = useState<RoulettePhase>('IDLE');
  const [pocket, setPocket] = useState<number | null>(null);
  const [lastWin, setLastWin] = useState<boolean | null>(null);
  const [lastPayout, setLastPayout] = useState<string | null>(null);
  const [lastPays, setLastPays] = useState<number | null>(null);
  const pendingRef = useRef<{ pocket: number; win: boolean; payout: string | null } | null>(
    null
  );

  const { busy, bet, settle } = useGameRound<{ pocket?: number }>('ROULETTE', {
    autoSettle: false,
    onResult: ({ result, win, payout }) => {
      if (typeof result?.pocket !== 'number') return;

      pendingRef.current = { pocket: result.pocket, win, payout };
      setPocket(result.pocket);
    },
    onError: () => {
      pendingRef.current = null;
      setPhase('IDLE');
    },
  });

  const activePosition = straight.trim() !== '' ? `straight:${straight.trim()}` : position;

  const revealResult = () => {
    const settled = pendingRef.current;
    pendingRef.current = null;
    if (settled) {
      setRecent((prev) => [settled.pocket, ...prev].slice(0, RECENT_LIMIT));
      setLastWin(settled.win);
      setLastPayout(settled.payout);
      setPhase('RESULT');
    }
    settle();
  };

  const spin = () => {
    setPhase('SPINNING');
    setPocket(null);
    setLastWin(null);
    setLastPayout(null);
    setLastPays(
      activePosition.startsWith('straight:')
        ? STRAIGHT_PAYS
        : Number.parseFloat(POSITIONS.find((p) => p.id === activePosition)?.pays ?? '') || null
    );
    pendingRef.current = null;
    setRoundStake(amount);
    bet('SPIN', {
      amount,
      currency: balance.currency,
      params: { bets: [{ position: activePosition, amount }] },
    });
  };

  return (
    <GameShell
      gameType="ROULETTE"
      title={t('games.roulette.name')}
      subtitle={t('games.roulette.subtitle')}
      stage={
        <>
          <RouletteCanvas
            phase={phase}
            pocket={pocket}
            win={phase === 'RESULT' ? lastWin : null}
            onSpinComplete={revealResult}
            size={380}
          />
          {phase === 'RESULT' && pocket !== null && !busy && (
            <RoundResult
              win={Boolean(lastWin)}
              payout={lastPayout}
              stake={roundStake}
              currency={balance.currency}
              multiplier={lastWin ? lastPays : null}
              badge={<RouletteBall pocket={pocket} color={pocketColor(pocket)} />}
              detail={t('result.roulette', {
                pocket,
                color: t(`result.${pocketColor(pocket).toLowerCase()}`),
              })}
            />
          )}
        </>
      }
      panel={
        <>
          <div className="opt">
            <span className="opt__label">{t('gameUi.rouletteRecent')}</span>
            <div className="rlt-recent">
              {recent.length === 0 ? (
                <span className="rlt-recent__empty">{t('gameUi.rouletteNoSpins')}</span>
              ) : (
                recent.map((value, index) => (
                  <span key={`${index}-${value}`} className={`rlt-n--${pocketColor(value)}`}>
                    {value}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="opt">
            <span className="opt__label">{t('gameUi.rouletteStraightUp')}</span>
            <div className="rlt-felt" role="group" aria-label={t('game.pocketNumber')}>
              <button
                type="button"
                className="rlt-zero rlt-n--GREEN"
                aria-pressed={straight === '0'}
                disabled={busy}
                onClick={() => setStraight(straight === '0' ? '' : '0')}
              >
                0
              </button>
              {BOARD_ROWS.flat().map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`rlt-n--${pocketColor(value)}`}
                  aria-pressed={straight === String(value)}
                  disabled={busy}
                  onClick={() => setStraight(straight === String(value) ? '' : String(value))}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          <div className="opt">
            <span className="opt__label">{t('game.outsideBets')}</span>
            <div className="opt__row">
              {POSITIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`opt__chip${p.id === 'red' ? ' rlt-chip--red' : p.id === 'black' ? ' rlt-chip--black' : ''}`}
                  style={{ flexBasis: '30%' }}
                  aria-pressed={straight === '' && position === p.id}
                  disabled={busy}
                  onClick={() => {
                    setPosition(p.id);
                    setStraight('');
                  }}
                  title={`Pays ${p.pays}`}
                >
                  {p.label} <small style={{ opacity: 0.6 }}>{p.pays}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="opt__stat">
            <span>{t('game.bettingOn')}</span>
            <b>
              {straight !== ''
                ? `${straight} · ${STRAIGHT_PAYS}×`
                : `${POSITIONS.find((p) => p.id === position)?.label ?? position} · ${
                    POSITIONS.find((p) => p.id === position)?.pays ?? ''
                  }`}
            </b>
          </div>

          <BetControls
            amount={amount}
            onAmountChange={setAmount}
            balance={balance.balance}
            currency={balance.currency}
            onBet={spin}
            busy={busy}
            disabled={busy}
            betLabel={t('game.spin')}
          />
        </>
      }
    />
  );
}
