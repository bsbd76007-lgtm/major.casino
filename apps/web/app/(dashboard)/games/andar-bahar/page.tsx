'use client';

import { useState } from 'react';

import { ANDAR_BAHAR_PAYS, type AndarBaharBet, type AndarBaharOutcome } from '@major/shared/cards';

import { BetControls } from '@/components/games/BetControls';
import { GameShell } from '@/components/games/GameShell';
import { RoundResult } from '@/components/games/RoundResult';
import { PlayingCard } from '@/components/games/cards/PlayingCard';
import { useCardGame } from '@/components/games/cards/useCardGame';
import { useLanguage } from '@/components/providers/LanguageProvider';

interface Hand {
  joker: number;
  andar: number[];
  bahar: number[];
  winner: AndarBaharOutcome;
  bet: AndarBaharBet;
}

const BETS: AndarBaharBet[] = ['ANDAR', 'BAHAR'];
// Only the newest cards of each pile are shown; a long run would not fit.
const VISIBLE = 7;

// Joker first, then the piles alternate. Early cards come quickly; the pace
// slows as the run gets long, and the matching card is held back a beat.
function schedule(hand: Hand): number[] {
  const dealt = hand.andar.length + hand.bahar.length;
  const steps = [600];
  for (let i = 0; i < dealt; i += 1) {
    const last = i === dealt - 1;
    steps.push(last ? 1000 : Math.max(160, 340 - i * 12));
  }
  return steps;
}

export default function AndarBaharPage() {
  const { t } = useLanguage();
  const [pick, setPick] = useState<AndarBaharBet>('ANDAR');
  const game = useCardGame<Hand>('ANDAR_BAHAR', schedule);
  const { round, complete, shown, busy } = game;
  const hand = round?.data ?? null;
  // Step 0 is the joker; step k ≥ 1 is the k-th dealt card, Andar first.
  const dealtShown = Math.max(0, shown - 1);
  const pile = (side: AndarBaharBet) => {
    if (!hand) return [];
    const cards = side === 'ANDAR' ? hand.andar : hand.bahar;
    const count = side === 'ANDAR' ? Math.ceil(dealtShown / 2) : Math.floor(dealtShown / 2);
    return cards.slice(0, count);
  };

  const zone = (side: AndarBaharBet) => {
    const cards = pile(side);
    const cls = complete && hand ? (hand.winner === side ? ' ctable__zone--win' : ' ctable__zone--lose') : '';
    const tail = cards.slice(-VISIBLE);
    return (
      <div className={`ctable__zone${cls}`} style={{ flex: '1 1 0' }}>
        <span className="ctable__label">
          {t(`cards.${side.toLowerCase()}`)} · {cards.length}
        </span>
        <div className="ctable__hand ctable__hand--fan">
          {tail.map((card, i) => (
            <PlayingCard
              key={cards.length - tail.length + i}
              card={card}
              faceUp
              size="sm"
              className="pcard--deal"
              tone={complete && hand?.winner === side && i === tail.length - 1 ? 'win' : null}
            />
          ))}
        </div>
      </div>
    );
  };

  return (
    <GameShell
      gameType="ANDAR_BAHAR"
      title={t('games.andar-bahar.name')}
      subtitle={t('games.andar-bahar.subtitle')}
      stage={
        <>
          <div className="ctable">
            <span className="ctable__ring" aria-hidden="true" />
            <div className="ctable__row" style={{ flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <span className="ctable__label">{t('cards.joker')}</span>
              <PlayingCard card={hand ? hand.joker : null} faceUp={Boolean(hand) && shown > 0} size="md" />
            </div>
            <div className="ctable__row">
              {zone('ANDAR')}
              {zone('BAHAR')}
            </div>
            {complete && hand && (
              <span className="ctable__verdict">
                {hand.winner === 'HOUSE'
                  ? t('cards.houseWins')
                  : t('cards.wins', { side: t(`cards.${hand.winner.toLowerCase()}`) })}
              </span>
            )}
            {hand && <p className="ctable__note">{t('cards.cardsDealt', { count: dealtShown })}</p>}
            <p className="ctable__note">{t('cards.ruleAndarBahar')}</p>
          </div>
          {complete && round && (
            <RoundResult
              key={round.id}
              win={round.win}
              payout={round.payout}
              stake={round.stake}
              currency={game.balance.currency}
              multiplier={round.win ? round.multiplier : null}
            />
          )}
        </>
      }
      panel={
        <>
          <div className="opt">
            <span className="opt__label">{t('cards.yourBet')}</span>
            <div className="cbets cbets--2">
              {BETS.map((b) => (
                <button key={b} type="button" className="cbet" aria-pressed={pick === b} disabled={busy} onClick={() => setPick(b)}>
                  <b>{t(`cards.${b.toLowerCase()}`)}</b>
                  <small>{ANDAR_BAHAR_PAYS[b].toFixed(2)}×</small>
                </button>
              ))}
            </div>
          </div>
          <p className="readout__note" style={{ margin: 0 }}>{t('cards.shoeNote')}</p>
          <BetControls
            amount={game.amount}
            onAmountChange={game.setAmount}
            balance={game.balance.balance}
            currency={game.balance.currency}
            onBet={() => game.place({ bet: pick })}
            busy={busy}
            disabled={busy}
            betLabel={busy ? t('cards.dealing') : t('cards.deal')}
          />
        </>
      }
    />
  );
}
