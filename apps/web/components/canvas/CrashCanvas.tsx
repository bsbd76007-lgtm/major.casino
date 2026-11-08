'use client';

import { useEffect, useMemo, useRef } from 'react';

import { CRASH } from '@major/shared/constants';

import {
  useCanvasRenderer,
  usePrefersReducedMotion,
  type CanvasFrame,
} from '@/lib/useCanvasRenderer';
import { BRAND_MARK_PATHS } from '@/components/icons/BrandMark';

import {
  BOARD,
  FONT,
  GOLD,
  NEG,
  TABLES,
  alpha,
  drawBackdrop,
  makeScene,
  poly,
  shade,
} from './three';

export const CRASH_GROWTH_RATE_PER_SEC = CRASH.growthRatePerSec;

export type CrashPhase =
  | 'IDLE'
  | 'BETTING'
  | 'RUNNING'
  | 'CRASHED'
  | 'CASHED_OUT';

export interface CrashCanvasProps {
  phase: CrashPhase;
  multiplier: number;
  crashPoint?: number | null;
  bettingMsRemaining?: number | null;
  cashedOutAt?: number | null;
  height?: number;
  className?: string;
}

interface Particle {
  angle: number;
  speed: number;
  radius: number;
  hue: number;
}

const THEME = TABLES.crash;
const LIVE = THEME.hue;
const CASHED = GOLD;
const BUST = NEG;

const EXPLOSION_MS = 1100;
const FLIGHT_Y = 0.52;
const FLOOR_NEAR = 0.98;
const FLOOR_FAR = 0.06;

// The camera holds still until the rocket is CAMERA_LEAD of the way across a
// CAMERA_WINDOW_S-wide view, then tracks it: the rocket keeps its screen spot
// and the grid scrolls past. The multiplier window is proportional to the
// camera's own multiplier, so an exponential curve looks the same in frame at
// every height and the hand-over from still to tracking has no jump.
const CAMERA_WINDOW_S = 6;
const CAMERA_LEAD = 0.75;
const CAMERA_HEIGHT = 0.62;

export function elapsedSecondsFor(multiplier: number): number {
  if (multiplier <= 1) return 0;
  return Math.log(multiplier) / CRASH_GROWTH_RATE_PER_SEC;
}

export function multiplierAtSeconds(seconds: number): number {
  return Math.exp(CRASH_GROWTH_RATE_PER_SEC * Math.max(0, seconds));
}

function niceStep(raw: number): number {
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * pow;
}

function formatMultiplier(m: number): string {
  return m >= 100 ? m.toFixed(0) : m >= 10 ? m.toFixed(1) : m.toFixed(2);
}

function makeParticles(count: number): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = i * 2.39996 + (i % 3) * 0.35;
    return {
      angle,
      speed: 60 + ((i * 37) % 90),
      radius: 1.5 + ((i * 13) % 5) * 0.6,
      hue: 8 + ((i * 17) % 40),
    };
  });
}

