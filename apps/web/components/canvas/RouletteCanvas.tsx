'use client';

import { useEffect, useMemo, useRef } from 'react';

import {
  ROULETTE_WHEEL_ORDER,
  pocketColor,
  type RoulettePocketColor,
} from '@major/shared/constants';

import {
  useCanvasRenderer,
  usePrefersReducedMotion,
  type CanvasFrame,
} from '@/lib/useCanvasRenderer';

import { sfx } from '@/lib/sound';

import { FONT, alpha } from './three';

export const WHEEL_ORDER = ROULETTE_WHEEL_ORDER;
export { pocketColor };
export type { RoulettePocketColor };

export type RoulettePhase = 'IDLE' | 'SPINNING' | 'RESULT';

export interface RouletteCanvasProps {
  phase: RoulettePhase;
  pocket: number | null;
  spinDurationMs?: number;
  onSpinComplete?: (pocket: number) => void;
  size?: number;
  className?: string;
}

// A turned-wood bowl with brass fittings, set on a gift-card backdrop: one
// flat colour with rings of small suit marks around the wheel, the way
// Telegram frames a collectible. Flat fills only — depth is built from
// stacked rings of darker and lighter wood, never a gradient.
const WHEEL = {
  backdrop: '#123a2c',
  backdropMark: '#2d6b52',
  bowl: '#3a2014',
  bowlLight: '#5c3420',
  bowlEdge: '#24130b',
  track: '#1a1012',
  red: '#b3202f',
  redCup: '#8a1622',
  black: '#17171c',
  blackCup: '#0c0c10',
  green: '#0f8a4f',
  greenCup: '#0a6239',
  cone: '#4a2c1a',
  coneRing: '#5e3a23',
  coneDark: '#2e1a0f',
  brass: '#d4a94a',
  brassLight: '#f0d58c',
  brassDark: '#8c6a24',
  number: '#f7f3ea',
  ball: '#f7f7f9',
  ballShade: '#c9cbd2',
} as const;

