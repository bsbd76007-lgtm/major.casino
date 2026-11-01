'use client';

import { PAIR_PLUS_PAYS, type PokerHand } from '@major/shared/cards';

import { BetControls } from '@/components/games/BetControls';
import { GameShell } from '@/components/games/GameShell';
import { RoundResult } from '@/components/games/RoundResult';
import { PlayingCard } from '@/components/games/cards/PlayingCard';
import { useCardGame } from '@/components/games/cards/useCardGame';
import { useLanguage } from '@/components/providers/LanguageProvider';

interface Hand {
  cards: number[];
  hand: PokerHand;
}

const ORDER: PokerHand[] = ['STRAIGHT_FLUSH', 'TRIPS', 'STRAIGHT', 'FLUSH', 'PAIR'];

export default function ThreeCardPokerPage() {
  const { t } = useLanguage();
  // Two quick, then the third card is held — it decides the hand.
  const game = useCardGame<Hand>('THREE_CARD_POKER', () => [500, 600, 1400]);
  const { round, complete, shown, busy } = game;
  const hand = round?.data ?? null;

  return (
    <GameShell
      gameType="THREE_CARD_POKER"
      title={t('games.three-card-poker.name')}
      subtitle={t('games.three-card-poker.subtitle')}
      stage={
        <>
          <div className="ctable">
            <span className="ctable__ring" aria-hidden="true" />
            <div className="ctable__row" style={{ alignItems: 'center', minHeight: 180 }}>
              {[0, 1, 2].map((i) => (
                <PlayingCard
                  key={i}
                  card={hand ? hand.cards[i] : null}
                  faceUp={Boolean(hand) && shown > i}
                  size="lg"
                  tone={complete && hand ? (hand.hand === 'HIGH' ? 'lose' : 'win') : null}
                />
              ))}
            </div>
            {complete && hand && <span className="ctable__verdict">{t(`cards.hand_${hand.hand}`)}</span>}
            <p className="ctable__note">{t('cards.rulePoker')}</p>
          </div>
          {complete && round && (
            <RoundResult
              key={round.id}
              win={round.win}
              payout={round.payout}
              stake={round.stake}
              currency={game.balance.currency}
              multiplier={round.win ? round.multiplier : null}
              detail={hand ? t(`cards.hand_${hand.hand}`) : undefined}
            />
          )}
        </>
      }
      panel={
        <>
          <div className="opt">
            <span className="opt__label">{t('cards.paytable')}</span>
            <dl className="cpay">
              {ORDER.map((h) => (
                <span key={h} style={{ display: 'contents' }}>
                  <dt className={complete && hand?.hand === h ? 'cpay--hit' : undefined}>{t(`cards.hand_${h}`)}</dt>
                  <dd className={complete && hand?.hand === h ? 'cpay--hit' : undefined}>{PAIR_PLUS_PAYS[h]}×</dd>
                </span>
              ))}
            </dl>
          </div>
          <BetControls
            amount={game.amount}
            onAmountChange={game.setAmount}
            balance={game.balance.balance}
            currency={game.balance.currency}
            onBet={() => game.place({})}
            busy={busy}
            disabled={busy}
            betLabel={busy ? t('cards.dealing') : t('cards.deal')}
          />
        </>
      }
    />
  );
}