export function CrashCanvas({
  phase,
  multiplier,
  crashPoint = null,
  bettingMsRemaining = null,
  cashedOutAt = null,
  height = 320,
  className,
}: CrashCanvasProps) {
  const reducedMotion = usePrefersReducedMotion();

  const particlesRef = useRef<Particle[]>([]);
  // Last tap on the stage: tilts the rocket and flares the engine. Display only.
  const kickRef = useRef<{ at: number; side: 1 | -1 } | null>(null);
  const crashedAtRef = useRef<number | null>(null);
  const cashedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (phase === 'CASHED_OUT') {
      if (cashedAtRef.current === null) cashedAtRef.current = performance.now();
    } else if (phase !== 'CRASHED') {
      cashedAtRef.current = null;
    }
  }, [phase]);

  useEffect(() => {
    if (phase === 'CRASHED') {
      if (crashedAtRef.current === null) {
        crashedAtRef.current = performance.now();
        particlesRef.current = makeParticles(reducedMotion ? 0 : 28);
      }
    } else {
      crashedAtRef.current = null;
      particlesRef.current = [];
    }
  }, [phase, reducedMotion]);

  const displayMultiplier =
    phase === 'CRASHED' && crashPoint != null
      ? crashPoint
      : multiplier;

  const draw = useMemo(
    () =>
      ({ ctx, width, height: h, time }: CanvasFrame) => {
        const scene = makeScene(width, h, {
          top: 0.1,
          bottom: 0.99,
          focus: FLIGHT_Y,
          far: 2.4,
          depthStretch: 1.5,
        });

        const padLeft = 50;
        const padRight = 18;
        const plotW = Math.max(1, width - padLeft - padRight);
        const zSpan = h * 0.58;

        const live = Math.max(1, displayMultiplier || 1);
        const elapsed = elapsedSecondsFor(live);

        const camSeconds = Math.max(0, elapsed - CAMERA_WINDOW_S * CAMERA_LEAD);
        const mLo = multiplierAtSeconds(camSeconds);
        const leadRatio = multiplierAtSeconds(CAMERA_WINDOW_S * CAMERA_LEAD);
        const mHi = mLo * (1 + (leadRatio - 1) / CAMERA_HEIGHT);

        const xOf = (seconds: number) =>
          padLeft + ((seconds - camSeconds) / CAMERA_WINDOW_S) * plotW;
        const zOf = (m: number) => ((m - mLo) / (mHi - mLo)) * zSpan;

        const busted = phase === 'CRASHED';
        const cashed = phase === 'CASHED_OUT';
        const flyingOn = cashed && crashPoint != null && live < crashPoint;
        const ended = busted || (cashed && !flyingOn);
        const curveColour = busted ? BUST : cashed && !flyingOn ? CASHED : LIVE;

        drawBackdrop(ctx, scene, {
          x0: padLeft - plotW * 0.08,
          x1: width - padRight,
          y0: FLOOR_FAR,
          y1: FLOOR_NEAR,
          glow: curveColour,
          glowStrength: phase === 'RUNNING' || ended ? 0.12 : 0.07,
          gridCols: 8,
          gridRows: 4,
          theme: THEME,
        });

        ctx.font = `600 11px ${FONT.num}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const base0 = scene.project(padLeft, FLIGHT_Y, 0);
        const base1 = scene.project(width - padRight, FLIGHT_Y, 0);
        ctx.strokeStyle = shade(THEME.line, 0.15);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(base0.x, base0.y);
        ctx.lineTo(base1.x, base1.y);
        ctx.stroke();

        const mStep = niceStep((mHi - mLo) / 4);
        for (let m = Math.ceil(mLo / mStep) * mStep; m <= mHi; m += mStep) {
          const z = zOf(m);
          if (z < 6) continue;
          const a = scene.project(padLeft, FLIGHT_Y, z);
          const b = scene.project(width - padRight, FLIGHT_Y, z);
          ctx.strokeStyle = THEME.line;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.fillStyle = BOARD.dim;
          ctx.fillText(`${formatMultiplier(m)}×`, a.x - 8, a.y);
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.font = `600 10px ${FONT.num}`;
        const tStep = niceStep(CAMERA_WINDOW_S / 4);
        for (
          let seconds = Math.ceil(camSeconds / tStep) * tStep;
          seconds <= camSeconds + CAMERA_WINDOW_S;
          seconds += tStep
        ) {
          const x = xOf(seconds);
          if (x < padLeft + 12) continue;
          const at = scene.project(x, FLOOR_NEAR, 0);
          ctx.fillStyle = BOARD.dim;
          ctx.fillText(`${seconds.toFixed(0)}s`, at.x, at.y - 14);
        }

        const showCurve = phase === 'RUNNING' || ended || flyingOn;

        if (showCurve) {
          const samples = 120;
          const top: Array<{ x: number; y: number }> = [];
          const base: Array<{ x: number; y: number }> = [];
          for (let i = 0; i <= samples; i += 1) {
            const seconds = camSeconds + ((elapsed - camSeconds) * i) / samples;
            const x = xOf(seconds);
            top.push(scene.project(x, FLIGHT_Y, zOf(multiplierAtSeconds(seconds))));
            base.push(scene.project(x, FLIGHT_Y, 0));
          }
          const head = top[top.length - 1];

          poly(ctx, [...top, ...base.slice().reverse()], alpha(curveColour, 0.16));

          ctx.beginPath();
          for (let i = 0; i < top.length; i += 1) {
            if (i === 0) ctx.moveTo(top[i].x, top[i].y);
            else ctx.lineTo(top[i].x, top[i].y);
          }
          ctx.strokeStyle = curveColour;
          ctx.lineWidth = 2.5;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.stroke();

          if (cashedOutAt && cashedOutAt > mLo && cashedOutAt <= mHi) {
            const z = zOf(cashedOutAt);
            const a = scene.project(padLeft, FLIGHT_Y, z);
            const b = scene.project(width - padRight, FLIGHT_Y, z);
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = CASHED;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = CASHED;
            ctx.font = `600 11px ${FONT.num}`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'bottom';
            ctx.fillText(`cashed ${cashedOutAt.toFixed(2)}×`, a.x + 6, a.y - 3);
          }

          if (!ended) {
            {
              const kick = kickRef.current;
              const age = kick ? (performance.now() - kick.at) / KICK_MS : 1;
              const k = age < 1 ? 1 - age : 0;
              drawRocket(
                ctx,
                top,
                (reducedMotion ? 1 : 0.75 + Math.sin(time / 70) * 0.25) + k * 0.9,
                (kick?.side ?? 1) * k * 0.45
              );
            }
          } else if (cashed) {
            ctx.beginPath();
            ctx.arc(head.x, head.y, 6, 0, Math.PI * 2);
            ctx.fillStyle = CASHED;
            ctx.fill();
          } else {
            drawExplosion(ctx, head, crashedAtRef.current, particlesRef.current);
          }
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const cx = padLeft + plotW / 2;
        const cy = h * 0.42;

        if (phase === 'BETTING') {
          ctx.fillStyle = BOARD.muted;
          ctx.font = `600 12px ${FONT.body}`;
          ctx.fillText('NEXT ROUND', cx, cy - 26);
          ctx.fillStyle = BOARD.text;
          ctx.font = `700 46px ${FONT.num}`;
          const seconds = Math.max(0, (bettingMsRemaining ?? 0) / 1000);
          ctx.fillText(`${seconds.toFixed(1)}s`, cx, cy + 6);
          ctx.fillStyle = BOARD.muted;
          ctx.font = `600 12px ${FONT.body}`;
          ctx.fillText('Place your bet', cx, cy + 38);
        } else if (phase === 'IDLE') {
          ctx.fillStyle = BOARD.muted;
          ctx.font = `600 14px ${FONT.body}`;
          ctx.fillText('Place a bet to start a round', cx, cy);
        } else {
          const since = crashedAtRef.current ? performance.now() - crashedAtRef.current : 0;
          const shake =
            busted && !reducedMotion
              ? Math.max(0, 1 - since / 260) * Math.sin(time / 18) * 4
              : 0;

          ctx.save();
          ctx.translate(shake, 0);
          ctx.fillStyle = busted ? BUST : cashed && !flyingOn ? CASHED : BOARD.text;
          ctx.font = `700 58px ${FONT.num}`;
          ctx.fillText(`${live.toFixed(2)}×`, cx, cy);

          if (busted || cashed) {
            const left = cashedOutAt != null ? ` · YOU LEFT AT ${cashedOutAt.toFixed(2)}×` : '';
            ctx.fillStyle = busted ? BUST : CASHED;
            ctx.font = `800 14px ${FONT.body}`;
            ctx.fillText(
              busted
                ? cashedOutAt != null
                  ? `FLEW TO ${live.toFixed(2)}×${left}`
                  : 'CRASHED'
                : flyingOn
                  ? `STILL FLYING${left}`
                  : 'CASHED OUT',
              cx,
              cy + 44
            );
          }
          ctx.restore();

          if ((cashed || busted) && cashedOutAt != null) {
            drawCashoutGain(ctx, cx, cy + 82, cashedOutAt, cashedAtRef.current, reducedMotion);
          }
        }

      },
    [phase, displayMultiplier, crashPoint, bettingMsRemaining, cashedOutAt, reducedMotion]
  );

  const canvasRef = useCanvasRenderer(draw);

  const label =
    phase === 'CRASHED'
      ? `Crash round busted at ${(crashPoint ?? multiplier).toFixed(2)}x`
      : phase === 'CASHED_OUT'
        ? `Cashed out at ${(cashedOutAt ?? multiplier).toFixed(2)}x, rocket at ${multiplier.toFixed(2)}x`
        : phase === 'RUNNING'
          ? `Crash multiplier ${multiplier.toFixed(2)}x and rising`
          : phase === 'BETTING'
            ? 'Crash betting window open'
            : 'Place a bet to start a crash round';

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: 'block', width: '100%', height, borderRadius: 12, touchAction: 'manipulation' }}
      role="img"
      aria-label={label}
      onPointerDown={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        kickRef.current = { at: performance.now(), side: event.clientY < box.top + box.height / 2 ? -1 : 1 };
      }}
    />
  );
}

const GAIN_COUNT_MS = 900;
const KICK_MS = 500;
const GAIN_POP_MS = 260;

function drawCashoutGain(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  multiplier: number,
  startedAt: number | null,
  reducedMotion: boolean
) {
  const gain = Math.max(0, (multiplier - 1) * 100);
  const since = startedAt == null || reducedMotion ? Infinity : performance.now() - startedAt;
  const count = Math.min(1, since / GAIN_COUNT_MS);
  const eased = 1 - (1 - count) ** 3;
  const pop = Math.min(1, since / GAIN_POP_MS);
  const scale = pop < 1 ? 0.6 + 0.55 * Math.sin((pop * Math.PI) / 2) : 1 + 0.15 * Math.max(0, 1 - (since - GAIN_POP_MS) / 200);
  const rise = (1 - Math.min(1, since / GAIN_POP_MS)) * 14;

  const text = `+${(gain * eased).toFixed(gain >= 1000 ? 0 : 2)}%`;
  ctx.save();
  ctx.translate(cx, cy + rise);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, since / 120);
  ctx.font = `800 22px ${FONT.num}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = Math.max(96, ctx.measureText(`+${gain.toFixed(2)}%`).width + 32);
  const h = 38;
  ctx.fillStyle = 'rgba(224, 176, 85, .14)';
  ctx.strokeStyle = CASHED;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = CASHED;
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

// The Major rocket: a white hull with a red nose, porthole and fins, the
// brand mark on its side and a layered flame that flickers with `pulse`.
const ROCKET = {
  hull: '#f2f3f7',
  hullShade: '#c9ccd6',
  nose: '#e23b3b',
  noseShade: '#a82424',
  fin: '#e23b3b',
  window: '#1f57d6',
  windowRim: '#8a8f9c',
  mark: '#14161c',
  flameOuter: '#ff6a1a',
  flameMid: '#ffb020',
  flameCore: '#fff1b8',
} as const;

let brandPaths: Path2D[] | null = null;
function brandMark(): Path2D[] {
  brandPaths ??= BRAND_MARK_PATHS.map((d) => new Path2D(d));
  return brandPaths;
}

function drawRocket(
  ctx: CanvasRenderingContext2D,
  top: ReadonlyArray<{ x: number; y: number }>,
  pulse: number,
  tilt = 0
): void {
  const head = top[top.length - 1];
  const prev = top[Math.max(0, top.length - 6)];
  const angle = Math.atan2(head.y - prev.y, head.x - prev.x);
  const L = 30;
  const R = 8;

  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(angle + tilt);
  // Drawn with the nose at the curve's head, so the hull trails behind it.
  ctx.translate(-L * 0.55, 0);

  const flame = L * (0.55 + 0.35 * pulse);
  for (const [len, half, colour] of [
    [flame, R * 0.85, ROCKET.flameOuter],
    [flame * 0.7, R * 0.6, ROCKET.flameMid],
    [flame * 0.4, R * 0.32, ROCKET.flameCore],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(-L * 0.42, -half);
    ctx.quadraticCurveTo(-L * 0.42 - len * 0.6, -half * 0.5, -L * 0.42 - len, 0);
    ctx.quadraticCurveTo(-L * 0.42 - len * 0.6, half * 0.5, -L * 0.42, half);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }

  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-L * 0.1, side * R * 0.9);
    ctx.lineTo(-L * 0.48, side * R * 1.9);
    ctx.lineTo(-L * 0.5, side * R * 0.7);
    ctx.closePath();
    ctx.fillStyle = ROCKET.fin;
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(L * 0.28, -R);
  ctx.lineTo(-L * 0.42, -R);
  ctx.quadraticCurveTo(-L * 0.5, 0, -L * 0.42, R);
  ctx.lineTo(L * 0.28, R);
  ctx.closePath();
  ctx.fillStyle = ROCKET.hull;
  ctx.fill();
  ctx.fillStyle = ROCKET.hullShade;
  ctx.fillRect(-L * 0.42, R * 0.35, L * 0.7, R * 0.65);

  ctx.beginPath();
  ctx.moveTo(L * 0.28, -R);
  ctx.quadraticCurveTo(L * 0.62, -R * 0.6, L * 0.72, 0);
  ctx.quadraticCurveTo(L * 0.62, R * 0.6, L * 0.28, R);
  ctx.closePath();
  ctx.fillStyle = ROCKET.nose;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(L * 0.28, R * 0.35);
  ctx.quadraticCurveTo(L * 0.6, R * 0.35, L * 0.72, 0);
  ctx.quadraticCurveTo(L * 0.62, R * 0.6, L * 0.28, R);
  ctx.closePath();
  ctx.fillStyle = ROCKET.noseShade;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(L * 0.1, -R * 0.05, R * 0.5, 0, Math.PI * 2);
  ctx.fillStyle = ROCKET.windowRim;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(L * 0.1, -R * 0.05, R * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = ROCKET.window;
  ctx.fill();

  // The brand mark on the hull, upright relative to the rocket.
  ctx.save();
  const markW = R * 1.5;
  ctx.translate(-L * 0.4, -R * 0.55);
  ctx.scale(markW / 708, markW / 708);
  ctx.fillStyle = ROCKET.mark;
  for (const path of brandMark()) ctx.fill(path);
  ctx.restore();

  ctx.restore();
}

function drawExplosion(
  ctx: CanvasRenderingContext2D,
  head: { x: number; y: number },
  crashedAt: number | null,
  particles: readonly Particle[]
): void {
  const since = crashedAt ? performance.now() - crashedAt : 0;
  const progress = Math.min(1, since / EXPLOSION_MS);

  if (progress < 0.18) {
    const flash = 1 - progress / 0.18;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 10 + flash * 34, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,236,200,${0.75 * flash})`;
    ctx.fill();
  }

  if (progress < 1) {
    const ring = progress ** 0.55;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 8 + ring * 78, 0, Math.PI * 2);
    ctx.strokeStyle = alpha(BUST, 0.5 * (1 - progress));
    ctx.lineWidth = 2.5 * (1 - progress) + 0.5;
    ctx.stroke();
  }

  for (const p of particles) {
    const distance = p.speed * progress;
    const px = head.x + Math.cos(p.angle) * distance;
    const py = head.y + Math.sin(p.angle) * distance + progress ** 2 * 26;
    ctx.beginPath();
    ctx.arc(px, py, p.radius * (1 - progress * 0.7), 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${p.hue}, 90%, ${62 - progress * 20}%, ${1 - progress})`;
    ctx.fill();
  }
}

export default CrashCanvas;
