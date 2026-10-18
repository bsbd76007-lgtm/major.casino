'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const DRAW_AT = Date.UTC(2026, 11, 31, 20, 0, 0);
const WAGER_PER_TICKET = 100;

const STYLE_ID = 'mj-free-money-styles';

const CSS = `
.fm { display: flex; flex-direction: column; gap: 20px; max-width: 980px; margin: 0 auto; }
.fm__hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 24px;
  align-items: center; padding: 28px; border-radius: 20px; background: var(--neu-surface);
  box-shadow: var(--neu-raised); }
@media (max-width: 760px) { .fm__hero { grid-template-columns: 1fr; padding: 20px; } }
.fm__copy { display: flex; flex-direction: column; gap: 12px; }
.fm__tag { align-self: flex-start; padding: 2px 10px; font-size: 11px; font-weight: 800;
  letter-spacing: .1em; text-transform: uppercase; color: var(--mj-gold);
  border: 1px solid var(--mj-gold); border-radius: var(--mj-r-pill); }
.fm__title { margin: 0; font-family: var(--mj-display); font-size: 34px; font-weight: 800;
  line-height: 1.1; }
.fm__title b { color: var(--mj-gold); font-weight: 800; }
.fm__lead { margin: 0; font-size: 14px; line-height: 1.6; color: var(--mj-muted); }
.fm__car { width: 100%; height: auto; display: block; }
.fm__clock { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.fm__unit { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 12px 8px;
  border-radius: 12px; box-shadow: var(--neu-pressed); }
.fm__unit b { font-family: var(--mj-num); font-variant-numeric: tabular-nums; font-size: 24px;
  font-weight: 700; }
.fm__unit span { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase;
  color: var(--mj-dim); }
.fm__ended { margin: 0; font-size: 14px; font-weight: 700; color: var(--mj-gold); }
.fm__cta { align-self: flex-start; display: inline-flex; align-items: center; height: 48px;
  padding: 0 24px; font-size: 15px; font-weight: 800; color: var(--mj-on-accent);
  background: var(--mj-accent-deep); border-radius: 12px; text-decoration: none;
  box-shadow: var(--neu-raised-sm); }
.fm__cta:hover { background: var(--mj-accent-mid); }
.fm__cta:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.fm__steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
@media (max-width: 760px) { .fm__steps { grid-template-columns: 1fr; } }
.fm__step { display: flex; flex-direction: column; gap: 8px; padding: 20px; border-radius: 20px;
  background: var(--neu-surface); box-shadow: var(--neu-raised); }
.fm__num { font-family: var(--mj-display); font-size: 28px; font-weight: 800; line-height: 1;
  color: var(--mj-accent); }
.fm__step h3 { margin: 0; font-size: 15px; }
.fm__step p { margin: 0; font-size: 13px; line-height: 1.55; color: var(--mj-muted); }
.fm__panel { display: flex; flex-direction: column; gap: 12px; padding: 20px; border-radius: 20px;
  background: var(--neu-surface); box-shadow: var(--neu-raised); }
.fm__panel h2 { margin: 0; font-size: 16px; }
.fm__specs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 760px) { .fm__specs { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.fm__spec { display: flex; flex-direction: column; gap: 4px; padding: 12px 16px; border-radius: 12px;
  box-shadow: var(--neu-pressed); }
.fm__spec span { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase;
  color: var(--mj-dim); }
.fm__spec b { font-family: var(--mj-num); font-size: 16px; }
.fm__rules { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px;
  font-size: 13px; line-height: 1.55; color: var(--mj-muted); }
`;

function useCountdown(target: number) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (now === null) return null;
  const left = Math.max(0, target - now);
  return {
    done: left === 0,
    days: Math.floor(left / 86_400_000),
    hours: Math.floor(left / 3_600_000) % 24,
    minutes: Math.floor(left / 60_000) % 60,
    seconds: Math.floor(left / 1000) % 60,
  };
}

function UrusArt() {
  return (
    <svg className="fm__car" viewBox="0 0 480 220" role="img" aria-label="Lamborghini Urus">
      <ellipse cx="240" cy="196" rx="210" ry="10" fill="#000" opacity=".25" />
      <path
        d="M34 160 L40 128 Q46 112 66 108 L132 98 L186 62 Q198 54 214 54 L318 56 Q334 57 346 66
           L394 100 L436 110 Q452 114 454 130 L456 160 Q456 168 448 168 L42 168 Q32 168 34 160 Z"
        fill="#e0b055"
      />
      <path d="M150 100 L196 68 Q204 63 214 63 L258 63 L258 100 Z" fill="#1b2130" />
      <path d="M268 63 L316 64 Q328 65 336 72 L374 100 L268 100 Z" fill="#1b2130" />
      <path d="M40 140 L456 140 L456 146 L40 146 Z" fill="#b8862f" />
      <path d="M432 118 L452 122 L452 132 L430 130 Z" fill="#f4f6fb" />
      <path d="M38 124 L56 120 L54 132 L36 134 Z" fill="#d33a3a" />
      <path d="M260 104 L276 104" stroke="#8f5f05" strokeWidth="3" strokeLinecap="round" />
      <path d="M150 104 L166 104" stroke="#8f5f05" strokeWidth="3" strokeLinecap="round" />
      <circle cx="122" cy="166" r="32" fill="#151a24" />
      <circle cx="122" cy="166" r="18" fill="#9aa3b5" />
      <circle cx="122" cy="166" r="6" fill="#151a24" />
      <circle cx="372" cy="166" r="32" fill="#151a24" />
      <circle cx="372" cy="166" r="18" fill="#9aa3b5" />
      <circle cx="372" cy="166" r="6" fill="#151a24" />
    </svg>
  );
}

export default function FreeMoneyPage() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const clock = useCountdown(DRAW_AT);

  const units = clock
    ? [
        { value: clock.days, label: t('freeMoney.days') },
        { value: clock.hours, label: t('freeMoney.hours') },
        { value: clock.minutes, label: t('freeMoney.minutes') },
        { value: clock.seconds, label: t('freeMoney.seconds') },
      ]
    : [];

  return (
    <div className="fm">
      <section className="fm__hero">
        <div className="fm__copy">
          <span className="fm__tag">{t('freeMoney.tag')}</span>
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
          <Link href="/" className="fm__cta">
            {t('freeMoney.cta')}
          </Link>
        </div>
        <UrusArt />
      </section>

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

      <section className="fm__panel">
        <h2>{t('freeMoney.prizeTitle')}</h2>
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

      <section className="fm__panel">
        <h2>{t('freeMoney.rulesTitle')}</h2>
        <ul className="fm__rules">
          <li>{t('freeMoney.ruleTicket', { amount: `$${WAGER_PER_TICKET}` })}</li>
          <li>{t('freeMoney.ruleDraw')}</li>
          <li>{t('freeMoney.ruleWinner')}</li>
          <li>{t('freeMoney.ruleCash')}</li>
          <li>{t('freeMoney.ruleAge')}</li>
          <li>{t('freeMoney.ruleAbuse')}</li>
        </ul>
      </section>
    </div>
  );
}
