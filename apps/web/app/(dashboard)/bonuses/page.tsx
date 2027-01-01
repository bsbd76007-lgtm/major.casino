'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { GiftIcon, TimerIcon } from '@/components/icons/ui';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ApiError, apiJson } from '@/lib/api';
import { openPanel } from '@/lib/appPanels';
import { compareDecimal, formatDecimalString } from '@/lib/decimal';
import { ratePercent, type Bonus } from '@/lib/bonuses';
import { consumedAsSessionExpiry } from '@/lib/sessionExpiry';
import { API_URL } from '@/lib/token';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

interface BonusStatus {
  ladder: Array<
    Bonus & { deposit: number; rate: string; cap: string; claimed: boolean; next: boolean; amount: string | null }
  >;
  wagerMultiplier: number;
  wageringRemaining: string;
  bonusBalance: string;
  minWithdrawal: string;
  /** Null while the bonus is switched off. */
  friday: (Bonus & {
    window: { day: string; opensAt: string; closesAt: string; open: boolean };
    rate: string;
    weeklyCap: string;
    firstDepositsExcluded: number;
    depositsTotal: number;
    qualifyingDeposits: string;
    netLoss: string;
    amount: string;
    claimed: boolean;
    paused: boolean;
  }) | null;
  cards: Bonus[];
}

interface Missions {
  streak: number;
  missions: Array<{ id: string; target: number; progress: number; done: boolean }>;
}

const STYLE_ID = 'mj-bonuses-styles';
const CSS = `
.bon-ladder { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.bon-card { display: flex; flex-direction: column; gap: 8px; padding: 20px; background: var(--mj-panel);
  border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg); }
.bon-card--next { border: 2px solid var(--mj-gold); }
.bon-card--done { opacity: .7; }
.bon-picture { display: block; width: 100%; height: auto; aspect-ratio: 16 / 10; object-fit: cover; border-radius: var(--mj-r); }
.bon-weekly .bon-picture { grid-column: 1 / -1; max-width: 480px; }
.bon-card h2 { margin: 0; font-size: 16px; }
.bon-text { white-space: pre-line; overflow-wrap: anywhere; }
.bon-step { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: var(--mj-dim); }
.bon-rate { font-family: var(--mj-display); font-size: 44px; font-weight: 700; line-height: 1;
  color: var(--mj-gold); }
.bon-card p { margin: 0; font-size: 13px; line-height: 1.5; color: var(--mj-muted); }
.bon-card p b { color: var(--mj-text); }
.bon-state { margin-top: auto; padding-top: 8px; font-size: 12.5px; font-weight: 700; color: var(--mj-text); }
.bon-card .info__cta { align-self: flex-start; }
.bon-weekly { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 16px; align-items: center; }
.bon-weekly b.bon-amount { display: block; font-family: var(--mj-display); font-size: 26px; color: var(--mj-gold); }
.bon-clock span { display: block; font-size: 12px; font-weight: 700; color: var(--mj-dim); }
.bon-weekly .info__cta { margin-top: 10px; }
.bon-friday-rules { margin: 8px 0 0; padding-left: 18px; font-size: 13px; line-height: 1.6; color: var(--mj-muted); }
.bon-clock b { font-family: var(--mj-num); font-size: 22px; color: var(--mj-text); }
.bon-mine { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.bon-mine b { display: block; font-family: var(--mj-num); font-size: 22px; color: var(--mj-text); }
.bon-mine span { font-size: 12.5px; color: var(--mj-muted); }
.bon-mission { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; font-size: 13.5px;
  color: var(--mj-muted); border-top: 1px solid var(--mj-line); }
.bon-mission b { font-family: var(--mj-num); color: var(--mj-text); }
.bon-mission--done b { color: #22c55e; }
@media (max-width: 760px) { .bon-ladder { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 480px) { .bon-weekly { grid-template-columns: minmax(0, 1fr); } }
`;

const ORDINAL_KEYS = ['bonuses.first', 'bonuses.second', 'bonuses.third'] as const;
const CARD_LINKS: Record<Exclude<NonNullable<Bonus['link']>, 'deposit'>, { href: string; label: string }> = {
  games: { href: '/', label: 'bonuses.linkGames' },
  vip: { href: '/vip', label: 'bonuses.linkVip' },
  'free-money': { href: '/free-money', label: 'nav.freeMoney' },
  referrals: { href: '/referrals', label: 'nav.referrals' },
};
const whole = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 });

