'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GIVEAWAY } from '@major/shared/constants';

import { MegaPoster, type MegaTickets } from '@/components/freeMoney/MegaPoster';
import { PrizeTournaments } from '@/components/freeMoney/PrizeTournaments';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useTournaments } from '@/hooks/useTournaments';
import { apiJson } from '@/lib/api';
import { formatDecimalString } from '@/lib/decimal';
import { API_URL } from '@/lib/token';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const WAGER_PER_TICKET = GIVEAWAY.wagerPerTicket;

interface GiveawayStatus {
  tickets: number;
  wagered: string;
  toNextTicket: string;
  mega?: MegaTickets;
}

const STYLE_ID = 'mj-free-money-styles';

interface PastDraw {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  winners: Array<{ place: number; id: string; prize: string }>;
}

const CSS = `
.fm__draw { padding: 12px 0; border-top: 1px solid var(--mj-line); }
.fm__draw h3 { margin: 0 0 4px; font-size: 15px; }
.fm__draw p { margin: 0 0 8px; font-size: 12.5px; color: var(--mj-muted); }
.fm__draw ul { display: flex; flex-direction: column; gap: 4px; margin: 0; padding: 0; list-style: none; }
.fm__draw li { display: flex; justify-content: space-between; gap: 12px; font-size: 13.5px; }
.fm__draw code { font-family: var(--mj-num); color: var(--mj-muted); }
.fm { display: flex; flex-direction: column; gap: 24px; max-width: 1080px; margin: 0 auto; }

.fm__hero { position: relative; min-height: 460px; overflow: hidden; border-radius: 20px;
  background: var(--mj-sunken); border: 1px solid var(--mj-line); }
.fm__media { position: absolute; top: 0; right: 0; bottom: 0; width: 58%;
  clip-path: polygon(96px 0, 100% 0, 100% 100%, 0 100%); }
.fm__stripe { position: absolute; top: 0; right: 0; bottom: 0; width: calc(58% + 16px);
  background: var(--mj-accent); clip-path: polygon(96px 0, 112px 0, 16px 100%, 0 100%); }
.fm__photo { object-fit: cover; object-position: 60% 70%; }
.fm__photo--upload { position: absolute; inset: 0; width: 100%; height: 100%; }
.fm__badge { position: absolute; right: 16px; bottom: 16px; padding: 6px 12px; font-size: 11px;
  font-weight: 800;color: var(--mj-bg);
  background: var(--mj-gold); border-radius: var(--mj-r-pill); }

.fm__copy { position: relative; width: 50%; display: flex; flex-direction: column; gap: 20px;
  padding: 32px; box-sizing: border-box; }
.fm__meta { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 12px;
  font-weight: 700; color: var(--mj-muted); }
.fm__tag { padding: 4px 10px; font-size: 11px; font-weight: 800;color: var(--mj-gold); border: 1px solid var(--mj-gold);
  border-radius: var(--mj-r-pill); }
.fm__title { margin: 0; font-family: var(--mj-display); font-size: clamp(30px, 4vw, 46px);
  font-weight: 800; line-height: 1.04; letter-spacing: -.01em;}
.fm__title b { display: block; color: var(--mj-gold); font-weight: 800; }
.fm__lead { margin: 0; max-width: 42ch; font-size: 15px; line-height: 1.6; color: var(--mj-muted); }

.fm__clock { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
  max-width: 400px; }
.fm__unit { display: flex; flex-direction: column; align-items: center; gap: 4px;
  padding: 12px 6px; background: var(--mj-panel); border: 1px solid var(--mj-line);
  border-radius: 12px; }
.fm__unit b { font-family: var(--mj-num); font-variant-numeric: tabular-nums; font-size: 30px;
  font-weight: 700; line-height: 1; }
.fm__unit span { font-size: 10.5px; font-weight: 700; color: var(--mj-dim); }
.fm__ended { margin: 0; font-size: 15px; font-weight: 700; color: var(--mj-gold); }

.fm__tickets { display: flex; flex-direction: column; gap: 8px; max-width: 400px; padding: 12px 16px;
  background: var(--mj-panel); border: 1px solid var(--mj-line); border-radius: 12px; }
.fm__tickets-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.fm__tickets-row span { font-size: 11px; font-weight: 700; color: var(--mj-dim); }
.fm__tickets-row b { font-family: var(--mj-num); font-variant-numeric: tabular-nums;
  font-size: 24px; font-weight: 700; color: var(--mj-gold); }
.fm__bar { height: 6px; overflow: hidden; background: var(--mj-sunken); border-radius: var(--mj-r-pill); }
.fm__bar i { display: block; height: 100%; background: var(--mj-gold); border-radius: inherit; }
.fm__next { margin: 0; font-size: 12px; color: var(--mj-muted); }

.fm__actions { display: flex; flex-wrap: wrap; gap: 12px; }
.fm__cta { display: inline-flex; align-items: center; justify-content: center; height: 52px;
  padding: 0 28px; font-size: 14px; font-weight: 800;color: var(--mj-on-accent); background: var(--mj-accent-deep);
  border-radius: 12px; text-decoration: none; transition: background-color var(--mj-t); }
.fm__cta:hover { background: var(--mj-accent-mid); }
.fm__ghost { display: inline-flex; align-items: center; height: 52px; padding: 0 20px;
  font-size: 14px; font-weight: 700; color: var(--mj-text); border: 1px solid var(--mj-line);
  border-radius: 12px; text-decoration: none; transition: background-color var(--mj-t); }
.fm__ghost:hover { background: var(--mj-hover); }
.fm__cta:focus-visible, .fm__ghost:focus-visible { outline: none; box-shadow: var(--mj-ring); }

.fm__h2 { margin: 0 0 16px; font-family: var(--mj-display); font-size: 20px; font-weight: 700; }
.fm__steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.fm__step { display: flex; flex-direction: column; gap: 10px; padding: 20px;
  background: var(--mj-panel); border: 1px solid var(--mj-line); border-radius: 16px; }
.fm__num { display: inline-flex; align-items: center; justify-content: center; width: 40px;
  height: 40px; font-family: var(--mj-display); font-size: 16px; font-weight: 800;
  color: var(--mj-on-accent); background: var(--mj-accent-deep); border-radius: 50%; }
.fm__step h3 { margin: 0; font-size: 16px; font-weight: 800; }
.fm__step p { margin: 0; font-size: 13.5px; line-height: 1.55; color: var(--mj-muted); }

.fm__panel { padding: 24px; background: var(--mj-panel); border: 1px solid var(--mj-line);
  border-radius: 16px; }
.fm__specs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.fm__spec { display: flex; flex-direction: column; gap: 6px; padding: 16px;
  background: var(--mj-sunken); border-radius: 12px; }
.fm__spec span { font-size: 11px; font-weight: 700; color: var(--mj-dim); }
.fm__spec b { font-family: var(--mj-display); font-size: 22px; font-weight: 700;
  color: var(--mj-gold); }

.fm__rules { margin: 0; padding: 0; list-style: none; counter-reset: fm-rule;
  display: flex; flex-direction: column; gap: 12px; }
.fm__rules li { counter-increment: fm-rule; display: flex; gap: 12px; font-size: 13.5px;
  line-height: 1.55; color: var(--mj-muted); }
.fm__rules li::before { content: counter(fm-rule); flex: none; width: 24px; height: 24px;
  display: inline-flex; align-items: center; justify-content: center; font-size: 12px;
  font-weight: 800; color: var(--mj-accent); border: 1px solid var(--mj-line); border-radius: 50%; }
#fm-rules { scroll-margin-top: 76px; }

@media (max-width: 860px) {
  .fm__hero { min-height: 0; }
  .fm__media { position: relative; width: 100%; aspect-ratio: 16 / 10; clip-path: none; }
  .fm__stripe { display: none; }
  .fm__copy { width: 100%; padding: 20px; }
  .fm__steps { grid-template-columns: 1fr; }
  .fm__specs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fm__panel { padding: 20px; }
}
@media (max-width: 480px) {
  .fm__unit b { font-size: 24px; }
  .fm__cta, .fm__ghost { flex: 1 1 100%; justify-content: center; }
}
`;

