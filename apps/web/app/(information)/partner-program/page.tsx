'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';

import { useStoredToken } from '@/hooks/useStoredToken';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { apiJson } from '@/lib/api';
import { revshareArt, revshareFlowArt } from '@/lib/art/illustrations';
import { formatDecimalString } from '@/lib/decimal';
import { consumedAsSessionExpiry } from '@/lib/sessionExpiry';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

interface ReferralSummary {
  referralCode: string;
  revSharePercentage: string;
  totalInvited: number;
  activeDepositors: number;
  claimable: string;
  currency: string;
}

const TIERS = [
  { band: 'Standard', invited: '1 – 199 active', share: '50%' },
  { band: 'VIP partner', invited: '200+ active', share: null },
];

const PERKS = [1, 2, 3, 4, 5, 6] as const;

const STYLE_ID = 'mj-partner-styles';
const CSS = `
.rvs-hero { display: grid; grid-template-columns: auto minmax(0, 1fr) 300px; align-items: center; gap: 24px; }
.rvs-hero__art { overflow: hidden; border-radius: var(--mj-r-lg); }
.rvs-hero__art svg { display: block; width: 100%; height: auto; }
.rvs-banner { margin: 0 0 16px; overflow: hidden; border-radius: var(--mj-r-lg); }
.rvs-banner svg { display: block; width: 100%; height: auto; }
.rvs-flow { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: -8px 0 16px; text-align: center;
  font-size: 13px; font-weight: 700; color: var(--mj-muted); }
.rvs-rate { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-width: 160px;
  padding: 16px 20px; border: 2px solid var(--mj-gold); border-radius: var(--mj-r-lg); }
.rvs-rate__kicker { font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase;
  color: var(--mj-muted); }
.rvs-rate__num { font-family: var(--mj-display); font-size: 56px; font-weight: 700; line-height: 1;
  letter-spacing: -.03em; color: var(--mj-gold); }
.rvs-rate__of { font-size: 13px; color: var(--mj-muted); }
.rvs-perks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 0 0 16px;
  padding: 0; list-style: none; }
.rvs-share { font-family: var(--mj-num); font-weight: 700; color: var(--mj-gold);
  padding: 2px 8px; border: 1px solid var(--mj-gold); border-radius: var(--mj-r); }
.rvs-share--muted { color: var(--mj-text); border-color: var(--mj-line-2); font-family: inherit; }
@media (max-width: 1100px) { .rvs-hero { grid-template-columns: auto minmax(0, 1fr); } .rvs-hero__art { grid-column: 1 / -1; } }
@media (max-width: 760px) {
  .rvs-hero { grid-template-columns: 1fr; }
  .rvs-flow { font-size: 12px; }
  .rvs-perks { grid-template-columns: minmax(0, 1fr); }
}
`;

