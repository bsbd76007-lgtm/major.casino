'use client';

import Link from 'next/link';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { CATALOGUE } from '@/lib/gameCatalogue';
import { useCatalogue } from '@/lib/hiddenGames';
import { SHOW_SOCIALS, SITE_NAME, SITE_URL, SOCIAL_PROFILES } from '@/lib/site';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'mj-home-intro-styles';
const CSS = `
.intro { max-width: 860px; margin: 0 0 24px; }
.intro h1, .intro h2 { margin: 0 0 12px; font-size: 24px; line-height: 1.25; }
.intro h3 { margin: 20px 0 8px; font-size: 16px; }
.intro p { margin: 0 0 10px; font-size: 14px; line-height: 1.65; color: var(--mj-muted); }
.intro__games { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
.intro__games a { display: inline-block; padding: 6px 12px; font-size: 13px; font-weight: 600;
  color: var(--mj-text); background: var(--mj-panel-2); border: 1px solid var(--mj-line);
  border-radius: var(--mj-r); }
.intro__games a:hover { border-color: var(--mj-accent); color: var(--mj-accent); }
.intro--footer { margin-top: 32px; }
.intro--footer h2 { font-size: 18px; }
@media (max-width: 640px) { .intro h1 { font-size: 20px; } }
`;

const JSON_LD = JSON.stringify([
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/major-icon.png`,
    ...(SHOW_SOCIALS ? { sameAs: SOCIAL_PROFILES } : {}),
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
  },
]);

// The long description at the foot of the home page, for visitors and crawlers.
// It renders inside the client tree but is part of the server-rendered HTML,
// since nothing in it waits on the session. The page's h1 is in HomeHero.
export function HomeIntro() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const games = useCatalogue();

  return (
    <section className="intro intro--footer">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON_LD }} />
      <h2>{t('home.intro.about')}</h2>
      <p>{t('home.intro.p1')}</p>
      <p>{t('home.intro.p2')}</p>
      <p>
        {t('home.intro.p3')} <Link href="/architecture">{t('home.intro.howLink')}</Link>
      </p>
      <h3>{t('home.intro.gamesHeading')}</h3>
      <ul className="intro__games">
        {games.map((game) => (
          <li key={game.slug}>
            <Link href={`/games/${game.slug}`}>{t(`games.${game.slug}.name`)}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// A signed-out visitor on a game URL sees the sign-in gate; this puts the
// game's own heading and summary above it, so the page is about that game.
export function GameIntro({ slug }: { slug: string }) {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  if (!CATALOGUE.some((game) => game.slug === slug)) return null;
  return (
    <section className="intro">
      <h1>{t(`games.${slug}.name`)}</h1>
      <p>{t(`games.${slug}.blurb`)}</p>
    </section>
  );
}

export default HomeIntro;