function useCountdown(at: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const minutes = at ? Math.max(0, Math.floor((new Date(at).getTime() - now) / 60_000)) : 0;
  return { d: Math.floor(minutes / 1440), h: Math.floor((minutes % 1440) / 60), m: minutes % 60 };
}

export default function BonusesPage() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t, locale } = useLanguage();
  const [status, setStatus] = useState<BonusStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [missions, setMissions] = useState<Missions | null>(null);
  const friday = status?.friday ?? null;
  const clock = useCountdown(friday ? (friday.window.open ? friday.window.closesAt : friday.window.opensAt) : null);
  const [claiming, setClaiming] = useState(false);
  const [claimNote, setClaimNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setStatus(await apiJson<BonusStatus>('api/bonuses/me'));
      setMissions(await apiJson<Missions>('api/missions/me'));
      setFailed(false);
    } catch (err) {
      if (consumedAsSessionExpiry(err)) return;
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const claimFriday = async () => {
    setClaiming(true);
    setClaimNote(null);
    try {
      const result = await apiJson<{ amount: string }>('api/bonuses/friday/claim', { method: 'POST' });
      setClaimNote(t('bonuses.fridayClaimed', { amount: formatDecimalString(result.amount, 2) }));
      await load();
    } catch (err) {
      if (consumedAsSessionExpiry(err)) return;
      const code = err instanceof ApiError ? err.message : '';
      setClaimNote(t(code === 'paused' ? 'bonuses.fridayPaused' : code === 'already_claimed' ? 'bonuses.fridayAlready' : code === 'self_excluded' ? 'saferPlay.betExcluded' : 'gameUi.errorGeneric'));
    } finally {
      setClaiming(false);
    }
  };
  const fridayReady = Boolean(friday?.window.open && !friday.claimed && !friday.paused && compareDecimal(friday.amount, '0') > 0);

  const picture = (bonus: Bonus) =>
    bonus.image && <img className="bon-picture" src={`${API_URL}${bonus.image}`} alt="" width={1280} height={800} />;

  return (
    <div className="doc" style={{ maxWidth: 980 }}>
      <h1 className="info__title">{t('bonuses.title')}</h1>
      <p className="info__lede">{t('bonuses.subtitle')}</p>

      {failed && <p className="info__lede">{t('bonuses.loadError')}</p>}

      {status && (
        <>
          {status.ladder.length > 0 && <div className="bon-ladder">
            {status.ladder.map((step) => {
              const state = step.claimed ? 'done' : step.next ? 'next' : 'locked';
              const percent = `${ratePercent(step.rate)}%`;
              const cap = Number(step.cap);
              const ordinal = ORDINAL_KEYS[step.deposit - 1];
              return (
                <div key={step.deposit} className={`bon-card bon-card--${state}`}>
                  {picture(step)}
                  <span className="bon-step">
                    <GiftIcon size={14} />
                    {ordinal ? t(ordinal) : t('bonuses.nth', { n: step.deposit })}
                  </span>
                  {step.name[locale] && <h2>{step.name[locale]}</h2>}
                  <span className="bon-rate">{t('bonuses.bigRate', { percent })}</span>
                  <p>{t('bonuses.ofDeposit', { cap: `$${step.cap}` })}</p>
                  {step.text[locale] && <p className="bon-text">{step.text[locale]}</p>}
                  <p>
                    <b>
                      {t('bonuses.exampleMax', {
                        deposit: whole(Math.ceil((cap / Number(step.rate)) * 100) / 100),
                        bonus: whole(cap),
                      })}
                    </b>
                  </p>
                  <p>
                    {t('bonuses.wagerLine', { times: status.wagerMultiplier })}.{' '}
                    {t('bonuses.wagerMax', { amount: whole(cap * status.wagerMultiplier) })}.
                  </p>
                  <p>{t('bonuses.autoCredit')}.</p>
                  {state === 'next' ? (
                    <button type="button" className="info__cta" onClick={() => openPanel('deposit')}>
                      {t('bonuses.depositCta', { percent })}
                    </button>
                  ) : (
                    <span className="bon-state">
                      {state === 'done'
                        ? step.amount
                          ? t('bonuses.received', { amount: `$${step.amount}` })
                          : t('bonuses.used')
                        : t('bonuses.locked')}
                    </span>
                  )}
                </div>
              );
            })}
          </div>}

          {friday && (
            <section className="info__section bon-weekly">
              {picture(friday)}
              <div>
                <h2>{friday.name[locale] || t('bonuses.fridayTitle')}</h2>
                <b className="bon-amount">
                  {friday.window.open
                    ? t('bonuses.fridayAmount', { amount: formatDecimalString(friday.amount, 2) })
                    : t('bonuses.fridayRate', { rate: ratePercent(friday.rate) })}
                </b>
                <p style={{ marginTop: 6 }}>
                  {friday.depositsTotal < friday.firstDepositsExcluded
                    ? t('bonuses.fridayLocked', { count: friday.firstDepositsExcluded - friday.depositsTotal })
                    : t('bonuses.fridayWho', { rate: ratePercent(friday.rate) })}
                </p>
                {friday.text[locale] && <p className="bon-text">{friday.text[locale]}</p>}
                <ul className="bon-friday-rules">
                  <li>{t('bonuses.fridayRuleCash')}</li>
                  <li>{t('bonuses.fridayRuleCap', { cap: formatDecimalString(friday.weeklyCap, 0) })}</li>
                  <li>{t('bonuses.fridayRuleWhen')}</li>
                </ul>
                {fridayReady && (
                  <button type="button" className="info__cta" onClick={() => void claimFriday()} disabled={claiming}>
                    {claiming ? t('bonuses.fridayClaiming') : t('bonuses.fridayClaim', { amount: formatDecimalString(friday.amount, 2) })}
                  </button>
                )}
                {friday.window.open && friday.claimed && <p className="bon-state">{t('bonuses.fridayAlready')}</p>}
                {friday.window.open && friday.paused && <p className="bon-state">{t('bonuses.fridayPaused')}</p>}
                {claimNote && <p className="bon-state" role="status">{claimNote}</p>}
              </div>
              <div className="bon-clock">
                <span>
                  <TimerIcon size={12} /> {t(friday.window.open ? 'bonuses.fridayClosesIn' : 'bonuses.fridayOpensIn')}
                </span>
                <b>
                  {clock.d}
                  {t('bonuses.d')} {clock.h}
                  {t('bonuses.h')} {clock.m}
                  {t('bonuses.m')}
                </b>
              </div>
            </section>
          )}

          {status.cards.length > 0 && (
            <div className="bon-ladder">
              {status.cards.map((card) => (
                <div key={card.id} className="bon-card">
                  {picture(card)}
                  <h2>{card.name[locale]}</h2>
                  <p className="bon-text">{card.text[locale]}</p>
                  {card.link === 'deposit' ? (
                    <button type="button" className="info__cta" onClick={() => openPanel('deposit')}>
                      {t('bonuses.linkDeposit')}
                    </button>
                  ) : (
                    card.link && (
                      <Link className="info__cta" href={CARD_LINKS[card.link].href}>
                        {t(CARD_LINKS[card.link].label)}
                      </Link>
                    )
                  )}
                </div>
              ))}
            </div>
          )}

          <section className="info__section bon-mine">
            <div>
              <h2>{t('bonuses.balanceTitle')}</h2>
              <b>${formatDecimalString(status.bonusBalance, 2)}</b>
              <span>{t('bonuses.balanceNote')}</span>
            </div>
            <div>
              <h2>{t('bonuses.progressTitle')}</h2>
              <b>${formatDecimalString(status.wageringRemaining, 2)}</b>
              <span>{t('bonuses.wagerLeft')}</span>
            </div>
          </section>

          {missions && (
            <section className="info__section">
              <h2>{t('missions.title')}</h2>
              <p>{t('missions.streak', { days: missions.streak })}</p>
              {missions.missions.map((m) => (
                <div key={m.id} className={m.done ? 'bon-mission bon-mission--done' : 'bon-mission'}>
                  <span>{t(`missions.${m.id}`, { target: m.target })}</span>
                  <b>
                    {Math.floor(m.progress)} / {m.target}
                  </b>
                </div>
              ))}
            </section>
          )}

          <section className="info__section">
            <h2>{t('bonuses.rulesTitle')}</h2>
            <ul className="info__list">
              <li>{t('bonuses.ruleCredit')}</li>
              <li>{t('bonuses.ruleCap')}</li>
              <li>{t('bonuses.ruleWager', { times: status.wagerMultiplier })}</li>
              <li>{t('bonuses.ruleMin', { amount: `$${status.minWithdrawal}` })}</li>
              <li>{t('bonuses.ruleAbuse')}</li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
