'use client';

import { useEffect, useMemo, useRef } from 'react';

import {
  useCanvasRenderer,
  usePrefersReducedMotion,
  type CanvasFrame,
} from '@/lib/useCanvasRenderer';
import { roundedRect } from '@/lib/canvasShapes';
import { sfx } from '@/lib/sound';

import { drawStage } from './stage';
import { BOARD, FONT, GOLD, TABLES, alpha, neu, shade } from './three';

const THEME = TABLES.plinko;
const SLOT_WIN = '#22c55e';
const SLOT_LOSS = '#ef4444';

export interface PlinkoDrop {
  id: string;
  path: Array<'L' | 'R'>;
  bucket?: number;
  multiplier?: number;
}

export interface PlinkoCanvasProps {
  rows: number;
  multipliers: number[];
  drops: PlinkoDrop[];
  onDropComplete?: (drop: PlinkoDrop) => void;
  segmentMs?: number;
  height?: number;
  className?: string;
}

const LANDED_FLASH_MS = 700;
const PEG_R = 3;
const BALL_R = 6;
const SLOT_H = 36;
const MIN_SLOT_FONT = 8;

export function bucketOf(drop: PlinkoDrop): number {
  if (typeof drop.bucket === 'number') return drop.bucket;
  return drop.path.reduce((count, step) => count + (step === 'R' ? 1 : 0), 0);
}

interface DropRuntime {
  startedAt: number;
  completed: boolean;
}

