'use client';

import { useState } from 'react';

import {
  CARD_FLIP_MAX_RANK,
  CARD_FLIP_PAYS,
  CARD_SUITS,
  type CardFlipBet,
  type CardSuit,
} from '@major/shared/cards';

import { BetControls } from '@/components/games/BetControls';
import { GameShell } from '@/components/games/GameShell';
import { RoundResult } from '@/components/games/RoundResult';
import { PlayingCard, SuitGlyph, rankLabel } from '@/components/games/cards/PlayingCard';
import { useCardGame } from '@/components/games/cards/useCardGame';
import { useLanguage } from '@/components/providers/LanguageProvider';

interface Hand {
  card: number;
  bet: CardFlipBet;
}

type Kind = CardFlipBet['kind'];
const KINDS: Kind[] = ['COLOR', 'SUIT', 'RANK', 'CARD'];
// Only 2–9 can be called: ten, pictures and ace are house cards.
const RANKS = Array.from({ length: CARD_FLIP_MAX_RANK - 1 }, (_, i) => i + 2);
const isRedSuit = (suit: CardSuit) => suit === 'H' || suit === 'D';

export default function CardFlipPage() {
  const { t } = useLanguage();
  const [kind, setKind] = useState<Kind>('COLOR');
  const [color, setColor] = useState<'RED' | 'BLACK'>('RED');
  const [suit, setSuit] = useState<CardSuit>('H');
  const [rank, setRank] = useState(2);
  // One card, held face-down long enough to feel it before it turns.
  const game = useCardGame<Hand>('CARD_FLIP', () => [1300]);
  const { round, complete, shown, busy } = game;
  const hand = round?.data ?? null;

  const bet: CardFlipBet =
    kind === 'COLOR'
      ? { kind, value: color }
      : kind === 'SUIT'
        ? { kind, value: suit }
        : kind === 'RANK'
          ? { kind, value: rank }
          : { kind, value: (rank - 1) * 4 + CARD_SUITS.indexOf(suit) };

  const suits = (
    <div className="cbets cbets--4">
      {CARD_SUITS.map((s) => (
        <button key={s} type="button" className="cbet" aria-pressed={suit === s} disabled={busy} onClick={() => setSuit(s)} aria-label={t(`cards.suit_${s}`)}>
          <SuitGlyph suit={s} size={20} className={isRedSuit(s) ? 'cbet__suit cbet__suit--red' : 'cbet__suit'} />
        </button>
      ))}
    </div>
  );
  const ranks = (
    <div className="cbets" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
      {RANKS.map((r) => (
        <button key={r} type="button" className="cbet" aria-pressed={rank === r} disabled={busy} onClick={() => setRank(r)}>
          <b>{rankLabel(r)}</b>
        </button>
      ))}
    </div>
  );

  return (
    <GameShell
      gameType="CARD_FLIP"
      title={t('games.card-flip.name')}
      subtitle={t('games.card-flip.subtitle')}
      stage={
        <>
          <div className="ctable">
            <span className="ctable__ring" aria-hidden="true" />
            <div className="ctable__row" style={{ alignItems: 'center', minHeight: 220 }}>
              <PlayingCard
                card={hand ? hand.card : null}
                faceUp={Boolean(hand) && shown > 0}
                size="lg"
                tone={complete && round ? (round.win ? 'win' : 'lose') : null}
                className={busy && !complete ? 'pcard--deal' : undefined}
              />
            </div>
            <p className="ctable__note">{t('cards.ruleCardFlip')}</p>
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
            <div className="cbets cbets--4">
              {KINDS.map((k) => (
                <button key={k} type="button" className="cbet" aria-pressed={kind === k} disabled={busy} onClick={() => setKind(k)}>
                  <b>{t(`cards.kind_${k}`)}</b>
                  <small>{CARD_FLIP_PAYS[k].toFixed(2)}×</small>
                </button>
              ))}
            </div>
          </div>
          <div className="opt">
            <span className="opt__label">{t('cards.pick')}</span>
            {kind === 'COLOR' && (
              <div className="cbets cbets--2">
                {(['RED', 'BLACK'] as const).map((c) => (
                  <button key={c} type="button" className={c === 'RED' ? 'cbet cbet--red' : 'cbet'} aria-pressed={color === c} disabled={busy} onClick={() => setColor(c)}>
                    <b>{t(`cards.${c.toLowerCase()}`)}</b>
                  </button>
                ))}
              </div>
            )}
            {kind === 'SUIT' && suits}
            {kind === 'RANK' && ranks}
            {kind === 'CARD' && (
              <>
                {suits}
                {ranks}
              </>
            )}
          </div>
          <BetControls
            amount={game.amount}
            onAmountChange={game.setAmount}
            balance={game.balance.balance}
            currency={game.balance.currency}
            onBet={() => game.place({ bet })}
            busy={busy}
            disabled={busy}
            betLabel={busy ? t('cards.dealing') : t('cards.deal')}
          />
        </>
      }
    />
  );
}
