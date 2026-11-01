'use client';

import { useState } from 'react';

import { BACCARAT_PAYS, cardRank, type BaccaratBet, type BaccaratHand } from '@major/shared/cards';

import { BetControls } from '@/components/games/BetControls';
import { GameShell } from '@/components/games/GameShell';
import { RoundResult } from '@/components/games/RoundResult';
import { PlayingCard } from '@/components/games/cards/PlayingCard';
import { useCardGame } from '@/components/games/cards/useCardGame';
import { useLanguage } from '@/components/providers/LanguageProvider';

type Hand = BaccaratHand & { bet: BaccaratBet };

const BETS: BaccaratBet[] = ['PLAYER', 'TIE', 'BANKER'];
const value = (card: number) => (cardRank(card) >= 10 ? 0 : cardRank(card));
const totalOf = (cards: number[]) => cards.reduce((sum, c) => sum + value(c), 0) % 10;

// The real dealing order — player, banker, player, banker, then any third
// cards — each held a beat longer than the last two, which decide it.
function dealOrder(hand: Hand) {
  const order: Array<{ side: 'player' | 'banker'; index: number }> = [
    { side: 'player', index: 0 },
    { side: 'banker', index: 0 },
    { side: 'player', index: 1 },
    { side: 'banker', index: 1 },
  ];
  if (hand.player[2] !== undefined) order.push({ side: 'player', index: 2 });
  if (hand.banker[2] !== undefined) order.push({ side: 'banker', index: 2 });
  return order;
}

export default function BaccaratPage() {
  const { t } = useLanguage();
  const [pick, setPick] = useState<BaccaratBet>('PLAYER');
  const game = useCardGame<Hand>('BACCARAT', (hand) =>
    dealOrder(hand).map((_, i) => (i < 4 ? 520 : 1100))
  );
  const { round, complete, shown, busy } = game;
  const hand = round?.data ?? null;
  const order = hand ? dealOrder(hand) : [];
  const visible = (side: 'player' | 'banker', index: number) =>
    order.findIndex((o) => o.side === side && o.index === index) < shown;

  const zone = (side: 'player' | 'banker') => {
    const cards = hand ? hand[side] : [];
    const up = cards.filter((_, i) => visible(side, i));
    const winner = side === 'player' ? 'PLAYER' : 'BANKER';
    const decided = complete && hand;
    const cls = decided ? (hand.winner === winner ? ' ctable__zone--win' : ' ctable__zone--lose') : '';
    return (
      <div className={`ctable__zone${cls}`}>
        <span className="ctable__label">{t(side === 'player' ? 'cards.player' : 'cards.banker')}</span>
        <div className="ctable__hand">
          {cards.map((card, i) =>
            visible(side, i) ? <PlayingCard key={i} card={card} faceUp className="pcard--deal" /> : null
          )}
          {cards.length === 0 && [0, 1].map((i) => <PlayingCard key={i} card={null} faceUp={false} />)}
        </div>
        <span className="ctable__total">{up.length ? totalOf(up) : '–'}</span>
      </div>
    );
  };

  return (
    <GameShell
      gameType="BACCARAT"
      title={t('games.baccarat.name')}
      subtitle={t('games.baccarat.subtitle')}
      stage={
        <>
          <div className="ctable">
            <span className="ctable__ring" aria-hidden="true" />
            <div className="ctable__row">
              {zone('player')}
              {zone('banker')}
            </div>
            {complete && hand && (
              <span className="ctable__verdict">
                {hand.winner === 'TIE'
                  ? t('cards.tie')
                  : hand.winner === 'HOUSE'
                    ? t('cards.houseWins')
                    : t('cards.wins', { side: t(hand.winner === 'PLAYER' ? 'cards.player' : 'cards.banker') })}
              </span>
            )}
            <p className="ctable__note">{t('cards.ruleBaccarat')}</p>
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
                <button
                  key={b}
                  type="button"
                  className="cbet"
                  aria-pressed={pick === b}
                  disabled={busy}
                  onClick={() => setPick(b)}
                >
                  <b>{t(`cards.${b.toLowerCase()}`)}</b>
                  <small>{BACCARAT_PAYS[b].toFixed(2)}×</small>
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
