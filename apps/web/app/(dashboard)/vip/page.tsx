'use client';

import { useCallback, useEffect, useState } from 'react';

import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { apiJson, ApiError } from '@/lib/api';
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

const STYLE_ID = 'mj-vip-styles';
const CSS = `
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
.vipx-on td { color: var(--mj-text) !important; background: color-mix(in srgb, var(--mj-gold) 10%, transparent); }
.vipx-num { font-family: var(--mj-num); text-align: right !important; }
.vipx-faq dt { margin: 12px 0 4px; font-size: 13.5px; font-weight: 700; color: var(--mj-text); }
.vipx-faq dt:first-child { margin-top: 0; }
.vipx-faq dd { margin: 0; font-size: 13.5px; line-height: 1.65; color: var(--mj-muted); }
@media (max-width: 640px) { .vipx-stats { grid-template-columns: minmax(0, 1fr); } }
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
      <h1 className="info__title">{t('vip.title')}</h1>
      <p className="info__lede">{t('vip.subtitle')}</p>

      {!token && <p className="info__lede">{t('vip.signIn')}</p>}
      {token && loading && !data && <p className="info__lede">{t('vip.loading')}</p>}

      {data && (
        <section className="info__section">
          <div className="vipx-stats">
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
        <div className="info__table-wrap">
          <table className="info__table">
            <thead>
              <tr>
                <th>{t('vip.colTier')}</th>
                <th className="vipx-num">{t('vip.colWagered')}</th>
                <th className="vipx-num">{t('vip.colStep')}</th>
                <th className="vipx-num">{t('vip.colRakeback')}</th>
                <th className="vipx-num">{t('vip.colPer1000')}</th>
                {data && <th>{t('vip.colStatus')}</th>}
              </tr>
            </thead>
            <tbody>
              {TIERS.map((tier, i) => (
                <tr key={tier.name} className={i === currentIndex ? 'vipx-on' : undefined}>
                  <td>
                    <b>{tier.name}</b>
                  </td>
                  <td className="vipx-num">${tier.threshold.toLocaleString('en-US')}</td>
                  <td className="vipx-num">
                    {i === 0 ? '—' : `+$${(tier.threshold - TIERS[i - 1].threshold).toLocaleString('en-US')}`}
                  </td>
                  <td className="vipx-num">{tier.rate > 0 ? `${percent(tier.rate)}%` : '—'}</td>
                  <td className="vipx-num">{tier.rate > 0 ? `$${money(tier.rate * 1000)}` : '—'}</td>
                  {data && (
                    <td>
                      {i === currentIndex
                        ? t('vip.tierCurrent')
                        : i < currentIndex
                          ? t('vip.tierReached')
                          : t('vip.tierLocked')}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
