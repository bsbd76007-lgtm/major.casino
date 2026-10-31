'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';

import { useStoredToken } from '@/hooks/useStoredToken';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { apiJson } from '@/lib/api';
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

// Printed-card look: hard offset shadows and solid rules instead of glows,
// so the page reads like a rate card someone laid out, not a template.
const STYLE_ID = 'mj-partner-styles';
const CSS = `
.rvs-hero { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 24px;
  margin: 0 0 24px; padding: 20px; background: var(--mj-panel);
  border: 2px solid var(--mj-line-2); border-radius: var(--mj-r-lg); }
.rvs-stamp { position: relative; display: flex; flex-direction: column; align-items: center;
  justify-content: center; min-width: 168px; padding: 14px 20px; color: #1c1405;
  background: var(--mj-gold); border: 3px solid #1c1405; border-radius: 4px;
  box-shadow: 6px 6px 0 #1c1405; transform: rotate(-2deg); }
.rvs-stamp::after { content: ''; position: absolute; inset: 6px; border: 1.5px dashed rgba(28,20,5,.55);
  border-radius: 2px; pointer-events: none; }
.rvs-stamp__kicker { font-size: 11px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; }
.rvs-stamp__num { font-family: var(--mj-display); font-size: 64px; font-weight: 800; line-height: 1;
  letter-spacing: -.03em; }
.rvs-stamp__of { font-size: 12px; font-weight: 700; }
.rvs-hero__text h1 { margin: 0 0 8px; }
.rvs-hero__text p { margin: 0; font-size: 14px; line-height: 1.6; color: var(--mj-muted); }
.rvs-hero__note { display: inline-block; margin-top: 12px !important; padding: 4px 8px;
  font-size: 12.5px !important; font-weight: 700; color: var(--mj-text) !important;
  border-left: 3px solid var(--mj-gold); background: var(--mj-panel-2); }

.rvs-perks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px;
  margin: 0 0 24px; padding: 0; list-style: none; }
.rvs-perk { position: relative; padding: 16px 16px 16px 20px; background: var(--mj-panel);
  border: 1px solid var(--mj-line); border-radius: var(--mj-r); }
.rvs-perk::before { content: ''; position: absolute; left: 0; top: 16px; bottom: 16px; width: 3px;
  background: var(--mj-accent); }
.rvs-perk:nth-child(3n+2)::before { background: var(--mj-gold); }
.rvs-perk:nth-child(3n)::before { background: var(--mj-pos); }
.rvs-perk b { display: block; margin-bottom: 4px; font-size: 14px; color: var(--mj-text); }
.rvs-perk span { font-size: 13px; line-height: 1.55; color: var(--mj-muted); }
.rvs-perk__n { position: absolute; right: 12px; top: 10px; font-family: var(--mj-num);
  font-size: 11px; font-weight: 700; color: var(--mj-dim); }
.rvs-perks-title { margin: 0 0 12px; font-size: 16px; }

.rvs-share { display: inline-block; padding: 4px 10px; font-family: var(--mj-display);
  font-size: 16px; font-weight: 800; color: #1c1405; background: var(--mj-gold);
  border: 2px solid #1c1405; border-radius: 3px; box-shadow: 3px 3px 0 #1c1405; }
.rvs-share--muted { font-family: inherit; font-size: 13px; color: var(--mj-text);
  background: transparent; border: 2px dashed var(--mj-line-2); box-shadow: none; }

@media (max-width: 760px) {
  .rvs-hero { grid-template-columns: 1fr; justify-items: start; padding: 16px; gap: 20px; }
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
      <header className="rvs-hero">
        <div className="rvs-stamp" aria-label={`50% ${t('partner.heroShare')}`}>
          <span className="rvs-stamp__kicker">{t('partner.heroKicker')}</span>
          <span className="rvs-stamp__num">50%</span>
          <span className="rvs-stamp__of">{t('partner.heroShare')}</span>
        </div>
        <div className="rvs-hero__text">
          <h1 className="info__title">{t('partner.title')}</h1>
          <p>{t('partner.lede')}</p>
          <p className="rvs-hero__note">50% · {t('partner.heroNote')}</p>
        </div>
      </header>

      <h2 className="rvs-perks-title">{t('partner.perksTitle')}</h2>
      <ul className="rvs-perks">
        {PERKS.map((n) => (
          <li className="rvs-perk" key={n}>
            <span className="rvs-perk__n">0{n}</span>
            <b>{t(`partner.perk${n}Title`)}</b>
            <span>{t(`partner.perk${n}Body`)}</span>
          </li>
        ))}
      </ul>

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
