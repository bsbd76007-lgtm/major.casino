'use client';

import Link from 'next/link';

import { CrownIcon, GiftIcon, MessageIcon, ShieldCheckIcon, TrophyIcon, CoinsIcon, GridIcon, ZapIcon } from '@/components/icons/ui';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { CATALOGUE } from '@/lib/gameCatalogue';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const LINKS = [
  { key: 'tournaments', href: '/tournaments', Icon: TrophyIcon, tone: '#0f5c45' },
  { key: 'vip', href: '/vip', Icon: CrownIcon, tone: '#5a3f0e' },
  { key: 'bonuses', href: '/bonuses', Icon: GiftIcon, tone: '#5b2340' },
  { key: 'messenger', href: '/about-messenger', Icon: MessageIcon, tone: '#1b3a7a' },
] as const;

const STYLE_ID = 'mj-home-hero-styles';
const CSS = `
.hero { display: grid; grid-template-columns: minmax(0, 46%) minmax(0, 1fr); min-height: 272px; margin: 0 0 12px; overflow: hidden;
  background: #0c0d1c; border: 1px solid #232642; border-radius: var(--mj-r-lg); }
.hero__city { display: block; order: 2; width: 100%; height: 100%; min-height: 0; object-fit: cover; object-position: 50% 100%; }
.hero__body { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 8px; padding: 24px 28px; }
.hero__kicker { font-size: 11px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: #f0cb85; }
.hero__title { margin: 0; font-family: var(--mj-display); font-size: 25px; font-weight: 700; line-height: 1.2;
  letter-spacing: -.01em; color: #fff; }
.hero__lede { margin: 0; font-size: 14px; line-height: 1.55; color: rgba(255, 255, 255, .84); }
.hero__cta { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.hero__btn { padding: 10px 16px; font-size: 13.5px; font-weight: 700; color: var(--mj-on-accent); text-decoration: none;
  background: var(--mj-accent-deep); border-radius: var(--mj-r); transition: background var(--mj-t); }
.hero__btn:hover { background: var(--mj-accent-mid); }
.hero__btn--ghost { color: #fff; background: #1b1e3a; }
.hero__btn--ghost:hover { background: #262a4e; }
.hub { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0 0 24px; }
.hub__tile { display: grid; grid-template-columns: 40px minmax(0, 1fr); align-items: center; gap: 12px; padding: 12px;
  color: var(--mj-text); text-decoration: none; background: var(--mj-panel); border: 1px solid var(--mj-line);
  border-radius: var(--mj-r-lg); transition: border-color var(--mj-t); }
.hub__tile:hover { border-color: var(--mj-line-2); }
.hub__icon { display: grid; place-items: center; width: 40px; height: 40px; color: #fff; border-radius: var(--mj-r); }
.hub__tile b { display: block; font-size: 14px; }
.hub__tile small { display: block; font-size: 12.5px; line-height: 1.35; color: var(--mj-muted); }
.facts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin: 24px 0 0; padding: 16px 0;
  border-top: 1px solid var(--mj-line); border-bottom: 1px solid var(--mj-line); }
.facts__item { display: grid; grid-template-columns: 20px minmax(0, 1fr); gap: 10px; color: var(--mj-accent); }
.facts__item b { display: block; font-size: 13.5px; color: var(--mj-text); }
.facts__item small { display: block; margin-top: 2px; font-size: 12.5px; line-height: 1.45; color: var(--mj-muted); }
@media (max-width: 760px) {
  .hero { grid-template-columns: minmax(0, 1fr); }
  .hero__city { order: 0; height: 168px; }
  .hero__body { padding: 16px; }
  .hero__title { font-size: 20px; }
  .hub, .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hub__tile { grid-template-columns: minmax(0, 1fr); gap: 8px; }
}
`;

export function HomeHero() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const { token } = useGameSocket();

  return (
    <>
      <section className="hero">
        <img className="hero__city" src="/art/major-city.svg" alt="" width={1600} height={640} />
        <div className="hero__body">
          <span className="hero__kicker">Major City</span>
          <h1 className="hero__title">{t('home.intro.title')}</h1>
          <p className="hero__lede">{t('home.hero.lede')}</p>
          <div className="hero__cta">
            {token ? (
              <>
                <Link className="hero__btn" href="/tournaments">
                  {t('home.hero.tournaments')}
                </Link>
                <Link className="hero__btn hero__btn--ghost" href="/architecture">
                  {t('home.hero.fairness')}
                </Link>
              </>
            ) : (
              <>
                <Link className="hero__btn" href="/register">
                  {t('gate.createAccount')}
                </Link>
                <Link className="hero__btn hero__btn--ghost" href="/login">
                  {t('gate.signIn')}
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <nav className="hub" aria-label={t('home.hero.linksAria')}>
        {LINKS.map(({ key, href, Icon, tone }) => (
          <Link className="hub__tile" href={href} key={key}>
            <span className="hub__icon" style={{ background: tone }}>
              <Icon size={20} />
            </span>
            <span>
              <b>{t(`home.hero.${key}Title`)}</b>
              <small>{t(`home.hero.${key}Text`)}</small>
            </span>
          </Link>
        ))}
      </nav>
    </>
  );
}

// Facts that hold whatever the visitor plays, each one checkable on the site.
export function HomeFacts() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const facts = [
    { key: 'fair', Icon: ShieldCheckIcon },
    { key: 'ledger', Icon: ZapIcon },
    { key: 'games', Icon: GridIcon },
    { key: 'withdraw', Icon: CoinsIcon },
  ] as const;

  return (
    <section className="facts">
      {facts.map(({ key, Icon }) => (
        <div className="facts__item" key={key}>
          <Icon size={20} />
          <div>
            <b>{t(`home.facts.${key}Title`, { count: CATALOGUE.length })}</b>
            <small>{t(`home.facts.${key}Text`)}</small>
          </div>
        </div>
      ))}
    </section>
  );
}

export default HomeHero;
