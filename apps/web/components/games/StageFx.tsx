'use client';

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type MutableRefObject,
  type ReactNode,
} from 'react';

import { GameSocketContext } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { formatDecimalString, isDecimalString } from '@/lib/decimal';
import { sfx } from '@/lib/sound';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

// The stage's reaction to a settled round: its sound, and on a win the win
// panel — a small card centred on the board with the multiplier and the
// payout, in the Stake style the games share. It shows for a few seconds or
// until the next result. Fires when a page has already revealed a
// server-settled result; it moves no money and decides nothing.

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
const PANEL_MS = 2600;

const STYLE_ID = 'mj-win-panel';
const CSS = `
.wpanel { position: absolute; inset: 0; z-index: 40; display: grid; place-items: center; pointer-events: none; }
.wpanel__card { display: grid; justify-items: center; gap: 8px; min-width: 148px; padding: 16px 24px;
  border-radius: 8px; background: #20172d; border: 3px solid #ffc94d;
  box-shadow: 0 8px 24px rgba(14, 9, 21, .55); animation: wpanel-in .22s cubic-bezier(.2, 1.4, .4, 1) both; }
.wpanel__mult { font-family: var(--mj-num); font-size: 28px; font-weight: 800; line-height: 1;
  color: #ffc94d; font-variant-numeric: tabular-nums; }
.wpanel__rule { width: 48px; height: 2px; border-radius: 1px; background: #342648; }
.wpanel__amount { font-family: var(--mj-num); font-size: 15px; font-weight: 700; color: #ffffff;
  font-variant-numeric: tabular-nums; white-space: nowrap; }
.wpanel__amount small { margin-left: 4px; font-size: 12px; font-weight: 700; color: #b9a9c9; }
.wpanel--out .wpanel__card { animation: wpanel-out .2s ease-in both; }
.demo-chip { position: absolute; right: 10px; bottom: 10px; z-index: 41;
  padding: 4px 12px; font-size: 12px; font-weight: 800; line-height: 1.3; color: #ffffff;
  background: #20172d; border: 2px solid #6a5590; border-radius: 999px; pointer-events: none; }
.avia__stage .demo-chip { bottom: 36px; }
@keyframes wpanel-in { from { opacity: 0; transform: scale(.8); } to { opacity: 1; transform: none; } }
@keyframes wpanel-out { from { opacity: 1; } to { opacity: 0; transform: scale(.94); } }
@media (max-width: 480px) {
  .wpanel__card { min-width: 120px; padding: 12px 16px; }
  .wpanel__mult { font-size: 22px; }
}
@media (prefers-reduced-motion: reduce) {
  .wpanel__card, .wpanel--out .wpanel__card { animation: none; }
}
`;

interface WinPanel {
  id: number;
  multiplier: number | null;
  amount: string | null;
  currency?: string;
  leaving: boolean;
}

function formatMultiplier(value: number): string {
  if (value >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: 0 });
  return value.toFixed(2);
}

export interface StageFxLayerProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  // For a component that owns the stage itself rather than sitting inside it:
  // the layer hands its play function out through this ref.
  controlRef?: MutableRefObject<Play | null>;
  /**
   * Wins at or above this multiplier skip the win panel, for a game with its
   * own big-win celebration there (Slots).
   */
  winPanelBelow?: number;
}

// Wraps a game's stage. The stage is its own stacking context, so nothing
// drawn over the game can rise above the header, the dock or a modal.
export const StageFxLayer = forwardRef<HTMLDivElement, StageFxLayerProps>(function StageFxLayer(
  { className, children, controlRef, winPanelBelow, style, ...rest },
  ref
) {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const demo = useContext(GameSocketContext)?.demo ?? null;
  const [panel, setPanel] = useState<WinPanel | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const idRef = useRef(0);

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };
  useEffect(() => clearTimers, []);

  const play = useCallback<Play>(
    (event) => {
      if (!event.win) sfx('lose');
      else sfx((event.multiplier ?? 0) >= BIG_WIN ? 'bigWin' : 'win');

      // Any new result replaces the panel: a loss clears it, a win shows its own.
      clearTimers();
      const multiplier = typeof event.multiplier === 'number' ? event.multiplier : null;
      const celebrated = winPanelBelow !== undefined && multiplier !== null && multiplier >= winPanelBelow;
      if (!event.win || celebrated) {
        setPanel(null);
        return;
      }
      const id = ++idRef.current;
      setPanel({ id, multiplier, amount: event.amount ?? null, currency: event.currency, leaving: false });
      timersRef.current.push(
        setTimeout(() => setPanel((p) => (p && p.id === id ? { ...p, leaving: true } : p)), PANEL_MS),
        setTimeout(() => setPanel((p) => (p && p.id === id ? null : p)), PANEL_MS + 220)
      );
    },
    [winPanelBelow]
  );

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
        {/* On the board itself, so no clip of a demo win passes for a real one. */}
        {demo && <span className="demo-chip">{t('demo.label')}</span>}
        {panel && (
          <div className={`wpanel${panel.leaving ? ' wpanel--out' : ''}`} role="status" aria-live="polite">
            <div className="wpanel__card" key={panel.id}>
              {panel.multiplier !== null && <span className="wpanel__mult">{formatMultiplier(panel.multiplier)}×</span>}
              {panel.multiplier !== null && panel.amount && <span className="wpanel__rule" aria-hidden="true" />}
              {panel.amount && (
                <span className="wpanel__amount">
                  {isDecimalString(panel.amount) ? formatDecimalString(panel.amount, 2) : panel.amount}
                  {panel.currency && <small>{panel.currency}</small>}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </StageFxContext.Provider>
  );
});

export default StageFxLayer;
