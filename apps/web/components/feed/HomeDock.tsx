'use client';

import Link from 'next/link';

import { TOURNAMENT_IDS, WEEKLY_RACE } from '@major/shared/tournament';

import LiveBetsFeed from '@/components/feed/LiveBetsFeed';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { TournamentPicture } from '@/components/tournaments/TournamentPicture';
import { formatDecimalString } from '@/lib/decimal';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'mj-home-dock-styles';
const CSS = `
.dock__trn { display: flex; flex-direction: column; gap: 8px; }
.dock__trn-row { display: grid; grid-template-columns: 64px minmax(0, 1fr); align-items: center; gap: 10px;
  padding: 6px; color: var(--mj-text); text-decoration: none; background: var(--mj-sunken);
  border: 1px solid transparent; border-radius: var(--mj-r); transition: border-color var(--mj-t); }
.dock__trn-row:hover { border-color: var(--mj-line-2); }
.dock__trn-pic { display: block; width: 64px; height: 40px; overflow: hidden; border-radius: 4px; object-fit: cover; }
.dock__trn-pic svg { display: block; width: 100%; height: 100%; }
.dock__trn-row b { display: block; overflow: hidden; font-size: 13px; white-space: nowrap; text-overflow: ellipsis; }
.dock__trn-row small { display: block; overflow: hidden; font-size: 12px; color: var(--mj-gold); white-space: nowrap; text-overflow: ellipsis; }
`;

// The home page's side column: what is running now, and the live feed.
export function HomeDock() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();

  return (
    <aside className="dock" aria-label={t('tournaments.title')}>
      <section className="dock__panel">
        <h2 className="dock__title">{t('tournaments.title')}</h2>
        <div className="dock__trn">
          {TOURNAMENT_IDS.map((id) => (
            <Link key={id} className="dock__trn-row" href={`/tournaments?t=${id}`}>
              <TournamentPicture id={id} className="dock__trn-pic" />
              <span style={{ minWidth: 0 }}>
                <b>{t(`tournaments.list.${id}.name`)}</b>
                <small>
                  {id === WEEKLY_RACE.id
                    ? `${formatDecimalString(WEEKLY_RACE.prizePool, 0)} ${WEEKLY_RACE.currency}`
                    : t(`tournaments.list.${id}.prize`)}
                </small>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <LiveBetsFeed compact />
    </aside>
  );
}

export default HomeDock;
