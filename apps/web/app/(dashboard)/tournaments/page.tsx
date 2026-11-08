'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { PRIZE_TOURNAMENTS, TOURNAMENT_IDS, WEEKLY_RACE, tournamentWindow } from '@major/shared/tournament';

import { TetherMark } from '@/components/icons/TetherMark';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { TournamentPicture } from '@/components/tournaments/TournamentPicture';
import { apiJson } from '@/lib/api';
import { formatDecimalString } from '@/lib/decimal';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

interface Standings {
  endsAt: string;
  entries: Array<{ place: number; handle: string; points: string; you: boolean }>;
  you: { place: number | null; points: string } | null;
}

const REFRESH_MS = 30_000;

const STYLE_ID = 'mj-tournaments-styles';
const CSS = `
.trn-list { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0 0 16px; }
.trn-card { display: flex; flex-direction: column; padding: 0; overflow: hidden; font: inherit; text-align: left;
  color: var(--mj-text); background: var(--mj-panel); border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg);
  cursor: pointer; transition: border-color var(--mj-t); }
.trn-card:hover { border-color: var(--mj-line-2); }
.trn-card[aria-pressed="true"] { border-color: var(--mj-gold); }
.trn-card:focus-visible { outline: 2px solid var(--mj-accent); outline-offset: 2px; }
.trn-card__media { aspect-ratio: 16 / 10; overflow: hidden; }
.trn-pic, .trn-pic svg { display: block; width: 100%; height: 100%; object-fit: cover; }
.trn-card__body { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px 12px; }
.trn-card__body b { font-size: 14px; }
.trn-card__body small { font-size: 12.5px; color: var(--mj-gold); }
.trn-hero { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 20px; align-items: center; }
.trn-hero h2 { display: flex; align-items: center; gap: 8px; }
.trn-media { aspect-ratio: 16 / 10; overflow: hidden; border-radius: var(--mj-r-lg); }
.trn-stats { display: flex; gap: 24px; flex-wrap: wrap; margin: 12px 0 16px; }
.trn-stat span { display: block; font-size: 11px; font-weight: 700; letter-spacing: .1em;
  text-transform: uppercase; color: var(--mj-dim); }
.trn-stat b { font-family: var(--mj-num); font-size: 22px; font-weight: 700; color: var(--mj-text); }
.trn-board { max-height: 460px; overflow-y: auto; }
.trn-you td { color: var(--mj-text) !important; background: color-mix(in srgb, var(--mj-accent-deep) 14%, transparent); }
.trn-num { font-family: var(--mj-num); text-align: right !important; }
@media (max-width: 760px) {
  .trn-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .trn-hero { grid-template-columns: minmax(0, 1fr); }
  .trn-media { order: -1; }
}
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
  const [selected, setSelected] = useState<string>(WEEKLY_RACE.id);
  const [standings, setStandings] = useState<Standings | null>(null);
  const prize = PRIZE_TOURNAMENTS.find((entry) => entry.id === selected);
  const countdown = useCountdown(tournamentWindow(selected)?.endsAt ?? new Date());

  // The home page links straight to one tournament as ?t=<id>.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('t');
    if (wanted && (TOURNAMENT_IDS as readonly string[]).includes(wanted)) setSelected(wanted);
  }, []);

  useEffect(() => {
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

  const pool = formatDecimalString(WEEKLY_RACE.prizePool, 0);
  const prizeLabel = (id: string) =>
    id === WEEKLY_RACE.id ? `${pool} ${WEEKLY_RACE.currency}` : t(`tournaments.list.${id}.prize`);
  const minWager = prize ? formatDecimalString(prize.minWager, 0) : '';

  return (
    <div className="doc">
      <h1 className="info__title">{t('tournaments.title')}</h1>
      <p className="info__lede">{t('tournaments.lede')}</p>

      <div className="trn-list">
        {TOURNAMENT_IDS.map((id) => (
          <button
            type="button"
            key={id}
            className="trn-card"
            aria-pressed={selected === id}
            onClick={() => setSelected(id)}
          >
            <div className="trn-card__media">
              <TournamentPicture id={id} className="trn-pic" />
            </div>
            <div className="trn-card__body">
              <b>{t(`tournaments.list.${id}.name`)}</b>
              <small>{prizeLabel(id)}</small>
            </div>
          </button>
        ))}
      </div>

      <section className="info__section trn-hero">
        <div>
          <h2>
            {!prize && <TetherMark size={22} />}
            {t(`tournaments.list.${selected}.name`)}
          </h2>
          <p>{t(`tournaments.list.${selected}.lede`)}</p>
          <div className="trn-stats">
            <div className="trn-stat">
              <span>{t(prize ? 'tournaments.mainPrize' : 'tournaments.pool')}</span>
              <b>{prizeLabel(selected)}</b>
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
          <TournamentPicture id={selected} className="trn-pic" />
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
              {prize && (
                <tr>
                  <td>
                    {prize.winners === 1 ? 1 : t('tournaments.placeRange', { from: 1, to: prize.winners })}
                  </td>
                  <td className="trn-num">
                    <b>{t(`tournaments.list.${prize.id}.prize`)}</b>
                  </td>
                </tr>
              )}
              {!prize && WEEKLY_RACE.prizes.map((band) => (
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
            <li key={n}>{t(`tournaments.${prize ? 'prizeHow' : 'how'}${n}`, { min: minWager, winners: prize?.winners ?? 0 })}</li>
          ))}
        </ul>
      </section>

      <section className="info__section">
        <h2>{t('tournaments.rulesTitle')}</h2>
        <ul className="info__list">
          {[1, 2, 3].map((n) => (
            <li key={n}>{t(`tournaments.rule${n}`)}</li>
          ))}
          {prize && <li>{t('tournaments.prizeRule')}</li>}
        </ul>
      </section>
    </div>
  );
}
