'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useInjectedStyles } from '@/lib/useInjectedStyles';
import { useLanguage } from '@/components/providers/LanguageProvider';

const NAV = [
  { href: '/architecture', label: 'How it works' },
  { href: '/promotions', label: 'Promotions' },
  { href: '/partner-program', label: 'Partner program' },
  { href: '/rules', label: 'Rules' },
  { href: '/responsible-gaming', label: 'Responsible gaming' },
  { href: '/terms', label: 'Terms' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/refunds', label: 'Refunds' },
] as const;

const STYLE_ID = 'mj-information-styles';

const CSS = `
.infobar { position: sticky; top: 0; z-index: 40; display: flex; align-items: center;
  gap: 16px; flex-wrap: wrap; padding: 10px 12px;
  background: var(--mj-header);
  border-bottom: 1px solid var(--mj-line); }
.infobar__brand { display: inline-flex; align-items: center; flex: none;
  font-size: 17px; font-weight: 900; letter-spacing: -.02em; color: var(--mj-text); }
.infobar__nav { display: flex; align-items: center; gap: 4px; flex-wrap: wrap;
  margin-inline: auto; }
.infobar__link { padding: 6px 6px; font-size: 13px; font-weight: 600;
  color: var(--mj-muted); border-radius: var(--mj-r);
  transition: background-color var(--mj-t), color var(--mj-t); }
.infobar__link:hover { color: var(--mj-text); background: var(--mj-hover); }
.infobar__link--on { color: var(--mj-text); background: var(--mj-hover); }
.infobar__cta { flex: none; padding: 8px 10px; font-size: 12.5px; font-weight: 800;
  color: var(--mj-on-accent); background: var(--mj-accent-deep); border-radius: var(--mj-r);
  transition: background-color var(--mj-t); }
.infobar__cta:hover { background: var(--mj-accent-mid); }

.info { width: 100%; max-width: 940px; margin-inline: auto; padding: 16px 12px 56px;
  box-sizing: border-box; color: var(--mj-text); }

`;

export default function InformationLayout({ children }: { children: ReactNode }) {
  useInjectedStyles(STYLE_ID, CSS);
  const pathname = usePathname();
  const { t } = useLanguage();

  return (
    <>
      <header className="infobar">
        <Link className="infobar__brand" href="/">
          Major
        </Link>

        <nav className="infobar__nav" aria-label={t('nav.infoAria')}>
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`infobar__link${
                pathname === item.href ? ' infobar__link--on' : ''
              }`}
              aria-current={pathname === item.href ? 'page' : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <Link className="infobar__cta" href="/">
          Play now
        </Link>
      </header>

      <main className="info">{children}</main>
    </>
  );
}