// Backdrop marks are drawn, not typed: suit characters fall back to colour
// emoji on some phones.
function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, kind: number) {
  const r = size / 2;
  ctx.beginPath();
  if (kind === 0) {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.7, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.7, y);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 1) {
    ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    ctx.arc(x, y, r * 0.42, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
  } else {
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
}

export const SEGMENT = (Math.PI * 2) / WHEEL_ORDER.length;
export const MARKER_ANGLE = -Math.PI / 2;
const IDLE_RATE = 0.00022;
const BALL_ORBITS = 6;
const WHEEL_SPINS = 4;

export function wheelAngleForPocket(
  pocket: number,
  fromAngle = 0,
  extraSpins = WHEEL_SPINS
): number {
  const seat = WHEEL_ORDER.indexOf(pocket);
  if (seat < 0) throw new Error(`roulette: pocket ${pocket} is not on the wheel`);

  let target = MARKER_ANGLE - (seat * SEGMENT + SEGMENT / 2);
  while (target < fromAngle) target += Math.PI * 2;
  return target + Math.PI * 2 * extraSpins;
}

const easeOutQuart = (t: number) => 1 - (1 - t) ** 4;
// A long crawl at the end: most of the turning happens early, then the wheel
// creeps for the last few seconds, which is where the tension is.
const easeOutQuint = (t: number) => 1 - (1 - t) ** 5;
const smoothstep = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

interface Landing {
  pocket: number;
  startedAt: number;
  wheelFrom: number;
  wheelTo: number;
  ballFrom: number;
  ballTo: number;
  notified: boolean;
}

export function RouletteCanvas({
  phase,
  pocket,
  spinDurationMs = 7500,
  onSpinComplete,
  size = 340,
  className,
}: RouletteCanvasProps) {
  const reducedMotion = usePrefersReducedMotion();

  const idleAngleRef = useRef(0);
  const lastTimeRef = useRef<number | null>(null);
  const landingRef = useRef<Landing | null>(null);
  const onCompleteRef = useRef(onSpinComplete);
  onCompleteRef.current = onSpinComplete;
  const fretRef = useRef<number | null>(null);
  const tickAtRef = useRef(0);

  const duration = reducedMotion ? 1 : Math.max(1, spinDurationMs);

  useEffect(() => {
    if (pocket === null || phase === 'IDLE') {
      landingRef.current = null;
      return;
    }
    if (landingRef.current?.pocket === pocket) return;

    if (!WHEEL_ORDER.includes(pocket)) return;

    const wheelFrom = idleAngleRef.current;
    const wheelTo = wheelAngleForPocket(pocket, wheelFrom);

    const ballFrom = MARKER_ANGLE + Math.PI;
    const ballTo = MARKER_ANGLE - Math.PI * 2 * BALL_ORBITS;

    landingRef.current = {
      pocket,
      startedAt: performance.now(),
      wheelFrom,
      wheelTo,
      ballFrom,
      ballTo,
      notified: false,
    };
    fretRef.current = null;
    sfx('spin');
  }, [pocket, phase]);

  const draw = useMemo(
    () =>
      ({ ctx, width, height }: CanvasFrame) => {
        const outer = Math.min(width, height) * 0.42;
        if (outer <= 12) return;

        const cx = width / 2;
        const cy = height * 0.55;

        const trackRadius = outer * 0.84;
        const pocketOuter = outer * 0.76;
        const pocketInner = outer * 0.5;
        const hub = outer * 0.34;
        const restRadius = (pocketOuter + pocketInner) / 2;

        const now = performance.now();
        const delta = lastTimeRef.current === null ? 0 : now - lastTimeRef.current;
        lastTimeRef.current = now;

        const landing = landingRef.current;
        let wheelAngle: number;
        let progress = 1;

        if (landing) {
          progress = Math.min(1, (now - landing.startedAt) / duration);
          const eased = easeOutQuint(progress);
          wheelAngle = landing.wheelFrom + (landing.wheelTo - landing.wheelFrom) * eased;
          idleAngleRef.current = wheelAngle;

          if (progress >= 1 && !landing.notified) {
            landing.notified = true;
            onCompleteRef.current?.(landing.pocket);
          }
        } else {
          const spinning = phase === 'SPINNING' && !reducedMotion;
          idleAngleRef.current += delta * (spinning ? IDLE_RATE * 8 : IDLE_RATE);
          wheelAngle = idleAngleRef.current;
        }

        const winning = landing && progress >= 1 ? landing.pocket : null;
        const bowlRim = outer;
        const bowlInner = outer * 0.93;
        const numberOuter = pocketOuter;
        const numberInner = outer * 0.66;
        const cupInner = pocketInner;

        // --- Backdrop: flat colour, rings of suit marks drifting round. ---
        ctx.fillStyle = WHEEL.backdrop;
        ctx.fillRect(0, 0, width, height);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let r = 1; r <= 5; r += 1) {
          const radius = outer * (1.02 + r * 0.24);
          const count = 10 + r * 5;
          const markSize = Math.max(9, outer * (0.075 - r * 0.006));
          ctx.globalAlpha = Math.max(0.12, 0.62 - r * 0.1);
          ctx.fillStyle = WHEEL.backdropMark;
          for (let i = 0; i < count; i += 1) {
            const a = (i / count) * Math.PI * 2 + r * 0.3;
            const x = cx + Math.cos(a) * radius;
            const y = cy + Math.sin(a) * radius;
            if (x < -20 || x > width + 20 || y < -20 || y > height + 20) continue;
            drawMark(ctx, x, y, markSize, (i + r) % 3);
          }
        }
        ctx.globalAlpha = 1;


        // --- Bowl: stacked wood rings and brass inlay. ---
        disc(ctx, cx, cy + outer * 0.035, bowlRim, 'rgba(0,0,0,.35)');
        disc(ctx, cx, cy, bowlRim, WHEEL.bowlEdge);
        disc(ctx, cx, cy, bowlRim * 0.985, WHEEL.bowl);
        ring(ctx, cx, cy, bowlRim * 0.965, WHEEL.bowlLight, Math.max(1, outer * 0.02));
        ring(ctx, cx, cy, bowlInner + outer * 0.012, WHEEL.brassDark, Math.max(1, outer * 0.008));
        disc(ctx, cx, cy, bowlInner, WHEEL.track);
        ring(ctx, cx, cy, trackRadius + outer * 0.035, alpha('#ffffff', 0.05), outer * 0.02);

        // Eight brass deflectors on the ball track, alternating upright and
        // flat like a real bowl.
        for (let k = 0; k < 8; k += 1) {
          const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
          const r = trackRadius - outer * 0.01;
          const along = outer * (k % 2 ? 0.045 : 0.03);
          const across = outer * (k % 2 ? 0.018 : 0.026);
          ctx.save();
          ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          ctx.rotate(a + Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, -along);
          ctx.lineTo(across, 0);
          ctx.lineTo(0, along);
          ctx.lineTo(-across, 0);
          ctx.closePath();
          ctx.fillStyle = WHEEL.brass;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(0, -along);
          ctx.lineTo(across, 0);
          ctx.lineTo(0, 0);
          ctx.closePath();
          ctx.fillStyle = WHEEL.brassLight;
          ctx.fill();
          ctx.restore();
        }

        // --- Rotor: number band, pocket cups, frets. ---
        disc(ctx, cx, cy, numberOuter + outer * 0.012, WHEEL.brassDark);
        const numberSize = Math.max(8, outer * 0.068);
        WHEEL_ORDER.forEach((value, index) => {
          const start = wheelAngle + index * SEGMENT;
          const colour = pocketColor(value);
          const band = colour === 'GREEN' ? WHEEL.green : colour === 'RED' ? WHEEL.red : WHEEL.black;
          const cup = colour === 'GREEN' ? WHEEL.greenCup : colour === 'RED' ? WHEEL.redCup : WHEEL.blackCup;
          wedge(ctx, cx, cy, numberInner, numberOuter, start, SEGMENT, band);
          wedge(ctx, cx, cy, cupInner, numberInner, start, SEGMENT, cup);
          if (winning === value) {
            wedge(ctx, cx, cy, cupInner, numberOuter, start, SEGMENT, alpha(WHEEL.brassLight, 0.4));
            ctx.strokeStyle = WHEEL.brassLight;
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(start + SEGMENT / 2 + Math.PI / 2);
          ctx.fillStyle = winning === value ? '#2a1a03' : WHEEL.number;
          ctx.font = `800 ${numberSize}px ${FONT.num}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(value), 0, -((numberOuter + numberInner) / 2));
          ctx.restore();
        });

        // Frets: brass dividers between cups, with a lit edge on one side.
        for (let index = 0; index < WHEEL_ORDER.length; index += 1) {
          const a = wheelAngle + index * SEGMENT;
          ctx.lineCap = 'round';
          ctx.strokeStyle = WHEEL.brassDark;
          ctx.lineWidth = Math.max(1.5, outer * 0.013);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * cupInner, cy + Math.sin(a) * cupInner);
          ctx.lineTo(cx + Math.cos(a) * numberInner, cy + Math.sin(a) * numberInner);
          ctx.stroke();
          ctx.strokeStyle = WHEEL.brassLight;
          ctx.lineWidth = Math.max(0.75, outer * 0.005);
          ctx.stroke();
          ctx.strokeStyle = alpha(WHEEL.brass, 0.7);
          ctx.lineWidth = Math.max(0.75, outer * 0.004);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * numberInner, cy + Math.sin(a) * numberInner);
          ctx.lineTo(cx + Math.cos(a) * numberOuter, cy + Math.sin(a) * numberOuter);
          ctx.stroke();
        }
        ring(ctx, cx, cy, numberOuter, WHEEL.brass, Math.max(1.5, outer * 0.012));
        ring(ctx, cx, cy, numberInner, WHEEL.brass, Math.max(1, outer * 0.008));
        ring(ctx, cx, cy, cupInner, WHEEL.brass, Math.max(1.5, outer * 0.014));

        // --- Cone and turret. ---
        disc(ctx, cx, cy, cupInner - outer * 0.008, WHEEL.coneDark);
        disc(ctx, cx, cy, cupInner * 0.93, WHEEL.cone);
        for (const f of [0.82, 0.66, 0.5]) ring(ctx, cx, cy, cupInner * f, WHEEL.coneRing, Math.max(1, outer * 0.01));
        ctx.lineCap = 'round';
        for (let k = 0; k < 4; k += 1) {
          const a = wheelAngle + (k * Math.PI) / 2;
          const tip = hub * 1.15;
          ctx.strokeStyle = WHEEL.brassDark;
          ctx.lineWidth = Math.max(3, outer * 0.042);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a) * tip, cy + Math.sin(a) * tip);
          ctx.stroke();
          ctx.strokeStyle = WHEEL.brass;
          ctx.lineWidth = Math.max(2, outer * 0.028);
          ctx.stroke();
          disc(ctx, cx + Math.cos(a) * tip, cy + Math.sin(a) * tip, outer * 0.04, WHEEL.brassDark);
          disc(ctx, cx + Math.cos(a) * tip, cy + Math.sin(a) * tip, outer * 0.032, WHEEL.brass);
          disc(ctx, cx + Math.cos(a) * tip - outer * 0.01, cy + Math.sin(a) * tip - outer * 0.01, outer * 0.011, WHEEL.brassLight);
        }
        disc(ctx, cx, cy, hub * 0.34, WHEEL.brassDark);
        disc(ctx, cx, cy, hub * 0.28, WHEEL.brass);
        disc(ctx, cx - hub * 0.07, cy - hub * 0.07, hub * 0.1, WHEEL.brassLight);

        // --- Ball. ---
        if (landing) {
          const eased = easeOutQuart(progress);
          // The ball rides the track, drops in around the half-way mark, then
          // rattles back and forth across neighbouring pockets before it
          // finally sits — the rattle dies to nothing, so it still lands on
          // the server's pocket.
          const rattle =
            !reducedMotion && progress > 0.55 && progress < 0.94
              ? Math.sin(progress * 46) * SEGMENT * 1.1 * ((0.94 - progress) / 0.39) ** 1.5
              : 0;
          const ballAngle = landing.ballFrom + (landing.ballTo - landing.ballFrom) * eased + rattle;
          const fall = smoothstep((progress - 0.5) / 0.5);
          const bounce =
            progress > 0.5 && progress < 0.98 && !reducedMotion
              ? Math.abs(Math.sin(progress * 30)) * (1 - fall) * outer * 0.045
              : 0;
          const radius = trackRadius + (restRadius - trackRadius) * fall + bounce;
          const rr = Math.max(3, outer * 0.038);
          const bx = cx + Math.cos(ballAngle) * radius;
          const by = cy + Math.sin(ballAngle) * radius;
          disc(ctx, bx + rr * 0.3, by + rr * 0.35, rr, 'rgba(0,0,0,.4)');
          disc(ctx, bx, by, rr, WHEEL.ballShade);
          disc(ctx, bx - rr * 0.12, by - rr * 0.12, rr * 0.82, WHEEL.ball);
          disc(ctx, bx - rr * 0.35, by - rr * 0.35, rr * 0.22, '#ffffff');

          // Once the ball drops into the frets it clicks over each one.
          if (fall > 0 && progress < 1) {
            const relative = ballAngle - wheelAngle;
            const fret = Math.floor(relative / SEGMENT);
            if (fretRef.current !== null && fret !== fretRef.current && now - tickAtRef.current > 55) {
              tickAtRef.current = now;
              sfx('tick');
            }
            fretRef.current = fret;
          }
          if (progress >= 1 && fretRef.current !== null) {
            fretRef.current = null;
            sfx('reelStop');
          }
        }

        // --- Pointer and readout. ---
        const tipY = cy - bowlRim + outer * 0.03;
        ctx.beginPath();
        ctx.moveTo(cx - outer * 0.055, cy - bowlRim - outer * 0.08);
        ctx.lineTo(cx + outer * 0.055, cy - bowlRim - outer * 0.08);
        ctx.lineTo(cx, tipY);
        ctx.closePath();
        ctx.fillStyle = WHEEL.brassDark;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - outer * 0.04, cy - bowlRim - outer * 0.07);
        ctx.lineTo(cx, cy - bowlRim - outer * 0.07);
        ctx.lineTo(cx, tipY - outer * 0.015);
        ctx.closePath();
        ctx.fillStyle = WHEEL.brassLight;
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const readoutY = Math.max(14, (cy - bowlRim - outer * 0.08) / 2);
        if (winning !== null) {
          const colour = pocketColor(winning);
          const text = `${winning} ${colour}`;
          ctx.font = `800 ${Math.max(11, Math.min(16, outer * 0.1))}px ${FONT.num}`;
          const pill = ctx.measureText(text).width + 24;
          const pillH = Math.max(22, Math.min(outer * 0.14, height * 0.08));
          const fill = colour === 'GREEN' ? WHEEL.green : colour === 'RED' ? WHEEL.red : WHEEL.black;
          roundedPill(ctx, width / 2 - pill / 2, readoutY - pillH / 2, pill, pillH, fill);
          ctx.strokeStyle = WHEEL.brass;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = WHEEL.number;
          ctx.fillText(text, width / 2, readoutY + 0.5);
        } else {
          ctx.fillStyle = alpha(WHEEL.number, 0.7);
          ctx.font = `700 ${Math.max(10, Math.min(13, outer * 0.07))}px ${FONT.body}`;
          ctx.fillText(phase === 'SPINNING' ? 'NO MORE BETS' : 'PLACE YOUR BETS', width / 2, readoutY);
        }

      },
    [phase, duration, reducedMotion]
  );

  const canvasRef = useCanvasRenderer(draw);

  const label =
    phase === 'RESULT' && pocket !== null
      ? `Roulette result: ${pocket} ${pocketColor(pocket).toLowerCase()}`
      : phase === 'SPINNING'
        ? 'Roulette wheel spinning'
        : 'European roulette wheel, awaiting bets';

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        display: 'block',
        width: '100%',
        maxWidth: size * 1.2,
        aspectRatio: '1 / 1',
        margin: '0 auto',
      }}
      role="img"
      aria-label={label}
    />
  );
}

function roundedPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string
): void {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function ring(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  stroke: string,
  lineWidth: number
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function wedge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  inner: number,
  outer: number,
  from: number,
  sweep: number,
  fill: string
): void {
  ctx.beginPath();
  ctx.arc(x, y, outer, from, from + sweep);
  ctx.arc(x, y, inner, from + sweep, from, true);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export default RouletteCanvas;
