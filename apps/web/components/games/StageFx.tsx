'use client';

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type MutableRefObject,
  type ReactNode,
} from 'react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { formatDecimalString, isDecimalString } from '@/lib/decimal';
import { sfx } from '@/lib/sound';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

// The full-stage reaction to a settled round: the board itself flashes green
// and rains coins on a win, flashes red, shakes and cracks on a loss, with the
// amount won or lost written across it. It is presentation only — it fires
// when a page has already revealed a server-settled result.

export interface StageFxEvent {
  win: boolean;
  // What the round paid back (win) or the stake that was lost (loss).
  amount?: string | null;
  currency?: string;
  multiplier?: number | null;
}

interface PlayingFx extends StageFxEvent {
  id: number;
  big: boolean;
}

export type Play = (event: StageFxEvent) => void;

const StageFxContext = createContext<Play | null>(null);

export function useStageFx(): Play {
  return useContext(StageFxContext) ?? noop;
}

function noop() {}

const BIG_WIN = 10;
const HOLD_MS = 1900;

const SHAKE: Keyframe[] = [
  { transform: 'translate3d(0, 0, 0)' },
  { transform: 'translate3d(-7px, 0, 0)' },
  { transform: 'translate3d(7px, 0, 0)' },
  { transform: 'translate3d(-6px, 0, 0)' },
  { transform: 'translate3d(5px, 0, 0)' },
  { transform: 'translate3d(-3px, 0, 0)' },
  { transform: 'translate3d(0, 0, 0)' },
];

const COINS = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2 + (i % 2 ? 0.2 : 0);
  const reach = 90 + (i % 3) * 45;
  return {
    dx: Math.round(Math.cos(angle) * reach),
    dy: Math.round(Math.sin(angle) * reach * 0.8 - 30),
    delay: (i % 6) * 0.03,
    size: 8 + (i % 3) * 3,
  };
});

const CRACKS = [
  'M50 50 L38 30 L41 18 L33 4',
  'M50 50 L66 36 L78 38 L94 24',
  'M50 50 L62 64 L60 78 L72 96',
  'M50 50 L34 60 L20 58 L6 70',
  'M50 50 L52 34 L60 26',
  'M50 50 L42 70 L30 80',
];

const STYLE_ID = 'mj-stage-fx-styles';
const CSS = `
.sfx-host { position: relative; }
.sfx { position: absolute; inset: 0; z-index: 20; pointer-events: none; overflow: hidden;
  border-radius: inherit; }
.sfx__flash { position: absolute; inset: 0; border-radius: inherit;
  animation: sfx-flash 1.2s ease-out both; }
.sfx--win .sfx__flash { background: rgba(46, 204, 113, .22);
  box-shadow: inset 0 0 0 3px #2ecc71, inset 0 0 60px rgba(46, 204, 113, .55); }
.sfx--lose .sfx__flash { background: rgba(231, 76, 60, .24);
  box-shadow: inset 0 0 0 3px #e74c3c, inset 0 0 60px rgba(231, 76, 60, .6); }
.sfx__center { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
.sfx__coin { position: absolute; left: 0; top: 0; width: var(--s); height: var(--s);
  margin: calc(var(--s) / -2) 0 0 calc(var(--s) / -2); border-radius: 50%;
  background: #f5c542; border: 2px solid #b8860b; box-sizing: border-box; opacity: 0;
  animation: sfx-coin 1.1s calc(.05s + var(--d)) cubic-bezier(.15,.7,.3,1) both; }
.sfx__coin:nth-child(3n) { background: #2ecc71; border-color: #1e8449; border-radius: 2px; }
.sfx__label { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  padding: 10px 20px; border-radius: var(--mj-r-lg); white-space: nowrap;
  animation: sfx-label 1.9s cubic-bezier(.2,.8,.3,1) both; }
.sfx--win .sfx__label { background: #0f3d24; border: 2px solid #2ecc71;
  box-shadow: 0 0 0 6px rgba(46, 204, 113, .18), 0 12px 32px rgba(0,0,0,.45); }
.sfx--lose .sfx__label { background: #4a1410; border: 2px solid #e74c3c;
  box-shadow: 0 0 0 6px rgba(231, 76, 60, .18), 0 12px 32px rgba(0,0,0,.45); }
.sfx__word { font-family: var(--mj-display); font-size: 13px; font-weight: 700;
  letter-spacing: .12em; text-transform: uppercase; }
.sfx--win .sfx__word { color: #7dffb0; }
.sfx--lose .sfx__word { color: #ff9a8f; }
.sfx__amount { font-family: var(--mj-num); font-size: 32px; font-weight: 800; line-height: 1;
  font-variant-numeric: tabular-nums; color: #fff; }
.sfx__amount small { margin-left: 6px; font-size: 14px; font-weight: 700; opacity: .75; }
.sfx--big .sfx__amount { font-size: 42px; }
.sfx--big .sfx__label { border-color: #f5c542;
  box-shadow: 0 0 0 8px rgba(245, 197, 66, .22), 0 12px 32px rgba(0,0,0,.45); }
.sfx--big .sfx__word { color: #f5c542; }
.sfx__cracks { position: absolute; left: 50%; top: 50%; width: 260px; height: 260px;
  margin: -130px 0 0 -130px; overflow: visible; }
.sfx__cracks path { fill: none; stroke: #ff6b5c; stroke-width: 1.4; stroke-linecap: round;
  stroke-linejoin: round; stroke-dasharray: 60; stroke-dashoffset: 60;
  animation: sfx-crack .35s .05s ease-out forwards, sfx-fade 1.9s ease-in forwards; }

@keyframes sfx-flash { 0% { opacity: 0; } 12% { opacity: 1; } 100% { opacity: 0; } }
@keyframes sfx-coin {
  0% { opacity: 0; transform: translate(0, 0) scale(.3) rotate(0); }
  15% { opacity: 1; }
  70% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--dx), calc(var(--dy) + 80px)) scale(1) rotate(540deg); }
}
@keyframes sfx-label {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(.5); }
  14% { opacity: 1; transform: translate(-50%, -50%) scale(1.12); }
  24% { transform: translate(-50%, -50%) scale(1); }
  80% { opacity: 1; transform: translate(-50%, -54%) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -64%) scale(.96); }
}
@keyframes sfx-crack { to { stroke-dashoffset: 0; } }
@keyframes sfx-fade { 0%, 70% { opacity: 1; } 100% { opacity: 0; } }
@media (max-width: 480px) {
  .sfx__amount { font-size: 26px; }
  .sfx--big .sfx__amount { font-size: 32px; }
}
@media (prefers-reduced-motion: reduce) {
  .sfx__coin { display: none; }
  .sfx__label { animation: sfx-fade 1.9s both; }
}
`;

