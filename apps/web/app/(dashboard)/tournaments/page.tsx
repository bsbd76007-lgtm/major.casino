'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { WEEKLY_RACE, raceWeekEnd } from '@major/shared/tournament';

import { TetherMark } from '@/components/icons/TetherMark';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { TournamentArt } from '@/components/tournaments/TournamentArt';
import { apiJson } from '@/lib/api';
import { formatDecimalString } from '@/lib/decimal';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

interface Standings {
  endsAt: string;
  entries: Array<{ place: number; handle: string; points: string; you: boolean }>;
  you: { place: number | null; points: string } | null;
}

// A photo dropped at this path replaces the drawn cup.
const PHOTO = '/tournaments/weekly-race.jpg';
const REFRESH_MS = 30_000;

const STYLE_ID = 'mj-tournaments-styles';
const CSS = `
.trn-hero { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 20px; align-items: center; }
.trn-hero h2 { display: flex; align-items: center; gap: 8px; }
.trn-media { aspect-ratio: 16 / 11; overflow: hidden; background: #0f5c45; border-radius: var(--mj-r-lg); }
.trn-media img, .trn-media svg { display: block; width: 100%; height: 100%; object-fit: cover; }
.trn-stats { display: flex; gap: 24px; flex-wrap: wrap; margin: 12px 0 16px; }
.trn-stat span { display: block; font-size: 11px; font-weight: 700; letter-spacing: .1em;
  text-transform: uppercase; color: var(--mj-dim); }
.trn-stat b { font-family: var(--mj-num); font-size: 22px; font-weight: 700; color: var(--mj-text); }
.trn-board { max-height: 460px; overflow-y: auto; }
.trn-you td { color: var(--mj-text) !important; background: color-mix(in srgb, var(--mj-accent-deep) 14%, transparent); }
.trn-num { font-family: var(--mj-num); text-align: right !important; }
@media (max-width: 760px) { .trn-hero { grid-template-columns: minmax(0, 1fr); } .trn-media { order: -1; } }
`;

function useCountdown(end: Date) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, end.getTime() - now);
  const minutes = Math.floor(left / 60_000);
  return { days: Math.floor(minutes / 1440), hours: Math.floor((minutes % 1440) / 60), minutes: minutes % 60 };
}

export default function TournamentsPage() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const [standings, setStandings] = useState<Standings | null>(null);
  const [hasPhoto, setHasPhoto] = useState(true);
  const countdown = useCountdown(standings ? new Date(standings.endsAt) : raceWeekEnd());

  useEffect(() => {
    let active = true;
    const load = () =>
      apiJson<Standings>('api/tournaments/weekly-race')
        .then((body) => {
          if (active) setStandings(body);
        })
        .catch(() => {});
    void load();
    const id = window.setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const pool = formatDecimalString(WEEKLY_RACE.prizePool, 0);

  return (
    <div className="doc">
      <h1 className="info__title">{t('tournaments.title')}</h1>
      <p className="info__lede">{t('tournaments.lede')}</p>

      <section className="info__section trn-hero">
        <div>
          <h2>
            <TetherMark size={22} />
            {t('tournaments.raceName')} · {pool} {WEEKLY_RACE.currency}
          </h2>
          <div className="trn-stats">
            <div className="trn-stat">
              <span>{t('tournaments.pool')}</span>
              <b>
                {pool} {WEEKLY_RACE.currency}
              </b>
            </div>
            <div className="trn-stat">
              <span>{t('tournaments.endsIn')}</span>
              <b>
                {countdown.days}
                {t('tournaments.days')} {countdown.hours}
                {t('tournaments.hours')} {countdown.minutes}
                {t('tournaments.minutes')}
              </b>
            </div>
          </div>
          {standings?.you && (
            <p>
              {standings.you.place
                ? t('tournaments.yourPlace', {
                    place: standings.you.place,
                    points: formatDecimalString(standings.you.points, 0),
                  })
                : t('tournaments.yourPoints', { points: formatDecimalString(standings.you.points, 0) })}
            </p>
          )}
          <Link className="info__cta" href="/">
            {t('tournaments.play')}
          </Link>
        </div>
        <div className="trn-media">
          {hasPhoto ? (
            <img src={PHOTO} alt="" onError={() => setHasPhoto(false)} />
          ) : (
            <TournamentArt />
          )}
        </div>
      </section>

      <section className="info__section">
        <h2>{t('tournaments.boardTitle')}</h2>
        {standings && standings.entries.length === 0 ? (
          <p>{t('tournaments.boardEmpty')}</p>
        ) : (
          <div className="info__table-wrap trn-board">
            <table className="info__table">
              <thead>
                <tr>
                  <th>{t('tournaments.place')}</th>
                  <th>{t('tournaments.player')}</th>
                  <th className="trn-num">{t('tournaments.points')}</th>
                </tr>
              </thead>
              <tbody>
                {(standings?.entries ?? []).map((entry) => (
                  <tr key={entry.place} className={entry.you ? 'trn-you' : undefined}>
                    <td>{entry.place}</td>
                    <td>
                      <b>{entry.handle}</b>
                      {entry.you ? ` · ${t('tournaments.you')}` : ''}
                    </td>
                    <td className="trn-num">{formatDecimalString(entry.points, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="info__section">
        <h2>{t('tournaments.prizesTitle')}</h2>
        <div className="info__table-wrap">
          <table className="info__table">
            <thead>
              <tr>
                <th>{t('tournaments.place')}</th>
                <th className="trn-num">{t('tournaments.prize')}</th>
              </tr>
            </thead>
            <tbody>
              {WEEKLY_RACE.prizes.map((band) => (
                <tr key={band.from}>
                  <td>
                    {band.from === band.to
                      ? band.from
                      : t('tournaments.placeRange', { from: band.from, to: band.to })}
                  </td>
                  <td className="trn-num">
                    <b>
                      {formatDecimalString(band.prize, 0)} {WEEKLY_RACE.currency}
                    </b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="info__section">
        <h2>{t('tournaments.howTitle')}</h2>
        <ul className="info__list">
          {[1, 2, 3, 4].map((n) => (
            <li key={n}>{t(`tournaments.how${n}`)}</li>
          ))}
        </ul>
      </section>

      <section className="info__section">
        <h2>{t('tournaments.rulesTitle')}</h2>
        <ul className="info__list">
          {[1, 2, 3].map((n) => (
            <li key={n}>{t(`tournaments.rule${n}`)}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
