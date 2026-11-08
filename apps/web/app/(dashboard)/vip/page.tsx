'use client';

import { useCallback, useEffect, useState } from 'react';

import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { apiJson, ApiError } from '@/lib/api';
import { tierBadge } from '@/lib/art/illustrations';
import { compareDecimal, formatDecimalString } from '@/lib/decimal';
import { API_URL } from '@/lib/token';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

interface VipStatus {
  tier: string;
  rakebackRate: number;
  totalWagered: string;
  nextTier: { name: string; threshold: string; remaining: string } | null;
  progress: number;
  claimable: string;
  balance: string;
  currency: string;
}

// Mirrors VIP_TIERS in apps/server/src/services/bonus.service.ts; the server
// decides the tier, this table only lays the ladder out.
const TIERS = [
  { name: 'Unranked', threshold: 0, rate: 0 },
  { name: 'Iron', threshold: 750, rate: 0.005 },
  { name: 'Bronze', threshold: 3_750, rate: 0.01 },
  { name: 'Silver', threshold: 11_250, rate: 0.02 },
  { name: 'Gold', threshold: 26_250, rate: 0.03 },
  { name: 'Platinum', threshold: 48_750, rate: 0.04 },
  { name: 'Diamond', threshold: 75_000, rate: 0.05 },
  { name: 'Elite', threshold: 150_000, rate: 0.06 },
  { name: 'Legend', threshold: 375_000, rate: 0.07 },
];

const TOP_TIER = TIERS[TIERS.length - 1].name;

const money = (value: string | number, digits = 2) => formatDecimalString(String(value), digits);
// 0.005 → "0.5", 0.03 → "3".
const percent = (rate: number) => String(Math.round(rate * 1000) / 10);

function TierBadge({ index, className }: { index: number; className?: string }) {
  return (
    <span
      className={className}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: tierBadge(TIERS[index].name, index) }}
    />
  );
}

const STYLE_ID = 'mj-vip-styles';
const CSS = `
.vipx-hero { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 24px; margin: 0 0 16px;
  padding: 28px; background: #12142c; border: 1px solid #262a52; border-radius: var(--mj-r-lg); }
.vipx-hero__kicker { font-size: 11px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: var(--mj-gold); }
.vipx-hero h1 { margin: 8px 0; color: #fff; }
.vipx-hero p { max-width: 560px; margin: 0; font-size: 14px; line-height: 1.6; color: rgba(255, 255, 255, .78); }
.vipx-hero__rank { display: flex; align-items: flex-end; gap: 4px; }
.vipx-hero__rank span { display: block; }
.vipx-hero__rank svg { display: block; width: 100%; height: auto; }
.vipx-hero__rank span:nth-child(1) { width: 52px; }
.vipx-hero__rank span:nth-child(2) { width: 68px; }
.vipx-hero__rank span:nth-child(3) { width: 88px; }
.vipx-me { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: center; gap: 20px; }
.vipx-me__badge svg { display: block; width: 96px; height: auto; }
.vipx-ladder { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
.vipx-card { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 16px 12px; text-align: center;
  background: var(--mj-sunken); border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg); }
.vipx-card--on { border-color: var(--mj-gold); }
.vipx-card--locked .vipx-card__badge { opacity: .55; }
.vipx-card__badge svg { display: block; width: 56px; height: auto; margin-bottom: 4px; }
.vipx-card b { font-family: var(--mj-display); font-size: 15px; color: var(--mj-text); }
.vipx-card__rate { font-family: var(--mj-num); font-size: 20px; font-weight: 700; color: var(--mj-gold); }
.vipx-card small { font-size: 12.5px; line-height: 1.4; color: var(--mj-muted); }
.vipx-card__status { margin-top: 4px; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--mj-dim); }
.vipx-card--on .vipx-card__status { color: var(--mj-gold); }
.vipx-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.vipx-stat span { display: block; font-size: 11px; font-weight: 700; letter-spacing: .1em;
  text-transform: uppercase; color: var(--mj-dim); }
.vipx-stat b { display: block; margin: 4px 0 2px; font-family: var(--mj-num); font-size: 24px;
  font-weight: 700; color: var(--mj-text); }
.vipx-stat b.vipx-tier { font-family: var(--mj-display); color: var(--mj-gold); }
.vipx-stat small { font-size: 12.5px; color: var(--mj-muted); }
.vipx-bar { height: 8px; margin: 12px 0 8px; overflow: hidden; background: var(--mj-sunken);
  border-radius: var(--mj-r-pill); }
.vipx-bar i { display: block; height: 100%; background: var(--mj-gold); }
.vipx-row { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  font-size: 13px; color: var(--mj-muted); }
.vipx-row b { color: var(--mj-text); }
.vipx-claim { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 16px; }
.vipx-msg { margin: 0; font-size: 13px; }
.vipx-msg--ok { color: #22c55e; }
.vipx-msg--err { color: #ef4444; }
.vipx-faq dt { margin: 12px 0 4px; font-size: 13.5px; font-weight: 700; color: var(--mj-text); }
.vipx-faq dt:first-child { margin-top: 0; }
.vipx-faq dd { margin: 0; font-size: 13.5px; line-height: 1.65; color: var(--mj-muted); }
@media (max-width: 760px) {
  .vipx-hero { grid-template-columns: minmax(0, 1fr); padding: 20px; }
  .vipx-ladder { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .vipx-stats { grid-template-columns: minmax(0, 1fr); }
  .vipx-me { grid-template-columns: minmax(0, 1fr); }
  .vipx-me__badge { display: none; }
}
`;

