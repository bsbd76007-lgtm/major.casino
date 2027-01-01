'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useRtpMap } from '@/hooks/useGameRtp';
import { useCatalogue } from '@/lib/hiddenGames';
import { compareDecimal, formatDecimalString } from '@/lib/decimal';
import { API_URL } from '@/lib/token';
import { revshareArt } from '@/lib/art/illustrations';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

interface ReferralSummary {
  referralCode: string;
  revSharePercentage: string;
  totalInvited: number;
  activeDepositors: number;
  claimable: string;
  lifetimeEarned: string;
  currency: string;
}

type Status =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: ReferralSummary };

type Notice = { tone: 'ok' | 'err'; text: string } | null;

const PROMO_ERRORS: Record<string, string> = {
  invalid_code: 'referrals.promoInvalid',
  expired: 'referrals.promoExpired',
  exhausted: 'referrals.promoExhausted',
  already_used: 'referrals.promoUsed',
  rank_not_eligible: 'referrals.promoRank',
  at_cap: 'referrals.promoCap',
  too_many_requests: 'referrals.promoThrottled',
};

// The estimate's assumed house edge; the per-game table shows the real ones.
const AVERAGE_EDGE = 0.08;

const STYLE_ID = 'mj-referrals-styles';
const CSS = `
.refx-hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: 24px; margin: 0 0 16px;
  padding: 0 0 0 28px; overflow: hidden; background: #0f1433; border: 1px solid #232a5c; border-radius: var(--mj-r-lg); }
.refx-hero h1 { margin: 0 0 8px; color: #fff; }
.refx-hero p { margin: 0; font-size: 14.5px; line-height: 1.6; color: rgba(255, 255, 255, .8); }
.refx-hero__art svg { display: block; width: 100%; height: auto; }
@media (max-width: 760px) { .refx-hero { grid-template-columns: minmax(0, 1fr); padding: 20px 20px 0; } }
.refx-link { display: flex; gap: 8px; flex-wrap: wrap; }
.refx-input { flex: 1 1 260px; min-width: 0; padding: 10px 12px; font-family: var(--mj-num); font-size: 13.5px;
  color: var(--mj-text); background: var(--mj-sunken); border: 1px solid var(--mj-line); border-radius: var(--mj-r); }
.refx-ghost { padding: 8px 12px; font: inherit; font-size: 13px; font-weight: 700; color: var(--mj-text);
  background: var(--mj-hover); border: 1px solid var(--mj-line); border-radius: var(--mj-r); cursor: pointer;
  text-decoration: none; }
.refx-ghost:hover { background: var(--mj-hover-2); }
.refx-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.refx-stat span { display: block; font-size: 11px; font-weight: 700; color: var(--mj-dim); }
.refx-stat b { display: block; margin: 4px 0 2px; font-family: var(--mj-num); font-size: 22px; font-weight: 700;
  color: var(--mj-text); }
.refx-stat small { font-size: 12px; color: var(--mj-muted); }
.refx-msg { margin: 0 0 12px; font-size: 13px; }
.refx-msg--ok { color: #22c55e; }
.refx-msg--err { color: #ef4444; }
.refx-steps { margin: 0; padding-left: 20px; }
.refx-steps li { margin-bottom: 8px; font-size: 13.5px; line-height: 1.65; color: var(--mj-muted); }
.refx-num { font-family: var(--mj-num); text-align: right !important; }
.refx-calc { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; max-width: 520px; }
.refx-calc label { display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; color: var(--mj-muted); }
.refx-calc input { padding: 8px 10px; font-family: var(--mj-num); font-size: 15px; color: var(--mj-text);
  background: var(--mj-sunken); border: 1px solid var(--mj-line); border-radius: var(--mj-r); }
.refx-result { margin: 16px 0 4px !important; font-family: var(--mj-num); font-size: 22px; font-weight: 700;
  color: var(--mj-gold) !important; }
@media (max-width: 760px) { .refx-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 480px) { .refx-calc { grid-template-columns: minmax(0, 1fr); } }
`;

