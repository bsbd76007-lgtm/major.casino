'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { CRASH } from '@major/shared/constants';
import type { GameType } from '@major/shared/types';

import type { GameHistoryEntry } from '@/components/games/GameHistoryBar';

import { useSocket, type ClientActionType, type UseSocketResult } from '@/hooks/useSocket';
import { useBalance, type UseBalanceResult } from '@/hooks/useBalance';
import { formatDecimalString, isDecimalString } from '@/lib/decimal';
import { readStoredToken, subscribeToToken, writeStoredToken } from '@/lib/token';
import { API_URL, WS_URL } from '@/lib/endpoints';

const MAX_HISTORY = 40;

export interface SeedInfo {
  clientSeed: string;
  hashedServerSeed: string;
  nonce: number;
}

export interface CrashRound {
  id: string;
  crashPoint: number;
  serverSeed?: string;
  clientSeed?: string;
}

export interface GameSocketContextValue {
  socket: UseSocketResult;
  balance: UseBalanceResult;
  token: string | null;
  setToken: (token: string | null) => void;
  seed: SeedInfo | null;
  seedLoading: boolean;
  seedError: string | null;
  revealedServerSeed: string | null;
  revealedHashedServerSeed: string | null;
  history: GameHistoryEntry[];
  historyFor: (gameType: GameType) => GameHistoryEntry[];
  crashRounds: CrashRound[];
  send: (type: ClientActionType, gameType: GameType, payload?: Record<string, unknown>) => void;
  fairnessOpen: boolean;
  setFairnessOpen: (open: boolean) => void;
  rotateSeed: (clientSeed: string) => Promise<void>;
  rotating: boolean;
  rotateError: string | null;
  // Freezes the balance every component displays at `value` until released
  // with null. A settled round credits the ledger before the page has played
  // the result out; holding the display keeps a win from showing up in the
  // header ahead of the ball, the coin or the reels. The ledger itself is
  // untouched — this only delays what is drawn.
  holdBalance: (value: string | null) => void;
  // Runs `reveal` now, or — while a round is still being played out on
  // screen — once it has landed. Anything that would give the result away
  // early (the history strip, the live feed) goes through this.
  whenRevealed: (reveal: () => void) => void;
  // Set only inside DemoProvider: this page is playing with play money, and
  // `refill` tops it back up. Null means real money.
  demo: { refill: () => void } | null;
}

export const GameSocketContext = createContext<GameSocketContextValue | null>(null);

