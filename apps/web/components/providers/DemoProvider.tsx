'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { GameType } from '@major/shared/types';

import {
  GameSocketContext,
  useGameSocket,
  useRoundFeed,
  type GameSocketContextValue,
} from '@/components/providers/GameSocketProvider';
import type {
  ClientActionType,
  MessageHandler,
  ServerEventType,
  ServerMessage,
  UseSocketResult,
} from '@/hooks/useSocket';

// Puts the game pages inside it on play money. They keep calling
// useGameSocket() and never know the difference: every frame they send goes
// out in a DEMO envelope, and they hear only what comes back in one. The real
// balance, history, seeds and live feed listen to the outer socket and never
// see a demo round. The server decides demo rounds with the real engines
// (apps/server/src/websocket/demo.ts).

const SYNC_RETRY_MS = 1000;

export function DemoProvider({ children }: { children: ReactNode }) {
  const outer = useGameSocket();
  const { subscribe: outerSubscribe, send: outerSend, isOpen: outerOpen } = outer.socket;

  const listenersRef = useRef(new Map<string, Set<MessageHandler>>());
  const listen = useCallback((key: string, handler: MessageHandler) => {
    const map = listenersRef.current;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key)!.add(handler);
    return () => void map.get(key)?.delete(handler);
  }, []);

  useEffect(
    () =>
      outerSubscribe('DEMO', (envelope) => {
        if (typeof envelope.type !== 'string') return;
        const message: ServerMessage = {
          type: envelope.type as ServerEventType,
          data: (envelope.data ?? {}) as Record<string, unknown>,
        };
        for (const key of [message.type, '*']) {
          for (const handler of [...(listenersRef.current.get(key) ?? [])]) {
            handler(message.data, message);
          }
        }
      }),
    [outerSubscribe]
  );

  const sendDemo = useCallback(
    (type: string, gameType?: GameType, payload: Record<string, unknown> = {}) =>
      outerSend({ type: 'DEMO', gameType, payload: { type, payload } }),
    [outerSend]
  );

  // The table is open once the server has answered with the demo balance; a
  // socket that is still authenticating refuses frames, so ask until it does.
  const [ready, setReady] = useState(false);
  useEffect(() => listen('BALANCE', () => setReady(true)), [listen]);
  useEffect(() => {
    if (!outerOpen) setReady(false);
  }, [outerOpen]);
  useEffect(() => {
    if (!outerOpen || ready) return;
    sendDemo('SYNC');
    const retry = setInterval(() => sendDemo('SYNC'), SYNC_RETRY_MS);
    return () => clearInterval(retry);
  }, [outerOpen, ready, sendDemo]);

  const socket = useMemo<UseSocketResult>(
    () => ({
      ...outer.socket,
      isOpen: outerOpen && ready,
      subscribe: listen,
      subscribeAll: (handler) => listen('*', handler),
      send: (message) => sendDemo(message.type, message.gameType, message.payload),
    }),
    [outer.socket, outerOpen, ready, listen, sendDemo]
  );
  const feed = useRoundFeed(socket, 'DEMO');

  const send = useCallback(
    (type: ClientActionType, gameType: GameType, payload?: Record<string, unknown>) =>
      sendDemo(type, gameType, payload),
    [sendDemo]
  );
  const demo = useMemo(() => ({ refill: () => sendDemo('REFILL') }), [sendDemo]);

  const value = useMemo<GameSocketContextValue>(
    () => ({ ...outer, ...feed, socket, send, demo }),
    [outer, feed, socket, send, demo]
  );

  return <GameSocketContext.Provider value={value}>{children}</GameSocketContext.Provider>;
}
