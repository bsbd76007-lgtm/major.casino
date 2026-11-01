'use client';

import { useState } from 'react';

import { DRAGON_TIGER_PAYS, type DragonTigerBet, type DragonTigerOutcome } from '@major/shared/cards';

import { BetControls } from '@/components/games/BetControls';
import { GameShell } from '@/components/games/GameShell';
import { RoundResult } from '@/components/games/RoundResult';
import { PlayingCard } from '@/components/games/cards/PlayingCard';
import { useCardGame } from '@/components/games/cards/useCardGame';
import { useLanguage } from '@/components/providers/LanguageProvider';

interface Hand {
  dragon: number;
  tiger: number;
  winner: DragonTigerOutcome;
  bet: DragonTigerBet;
}

const BETS: DragonTigerBet[] = ['DRAGON', 'TIE', 'TIGER'];

export default function DragonTigerPage() {
  const { t } = useLanguage();
  const [pick, setPick] = useState<DragonTigerBet>('DRAGON');
  // Dragon turns first; Tiger waits long enough for the first card to sink in.
  const game = useCardGame<Hand>('DRAGON_TIGER', () => [450, 1300]);
  const { round, complete, shown, busy } = game;
  const hand = round?.data ?? null;

  const side = (key: 'dragon' | 'tiger', at: number) => {
    const winner = key === 'dragon' ? 'DRAGON' : 'TIGER';
    const cls = complete && hand ? (hand.winner === winner ? ' ctable__zone--win' : ' ctable__zone--lose') : '';
    return (
      <div className={`ctable__zone${cls}`} style={{ background: key === 'dragon' ? 'rgba(179,32,47,.22)' : 'rgba(31,87,214,.22)' }}>
        <span className="ctable__label">{t(`cards.${key}`)}</span>
        <PlayingCard card={hand ? hand[key] : null} faceUp={Boolean(hand) && shown > at} size="lg" />
      </div>
    );
  };

  return (
    <GameShell
      gameType="DRAGON_TIGER"
      title={t('games.dragon-tiger.name')}
      subtitle={t('games.dragon-tiger.subtitle')}
      stage={
        <>
          <div className="ctable">
            <span className="ctable__ring" aria-hidden="true" />
            <div className="ctable__row" style={{ alignItems: 'center' }}>
              {side('dragon', 0)}
              <span className="ctable__label" style={{ fontSize: 18 }}>VS</span>
              {side('tiger', 1)}
            </div>
            {complete && hand && (
              <span className="ctable__verdict">
                {hand.winner === 'TIE'
                  ? t('cards.tie')
                  : hand.winner === 'HOUSE'
                    ? t('cards.houseWins')
                    : t('cards.wins', { side: t(`cards.${hand.winner.toLowerCase()}`) })}
              </span>
            )}
            <p className="ctable__note">{t('cards.ruleDragonTiger')}</p>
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
            <div className="cbets cbets--3">
              {BETS.map((b) => (
                <button key={b} type="button" className="cbet" aria-pressed={pick === b} disabled={busy} onClick={() => setPick(b)}>
                  <b>{t(`cards.${b.toLowerCase()}`)}</b>
                  <small>{DRAGON_TIGER_PAYS[b].toFixed(2)}×</small>
                </button>
              ))}
            </div>
          </div>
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