export function useGameSocket(): GameSocketContextValue {
  const ctx = useContext(GameSocketContext);
  if (!ctx) {
    throw new Error('useGameSocket must be used inside <GameSocketProvider>');
  }
  return ctx;
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * What a run of settled rounds looks like on screen: the balance (and its
 * hold), the history strip and the crash points. The real socket and the demo
 * one (DemoProvider) each get their own, so neither shows the other's rounds.
 */
export function useRoundFeed(
  socket: Pick<UseSocketResult, 'subscribe'>,
  currency?: string
): Pick<
  GameSocketContextValue,
  'balance' | 'holdBalance' | 'whenRevealed' | 'history' | 'historyFor' | 'crashRounds'
> {
  const { subscribe } = socket;
  const [history, setHistory] = useState<GameHistoryEntry[]>([]);
  const [crashRounds, setCrashRounds] = useState<CrashRound[]>([]);
  const ledgerBalance = useBalance(socket, { fractionDigits: 2, currency });
  const [heldBalance, setHeldBalance] = useState<string | null>(null);
  const heldRef = useRef(false);
  const revealQueue = useRef<Array<() => void>>([]);
  const holdBalance = useCallback((value: string | null) => {
    const next = value !== null && isDecimalString(value) ? value : null;
    heldRef.current = next !== null;
    setHeldBalance(next);
    if (next === null && revealQueue.current.length > 0) {
      const queued = revealQueue.current;
      revealQueue.current = [];
      queued.forEach((reveal) => reveal());
    }
  }, []);
  const whenRevealed = useCallback((reveal: () => void) => {
    if (heldRef.current) revealQueue.current.push(reveal);
    else reveal();
  }, []);
  const balance = useMemo<UseBalanceResult>(
    () =>
      heldBalance === null
        ? ledgerBalance
        : {
            ...ledgerBalance,
            balance: heldBalance,
            formatted: formatDecimalString(heldBalance, 2),
          },
    [heldBalance, ledgerBalance]
  );

  useEffect(() => {
    const onResult = (data: Record<string, unknown>) => {
      const multiplier = readNumber(data.multiplier) ?? 0;
      const gameType = data.gameType as GameType | undefined;
      const payout = typeof data.payout === 'string' ? data.payout : null;
      const id =
        typeof data.sessionId === 'string'
          ? data.sessionId
          : `${gameType ?? 'GAME'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      whenRevealed(() =>
        setHistory((prev) => [{ id, multiplier, gameType, payout }, ...prev].slice(0, MAX_HISTORY))
      );
    };
    return subscribe('GAME_RESULT', onResult);
  }, [subscribe, whenRevealed]);

  useEffect(() => {
    const onRoundEnd = (data: Record<string, unknown>) => {
      const crashPoint = readNumber(data.crashPoint);
      if (crashPoint === null) return;
      const id = typeof data.roundId === 'string' ? data.roundId : `${Date.now()}`;
      // After a cashout the rocket keeps flying to its crash point on screen;
      // the round only joins the history once it has visibly got there.
      const cashedAt = data.cashedOut === true ? readNumber(data.multiplier) : null;
      const flightMs =
        cashedAt !== null && crashPoint > cashedAt
          ? ((Math.log(crashPoint) - Math.log(cashedAt)) / CRASH.growthRatePerSec) * 1000
          : 0;
      const add = () => setCrashRounds((prev) =>
        [
          {
            id,
            crashPoint,
            serverSeed: typeof data.serverSeed === 'string' ? data.serverSeed : undefined,
            clientSeed: typeof data.clientSeed === 'string' ? data.clientSeed : undefined,
          },
          ...prev,
        ].slice(0, MAX_HISTORY)
      );
      if (flightMs > 0) window.setTimeout(add, flightMs + 150);
      else add();
    };
    return subscribe('CRASH_ROUND_END', onRoundEnd);
  }, [subscribe]);

  const historyFor = useCallback(
    (gameType: GameType) => history.filter((entry) => entry.gameType === gameType),
    [history]
  );

  return { balance, holdBalance, whenRevealed, history, historyFor, crashRounds };
}

export function GameSocketProvider({
  children,
  socketUrl = WS_URL,
  apiUrl = API_URL,
}: {
  children: ReactNode;
  socketUrl?: string;
  apiUrl?: string;
}) {
  const [token, setTokenState] = useState<string | null>(null);
  const [seed, setSeed] = useState<SeedInfo | null>(null);
  const [seedLoading, setSeedLoading] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);
  const [revealedServerSeed, setRevealedServerSeed] = useState<string | null>(null);
  const [revealedHashedServerSeed, setRevealedHashedServerSeed] = useState<string | null>(
    null
  );
  const [fairnessOpen, setFairnessOpen] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const fromUrl = new URLSearchParams(window.location.search).get('token');
    if (fromUrl) {
      writeStoredToken(fromUrl);
      setTokenState(fromUrl);
      const url = new URL(window.location.href);
      url.searchParams.delete('token');
      window.history.replaceState({}, '', url.toString());
    } else {
      setTokenState(readStoredToken());
    }

    return subscribeToToken(setTokenState);
  }, []);

  const setToken = useCallback((next: string | null) => {
    setTokenState(next);
    writeStoredToken(next);
  }, []);

  const socket = useSocket({ url: socketUrl, token });
  const { balance, holdBalance, whenRevealed, history, historyFor, crashRounds } = useRoundFeed(socket);
  const { subscribe, send: rawSend } = socket;

  const seedEpoch = useRef(0);

  const applySeed = useCallback((next: SeedInfo) => {
    seedEpoch.current += 1;
    setSeed(next);
  }, []);

  useEffect(() => {
    const capture = (data: Record<string, unknown>) => {
      const clientSeed = data.clientSeed;
      const hashedServerSeed = data.hashedServerSeed;
      const nonce = readNumber(data.nonce);
      if (
        typeof clientSeed === 'string' &&
        typeof hashedServerSeed === 'string' &&
        nonce !== null
      ) {
        applySeed({ clientSeed, hashedServerSeed, nonce: nonce + 1 });
      }
    };
    const off = [subscribe('GAME_RESULT', capture), subscribe('BET_ACCEPTED', capture)];
    return () => off.forEach((fn) => fn());
  }, [subscribe, applySeed]);

  const send = useCallback(
    (type: ClientActionType, gameType: GameType, payload: Record<string, unknown> = {}) => {
      rawSend({ type, gameType, payload });
    },
    [rawSend]
  );

  const refreshSeed = useCallback(async () => {
    if (!token) return;
    const epoch = seedEpoch.current;
    setSeedLoading(true);
    setSeedError(null);
    try {
      const response = await fetch(`${apiUrl}/api/seeds/active`, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`Could not load seed (${response.status})`);

      const body = (await response.json()) as Partial<SeedInfo>;
      if (
        typeof body.clientSeed !== 'string' ||
        typeof body.hashedServerSeed !== 'string' ||
        typeof body.nonce !== 'number'
      ) {
        throw new Error('Malformed seed response');
      }
      if (seedEpoch.current !== epoch) return;
      applySeed({
        clientSeed: body.clientSeed,
        hashedServerSeed: body.hashedServerSeed,
        nonce: body.nonce,
      });
    } catch (error) {
      setSeedError(error instanceof Error ? error.message : 'Could not load seed');
    } finally {
      setSeedLoading(false);
    }
  }, [apiUrl, applySeed, token]);

  useEffect(() => {
    if (!token) {
      seedEpoch.current += 1;
      setSeed(null);
      setRevealedServerSeed(null);
      setRevealedHashedServerSeed(null);
      return;
    }
    void refreshSeed();
  }, [token, refreshSeed]);

  useEffect(() => {
    if (fairnessOpen) void refreshSeed();
  }, [fairnessOpen, refreshSeed]);

  const rotateSeed = useCallback(
    async (clientSeed: string) => {
      setRotating(true);
      setRotateError(null);
      try {
        const response = await fetch(`${apiUrl}/api/seeds/rotate`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ clientSeed }),
        });
        if (!response.ok) {
          const detail = (await response.json().catch(() => null)) as
            | { message?: string }
            | null;
          throw new Error(detail?.message ?? `Rotation failed (${response.status})`);
        }
        const body = (await response.json()) as Partial<SeedInfo> & {
          serverSeed?: string | null;
          previousHashedServerSeed?: string | null;
        };
        if (body.serverSeed) setRevealedServerSeed(body.serverSeed);
        if (body.previousHashedServerSeed) {
          setRevealedHashedServerSeed(body.previousHashedServerSeed);
        }
        if (body.clientSeed && body.hashedServerSeed && typeof body.nonce === 'number') {
          applySeed({
            clientSeed: body.clientSeed,
            hashedServerSeed: body.hashedServerSeed,
            nonce: body.nonce,
          });
        }
      } catch (error) {
        setRotateError(
          error instanceof Error ? error.message : 'Could not rotate seed'
        );
      } finally {
        setRotating(false);
      }
    },
    [apiUrl, applySeed, token]
  );

  const value = useMemo<GameSocketContextValue>(
    () => ({
      socket,
      balance,
      token,
      setToken,
      seed,
      seedLoading,
      seedError,
      revealedServerSeed,
      revealedHashedServerSeed,
      history,
      historyFor,
      crashRounds,
      send,
      fairnessOpen,
      setFairnessOpen,
      rotateSeed,
      rotating,
      rotateError,
      holdBalance,
      whenRevealed,
      demo: null,
    }),
    [
      socket,
      balance,
      token,
      setToken,
      seed,
      seedLoading,
      seedError,
      revealedServerSeed,
      revealedHashedServerSeed,
      history,
      historyFor,
      crashRounds,
      send,
      fairnessOpen,
      rotateSeed,
      rotating,
      rotateError,
      holdBalance,
      whenRevealed,
    ]
  );

  return (
    <GameSocketContext.Provider value={value}>{children}</GameSocketContext.Provider>
  );
}
