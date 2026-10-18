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
  { href: '/terms', label: 'Terms' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/refunds', label: 'Refunds' },
] as const;

const STYLE_ID = 'mj-information-styles';

const CSS = `
.infobar { position: sticky; top: 0; z-index: 40; display: flex; align-items: center;
  gap: 16px; flex-wrap: wrap; padding: 10px 12px;
  background: var(--mj-header);
  border-bottom: 1px solid var(--mj-line); backdrop-filter: blur(8px); }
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
  color: var(--mj-bg); background: var(--mj-accent); border-radius: var(--mj-r);
  transition: filter var(--mj-t), transform var(--mj-t); }
.infobar__cta:hover { filter: brightness(1.06); transform: translateY(-1px); }

.info { width: 100%; max-width: 940px; margin-inline: auto; padding: 16px 12px 56px;
  box-sizing: border-box; color: var(--mj-text); }

.info__title { margin: 0 0 6px; font-size: 30px; font-weight: 800; letter-spacing: -.02em;
  color: var(--mj-text); }
.info__lede { margin: 0 0 24px; max-width: 70ch; font-size: 14.5px; line-height: 1.65;
  color: var(--mj-muted); }

.info__section { scroll-margin-top: 76px; margin-bottom: 16px; padding: 12px;
  background: var(--mj-panel); border: 1px solid transparent; border-radius: var(--mj-r-lg); }
.info__section h2 { margin: 0 0 10px; font-size: 17px; font-weight: 800;
  color: var(--mj-text); }
.info__section h3 { margin: 16px 0 6px; font-size: 13.5px; font-weight: 700;
  color: var(--mj-text); }
.info__section p { margin: 0 0 10px; max-width: 74ch; font-size: 13.5px; line-height: 1.7;
  color: var(--mj-muted); }
.info__section p:last-child { margin-bottom: 0; }
.info__section a { color: var(--mj-accent); }
.info__section a:hover { text-decoration: underline; }

.info__list { margin: 0 0 10px; padding-left: 16px; }
.info__list li { margin-bottom: 6px; font-size: 13.5px; line-height: 1.65;
  color: var(--mj-muted); }
.info__list li:last-child { margin-bottom: 0; }
.info__list b { color: var(--mj-text); font-weight: 700; }

.info__note { display: flex; gap: 10px; margin: 0 0 16px; padding: 8px 10px;
  font-size: 13px; line-height: 1.6; color: var(--mj-muted);
  background: rgba(224, 176, 85, .08); border: 1px solid rgba(224, 176, 85, .3);
  border-radius: var(--mj-r-lg); }
.info__note b { color: var(--mj-gold); }
.info__note--age { background: rgba(240, 97, 109, .08);
  border-color: rgba(240, 97, 109, .35); }
.info__note--age b { color: var(--mj-red); }

.info__grid { display: grid; gap: 14px; grid-template-columns: 1fr; }
@media (min-width: 720px) { .info__grid { grid-template-columns: 1fr 1fr; } }

.info__card { display: flex; flex-direction: column; gap: 8px; padding: 12px;
  background: var(--mj-panel); border: 1px solid transparent; border-radius: var(--mj-r-lg); }
.info__card h3 { margin: 0; font-size: 15px; font-weight: 800; color: var(--mj-text); }
.info__card p { margin: 0; font-size: 13px; line-height: 1.6; color: var(--mj-muted); }
.info__card-foot { display: flex; align-items: center; gap: 10px; margin-top: auto;
  padding-top: 12px; }

.info__tag { align-self: flex-start; padding: 2px 8px; font-size: 10.5px; font-weight: 800;
  letter-spacing: .06em; text-transform: uppercase; border-radius: var(--mj-r);
  color: var(--mj-bg); background: var(--mj-accent); }
.info__tag--soon { color: var(--mj-muted); background: var(--mj-hover); }

.info__cta { display: inline-flex; align-items: center; justify-content: center;
  padding: 8px 10px; font: inherit; font-size: 13px; font-weight: 800;
  color: var(--mj-bg); background: var(--mj-accent); border: 0; border-radius: var(--mj-r);
  cursor: pointer; transition: filter var(--mj-t), transform var(--mj-t); }
.info__cta:hover { filter: brightness(1.06); transform: translateY(-1px); }
.info__cta:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.info__cta--ghost { color: var(--mj-text); background: var(--mj-hover); }

.info__table { width: 100%; border-collapse: collapse; font-size: 13px; }
.info__table th, .info__table td { padding: 8px 10px; text-align: left;
  border-bottom: 1px solid var(--mj-line); }
.info__table th { font-size: 10.5px; font-weight: 700; letter-spacing: .08em;
  text-transform: uppercase; color: var(--mj-dim); }
.info__table td { color: var(--mj-muted); }
.info__table td b { color: var(--mj-text); }
.info__table tr:last-child td { border-bottom: 0; }
.info__table-wrap { overflow-x: auto; }
`;

export default function InformationLayout({ children }: { children: ReactNode }) {
  useInjectedStyles(STYLE_ID, CSS);
  const pathname = usePathname();
  const { t } = useLanguage();

  return (
    <>
      <header className="infobar">
        <Link className="infobar__brand" href="/">
          MAJOR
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
