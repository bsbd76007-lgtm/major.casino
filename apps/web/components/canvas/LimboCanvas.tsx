'use client';

import { useEffect, useMemo, useRef } from 'react';

import {
  useCanvasRenderer,
  usePrefersReducedMotion,
  type CanvasFrame,
} from '@/lib/useCanvasRenderer';

import { drawCity } from './city';

import {
  BOARD,
  FONT,
  GOLD,
  NEG,
  POS,
  TABLES,
  alpha,
  neu,
  neuInset,
  roundRectPath,
  shade,
} from './three';

const THEME = TABLES.limbo;

export interface LimboRound {
  id: string;
  achievedMultiplier: number;
  win: boolean;
}

export interface LimboCanvasProps {
  target: number;
  round: LimboRound | null;
  onRollComplete?: () => void;
  height?: number;
  className?: string;
}

const ROLLOUT_MS = 850;
const BURST_MS = 1000;

// The readout, bar and sparks take the colour of the band the multiplier is
// in, so a roll visibly climbs the ladder as it counts up.
const TIERS: ReadonlyArray<{ from: number; colour: string }> = [
  { from: 1, colour: '#38c6f0' },
  { from: 2, colour: '#4f8cff' },
  { from: 5, colour: '#9a7bff' },
  { from: 10, colour: '#e05cc0' },
  { from: 50, colour: '#ff9a4a' },
  { from: 100, colour: GOLD },
];

function tierColour(m: number): string {
  let colour = TIERS[0].colour;
  for (const tier of TIERS) if (m >= tier.from) colour = tier.colour;
  return colour;
}

interface Spark {
  x: number;
  y: number;
  r: number;
  speed: number;
  colour: string;
}

const SPARKS: readonly Spark[] = Array.from({ length: 34 }, (_, i) => ({
  x: ((i * 0.618034) % 1 + 1) % 1,
  y: ((i * 0.381966 + 0.13) % 1 + 1) % 1,
  r: 1 + ((i * 7) % 4) * 0.5,
  speed: 0.012 + ((i * 13) % 7) * 0.004,
  colour: TIERS[i % TIERS.length].colour,
}));

