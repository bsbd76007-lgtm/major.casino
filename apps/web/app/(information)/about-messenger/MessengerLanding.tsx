'use client';

import Link from 'next/link';

import { AtIcon, EyeIcon, ShieldCheckIcon, TimerIcon } from '@/components/icons/ui';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { messengerArt } from '@/lib/art/illustrations';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const FEATURES = [ShieldCheckIcon, AtIcon, TimerIcon, EyeIcon];

const STYLE_ID = 'mj-messenger-landing-styles';
const CSS = `
.msl-hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: 24px; margin: 0 0 16px;
  padding: 0 0 0 28px; overflow: hidden; background: #0d1230; border: 1px solid #232a5c; border-radius: var(--mj-r-lg); }
.msl-hero h1 { margin: 0 0 8px; color: #fff; }
.msl-hero p { margin: 0 0 16px; font-size: 14.5px; line-height: 1.6; color: rgba(255, 255, 255, .8); }
.msl-hero__art svg { display: block; width: 100%; height: auto; }
.msl-icon { display: grid; place-items: center; width: 36px; height: 36px; margin-bottom: 8px; color: #fff;
  background: var(--mj-accent-deep); border-radius: var(--mj-r); }
@media (max-width: 760px) {
  .msl-hero { grid-template-columns: minmax(0, 1fr); padding: 20px 20px 0; }
}
`;

// Every line here describes something the messenger does today, and the last
// section says what it doesn't. Add a feature first, then the claim.
export function MessengerLanding() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const k = (key: string) => t(`messenger.landing.${key}`);
  return (
    <>
      <header className="msl-hero">
        <div>
          <h1 className="info__title">{k('title')}</h1>
          <p>{k('lede')}</p>
          <Link className="info__cta" href="/messenger">
            {k('cta')}
          </Link>
        </div>
        <span className="msl-hero__art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: messengerArt() }} />
      </header>

      <h2 style={{ fontSize: 17, margin: '0 0 12px' }}>{k('h1')}</h2>
      <div className="info__grid" style={{ marginBottom: 16 }}>
        {FEATURES.map((Icon, i) => {
          const n = i + 1;
          return (
          <div className="info__card" key={n}>
            <span className="msl-icon">
              <Icon size={18} />
            </span>
            <h3>{k(`f${n}`)}</h3>
            <p>{k(`f${n}b`)}</p>
          </div>
          );
        })}
      </div>

      <section className="info__section">
        <h2>{k('h2')}</h2>
        <ul className="info__list">
          <li>{k('c1')}</li>
          <li>{k('c2')}</li>
        </ul>
      </section>

      <section className="info__section">
        <h2>{k('h3')}</h2>
        <ul className="info__list">
          {[1, 2, 3, 4].map((n) => (
            <li key={n}>{k(`l${n}`)}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
