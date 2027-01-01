'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { TournamentPicture } from '@/components/freeMoney/TournamentPicture';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useTournaments } from '@/hooks/useTournaments';
import { apiJson } from '@/lib/api';
import { formatDecimalString } from '@/lib/decimal';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

interface Standings {
  endsAt: string;
  entries: Array<{ place: number; handle: string; points: string; you: boolean }>;
  you: { place: number | null; points: string } | null;
}

const REFRESH_MS = 30_000;

const STYLE_ID = 'mj-prize-tournaments-styles';
const CSS = `
#tournaments { scroll-margin-top: 76px; }
.ptn-list { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 0 0 16px; }
.ptn-card { display: flex; flex-direction: column; padding: 0; overflow: hidden; font: inherit; text-align: left;
  color: var(--mj-text); background: var(--mj-panel); border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg);
  cursor: pointer; transition: border-color var(--mj-t); }
.ptn-card:hover { border-color: var(--mj-line-2); }
.ptn-card[aria-pressed="true"] { border-color: var(--mj-gold); }
.ptn-card:focus-visible { outline: 2px solid var(--mj-accent); outline-offset: 2px; }
.ptn-card__media { aspect-ratio: 16 / 10; overflow: hidden; background: var(--mj-sunken); }
.ptn-pic { display: block; width: 100%; height: 100%; object-fit: cover; }
.ptn-card__body { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px 12px; }
.ptn-card__body b { font-size: 14px; }
.ptn-card__body small { font-size: 12.5px; color: var(--mj-gold); }
.ptn-detail { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
.ptn-detail p { margin: 0 0 12px; color: var(--mj-muted); line-height: 1.55; }
.ptn-stats { display: flex; flex-wrap: wrap; gap: 24px; margin: 0 0 12px; }
.ptn-stat span { display: block; font-size: 12px; color: var(--mj-muted); }
.ptn-stat b { font-family: var(--mj-num); font-size: 16px; color: var(--mj-text); }
.ptn-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.ptn-table th, .ptn-table td { padding: 8px 10px; text-align: left; border-bottom: 1px solid var(--mj-line); }
.ptn-table th { font-size: 12px; font-weight: 700; color: var(--mj-muted); }
.ptn-table .ptn-num { text-align: right; font-family: var(--mj-num); }
.ptn-table tr.ptn-you td { color: var(--mj-gold); }
.ptn-board { max-height: 360px; overflow: auto; }
.ptn-list-rules { margin: 0; padding-left: 20px; color: var(--mj-muted); line-height: 1.6; }
@media (max-width: 760px) {
  .ptn-list { grid-template-columns: minmax(0, 1fr); }
  .ptn-detail { grid-template-columns: minmax(0, 1fr); }
}
`;

function useCountdown(end: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, end - now);
  const minutes = Math.floor(left / 60_000);
  return { days: Math.floor(minutes / 1440), hours: Math.floor((minutes % 1440) / 60), minutes: minutes % 60 };
}

