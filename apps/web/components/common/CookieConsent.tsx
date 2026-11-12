'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { CONSENT_OPEN_EVENT, readConsent, writeConsent } from '@/lib/consent';
import { ANALYTICS_ENABLED } from '@/lib/analytics';

// Shown on the first visit, and again whenever the footer's "Cookie settings"
// asks for it. The site always sets strictly necessary cookies (the session);
// without analytics configured there is nothing to opt into, so the banner is
// a notice with one button. With analytics, nothing loads until "Accept".
export function CookieConsent() {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (readConsent() === null) setVisible(true);

    const reopen = () => setVisible(true);
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
  }, []);

  if (!visible) return null;

  const choose = (choice: 'accepted' | 'rejected') => {
    writeConsent(choice);
    setVisible(false);
  };

  return (
    <section
      className="cc"
      role="dialog"
      aria-label={t('consent.aria')}
      aria-describedby="cc-body"
    >
      <div className="cc__inner">
        <div className="cc__text">
          <h2 className="cc__title">{t('consent.title')}</h2>
          <p className="cc__body" id="cc-body">
            {t(ANALYTICS_ENABLED ? 'consent.body' : 'consent.bodyNecessary')}{' '}
            <Link className="cc__link" href="/privacy#cookies">
              {t('consent.learnMore')}
            </Link>
          </p>
        </div>

        <div className="cc__actions">
          {ANALYTICS_ENABLED ? (
            <>
              <button type="button" className="cc__btn" onClick={() => choose('rejected')}>
                {t('consent.reject')}
              </button>
              <button
                type="button"
                className="cc__btn cc__btn--accept"
                onClick={() => choose('accepted')}
              >
                {t('consent.accept')}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="cc__btn cc__btn--accept"
              onClick={() => choose('rejected')}
            >
              {t('consent.acknowledge')}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
