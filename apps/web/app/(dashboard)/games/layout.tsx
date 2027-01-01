'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useEffect, useState, type ReactNode } from 'react';

import { DemoProvider } from '@/components/providers/DemoProvider';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useSaferPlay } from '@/hooks/useSaferPlay';
import { useIsGameHidden } from '@/lib/hiddenGames';

function ModeBar({ onChange }: { onChange: (demo: boolean) => void }) {
  const { t } = useLanguage();
  const { demo, balance } = useGameSocket();
  return (
    <div className="gmode">
      <div className="gmode__switch" role="group" aria-label={t('demo.switch')}>
        <button type="button" className="gmode__opt" aria-pressed={!demo} onClick={() => onChange(false)}>
          {t('demo.real')}
        </button>
        <button type="button" className="gmode__opt" aria-pressed={Boolean(demo)} onClick={() => onChange(true)}>
          {t('demo.play')}
        </button>
      </div>
      {demo && (
        <>
          <span className="gmode__money">
            {t('demo.balance')} <b>{balance.hasSynced ? balance.formatted : '—'}</b>
          </span>
          <button type="button" className="gmode__refill" onClick={demo.refill}>
            {t('demo.refill')}
          </button>
          <p className="gmode__note">{t('demo.note')}</p>
        </>
      )}
    </div>
  );
}

// Bets are refused by the server; this says why before the player tries one.
function ExclusionNotice() {
  const { t, locale } = useLanguage();
  const { state } = useSaferPlay();
  if (!state?.exclusion) return null;
  const { until } = state.exclusion;
  return (
    <p className="game__banner" role="status" style={{ marginBottom: 12 }}>
      {until
        ? t('saferPlay.bannerUntil', { date: new Date(until).toLocaleString(locale) })
        : t('saferPlay.bannerForever')}{' '}
      <Link href="/responsible-gaming#help" style={{ color: 'var(--mj-accent)' }}>
        {t('saferPlay.bannerLink')}
      </Link>
    </p>
  );
}

// The page stays open so a round already running can be finished.
function HiddenNotice() {
  const { t } = useLanguage();
  const slug = usePathname()?.split('/')[2] ?? '';
  const isHidden = useIsGameHidden();
  if (!isHidden(slug)) return null;
  return (
    <p className="game__banner" role="status" style={{ marginBottom: 12 }}>
      {t('gameUi.hiddenNotice')}{' '}
      <Link href="/" style={{ color: 'var(--mj-accent)' }}>
        {t('gameUi.hiddenLink')}
      </Link>
    </p>
  );
}

// Every game gets the switch from here. Changing mode remounts the page, so
// nothing from a demo round carries into a real one or back.
export default function GamesLayout({ children }: { children: ReactNode }) {
  const [demo, setDemo] = useState(false);

  // "Try demo" opens a game with ?demo=1. It is read once and dropped, so a
  // reload comes back to real play.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('demo') !== '1') return;
    setDemo(true);
    url.searchParams.delete('demo');
    window.history.replaceState(window.history.state, '', url.toString());
  }, []);

  const Mode = demo ? DemoProvider : Fragment;
  return (
    <Mode>
      <HiddenNotice />
      <ExclusionNotice />
      <ModeBar onChange={setDemo} />
      {children}
    </Mode>
  );
}