function Overlay({ fx }: { fx: PlayingFx }) {
  const { t } = useLanguage();
  const amount =
    fx.amount && isDecimalString(fx.amount) ? formatDecimalString(fx.amount, 2) : null;
  const classes = ['sfx', fx.win ? 'sfx--win' : 'sfx--lose', fx.big ? 'sfx--big' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} aria-hidden="true">
      <span className="sfx__flash" />
      {fx.win ? (
        <span className="sfx__center">
          {COINS.map((coin, i) => (
            <span
              key={i}
              className="sfx__coin"
              style={
                {
                  '--dx': `${coin.dx}px`,
                  '--dy': `${coin.dy}px`,
                  '--d': `${coin.delay}s`,
                  '--s': `${coin.size}px`,
                } as CSSProperties
              }
            />
          ))}
        </span>
      ) : (
        <svg className="sfx__cracks" viewBox="0 0 100 100">
          {CRACKS.map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
      )}
      <span className="sfx__label">
        <span className="sfx__word">
          {t(fx.win ? (fx.big ? 'result.fxBigWin' : 'result.fxWin') : 'result.fxLost')}
          {fx.multiplier ? ` · ${fx.multiplier.toFixed(2)}×` : ''}
        </span>
        {amount && (
          <span className="sfx__amount">
            {fx.win ? '+' : '−'}
            {amount}
            {fx.currency && <small>{fx.currency}</small>}
          </span>
        )}
      </span>
    </div>
  );
}

export interface StageFxLayerProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  // For a component that owns the stage itself rather than sitting inside it:
  // the layer hands its play function out through this ref.
  controlRef?: MutableRefObject<Play | null>;
}

// Wraps a game's stage: children render as normal, and any useStageFx() call
// inside plays its reaction over them.
export const StageFxLayer = forwardRef<HTMLDivElement, StageFxLayerProps>(function StageFxLayer(
  { className, children, controlRef, ...rest },
  forwarded
) {
  useInjectedStyles(STYLE_ID, CSS);
  const [fx, setFx] = useState<PlayingFx | null>(null);
  const seq = useRef(0);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const setHost = useCallback(
    (node: HTMLDivElement | null) => {
      hostRef.current = node;
      if (typeof forwarded === 'function') forwarded(node);
      else if (forwarded) forwarded.current = node;
    },
    [forwarded]
  );

  const play = useCallback<Play>((event) => {
    seq.current += 1;
    const big = event.win && (event.multiplier ?? 0) >= BIG_WIN;
    setFx({ ...event, id: seq.current, big });
    sfx(event.win ? (big ? 'bigWin' : 'win') : 'lose');
    // The shake runs through the Animations API rather than a class so that
    // back-to-back losses each restart it without remounting the stage.
    const host = hostRef.current;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!event.win && host && !still && typeof host.animate === 'function') {
      host.animate(SHAKE, { duration: 480, easing: 'cubic-bezier(.36,.07,.19,.97)' });
    }
  }, []);

  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = play;
    return () => {
      controlRef.current = null;
    };
  }, [controlRef, play]);

  useEffect(() => {
    if (!fx) return;
    const timer = window.setTimeout(() => setFx(null), HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [fx]);

  const hostClass = className ? `sfx-host ${className}` : 'sfx-host';

  return (
    <StageFxContext.Provider value={play}>
      <div {...rest} className={hostClass} ref={setHost}>
        {children}
        {fx && <Overlay key={fx.id} fx={fx} />}
      </div>
    </StageFxContext.Provider>
  );
});

export default StageFxLayer;
