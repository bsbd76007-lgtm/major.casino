'use client';

import { useEffect, type ReactNode } from 'react';

import type { GameType } from '@major/shared/types';

import { GameHistoryBar } from '@/components/games/GameHistoryBar';
import { GameRules } from '@/components/games/GameRules';
import { RoundSessionProvider, SessionPnl } from '@/components/games/RoundSession';
import { SoundToggle } from '@/components/games/SoundToggle';
import { StageFxLayer } from '@/components/games/StageFx';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { handleSessionExpiry } from '@/lib/sessionExpiry';

export interface GameShellProps {
  gameType: GameType;
  title: string;
  subtitle?: string;
  stage: ReactNode;
  panel: ReactNode;
  history?: Parameters<typeof GameHistoryBar>[0]['entries'];
  // Locale keys for the lines behind the "?" button.
  rules?: readonly string[];
}

// Each visit to a game is its own session: the tally of what it has won or
// lost starts at zero when the page mounts.
export function GameShell(props: GameShellProps) {
  return (
    <RoundSessionProvider>
      <GameShellBody {...props} />
    </RoundSessionProvider>
  );
}

function GameShellBody({
  gameType,
  title,
  subtitle,
  stage,
  panel,
  history,
  rules,
}: GameShellProps) {
  const { historyFor, socket, setFairnessOpen, balance, demo } = useGameSocket();
  const { t } = useLanguage();
  const entries = history ?? historyFor(gameType);

  useEffect(() => {
    if (socket.status === 'unauthorized') handleSessionExpiry();
  }, [socket.status]);

  return (
    <section className="neu">
      <div className="game__head">
        <h1 className="game__title">{title}</h1>
        {subtitle && <span className="game__sub">{subtitle}</span>}
        <SessionPnl currency={balance.currency} className="game__pnl" />
        {rules && <GameRules lines={rules} />}
        <SoundToggle />
      </div>

      <div className="game__history">
        <GameHistoryBar
          entries={entries}
          // The fairness panel shows the real seed pair, which demo rounds never use.
          onSelect={demo ? undefined : () => setFairnessOpen(true)}
          label={t('session.recent')}
          emptyMessage="No rounds yet"
        />
      </div>

      {socket.status !== 'open' && (
        <p className="game__banner" role="status" style={{ marginBottom: 14 }}>
          {socket.status === 'unauthorized'
            ? 'Your session has expired. Taking you to sign in…'
            : `Connection ${socket.status}. Bets are queued until it is live.`}
        </p>
      )}

      <div className="game__grid">
        <StageFxLayer className="game__stage">{stage}</StageFxLayer>
        <aside className="game__panel">{panel}</aside>
      </div>
    </section>
  );
}

export default GameShell;
