'use client';

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  type HTMLAttributes,
  type MutableRefObject,
  type ReactNode,
} from 'react';

import { sfx } from '@/lib/sound';

// The stage's reaction to a settled round. It is sound only: the full-stage
// flash, coins and stamp were removed, and the result card under the board
// carries the outcome. Fires when a page has already revealed a
// server-settled result.

export interface StageFxEvent {
  win: boolean;
  // What the round paid back (win) or the stake that was lost (loss).
  amount?: string | null;
  currency?: string;
  multiplier?: number | null;
}

export type Play = (event: StageFxEvent) => void;

const StageFxContext = createContext<Play | null>(null);

export function useStageFx(): Play {
  return useContext(StageFxContext) ?? noop;
}

function noop() {}

const BIG_WIN = 10;

export interface StageFxLayerProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  // For a component that owns the stage itself rather than sitting inside it:
  // the layer hands its play function out through this ref.
  controlRef?: MutableRefObject<Play | null>;
}

// Wraps a game's stage. The stage is its own stacking context, so nothing
// drawn over the game can rise above the header, the dock or a modal.
export const StageFxLayer = forwardRef<HTMLDivElement, StageFxLayerProps>(function StageFxLayer(
  { className, children, controlRef, style, ...rest },
  ref
) {
  const play = useCallback<Play>((event) => {
    if (!event.win) sfx('lose');
    else sfx((event.multiplier ?? 0) >= BIG_WIN ? 'bigWin' : 'win');
  }, []);

  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = play;
    return () => {
      controlRef.current = null;
    };
  }, [controlRef, play]);

  return (
    <StageFxContext.Provider value={play}>
      <div
        {...rest}
        ref={ref}
        className={className}
        style={{ position: 'relative', isolation: 'isolate', ...style }}
      >
        {children}
      </div>
    </StageFxContext.Provider>
  );
});

export default StageFxLayer;
