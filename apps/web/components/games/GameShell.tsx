'use client';

import { useEffect, type ReactNode } from 'react';

import type { GameType } from '@major/shared/types';

import { GameHistoryBar } from '@/components/games/GameHistoryBar';
import { GameRules } from '@/components/games/GameRules';
import { SoundToggle } from '@/components/games/SoundToggle';
import { StageFxLayer } from '@/components/games/StageFx';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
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

export function GameShell({
  gameType,
  title,
  subtitle,
  stage,
  panel,
  history,
  rules,
}: GameShellProps) {
  const { historyFor, socket, setFairnessOpen } = useGameSocket();
  const entries = history ?? historyFor(gameType);

  useEffect(() => {
    if (socket.status === 'unauthorized') handleSessionExpiry();
  }, [socket.status]);

  return (
    <section className="neu">
      <div className="game__head">
        <h1 className="game__title">{title}</h1>
        {subtitle && <span className="game__sub">{subtitle}</span>}
        {rules && <GameRules lines={rules} />}
        <SoundToggle />
      </div>

      <div className="game__history">
        <GameHistoryBar
          entries={entries}
          onSelect={() => setFairnessOpen(true)}
          emptyMessage="No rounds yet"
        />
      </div>

      {socket.status !== 'open' && (
        <p className="game__banner" role="status" style={{ marginBottom: 14 }}>
          {socket.status === 'unauthorized'
            ? 'Your session has expired — taking you to sign in…'
            : `Socket ${socket.status} — bets are queued until the connection is live.`}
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