function useCountdown(target: number | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (now === null || target === null) return null;
  const left = Math.max(0, target - now);
  return {
    done: left === 0,
    days: Math.floor(left / 86_400_000),
    hours: Math.floor(left / 3_600_000) % 24,
    minutes: Math.floor(left / 60_000) % 60,
    seconds: Math.floor(left / 1000) % 60,
  };
}

export default function FreeMoneyPage() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t, locale } = useLanguage();
  const { token } = useGameSocket();
  const list = useTournaments();
  const urus = list?.draws.find((entry) => entry.id === 'urus');
  // Hidden only once the list says an admin switched it off.
  const showUrus = !list || urus !== undefined;
  const drawAt = urus?.endsAt ? Date.parse(urus.endsAt) : null;
  const clock = useCountdown(drawAt);
  const [giveaway, setGiveaway] = useState<GiveawayStatus | null>(null);
  const [draws, setDraws] = useState<PastDraw[]>([]);

  useEffect(() => {
    let live = true;
    apiJson<{ draws: PastDraw[] }>(`${API_URL}/api/giveaway/winners`)
      .then((body) => live && setDraws(body.draws))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    let live = true;
    apiJson<GiveawayStatus>(`${API_URL}/api/giveaway/me`)
      .then((status) => live && setGiveaway(status))
      .catch(() => live && setGiveaway(null));
    return () => {
      live = false;
    };
  }, [token]);

  const toNext = giveaway ? Number(giveaway.toNextTicket) : WAGER_PER_TICKET;
  const ticketProgress = Math.min(100, Math.max(0, 100 - (toNext / WAGER_PER_TICKET) * 100));

  const units = clock
    ? [
        { value: clock.days, label: t('freeMoney.days') },
        { value: clock.hours, label: t('freeMoney.hours') },
        { value: clock.minutes, label: t('freeMoney.minutes') },
        { value: clock.seconds, label: t('freeMoney.seconds') },
      ]
    : [];

  const drawDate =
    drawAt === null
      ? null
      : new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(drawAt);

  return (
    <div className="fm">
      {showUrus && (
      <section className="fm__hero">
        <div className="fm__stripe" aria-hidden="true" />
        <div className="fm__media">
          {urus?.image ? (
            <img
              className="fm__photo fm__photo--upload"
              src={`${API_URL}${urus.image}`}
              alt="Lamborghini Urus"
            />
          ) : (
            <Image
              className="fm__photo"
              src="/promo/urus.png"
              alt={t('freeMoney.photoAlt')}
              fill
              priority
              sizes="(max-width: 860px) 100vw, 640px"
            />
          )}
          <span className="fm__badge">{t('freeMoney.prizeTitle')}</span>
        </div>

        <div className="fm__copy">
          <div className="fm__meta">
            <span className="fm__tag">{t('freeMoney.tag')}</span>
            {drawDate && <span>{t('freeMoney.drawOn', { date: drawDate })}</span>}
          </div>
          <h1 className="fm__title">
            {t('freeMoney.titleWin')} <b>Lamborghini Urus</b>
          </h1>
          <p className="fm__lead">{t('freeMoney.lead')}</p>
          {clock?.done ? (
            <p className="fm__ended">{t('freeMoney.ended')}</p>
          ) : (
            <div className="fm__clock" aria-label={t('freeMoney.countdownAria')}>
              {units.map((u) => (
                <div className="fm__unit" key={u.label}>
                  <b>{String(u.value).padStart(2, '0')}</b>
                  <span>{u.label}</span>
                </div>
              ))}
            </div>
          )}
          {giveaway && (
            <div className="fm__tickets">
              <div className="fm__tickets-row">
                <span>{t('freeMoney.yourTickets')}</span>
                <b>{giveaway.tickets.toLocaleString(locale)}</b>
              </div>
              {!clock?.done && (
                <>
                  <div className="fm__bar" aria-hidden="true">
                    <i style={{ width: `${ticketProgress}%` }} />
                  </div>
                  <p className="fm__next">
                    {t('freeMoney.nextTicket', {
                      amount: `$${formatDecimalString(giveaway.toNextTicket, 2)}`,
                    })}
                  </p>
                </>
              )}
            </div>
          )}
          <div className="fm__actions">
            <Link href="/" className="fm__cta">
              {t('freeMoney.cta')}
            </Link>
            <a href="#fm-rules" className="fm__ghost">
              {t('freeMoney.rulesTitle')}
            </a>
          </div>
        </div>
      </section>
      )}

      <MegaPoster full mine={giveaway?.mega} />

      {showUrus && (
      <section>
        <h2 className="fm__h2">{t('freeMoney.howTitle')}</h2>
        <div className="fm__steps">
          <div className="fm__step">
            <span className="fm__num">1</span>
            <h3>{t('freeMoney.step1Title')}</h3>
            <p>{t('freeMoney.step1Body')}</p>
          </div>
          <div className="fm__step">
            <span className="fm__num">2</span>
            <h3>{t('freeMoney.step2Title')}</h3>
            <p>{t('freeMoney.step2Body', { amount: `$${WAGER_PER_TICKET}` })}</p>
          </div>
          <div className="fm__step">
            <span className="fm__num">3</span>
            <h3>{t('freeMoney.step3Title')}</h3>
            <p>{t('freeMoney.step3Body')}</p>
          </div>
        </div>
      </section>
      )}

      <PrizeTournaments />

      {showUrus && (
      <section className="fm__panel">
        <h2 className="fm__h2">{t('freeMoney.prizeTitle')}</h2>
        <div className="fm__specs">
          <div className="fm__spec">
            <span>{t('freeMoney.specEngine')}</span>
            <b>4.0 V8</b>
          </div>
          <div className="fm__spec">
            <span>{t('freeMoney.specPower')}</span>
            <b>666 hp</b>
          </div>
          <div className="fm__spec">
            <span>0–100</span>
            <b>3.5 s</b>
          </div>
          <div className="fm__spec">
            <span>{t('freeMoney.specTop')}</span>
            <b>305 km/h</b>
          </div>
        </div>
      </section>
      )}

      {draws.length > 0 && (
        <section className="fm__panel">
          <h2 className="fm__h2">{t('freeMoney.winnersTitle')}</h2>
          {draws.map((draw) => (
            <div className="fm__draw" key={draw.id}>
              <h3>{draw.title}</h3>
              <p>
                {new Date(draw.startsAt).toLocaleDateString(locale)} –{' '}
                {new Date(draw.endsAt).toLocaleDateString(locale)}
              </p>
              <ul>
                {draw.winners.map((winner) => (
                  <li key={winner.place}>
                    <code>{winner.id}</code>
                    <span>{winner.prize}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {showUrus && (
      <section className="fm__panel" id="fm-rules">
        <h2 className="fm__h2">{t('freeMoney.rulesTitle')}</h2>
        <ol className="fm__rules">
          <li>{t('freeMoney.ruleTicket', { amount: `$${WAGER_PER_TICKET}` })}</li>
          <li>{t('freeMoney.ruleDraw')}</li>
          <li>{t('freeMoney.ruleWinner')}</li>
          <li>{t('freeMoney.ruleCash')}</li>
          <li>{t('freeMoney.ruleAge')}</li>
          <li>{t('freeMoney.ruleAbuse')}</li>
        </ol>
      </section>
      )}
    </div>
  );
}