export function LimboCanvas({
  target,
  round,
  onRollComplete,
  height = 300,
  className,
}: LimboCanvasProps) {
  const reducedMotion = usePrefersReducedMotion();

  const runRef = useRef<{ id: string; startedAt: number; done: boolean; doneAt: number } | null>(
    null
  );
  const onCompleteRef = useRef(onRollComplete);
  onCompleteRef.current = onRollComplete;

  useEffect(() => {
    if (!round) {
      runRef.current = null;
      return;
    }
    if (runRef.current?.id === round.id) return;
    runRef.current = { id: round.id, startedAt: performance.now(), done: false, doneAt: 0 };
  }, [round]);

  const draw = useMemo(
    () =>
      ({ ctx, width, height: h, time }: CanvasFrame) => {
        drawCity(ctx, width, h, { time: time / 1000, street: 0.9, dim: 0.28 });

        const drift = reducedMotion ? 0 : time / 1000;
        for (const spark of SPARKS) {
          const y = (((spark.y - drift * spark.speed) % 1) + 1) % 1;
          ctx.beginPath();
          ctx.arc(spark.x * width, y * h, spark.r, 0, Math.PI * 2);
          ctx.fillStyle = alpha(spark.colour, 0.35);
          ctx.fill();
        }

        const achieved = round?.achievedMultiplier ?? 1;
        const run = runRef.current;

        let value = 1;
        if (run) {
          const t = reducedMotion ? 1 : Math.min(1, (performance.now() - run.startedAt) / ROLLOUT_MS);
          const eased = 1 - Math.pow(1 - t, 3);
          value = Math.exp(Math.log(Math.max(achieved, 1.0001)) * eased);
          if (t >= 1 && !run.done) {
            run.done = true;
            run.doneAt = performance.now();
            onCompleteRef.current?.();
          }
        }

        const settled = run?.done === true;
        const win = settled ? round?.win === true : null;
        const colour = tierColour(value);
        const tint = win === false ? NEG : run ? colour : BOARD.text;
        const ring = win === false ? NEG : colour;

        const readoutY = h * 0.4;
        const size = Math.min(72, width * 0.17);
        const plateW = Math.min(width - 32, size * 5.2);
        const plateH = size * (settled ? 2 : 1.5);
        const plateTop = readoutY - size * 0.75;
        const plate = roundRectPath(width / 2 - plateW / 2, plateTop, plateW, plateH, 18);
        neu(ctx, () => {
          ctx.fillStyle = THEME.surface;
          ctx.fill(plate);
        }, 1.2);
        ctx.save();
        ctx.strokeStyle = alpha(ring, run ? 0.9 : 0.35);
        ctx.lineWidth = 2;
        ctx.shadowColor = ring;
        ctx.shadowBlur = run ? 16 : 0;
        ctx.stroke(plate);
        ctx.restore();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.save();
        ctx.fillStyle = tint;
        ctx.shadowColor = tint;
        ctx.shadowBlur = run ? 18 : 0;
        ctx.font = `700 ${size}px ${FONT.num}`;
        ctx.fillText(`${formatMultiplier(value)}x`, width / 2, readoutY);
        ctx.restore();

        if (win === true && run && !reducedMotion) {
          drawBurst(ctx, width / 2, readoutY, performance.now() - run.doneAt, plateW);
        }

        if (settled && run && !reducedMotion) {
          const age = (performance.now() - run.doneAt) / 1200;
          if (age < 1) {
            ctx.fillStyle = alpha(win ? '#22c55e' : '#ef4444', 0.2 * (1 - age));
            ctx.fillRect(0, 0, width, h);
          }
        }

        if (settled) {
          ctx.fillStyle = win ? POS : NEG;
          ctx.font = `800 13px ${FONT.body}`;
          ctx.fillText(win ? 'TARGET CLEARED' : 'BELOW TARGET', width / 2, readoutY + size * 0.72);
        }

        const pad = Math.min(width * 0.1, 52);

        // A glass lift climbs the side of the tower as the multiplier counts
        // up; the gold floor at the top is the target.
        {
          const shaftX = width - pad / 2;
          const shaftW = Math.max(12, pad * 0.38);
          const top = h * 0.1;
          const bottom = h * 0.72;
          const climb = Math.min(1, Math.log(Math.max(value, 1)) / Math.log(Math.max(target, 1.0001)));
          ctx.fillStyle = 'rgba(7, 9, 20, .7)';
          ctx.fillRect(shaftX - shaftW / 2, top, shaftW, bottom - top);
          ctx.fillStyle = alpha(GOLD, 0.9);
          ctx.fillRect(shaftX - shaftW / 2 - 4, top - 2, shaftW + 8, 3);
          const carH = shaftW * 1.2;
          const sag = win === false && run && !reducedMotion
            ? Math.min(1, (performance.now() - run.doneAt) / 400) * carH * 0.6
            : 0;
          const carY = bottom - carH - climb * (bottom - top - carH) + sag;
          ctx.fillStyle = win === false ? NEG : win ? '#22c55e' : colour;
          ctx.fillRect(shaftX - shaftW / 2 + 2, carY, shaftW - 4, carH);
          ctx.fillStyle = 'rgba(255,255,255,.55)';
          ctx.fillRect(shaftX - shaftW / 2 + 4, carY + 3, shaftW - 8, carH * 0.35);
        }

        const left = pad;
        const span = width - pad * 2;
        const barY = h * 0.78;
        const barH = 12;
        const logTarget = Math.log(Math.max(target, 1.0001));
        const progress = Math.min(1.12, Math.log(Math.max(value, 1)) / logTarget);

        const bar = roundRectPath(left, barY, span, barH, barH / 2);
        neuInset(ctx, bar, shade(THEME.surface, -0.18), 0.5);

        const xAt = (m: number) => left + span * Math.min(1, Math.log(Math.max(m, 1)) / logTarget);
        ctx.save();
        ctx.clip(bar);
        for (let i = 0; i < TIERS.length; i += 1) {
          const from = TIERS[i].from;
          if (from >= target) break;
          const to = Math.min(target, TIERS[i + 1]?.from ?? Infinity);
          ctx.fillStyle = alpha(TIERS[i].colour, 0.16);
          ctx.fillRect(xAt(from), barY, xAt(to) - xAt(from), barH);
        }
        if (progress > 0) {
          ctx.fillStyle = win === false ? NEG : colour;
          ctx.fillRect(left, barY, span * Math.min(1, progress), barH);
        }
        ctx.restore();

        const targetX = left + span;
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.round(targetX) + 0.5, barY - 7);
        ctx.lineTo(Math.round(targetX) + 0.5, barY + barH + 7);
        ctx.stroke();

        ctx.font = `600 11px ${FONT.num}`;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.fillStyle = BOARD.dim;
        ctx.fillText('1.00x', left, barY + barH + 10);
        ctx.textAlign = 'right';
        ctx.fillStyle = alpha(GOLD, 0.9);
        ctx.fillText(`${formatMultiplier(target)}x`, targetX, barY + barH + 10);

      },
    [target, round, reducedMotion]
  );

  const canvasRef = useCanvasRenderer(draw);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: 'block', width: '100%', height }}
      role="img"
      aria-label={
        round
          ? `Limbo. Rolled ${formatMultiplier(round.achievedMultiplier)}x against a target of ${formatMultiplier(target)}x`
          : `Limbo. Target ${formatMultiplier(target)}x`
      }
    />
  );
}

function drawBurst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  age: number,
  reach: number
): void {
  if (age >= BURST_MS) return;
  const k = age / BURST_MS;
  const eased = 1 - Math.pow(1 - k, 3);
  for (let i = 0; i < 28; i += 1) {
    const angle = i * 2.39996;
    const distance = (0.25 + ((i * 37) % 10) / 20) * reach * 0.6 * eased;
    ctx.beginPath();
    ctx.arc(
      cx + Math.cos(angle) * distance,
      cy + Math.sin(angle) * distance * 0.6 + k * k * 18,
      (2 + (i % 3)) * (1 - k * 0.6),
      0,
      Math.PI * 2
    );
    ctx.fillStyle = alpha(TIERS[i % TIERS.length].colour, 1 - k);
    ctx.fill();
  }
}

function formatMultiplier(n: number): string {
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return n.toFixed(2);
}

export default LimboCanvas;