function referralLink(code: string): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/register?ref=${encodeURIComponent(code)}`;
}

const usd = (value: number) =>
  `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ReferralsPage() {
  useInjectedStyles(STYLE_ID, CSS);
  const { token, balance } = useGameSocket();
  const { t } = useLanguage();
  const games = useCatalogue();
  const rtp = useRtpMap();

  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [notice, setNotice] = useState<Notice>(null);
  const [copied, setCopied] = useState<'link' | 'code' | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [link, setLink] = useState('');
  const [players, setPlayers] = useState('10');
  const [wager, setWager] = useState('500');
  const [promo, setPromo] = useState('');
  const [promoNotice, setPromoNotice] = useState<Notice>(null);
  const [redeeming, setRedeeming] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const response = await fetch(`${API_URL}/api/referrals/me`, {
        headers: { authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!response.ok) {
        setStatus({
          kind: 'error',
          message:
            response.status === 401
              ? t('referrals.errSession')
              : t('referrals.errLoad', { status: response.status }),
        });
        return;
      }
      const data = (await response.json()) as ReferralSummary;
      setStatus({ kind: 'ready', data });
      setLink(referralLink(data.referralCode));
    } catch {
      setStatus({ kind: 'error', message: t('referrals.errServer') });
    }
  }, [token, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const copy = async (what: 'link' | 'code', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const field = document.getElementById('ref-link') as HTMLInputElement | null;
      field?.select();
      setNotice({ tone: 'err', text: t('referrals.copyBlocked') });
      return;
    }
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  };

  const claim = async () => {
    if (claiming) return;
    setClaiming(true);
    setNotice(null);
    try {
      const response = await fetch(`${API_URL}/api/referrals/claim`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({}),
      });
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) {
        setNotice({
          tone: 'err',
          text:
            body.error === 'nothing_to_claim'
              ? t('referrals.errNothing')
              : body.error === 'wallet_not_found'
                ? t('referrals.errWallet')
                : t('referrals.errClaim', { status: response.status }),
        });
        return;
      }
      setNotice({
        tone: 'ok',
        text: t('referrals.claimedOk', { amount: formatDecimalString(String(body.claimed), 2) }),
      });
      await load();
    } catch {
      setNotice({ tone: 'err', text: t('referrals.errServer') });
    } finally {
      setClaiming(false);
    }
  };

  const redeem = async () => {
    if (redeeming || !promo.trim()) return;
    setRedeeming(true);
    setPromoNotice(null);
    try {
      const response = await fetch(`${API_URL}/api/referrals/promocode`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ code: promo }),
      });
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) {
        const key = PROMO_ERRORS[String(body.error)] ?? 'referrals.promoFailed';
        setPromoNotice({ tone: 'err', text: t(key) });
        return;
      }
      setPromo('');
      setPromoNotice({
        tone: 'ok',
        text: t('referrals.promoOk', {
          granted: formatDecimalString(String(body.granted), 2),
          percent: formatDecimalString(String(body.revSharePercentage), 2),
        }),
      });
      await load();
    } catch {
      setPromoNotice({ tone: 'err', text: t('referrals.errServer') });
    } finally {
      setRedeeming(false);
    }
  };

  const data = status.kind === 'ready' ? status.data : null;
  const share = data ? Number(data.revSharePercentage) / 100 : 0.5;
  const percentLabel = data ? formatDecimalString(data.revSharePercentage, 0) : '50';
  const hasEarnings = data ? compareDecimal(data.claimable, '0') > 0 : false;
  const estimate =
    (Number(players) || 0) * (Number(wager) || 0) * AVERAGE_EDGE * share;

  return (
    <div className="doc">
      <header className="refx-hero">
        <div>
          <h1 className="info__title">{t('referrals.headTitle')}</h1>
          <p>{t('referrals.headSub', { percent: percentLabel })}</p>
        </div>
        <span className="refx-hero__art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: revshareArt() }} />
      </header>

      {status.kind === 'loading' && token && <p className="info__lede">{t('referrals.loadingDashboard')}</p>}
      {status.kind === 'error' && (
        <p className="info__lede" role="alert">
          <b>{t('referrals.unavailable')}</b> {status.message}
        </p>
      )}

      {data && (
        <>
          <section className="info__section">
            <h2>{t('referrals.yourLink')}</h2>
            <div className="refx-link">
              <input
                id="ref-link"
                className="refx-input"
                value={link}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
                aria-label={t('referrals.yourLink')}
              />
              <button type="button" className="info__cta" onClick={() => void copy('link', link)}>
                {copied === 'link' ? t('referrals.copied') : t('referrals.copy')}
              </button>
              <a
                className="refx-ghost"
                href={`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(t('referrals.shareText'))}`}
                target="_blank"
                rel="noreferrer"
              >
                {t('referrals.shareTelegram')}
              </a>
            </div>
            <p style={{ marginTop: 12 }}>
              {t('referrals.yourCodeIs')} <code>{data.referralCode}</code>{' '}
              <button type="button" className="refx-ghost" onClick={() => void copy('code', data.referralCode)}>
                {copied === 'code' ? t('referrals.copied') : t('referrals.copyCode')}
              </button>
            </p>
          </section>

          <section className="info__section">
            <div className="refx-stats">
              <div className="refx-stat">
                <span>{t('referrals.totalInvited')}</span>
                <b>{data.totalInvited.toLocaleString()}</b>
              </div>
              <div className="refx-stat">
                <span>{t('referrals.activeDepositors')}</span>
                <b>{data.activeDepositors.toLocaleString()}</b>
                <small>{t('referrals.activeDepositorsHint')}</small>
              </div>
              <div className="refx-stat">
                <span>{t('referrals.currentRevShare')}</span>
                <b>{percentLabel}%</b>
                <small>{t('referrals.ofNetLosses')}</small>
              </div>
              <div className="refx-stat">
                <span>{t('referrals.totalClaimable')}</span>
                <b>
                  {formatDecimalString(data.claimable, 2)} {data.currency}
                </b>
                <small>
                  {t('referrals.lifetime', {
                    amount: formatDecimalString(data.lifetimeEarned, 2),
                    currency: data.currency,
                  })}
                </small>
              </div>
            </div>
          </section>

          <section className="info__section">
            <h2>{t('referrals.promoTitle')}</h2>
            <p>{t('referrals.promoNote')}</p>
            {promoNotice && (
              <p className={`refx-msg refx-msg--${promoNotice.tone}`} role="alert">
                {promoNotice.text}
              </p>
            )}
            <div className="refx-link">
              <input
                className="refx-input"
                value={promo}
                maxLength={32}
                autoComplete="off"
                onChange={(event) => setPromo(event.target.value.toUpperCase())}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void redeem();
                }}
                placeholder={t('referrals.promoPlaceholder')}
                aria-label={t('referrals.promoTitle')}
              />
              <button type="button" className="info__cta" disabled={redeeming || !promo.trim()} onClick={() => void redeem()}>
                {redeeming ? t('referrals.promoApplying') : t('referrals.promoApply')}
              </button>
            </div>
          </section>

          <section className="info__section">
            <h2>{t('referrals.claim')}</h2>
            <p>
              {t('referrals.claimNote', {
                balance: `${balance.hasSynced ? balance.formatted : '—'} ${balance.currency}`,
              })}
            </p>
            {notice && (
              <p className={`refx-msg refx-msg--${notice.tone}`} role="alert">
                {notice.text}
              </p>
            )}
            <button type="button" className="info__cta" disabled={!hasEarnings || claiming} onClick={claim}>
              {claiming
                ? t('referrals.claiming')
                : hasEarnings
                  ? t('referrals.claimButton', {
                      amount: formatDecimalString(data.claimable, 2),
                      currency: data.currency,
                    })
                  : t('referrals.nothingYet')}
            </button>
          </section>
        </>
      )}

      <section className="info__section">
        <h2>{t('referrals.stepsTitle')}</h2>
        <ol className="refx-steps">
          <li>{t('referrals.step1')}</li>
          <li>{t('referrals.step2')}</li>
          <li>{t('referrals.step3', { percent: percentLabel })}</li>
        </ol>
        <h3>{t('referrals.formulaTitle')}</h3>
        <p>{t('referrals.formula', { percent: percentLabel })}</p>
      </section>

      <section className="info__section">
        <h2>{t('referrals.perGameTitle')}</h2>
        <div className="info__table-wrap">
          <table className="info__table">
            <thead>
              <tr>
                <th>{t('referrals.colGame')}</th>
                <th className="refx-num">{t('referrals.colEdge')}</th>
                <th className="refx-num">{t('referrals.colYou')}</th>
              </tr>
            </thead>
            <tbody>
              {games.map((game) => {
                const gameRtp = rtp[game.engine];
                if (gameRtp === undefined) return null;
                const edge = Math.max(0, 100 - gameRtp) / 100;
                return (
                  <tr key={game.slug}>
                    <td>{t(`games.${game.slug}.name`)}</td>
                    <td className="refx-num">{(edge * 100).toFixed(1)}%</td>
                    <td className="refx-num">
                      <b>{usd(100 * edge * share)}</b>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="info__section">
        <h2>{t('referrals.calcTitle')}</h2>
        <div className="refx-calc">
          <label>
            {t('referrals.calcPlayers')}
            <input inputMode="numeric" value={players} onChange={(e) => setPlayers(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          </label>
          <label>
            {t('referrals.calcWager')}
            <input inputMode="numeric" value={wager} onChange={(e) => setWager(e.target.value.replace(/\D/g, '').slice(0, 8))} />
          </label>
        </div>
        <p className="refx-result">{t('referrals.calcResult', { amount: usd(estimate) })}</p>
        <p>{t('referrals.calcNote')}</p>
      </section>

      <section className="info__section">
        <h2>{t('referrals.rulesTitle')}</h2>
        <ul className="info__list">
          {[1, 2, 3].map((n) => (
            <li key={n}>{t(`referrals.rule${n}`)}</li>
          ))}
        </ul>
        <p style={{ marginTop: 12 }}>
          <Link href="/partner-program">{t('referrals.moreTerms')}</Link>
        </p>
      </section>
    </div>
  );
}
