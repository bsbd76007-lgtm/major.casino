'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { MEGA_DRAW } from '@major/shared/constants';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { useTournaments } from '@/hooks/useTournaments';
import { API_URL } from '@/lib/token';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

// Used until a photo is uploaded in the admin panel. With neither, the frame is
// a flat card showing the prize, never a drawing.
const PHOTO = '/promo/mega-draw.jpg';

const STYLE_ID = 'mj-mega-poster-styles';
const CSS = `
.mega { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 46%); min-height: 272px; margin: 0 0 24px;
  overflow: hidden; scroll-margin-top: 76px; background: var(--mj-panel); border: 1px solid var(--mj-line-2);
  border-radius: var(--mj-r-lg); }
.fm .mega { margin: 0; }
.mega__copy { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 12px;
  padding: 24px 28px; }
.mega__date { font-size: 12.5px; font-weight: 700; color: var(--mj-muted); }
.mega__title { margin: 0; font-family: var(--mj-display); font-size: 28px; font-weight: 800; line-height: 1.15;
  color: var(--mj-text); }
.mega__title b { display: block; font-size: 44px; line-height: 1.05; color: var(--mj-gold); }
.mega__lead { margin: 0; max-width: 46ch; font-size: 14px; line-height: 1.55; color: var(--mj-muted); }
.mega__rules { margin: 0; padding-left: 20px; font-size: 13.5px; line-height: 1.6; color: var(--mj-muted); }
.mega__mine { margin: 0; font-size: 14px; font-weight: 700; color: var(--mj-gold); }
.mega__cta { padding: 10px 16px; font-size: 13.5px; font-weight: 700; color: var(--mj-on-accent); text-decoration: none;
  background: var(--mj-accent-deep); border-radius: var(--mj-r); transition: background var(--mj-t); }
.mega__cta:hover { background: var(--mj-accent-mid); }
.mega__cta:focus-visible { outline: 2px solid var(--mj-accent); outline-offset: 2px; }
.mega__media { position: relative; display: grid; place-items: center; min-height: 200px; background: var(--mj-accent-deep); }
.mega__media img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.mega__sum { font-family: var(--mj-display); font-size: clamp(56px, 6vw, 84px); font-weight: 800; line-height: 1;
  color: var(--mj-on-accent); }
@media (max-width: 760px) {
  .mega { grid-template-columns: minmax(0, 1fr); }
  .mega__media { order: -1; }
  .mega__copy { padding: 16px; }
  .mega__title { font-size: 22px; }
  .mega__title b { font-size: 36px; }
}
`;

export interface MegaTickets {
  megaTickets: number;
  tickets: number;
}

// The $500,000 draw. `full` is the Free Money version, with the rules and the
// player's own tickets; the home page shows the short poster linking to it.
export function MegaPoster({ full = false, mine }: { full?: boolean; mine?: MegaTickets | null }) {
  useInjectedStyles(STYLE_ID, CSS);
  const { t, locale } = useLanguage();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const photoRef = useRef<HTMLImageElement>(null);
  const list = useTournaments();
  const draw = list?.draws.find((entry) => entry.id === 'mega');
  const drawAt = draw?.endsAt ? Date.parse(draw.endsAt) : null;
  const ended = drawAt !== null && Date.now() >= drawAt;

  const photo = draw?.image ? `${API_URL}${draw.image}` : PHOTO;

  // The server-rendered default can fail before React attaches onError. Mount
  // only: an uploaded photo arrives later, and would look failed until it loads.
  useEffect(() => {
    const img = photoRef.current;
    if (img?.complete && img.naturalWidth === 0) setFailedSrc(PHOTO);
  }, []);

  // Switched off in the admin panel, or over.
  if ((list && !draw) || (ended && !full)) return null;

  const prize = `$${MEGA_DRAW.prizeUsd.toLocaleString('en-US')}`;
  const date =
    drawAt === null
      ? null
      : new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(drawAt);

  return (
    <section className="mega" id={full ? 'mega' : undefined}>
      <div className="mega__copy">
        <span className="mega__date">{date ? t('megaDraw.drawOn', { date }) : '\u00a0'}</span>
        <h2 className="mega__title">
          {t('megaDraw.title')} <b>{prize}</b>
        </h2>
        <p className="mega__lead">{t('megaDraw.lead', { tickets: MEGA_DRAW.ticketsPerMega, min: `$${MEGA_DRAW.minBetUsd}` })}</p>
        {full && (
          <ul className="mega__rules">
            <li>{t('megaDraw.rulePrize', { prize })}</li>
            <li>{t('megaDraw.ruleStake', { min: `$${MEGA_DRAW.minBetUsd}` })}</li>
            <li>{t('megaDraw.ruleEarly')}</li>
            <li>{t('megaDraw.ruleSeparate')}</li>
          </ul>
        )}
        {full && mine && (
          <p className="mega__mine">
            {t('megaDraw.mine', {
              mega: mine.megaTickets.toLocaleString(locale),
              tickets: mine.tickets.toLocaleString(locale),
            })}
          </p>
        )}
        {ended ? (
          <p className="mega__mine">{t('megaDraw.ended')}</p>
        ) : (
          <Link className="mega__cta" href={full ? '/games/chicken' : '/free-money#mega'}>
            {t(full ? 'megaDraw.play' : 'megaDraw.details')}
          </Link>
        )}
      </div>
      <div className="mega__media">
        {failedSrc !== photo ? (
          <img key={photo} ref={photoRef} src={photo} alt="" onError={() => setFailedSrc(photo)} />
        ) : (
          <span className="mega__sum" aria-hidden="true">
            $500K
          </span>
        )}
      </div>
    </section>
  );
}

export default MegaPoster;