export function PlinkoCanvas({
  rows,
  multipliers,
  drops,
  onDropComplete,
  segmentMs = 110,
  height = 420,
  className,
}: PlinkoCanvasProps) {
  const reducedMotion = usePrefersReducedMotion();

  const runtimeRef = useRef(new Map<string, DropRuntime>());
  const landedRef = useRef(new Map<number, number>());
  const onCompleteRef = useRef(onDropComplete);
  onCompleteRef.current = onDropComplete;
  // The last peg row each ball passed, so every bounce clicks once.
  const pegHitRef = useRef(new Map<string, number>());

  useEffect(() => {
    const runtime = runtimeRef.current;
    const seen = new Set(drops.map((d) => d.id));
    for (const drop of drops) {
      if (!runtime.has(drop.id)) {
        runtime.set(drop.id, { startedAt: performance.now(), completed: false });
      }
    }
    for (const id of [...runtime.keys()]) {
      if (!seen.has(id)) runtime.delete(id);
    }
  }, [drops]);

  const perSegment = reducedMotion ? 0 : Math.max(1, segmentMs);

  const draw = useMemo(
    () =>
      ({ ctx, width, height: h }: CanvasFrame) => {
        const bucketCount = rows + 1;
        const padX = 14;
        const topY = 24;
        const fieldH = Math.max(1, h - topY - SLOT_H - 20);
        const rowGap = fieldH / Math.max(1, rows);
        const spacing = Math.min(rowGap * 1.5, (width - padX * 2) / Math.max(1, bucketCount));
        const cx = width / 2;
        const slotY = topY + rows * rowGap + 12;

        const nodeX = (right: number, level: number) => cx + (right - level / 2) * spacing;
        const nodeY = (level: number) => topY + level * rowGap;

        // The city stage Coinflip, Dice and Limbo share, with the buckets
        // standing on its street line.
        drawStage(ctx, width, h, { floor: Math.min(1, (slotY + SLOT_H + 4) / h) });
        drawBoardPlate(ctx, {
          apexX: cx,
          topY: topY - rowGap * 0.7,
          topHalf: spacing * 0.9,
          bottomY: slotY - 6,
          bottomHalf: (bucketCount * spacing) / 2 + 6,
        });

        const now = performance.now();

        const pegs = new Path2D();
        for (let level = 0; level < rows; level += 1) {
          for (let j = 0; j <= level; j += 1) {
            const px = nodeX(j, level);
            const py = nodeY(level);
            pegs.moveTo(px + PEG_R, py);
            pegs.arc(px, py, PEG_R, 0, Math.PI * 2);
          }
        }
        neu(ctx, () => {
          ctx.fillStyle = shade(THEME.idle, 0.22);
          ctx.fill(pegs);
        }, 0.45);

        const slotW = spacing * 0.92;
        for (let b = 0; b < bucketCount; b += 1) {
          const multiplier = multipliers[b] ?? 0;
          // Two colours only: a bucket either pays back more than the stake
          // (green) or it does not (red), so the board reads at a glance.
          const colour = multiplier > 1 ? SLOT_WIN : SLOT_LOSS;
          const landedAt = landedRef.current.get(b);
          const flash = landedAt ? Math.max(0, 1 - (now - landedAt) / LANDED_FLASH_MS) : 0;

          const x = nodeX(b, rows) - slotW / 2;
          const y = slotY;

          roundedRect(ctx, x, y, slotW, SLOT_H, 5);
          ctx.fillStyle = alpha(colour, 0.22 + flash * 0.58);
          ctx.fill();
          ctx.strokeStyle = colour;
          ctx.lineWidth = 1 + flash;
          ctx.stroke();

          ctx.fillStyle = flash > 0.35 ? '#000000' : colour;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          // Shrink the face to fit rather than passing fillText a maxWidth,
          // which squashes the glyphs horizontally on the narrow 16-row slots.
          const avail = slotW - 4;
          let label = `${slotLabel(multiplier)}x`;
          let size = Math.min(17, slotW * 0.42);
          ctx.font = `800 ${size}px ${FONT.num}`;
          let measured = ctx.measureText(label).width;
          if (measured > avail) {
            size = Math.max(MIN_SLOT_FONT, (size * avail) / measured);
            ctx.font = `800 ${size}px ${FONT.num}`;
            measured = ctx.measureText(label).width;
            if (measured > avail) label = slotLabel(multiplier);
          }
          ctx.fillText(label, x + slotW / 2, y + SLOT_H / 2);
        }

        for (const drop of drops) {
          const runtime = runtimeRef.current.get(drop.id);
          if (!runtime) continue;

          const steps = drop.path.length;
          const elapsed = now - runtime.startedAt;
          const progress = perSegment === 0 ? steps : Math.min(steps, elapsed / perSegment);
          const segment = Math.floor(progress);
          const t = progress - segment;
          if (segment > 0 && pegHitRef.current.get(drop.id) !== segment) {
            pegHitRef.current.set(drop.id, segment);
            if (segment < steps) sfx('tick');
          }

          let right = 0;
          for (let i = 0; i < Math.min(segment, steps); i += 1) {
            if (drop.path[i] === 'R') right += 1;
          }

          let x: number;
          let y: number;
          if (segment >= steps) {
            x = nodeX(right, steps);
            y = nodeY(steps) - 4;
            if (!runtime.completed) {
              runtime.completed = true;
              pegHitRef.current.delete(drop.id);
              sfx('reelStop');
              landedRef.current.set(bucketOf(drop), now);
              onCompleteRef.current?.(drop);
            }
          } else {
            const goesRight = drop.path[segment] === 'R';
            const fromX = nodeX(right, segment);
            const toX = nodeX(right + (goesRight ? 1 : 0), segment + 1);
            const fromY = nodeY(segment);
            const toY = nodeY(segment + 1);
            const easeX = t * t * (3 - 2 * t);
            x = fromX + (toX - fromX) * easeX;
            y = fromY + (toY - fromY) * (t * t) - Math.sin(t * Math.PI) * rowGap * 0.14;
          }

          neu(ctx, () => {
            ctx.beginPath();
            ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
            ctx.fillStyle = GOLD;
            ctx.fill();
          }, 0.5);
        }

        for (const [bucket, at] of [...landedRef.current.entries()]) {
          if (now - at > LANDED_FLASH_MS) landedRef.current.delete(bucket);
        }

        if (multipliers.length !== bucketCount) {
          ctx.fillStyle = BOARD.dim;
          ctx.font = `600 11px ${FONT.body}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(
            `expected ${bucketCount} multipliers, got ${multipliers.length}`,
            10,
            8
          );
        }
      },
    [rows, multipliers, drops, perSegment]
  );

  const canvasRef = useCanvasRenderer(draw);

  const latest = drops[drops.length - 1];
  const label = latest
    ? `Plinko board, ${rows} rows. Latest ball landed in bucket ${bucketOf(latest)} paying ${
        latest.multiplier ?? multipliers[bucketOf(latest)] ?? 0
      }x`
    : `Plinko board with ${rows} rows and ${rows + 1} payout buckets`;

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: 'block', width: '100%', height }}
      role="img"
      aria-label={label}
    />
  );
}

// The board itself: a flat trapezoid in the Plinko table colour behind the
// peg pyramid, opaque enough that pegs and labels read over the skyline, with
// a thin rim in the table hue and a brighter cap along the top edge.
function drawBoardPlate(
  ctx: CanvasRenderingContext2D,
  g: { apexX: number; topY: number; topHalf: number; bottomY: number; bottomHalf: number }
): void {
  const plate = new Path2D();
  plate.moveTo(g.apexX - g.topHalf, g.topY);
  plate.lineTo(g.apexX + g.topHalf, g.topY);
  plate.lineTo(g.apexX + g.bottomHalf, g.bottomY);
  plate.lineTo(g.apexX - g.bottomHalf, g.bottomY);
  plate.closePath();

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = alpha(THEME.surface, 0.82);
  ctx.fill(plate);
  ctx.strokeStyle = alpha(THEME.hue, 0.38);
  ctx.lineWidth = 1.5;
  ctx.stroke(plate);
  ctx.strokeStyle = alpha(THEME.hue, 0.75);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(g.apexX - g.topHalf, g.topY);
  ctx.lineTo(g.apexX + g.topHalf, g.topY);
  ctx.stroke();
  ctx.restore();
}

function slotLabel(m: number): string {
  if (m >= 100) return String(Math.round(m));
  if (m >= 10) return String(Number(m.toFixed(1)));
  return String(Number(m.toFixed(2)));
}

export default PlinkoCanvas;