// The prize tournaments an admin has switched on: pick one to see its
// leaderboard, prize and rules. Standings come from /api/tournaments/:id.
export function PrizeTournaments() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t, locale } = useLanguage();
  const tournaments = useTournaments()?.tournaments;
  const [selected, setSelected] = useState<string | null>(null);
  const [standings, setStandings] = useState<Standings | null>(null);
  const prize = tournaments?.find((entry) => entry.id === selected);
  const startsAt = Date.parse(prize?.startsAt ?? '') || 0;
  const endsAt = Date.parse(prize?.endsAt ?? '') || 0;
  const upcoming = Date.now() < startsAt;
  const ended = Date.now() >= endsAt;
  const countdown = useCountdown(upcoming ? startsAt : endsAt);

  // The home page links to one tournament as /free-money?t=<id>#tournaments.
  useEffect(() => {
    if (!tournaments?.length) return;
    const wanted = new URLSearchParams(window.location.search).get('t');
    setSelected((tournaments.find((entry) => entry.id === wanted) ?? tournaments[0]).id);
  }, [tournaments]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    setStandings(null);
    const load = () =>
      apiJson<Standings>(`api/tournaments/${selected}`)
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
  }, [selected]);

  if (!prize) return null;

  const utcDate = (at: number) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(at);
  const minWager = formatDecimalString(prize.minWager, 0);

  return (
    <section className="fm__panel" id="tournaments">
      <h2 className="fm__h2">{t('tournaments.title')}</h2>
      <p className="fm__lead">{t('tournaments.lede')}</p>

      <div className="ptn-list">
        {(tournaments ?? []).map(({ id, image, name, prize: reward }) => (
          <button
            type="button"
            key={id}
            className="ptn-card"
            aria-pressed={selected === id}
            onClick={() => setSelected(id)}
          >
            <div className="ptn-card__media">
              <TournamentPicture
                id={id}
                image={image}
                className="ptn-pic"
                width={640}
                height={400}
                sizes="(max-width: 760px) 100vw, 33vw"
                label={reward[locale]}
              />
            </div>
            <div className="ptn-card__body">
              <b>{name[locale]}</b>
              <small>{reward[locale]}</small>
            </div>
          </button>
        ))}
      </div>

      <div className="ptn-detail">
        <div>
          <h3>{prize.name[locale]}</h3>
          {prize.lede[locale] && <p>{prize.lede[locale]}</p>}
          <div className="ptn-stats">
            <div className="ptn-stat">
              <span>{t('tournaments.mainPrize')}</span>
              <b>{prize.prize[locale]}</b>
            </div>
            <div className="ptn-stat">
              <span>{t(upcoming ? 'tournaments.startsIn' : 'tournaments.endsIn')}</span>
              <b>
                {ended
                  ? t('tournaments.ended')
                  : `${countdown.days}${t('tournaments.days')} ${countdown.hours}${t('tournaments.hours')} ${countdown.minutes}${t('tournaments.minutes')}`}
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

          <h3>{t('tournaments.howTitle')}</h3>
          <ul className="ptn-list-rules">
            {[1, 2, 3, 4].map((n) => (
              <li key={n}>
                {n === 3 && !prize.period
                  ? t('tournaments.prizeHow3Fixed', { from: utcDate(startsAt), to: utcDate(endsAt) })
                  : t(`tournaments.prizeHow${n}`, { min: minWager, winners: prize.winners })}
              </li>
            ))}
          </ul>

          <h3>{t('tournaments.rulesTitle')}</h3>
          <ul className="ptn-list-rules">
            {[1, 2, 3].map((n) => (
              <li key={n}>{t(`tournaments.rule${n}`)}</li>
            ))}
            <li>{t('tournaments.prizeRule')}</li>
          </ul>

          <p style={{ marginTop: 16 }}>
            <Link className="fm__cta" href="/">
              {t('tournaments.play')}
            </Link>
          </p>
        </div>

        <div>
          <h3>{t('tournaments.boardTitle')}</h3>
          {standings && standings.entries.length === 0 ? (
            <p>{t('tournaments.boardEmpty')}</p>
          ) : (
            <div className="ptn-board">
              <table className="ptn-table">
                <thead>
                  <tr>
                    <th>{t('tournaments.place')}</th>
                    <th>{t('tournaments.player')}</th>
                    <th className="ptn-num">{t('tournaments.points')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(standings?.entries ?? []).map((entry) => (
                    <tr key={entry.place} className={entry.you ? 'ptn-you' : undefined}>
                      <td>{entry.place}</td>
                      <td>
                        <b>{entry.handle}</b>
                        {entry.you ? ` · ${t('tournaments.you')}` : ''}
                      </td>
                      <td className="ptn-num">{formatDecimalString(entry.points, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3>{t('tournaments.prizesTitle')}</h3>
          <table className="ptn-table">
            <thead>
              <tr>
                <th>{t('tournaments.place')}</th>
                <th className="ptn-num">{t('tournaments.prize')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{prize.winners === 1 ? 1 : t('tournaments.placeRange', { from: 1, to: prize.winners })}</td>
                <td className="ptn-num">
                  <b>{prize.prize[locale]}</b>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default PrizeTournaments;
