'use client';

import { useEffect, useState } from 'react';

import { BetControls } from '@/components/games/BetControls';
import { GameShell } from '@/components/games/GameShell';
import { RoundResult } from '@/components/games/RoundResult';
import { PlayingCard } from '@/components/games/cards/PlayingCard';
import { CARD_CSS, CARD_STYLE_ID } from '@/components/games/cards/styles';
import { useDeal } from '@/components/games/cards/useDeal';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useGameRound } from '@/hooks/useGameRound';
import { fromUnits, toUnits } from '@/lib/decimal';
import { sfx } from '@/lib/sound';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

interface Settled {
  id: number;
  outcome: string;
  dealer: number[];
  dealerTotal: number;
  win: boolean;
  payout: string | null;
  multiplier: number;
  stake: string;
}

const RULES = ['rules_ui.blackjack1', 'rules_ui.blackjack2', 'rules_ui.blackjack3'];

export default function BlackjackPage() {
  useInjectedStyles(CARD_STYLE_ID, CARD_CSS);
  const { t } = useLanguage();
  const { balance, send, socket, holdBalance } = useGameSocket();

  const [amount, setAmount] = useState('1.00');
  const [player, setPlayer] = useState<number[]>([]);
  const [total, setTotal] = useState(0);
  const [dealerUp, setDealerUp] = useState<number | null>(null);
  const [inHand, setInHand] = useState(false);
  const [canDouble, setCanDouble] = useState(false);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [complete, setComplete] = useState(false);

  const deal = useDeal(() => {
    setComplete(true);
    settle();
  });

  const { busy, begin, settle, bet } = useGameRound<{
    outcome?: string;
    player?: number[];
    dealer?: number[];
    playerTotal?: number;
    dealerTotal?: number;
  }>('BLACKJACK', {
    autoSettle: false,
    on: {
      BET_ACCEPTED: (data) => {
        setPlayer((data.player as number[]) ?? []);
        setTotal(Number(data.total ?? 0));
        setDealerUp(typeof data.dealerUp === 'number' ? data.dealerUp : null);
        setCanDouble(data.canDouble === true);
        setInHand(true);
        setSettled(null);
        setComplete(false);
        deal.reset();
        if (typeof data.amount === 'string') setAmount(data.amount);
        settle();
      },
      STATE_UPDATE: (data) => {
        setPlayer((data.player as number[]) ?? []);
        setTotal(Number(data.total ?? 0));
        setCanDouble(false);
        settle();
      },
    },
    onResult: ({ result, win, payout, raw }) => {
      const dealer = result?.dealer ?? [];
      setPlayer(result?.player ?? []);
      setTotal(result?.playerTotal ?? 0);
      setInHand(false);
      setSettled({
        id: Date.now(),
        outcome: result?.outcome ?? 'LOSE',
        dealer,
        dealerTotal: result?.dealerTotal ?? 0,
        win,
        payout,
        multiplier: typeof raw.multiplier === 'number' ? raw.multiplier : 0,
        stake: typeof raw.betAmount === 'string' ? raw.betAmount : amount,
      });
      // The hole card turns first, then each card the dealer draws.
      deal.play(dealer.slice(1).map((_, i) => (i === 0 ? 650 : 800)));
    },
  });

  useEffect(() => {
    if (socket.isOpen) send('RESUME', 'BLACKJACK');
  }, [socket.isOpen, send]);

  // A move can end the hand, and the server credits a win before the dealer's
  // cards are turned: keep the balance on screen where it is until they are.
  const move = (type: 'HIT' | 'STAND' | 'DOUBLE') => {
    if (busy || !inHand) return;
    const current = balance.balance;
    if (current) {
      const left = type === 'DOUBLE' ? toUnits(current) - toUnits(amount) : toUnits(current);
      holdBalance(fromUnits(left > 0n ? left : 0n));
    }
    sfx(type === 'STAND' ? 'click' : 'reveal');
    begin();
    send(type, 'BLACKJACK');
  };

  const dealerCards = settled ? settled.dealer : dealerUp !== null ? [dealerUp, -1] : [];
  const faceUp = (i: number) => (settled ? i === 0 || deal.shown >= i : i === 0);

  return (
    <GameShell
      gameType="BLACKJACK"
      title={t('games.blackjack.name')}
      subtitle={t('games.blackjack.subtitle')}
      rules={RULES}
      stage={
        <>
          <div className="ctable">
            <div className="ctable__row" style={{ flexDirection: 'column', alignItems: 'center' }}>
              <span className="ctable__label">
                {t('cards.dealer')}
                {complete && settled ? ` · ${settled.dealerTotal}` : ''}
              </span>
              <div className="ctable__hand">
                {dealerCards.map((card, i) =>
                  !settled || i <= 1 || deal.shown >= i ? (
                    <PlayingCard key={i} card={card < 0 ? null : card} faceUp={faceUp(i)} className="pcard--deal" />
                  ) : null
                )}
              </div>
            </div>
            <div className="ctable__row" style={{ flexDirection: 'column', alignItems: 'center' }}>
              <div className="ctable__hand">
                {player.map((card, i) => (
                  <PlayingCard key={i} card={card} faceUp className="pcard--deal" />
                ))}
              </div>
              <span className="ctable__label">
                {t('cards.you')}
                {player.length > 0 ? ` · ${total}` : ''}
              </span>
            </div>
            {complete && settled && (
              <span className="ctable__verdict">{t(`cards.outcome_${settled.outcome}`)}</span>
            )}
            <p className="ctable__note">{t('cards.ruleBlackjack')}</p>
          </div>
          {complete && settled && (
            <RoundResult
              key={settled.id}
              win={settled.win}
              payout={settled.payout}
              stake={settled.stake}
              currency={balance.currency}
              multiplier={settled.win ? settled.multiplier : null}
            />
          )}
        </>
      }
      panel={
        inHand ? (
          <div className="cbj-actions">
            <button type="button" disabled={busy} onClick={() => move('HIT')}>
              {t('cards.hit')}
            </button>
            <button type="button" disabled={busy} onClick={() => move('STAND')}>
              {t('cards.stand')}
            </button>
            <button type="button" disabled={busy || !canDouble} onClick={() => move('DOUBLE')}>
              {t('cards.double')}
            </button>
          </div>
        ) : (
          <BetControls
            amount={amount}
            onAmountChange={setAmount}
            balance={balance.balance}
            currency={balance.currency}
            onBet={() => {
              setPlayer([]);
              setDealerUp(null);
              setSettled(null);
              setComplete(false);
              bet('BET', { amount, currency: balance.currency });
            }}
            busy={busy}
            disabled={busy}
            betLabel={busy ? t('cards.dealing') : t('cards.deal')}
          />
        )
      }
    />
  );
}
