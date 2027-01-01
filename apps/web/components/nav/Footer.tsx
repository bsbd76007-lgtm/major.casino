'use client';

import { SHOW_SOCIALS } from '@/lib/site';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { useIsGameHidden } from '@/lib/hiddenGames';
import { MAIN_HELPLINE } from '@/lib/helplines';
import { openConsentSettings } from '@/lib/consent';

interface FooterLink {
  key: string;
  href: string;
  external?: boolean;
}

interface FooterColumn {
  key: string;
  links: readonly FooterLink[];
}

const TELEGRAM_URL =
  process.env.NEXT_PUBLIC_TELEGRAM_URL || 'https://t.me/major_casino_telegram';
const TIKTOK_URL = process.env.NEXT_PUBLIC_TIKTOK_URL || 'https://www.tiktok.com/@major_casino';

const COLUMNS: readonly FooterColumn[] = [
  {
    key: 'footer.brand',
    links: [
      { key: 'footer.aboutUs', href: '/architecture' },
      { key: 'footer.faq', href: '/rules' },
      { key: 'footer.affiliates', href: '/partner-program' },
    ],
  },
  {
    key: 'footer.games',
    links: [
      { key: 'nav.crash', href: '/games/crash' },
      { key: 'nav.mines', href: '/games/mines' },
      { key: 'nav.roulette', href: '/games/roulette' },
      { key: 'nav.coinflip', href: '/games/coinflip' },
      { key: 'nav.plinko', href: '/games/plinko' },
      { key: 'nav.dice', href: '/games/dice' },
    ],
  },
  {
    key: 'footer.fair',
    links: [
      { key: 'footer.calcRules', href: '/architecture' },
      { key: 'footer.gameRules', href: '/rules#game-rules' },
    ],
  },
  {
    key: 'footer.info',
    links: [
      { key: 'footer.architecture', href: '/architecture' },
      { key: 'footer.rules', href: '/rules' },
      { key: 'footer.promotions', href: '/promotions' },
      { key: 'footer.partnerProgram', href: '/partner-program' },
      { key: 'footer.terms', href: '/terms' },
      { key: 'footer.privacy', href: '/privacy' },
      { key: 'footer.refunds', href: '/refunds' },
      { key: 'footer.responsible', href: '/responsible-gaming' },
    ],
  },
  {
    key: 'footer.community',
    links: [
      { key: 'footer.revshare', href: '/partner-program' },
      { key: 'footer.referralDashboard', href: '/referrals' },
      ...(SHOW_SOCIALS ? [{ key: 'footer.telegram', href: TELEGRAM_URL, external: true }] : []),
    ],
  },
] as const;

const SOCIALS = [
  {
    name: 'Telegram',
    href: TELEGRAM_URL,
    path: 'M21.9 4.3 2.9 11.6c-1 .4-1 1.8 0 2.2l4.6 1.5 1.8 5.5c.3.8 1.3 1 1.9.4l2.6-2.5 4.6 3.4c.7.5 1.7.1 1.9-.7l3.4-15.6c.2-.9-.7-1.7-1.8-1.5ZM8.6 15.1l9.5-5.9-7.6 6.9-.4 3.3-1.5-4.3Z',
  },
  {
    name: 'TikTok',
    href: TIKTOK_URL,
    path: 'M12.5 0h3.9c.1 1.5.6 3.1 1.8 4.2 1.1 1.1 2.7 1.6 4.2 1.8V10c-1.4 0-2.9-.3-4.2-1-.6-.3-1.1-.6-1.6-.9v8.7c-.1 1.4-.5 2.8-1.4 4-1.3 1.9-3.6 3.2-5.9 3.2-1.4.1-2.9-.3-4.1-1-2-1.2-3.4-3.4-3.7-5.7v-1.5c.2-1.9 1.1-3.7 2.6-5 1.7-1.4 4-2.1 6.2-1.7v4.4c-1-.3-2.2-.2-3 .4-.6.4-1.1 1-1.4 1.8-.2.5-.1 1.1-.1 1.6.2 1.6 1.8 3 3.5 2.9 1.1 0 2.2-.7 2.8-1.6.2-.3.4-.7.4-1.1.1-1.8.1-3.6.1-5.4V0Z',
  },
] as const;

function SocialIcon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path d={path} fill="currentColor" />
    </svg>
  );
}

function useCurrentYear() {
  const [year, setYear] = useState(2026);
  useEffect(() => setYear(new Date().getFullYear()), []);
  return year;
}

export function Footer() {
  const { t } = useLanguage();
  const year = useCurrentYear();
  const isHidden = useIsGameHidden();
  // The admin panel is a tool, not a page of the site: no public footer.
  const inAdmin = usePathname()?.startsWith('/admin') ?? false;
  if (inAdmin) return null;

  return (
    <footer className="foot" aria-label={t('footer.aria')}>
      <div className="foot__inner">
        <div className="foot__lede">
          <span className="foot__brand">Major</span>
          <p className="foot__tagline">{t('footer.tagline')}</p>
        </div>

        <nav className="foot__grid">
          {COLUMNS.map((column) => (
            <div className="foot__col" key={column.key}>
              <h2 className="foot__head">{t(column.key)}</h2>
              <ul className="foot__list">
                {column.links.filter((link) => !isHidden(link.href.replace('/games/', ''))).map((link) => (
                  <li key={link.key}>
                    {link.external ? (
                      <a
                        className="foot__link"
                        href={link.href}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        {t(link.key)}
                      </a>
                    ) : (
                      <Link className="foot__link" href={link.href}>
                        {t(link.key)}
                      </Link>
                    )}
                  </li>
                ))}
                {column.key === 'footer.info' && (
                  <li>
                    <button
                      type="button"
                      className="foot__link foot__link--btn"
                      onClick={openConsentSettings}
                    >
                      {t('footer.cookieSettings')}
                    </button>
                  </li>
                )}
              </ul>
            </div>
          ))}
        </nav>

        <div className="foot__bar">
          <p className="foot__copy">
            <span>{t('footer.copyright', { year })}</span>
            <span className="foot__disclaimer">{t('footer.disclaimer')}</span>
            <a className="foot__link" href={MAIN_HELPLINE.href} target="_blank" rel="noopener noreferrer">
              {t('saferPlay.footerHelp', { name: MAIN_HELPLINE.name })}
            </a>
          </p>

          <div className="foot__meta">
            {SHOW_SOCIALS && (
              <ul className="foot__social" aria-label={t('footer.followUs')}>
                {SOCIALS.map((social) => (
                  <li key={social.name}>
                    <a
                      className="foot__social-link"
                      href={social.href}
                      target="_blank"
                      rel="noreferrer noopener"
                      aria-label={social.name}
                      title={social.name}
                    >
                      <SocialIcon path={social.path} />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