export default function PartnerProgramPage() {
  const { t } = useLanguage();
  useInjectedStyles(STYLE_ID, CSS);
  const token = useStoredToken();
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void apiJson<ReferralSummary>('api/referrals/me')
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch((err) => {
        consumedAsSessionExpiry(err);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    []
  );

  const link =
    summary && typeof window !== 'undefined'
      ? `${window.location.origin}/register?ref=${summary.referralCode}`
      : '';

  const copy = useCallback(async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
    }
  }, [link]);

  return (
    <>
      <section className="info__section rvs-hero">
        <div className="rvs-rate" aria-label={`50% ${t('partner.heroShare')}`}>
          <span className="rvs-rate__kicker">{t('partner.heroKicker')}</span>
          <span className="rvs-rate__num">50%</span>
          <span className="rvs-rate__of">{t('partner.heroShare')}</span>
        </div>
        <div>
          <h1 className="info__title">{t('partner.title')}</h1>
          <p style={{ margin: 0 }}>{t('partner.lede')}</p>
        </div>
        <div className="rvs-hero__art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: revshareArt() }} />
      </section>

      <ul className="rvs-perks">
        {PERKS.map((n) => (
          <li className="info__card" key={n}>
            <h3>{t(`partner.perk${n}Title`)}</h3>
            <p>{t(`partner.perk${n}Body`)}</p>
          </li>
        ))}
      </ul>

      <div className="rvs-banner" aria-hidden="true" dangerouslySetInnerHTML={{ __html: revshareFlowArt() }} />
      <div className="rvs-flow">
        <span>{t('partner.flow1')}</span>
        <span>{t('partner.flow2')}</span>
        <span>{t('partner.flow3')}</span>
      </div>

      <section className="info__section">
        <h2>{t('partner.commissionTitle')}</h2>
        <p>
          {t('partner.commissionBodyA')} <b>{t('partner.netLosses')}</b>{' '}
          {t('partner.commissionBodyB')}
        </p>
        <div className="info__table-wrap">
          <table className="info__table">
            <thead>
              <tr>
                <th>{t('partner.colBand')}</th>
                <th>{t('partner.colReferred')}</th>
                <th>{t('partner.colShare')}</th>
              </tr>
            </thead>
            <tbody>
              {TIERS.map((tier) => (
                <tr key={tier.band}>
                  <td>
                    <b>{tier.band}</b>
                  </td>
                  <td>{tier.invited}</td>
                  <td>
                    {tier.share ? (
                      <span className="rvs-share">{tier.share}</span>
                    ) : (
                      <span className="rvs-share rvs-share--muted">{t('partner.negotiated')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ marginTop: 12 }}>
          {t('partner.bandsNote')}
        </p>
      </section>

      <section className="info__section">
        <h2>{t('partner.dashboardTitle')}</h2>
        {summary ? (
          <>
            <p>
              {t('partner.dashboardIntroA')}{' '}
              <Link href="/referrals">{t('partner.referralPage')}</Link>.
            </p>
            <div className="info__table-wrap">
              <table className="info__table">
                <tbody>
                  <tr>
                    <td>{t('partner.yourShare')}</td>
                    <td>
                      <span className="rvs-share">{summary.revSharePercentage}%</span>
                    </td>
                  </tr>
                  <tr>
                    <td>{t('partner.invited')}</td>
                    <td>
                      <b>{summary.totalInvited}</b>
                    </td>
                  </tr>
                  <tr>
                    <td>{t('partner.activeDepositors')}</td>
                    <td>
                      <b>{summary.activeDepositors}</b>
                    </td>
                  </tr>
                  <tr>
                    <td>{t('partner.claimable')}</td>
                    <td>
                      <b>
                        {formatDecimalString(summary.claimable, 2)}{' '}
                        {summary.currency}
                      </b>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p>
            {t('partner.trackingNote')}{' '}
            {token
              ? t('partner.loadingFigures')
              : t('partner.signInForFigures')}
          </p>
        )}
      </section>

      <section className="info__section">
        <h2>{summary ? t('partner.yourLink') : t('partner.joinProgram')}</h2>
        {summary ? (
          <>
            <p>
              {t('partner.linkNote')}
            </p>
            <div className="info__card-foot" style={{ paddingTop: 0 }}>
              <code
                style={{
                  flex: '1 1 auto',
                  minWidth: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  fontSize: 12.5,
                  color: 'var(--mj-muted)',
                }}
              >
                {link}
              </code>
              <button type="button" className="info__cta" onClick={() => void copy()}>
                {copied ? t('partner.copied') : t('partner.copyLink')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              {t('partner.noApplicationA')} <b>{t('partner.everyAccount')}</b>.{' '}
              {t('partner.noApplicationB')}
            </p>
            <div className="info__card-foot" style={{ paddingTop: 0 }}>
              <Link className="info__cta" href="/register">
                {t('partner.createAccount')}
              </Link>
              <Link className="info__cta info__cta--ghost" href="/login">
                {t('partner.alreadyHaveOne')}
              </Link>
            </div>
          </>
        )}
      </section>

      <section className="info__section">
        <h2>{t('partner.termsTitle')}</h2>
        <ul className="info__list">
          <li>
            <b>{t('partner.termsSelfLead')}</b> {t('partner.termsSelfBody')}
          </li>
          <li>
            <b>{t('partner.termsTrafficLead')}</b> {t('partner.termsTrafficBody')}
          </li>
          <li>
            <b>{t('partner.termsAttrLead')}</b> {t('partner.termsAttrBody')}
          </li>
          <li>
            <b>{t('partner.termsChargebackLead')}</b> {t('partner.termsChargebackBody')}
          </li>
          <li>
            {t('partner.termsHouseA')} <Link href="/rules">{t('partner.houseRules')}</Link>{' '}
            {t('partner.termsHouseB')}
          </li>
        </ul>
      </section>
    </>
  );
}
