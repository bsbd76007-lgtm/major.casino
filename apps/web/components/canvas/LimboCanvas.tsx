'use client';

import { useEffect, useMemo, useRef } from 'react';

import {
  useCanvasRenderer,
  usePrefersReducedMotion,
  type CanvasFrame,
} from '@/lib/useCanvasRenderer';

import { sfx } from '@/lib/sound';
import { drawStage } from './stage';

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

const ROLLOUT_MS = 1900;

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

export function LimboCanvas({
  target,
  round,
  onRollComplete,
  height = 300,
  className,
}: LimboCanvasProps) {
  const reducedMotion = usePrefersReducedMotion();

  const runRef = useRef<{
    id: string;
    startedAt: number;
    done: boolean;
    doneAt: number;
    tickAt: number;
  } | null>(null);
  const onCompleteRef = useRef(onRollComplete);
  onCompleteRef.current = onRollComplete;

  useEffect(() => {
    if (!round) {
      runRef.current = null;
      return;
    }
    if (runRef.current?.id === round.id) return;
    runRef.current = { id: round.id, startedAt: performance.now(), done: false, doneAt: 0, tickAt: 0 };
  }, [round]);

  const draw = useMemo(
    () =>
      ({ ctx, width, height: h }: CanvasFrame) => {
        drawStage(ctx, width, h);


        const achieved = round?.achievedMultiplier ?? 1;
        const run = runRef.current;

        let value = 1;
        if (run) {
          const t = reducedMotion ? 1 : Math.min(1, (performance.now() - run.startedAt) / ROLLOUT_MS);
          // Climbs fast, then creeps toward the final multiplier.
          const eased = 1 - Math.pow(1 - t, 5);
          value = Math.exp(Math.log(Math.max(achieved, 1.0001)) * eased);
          // The counter clicks as it climbs, pitch rising with the number on
          // screen and slowing as the count creeps in — it follows the
          // settled value, so it builds tension without implying anything.
          const now = performance.now();
          if (!reducedMotion && t < 1 && now - run.tickAt > 60 + t * 140) {
            run.tickAt = now;
            sfx('tick', 0.8 + Math.min(1.2, Math.log(value) / Math.log(10) * 0.4));
          }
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
        ctx.stroke(plate);
        ctx.restore();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.save();
        ctx.fillStyle = tint;
        ctx.font = `700 ${size}px ${FONT.num}`;
        ctx.fillText(`${formatMultiplier(value)}x`, width / 2, readoutY);
        ctx.restore();


        if (settled) {
          ctx.fillStyle = win ? POS : NEG;
          ctx.font = `800 13px ${FONT.body}`;
          ctx.fillText(win ? 'Target cleared' : 'Below target', width / 2, readoutY + size * 0.72);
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


export function formatMultiplier(n: number): string {
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return n.toFixed(2);
}

export default LimboCanvas;
