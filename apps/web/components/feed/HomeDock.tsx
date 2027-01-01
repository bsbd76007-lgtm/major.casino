'use client';

import Link from 'next/link';

import LiveBetsFeed from '@/components/feed/LiveBetsFeed';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { TournamentPicture } from '@/components/freeMoney/TournamentPicture';
import { useTournaments } from '@/hooks/useTournaments';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'mj-home-dock-styles';
const CSS = `
.dock__trn { display: flex; flex-direction: column; gap: 8px; }
.dock__trn-row { display: grid; grid-template-columns: 64px minmax(0, 1fr); align-items: center; gap: 10px;
  padding: 6px; color: var(--mj-text); text-decoration: none; background: var(--mj-sunken);
  border: 1px solid transparent; border-radius: var(--mj-r); transition: border-color var(--mj-t); }
.dock__trn-row:hover { border-color: var(--mj-line-2); }
.dock__trn-pic { display: block; width: 64px; height: 40px; overflow: hidden; border-radius: 4px; object-fit: cover; }
.dock__trn-row b { display: block; overflow: hidden; font-size: 13px; white-space: nowrap; text-overflow: ellipsis; }
.dock__trn-row small { display: block; overflow: hidden; font-size: 12px; color: var(--mj-gold); white-space: nowrap; text-overflow: ellipsis; }
`;

// The home page's side column: what is running now, and the live feed.
export function HomeDock() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t, locale } = useLanguage();
  const tournaments = useTournaments()?.tournaments ?? [];

  return (
    <aside className="dock" aria-label={t('tournaments.title')}>
      {tournaments.length > 0 && (
      <section className="dock__panel">
        <h2 className="dock__title">{t('tournaments.title')}</h2>
        <div className="dock__trn">
          {tournaments.map(({ id, image, name, prize }) => (
            <Link key={id} className="dock__trn-row" href={`/free-money?t=${id}#tournaments`}>
              <TournamentPicture id={id} image={image} className="dock__trn-pic" width={128} height={80} />
              <span style={{ minWidth: 0 }}>
                <b>{name[locale]}</b>
                <small>
                  {prize[locale]}
                </small>
              </span>
            </Link>
          ))}
        </div>
      </section>
      )}

      <LiveBetsFeed compact />
    </aside>
  );
}

export default HomeDock;