export default function VipPage() {
  useInjectedStyles(STYLE_ID, CSS);
  const { token } = useGameSocket();
  const { t } = useLanguage();
  const [data, setData] = useState<VipStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimed, setClaimed] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setData(await apiJson<VipStatus>(`${API_URL}/api/vip/me`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('vip.loadError'));
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const claim = useCallback(async () => {
    if (claiming) return;
    setClaiming(true);
    setError(null);
    setClaimed(null);
    try {
      const result = await apiJson<{ claimed: string }>(`${API_URL}/api/vip/claim-rakeback`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setClaimed(result.claimed);
      await load();
    } catch (err) {
      setError(
        err instanceof ApiError && err.message === 'nothing_to_claim'
          ? t('vip.nothingToClaimError')
          : err instanceof ApiError
            ? err.message
            : t('vip.claimError')
      );
    } finally {
      setClaiming(false);
    }
  }, [claiming, load, t]);

  const currentIndex = data ? TIERS.findIndex((tier) => tier.name === data.tier) : -1;
  const next = currentIndex >= 0 ? TIERS[currentIndex + 1] : undefined;
  const canClaim = data !== null && compareDecimal(data.claimable, '1') >= 0;

  return (
    <div className="doc">
      <header className="vipx-hero">
        <div>
          <span className="vipx-hero__kicker">{t('vip.kicker')}</span>
          <h1 className="info__title">{t('vip.title')}</h1>
          <p>{t('vip.subtitle')}</p>
        </div>
        <div className="vipx-hero__rank">
          <TierBadge index={4} />
          <TierBadge index={6} />
          <TierBadge index={8} />
        </div>
      </header>

      {!token && <p className="info__lede">{t('vip.signIn')}</p>}
      {token && loading && !data && <p className="info__lede">{t('vip.loading')}</p>}

      {data && (
        <section className="info__section">
          <div className="vipx-me">
          {currentIndex >= 0 && <TierBadge index={currentIndex} className="vipx-me__badge" />}
          <div className="vipx-stats" style={{ marginBottom: 0 }}>
            <div className="vipx-stat">
              <span>{t('vip.currentTier')}</span>
              <b className="vipx-tier">{data.tier}</b>
              <small>
                {data.rakebackRate > 0
                  ? t('vip.rakebackRate', { rate: percent(data.rakebackRate) })
                  : t('vip.noRakeback')}
              </small>
            </div>
            <div className="vipx-stat">
              <span>{t('vip.totalWagered')}</span>
              <b>${money(data.totalWagered)}</b>
              <small>{t('vip.acrossAllGames')}</small>
            </div>
            <div className="vipx-stat">
              <span>{t('vip.availableRakeback')}</span>
              <b>${money(data.claimable)}</b>
              <small>{data.currency}</small>
            </div>
          </div>
          </div>

          {data.nextTier && next ? (
            <>
              <div className="vipx-row">
                <span>
                  {t('vip.progressTo')} <b>{data.nextTier.name}</b> ·{' '}
                  {t('vip.nextGives', { tier: next.name, rate: percent(next.rate) })}
                </span>
                <span>{t('vip.toGo', { amount: `$${money(data.nextTier.remaining)}` })}</span>
              </div>
              <div
                className="vipx-bar"
                role="progressbar"
                aria-valuenow={Math.round(data.progress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <i style={{ width: `${Math.round(data.progress * 100)}%` }} />
              </div>
              <div className="vipx-row">
                <span>
                  {t('vip.progressOf', {
                    done: `$${money(data.totalWagered, 0)}`,
                    total: `$${money(data.nextTier.threshold, 0)}`,
                  })}
                </span>
              </div>
            </>
          ) : (
            <p>{t('vip.maxed', { tier: TOP_TIER })}</p>
          )}

          <div className="vipx-claim">
            <button type="button" className="info__cta" onClick={claim} disabled={!canClaim || claiming}>
              {claiming
                ? t('vip.claiming')
                : canClaim
                  ? `${t('vip.claimAmount')} $${money(data.claimable)}`
                  : t('vip.nothingToClaim')}
            </button>
            {claimed && (
              <p className="vipx-msg vipx-msg--ok" role="status">
                {t('vip.claimed', { amount: `$${money(claimed)}` })}
              </p>
            )}
            {error && <p className="vipx-msg vipx-msg--err">{error}</p>}
          </div>
        </section>
      )}

      <section className="info__section">
        <h2>{t('vip.ladder')}</h2>
        <ul className="vipx-ladder">
          {TIERS.slice(1).map((tier, offset) => {
            const i = offset + 1;
            const state = !data ? '' : i === currentIndex ? 'on' : i > currentIndex ? 'locked' : 'reached';
            return (
              <li key={tier.name} className={`vipx-card${state === 'on' || state === 'locked' ? ` vipx-card--${state}` : ''}`}>
                <TierBadge index={i} className="vipx-card__badge" />
                <b>{tier.name}</b>
                <span className="vipx-card__rate">{percent(tier.rate)}%</span>
                <small>{t('vip.cardWagered', { amount: `$${tier.threshold.toLocaleString('en-US')}` })}</small>
                <small>{t('vip.cardPer1000', { amount: `$${money(tier.rate * 1000)}` })}</small>
                {data && (
                  <span className="vipx-card__status">
                    {state === 'on' ? t('vip.tierCurrent') : state === 'reached' ? t('vip.tierReached') : t('vip.tierLocked')}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="info__section">
        <h2>{t('vip.howTitle')}</h2>
        <ul className="info__list">
          {[1, 2, 3, 4].map((n) => (
            <li key={n}>{t(`vip.how${n}`)}</li>
          ))}
        </ul>
        <h3>{t('vip.exampleTitle')}</h3>
        <p>{t('vip.example')}</p>
      </section>

      <section className="info__section">
        <h2>{t('vip.faqTitle')}</h2>
        <dl className="vipx-faq">
          {[1, 2, 3].map((n) => (
            <span key={n} style={{ display: 'contents' }}>
              <dt>{t(`vip.faq${n}q`)}</dt>
              <dd>{t(`vip.faq${n}a`)}</dd>
            </span>
          ))}
        </dl>
      </section>
    </div>
  );
}
