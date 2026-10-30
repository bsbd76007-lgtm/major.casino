'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  useCanvasRenderer,
  usePrefersReducedMotion,
  type CanvasFrame,
} from '@/lib/useCanvasRenderer';

import {
  ACCENT_DEEP,
  BOARD,
  FONT,
  GOLD,
  NEG,
  ON_ACCENT,
  alpha,
  TABLES,
  shade,
} from './three';

const THEME = TABLES.mines;

export type MineTileState = 'idle' | 'safe' | 'mine' | 'hit';

export interface MinesCanvasProps {
  gridSize: number;
  columns?: number;
  revealed: number[];
  minePositions: number[];
  hitTile: number | null;
  interactive: boolean;
  onReveal(tile: number): void;
  ariaLabel?: string;
  height?: number;
  className?: string;
}

const PRESS_MS = 260;
const GAP_RATIO = 0.12;
const PAD = 16;

interface Cell {
  x: number;
  y: number;
  size: number;
}

interface FlatGrid {
  cellOf(tile: number): Cell;
  indexAt(point: { x: number; y: number }): number | null;
}

// A flat, square board centred in the canvas: every tile is the same size and
// there is no perspective, so hit-testing is plain rectangle arithmetic.
function makeFlatGrid(width: number, height: number, columns: number, rows: number): FlatGrid {
  const pitch = Math.min((width - PAD * 2) / columns, (height - PAD * 2) / rows);
  const gap = pitch * GAP_RATIO;
  const size = pitch - gap;
  const left = (width - pitch * columns + gap) / 2;
  const top = (height - pitch * rows + gap) / 2;
  return {
    cellOf(tile) {
      return {
        x: left + (tile % columns) * pitch,
        y: top + Math.floor(tile / columns) * pitch,
        size,
      };
    },
    indexAt({ x, y }) {
      const col = Math.floor((x - left) / pitch);
      const row = Math.floor((y - top) / pitch);
      if (col < 0 || col >= columns || row < 0 || row >= rows) return null;
      if (x - left - col * pitch > size || y - top - row * pitch > size) return null;
      return row * columns + col;
    },
  };
}
const FLASH_MS = 900;

export function MinesCanvas({
  gridSize,
  columns = 5,
  revealed,
  minePositions,
  hitTile,
  interactive,
  onReveal,
  ariaLabel = 'Mines board',
  height = 420,
  className,
}: MinesCanvasProps) {
  const reducedMotion = usePrefersReducedMotion();
  const rows = Math.max(1, Math.ceil(gridSize / columns));

  const [hovered, setHovered] = useState<number | null>(null);
  const gridRef = useRef<FlatGrid | null>(null);
  const turnedAtRef = useRef(new Map<number, number>());

  const revealedSet = useMemo(() => new Set(revealed), [revealed]);
  const mineSet = useMemo(() => new Set(minePositions), [minePositions]);

  const stateOf = useCallback(
    (tile: number): MineTileState => {
      if (hitTile === tile) return 'hit';
      if (mineSet.has(tile)) return 'mine';
      if (revealedSet.has(tile)) return 'safe';
      return 'idle';
    },
    [hitTile, mineSet, revealedSet]
  );

  useEffect(() => {
    const turned = turnedAtRef.current;
    const now = performance.now();
    for (let tile = 0; tile < gridSize; tile += 1) {
      const isOpen = stateOf(tile) !== 'idle';
      if (isOpen && !turned.has(tile)) turned.set(tile, now);
      if (!isOpen && turned.has(tile)) turned.delete(tile);
    }
  }, [gridSize, stateOf]);

  const draw = useMemo(
    () =>
      ({ ctx, width, height: h }: CanvasFrame) => {
        const grid = makeFlatGrid(width, h, columns, rows);
        gridRef.current = grid;

        const busted = hitTile !== null;
        ctx.fillStyle = THEME.surface;
        ctx.fillRect(0, 0, width, h);
        if (busted) {
          ctx.fillStyle = alpha(NEG, 0.05);
          ctx.fillRect(0, 0, width, h);
        }

        const now = performance.now();

        for (let tile = 0; tile < gridSize; tile += 1) {
          const state = stateOf(tile);
          const turnedAt = turnedAtRef.current.get(tile);
          const press = turnedAt
            ? reducedMotion
              ? 1
              : Math.min(1, (now - turnedAt) / PRESS_MS)
            : 0;
          const eased = 1 - Math.pow(1 - press, 3);

          const isHovered = hovered === tile && interactive && state === 'idle';
          const cell = grid.cellOf(tile);
          // A tile dips as it turns over and settles back; hover lifts it a touch.
          const dip = state === 'idle' ? (isHovered ? 1.04 : 1) : 0.9 + 0.1 * eased;
          const size = cell.size * dip;
          const x = cell.x + (cell.size - size) / 2;
          const y = cell.y + (cell.size - size) / 2;
          const radius = size * 0.16;

          ctx.beginPath();
          ctx.roundRect(x, y, size, size, radius);
          ctx.fillStyle = tileFill(state, isHovered);
          ctx.fill();
          ctx.strokeStyle = state === 'idle' ? THEME.line : 'rgba(255,255,255,.08)';
          ctx.lineWidth = 1;
          ctx.stroke();

          const cx = x + size / 2;
          const cy = y + size / 2;
          if (state === 'safe') {
            drawGem(ctx, cx, cy, size, eased);
          } else if (state === 'mine' || state === 'hit') {
            drawMine(ctx, cx, cy, size, state === 'hit', eased);
          }

          if (state === 'hit' && !reducedMotion) {
            const flash = Math.max(0, 1 - (now - (turnedAt ?? now)) / FLASH_MS);
            if (flash > 0) {
              ctx.beginPath();
              ctx.roundRect(x, y, size, size, radius);
              ctx.strokeStyle = alpha(NEG, 0.2 + flash * 0.7);
              ctx.lineWidth = 2.5;
              ctx.stroke();
            }
          }
        }

        if (!interactive && revealed.length === 0 && !busted) {
          ctx.fillStyle = alpha(THEME.surface, 0.72);
          ctx.fillRect(0, 0, width, h);
          ctx.fillStyle = BOARD.text;
          ctx.font = `600 14px ${FONT.body}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('Place a bet to open the board', width / 2, h / 2);
        }

      },
    [columns, rows, gridSize, stateOf, hovered, interactive, hitTile, revealed.length, reducedMotion]
  );

  const canvasRef = useCanvasRenderer(draw);

  const tileAt = (event: React.PointerEvent<HTMLCanvasElement>): number | null => {
    const canvas = canvasRef.current;
    const grid = gridRef.current;
    if (!canvas || !grid) return null;
    const rect = canvas.getBoundingClientRect();
    const tile = grid.indexAt({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
    return tile !== null && tile < gridSize ? tile : null;
  };

  const canReveal = (tile: number | null) =>
    tile !== null && interactive && stateOf(tile) === 'idle';

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        display: 'block',
        width: '100%',
        height,
        borderRadius: 12,
        cursor: canReveal(hovered) ? 'pointer' : 'default',
        touchAction: 'manipulation',
      }}
      role="img"
      aria-label={
        hitTile !== null
          ? `${ariaLabel}, round over on tile ${hitTile + 1}`
          : `${ariaLabel}, ${revealed.length} of ${gridSize} tiles revealed`
      }
      onPointerMove={(event) => setHovered(tileAt(event))}
      onPointerLeave={() => setHovered(null)}
      onPointerDown={(event) => {
        const tile = tileAt(event);
        if (canReveal(tile)) onReveal(tile as number);
      }}
    />
  );
}

function tileFill(state: MineTileState, hovered: boolean): string {
  switch (state) {
    case 'safe':
      return ACCENT_DEEP;
    case 'hit':
      return NEG;
    case 'mine':
      return shade(NEG, -0.45);
    default:
      return hovered ? shade(THEME.idle, 0.12) : THEME.idle;
  }
}

function drawGem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  grow: number
): void {
  const r = size * 0.26 * Math.max(0.2, grow);
  const top = { x: cx, y: cy - r };
  const right = { x: cx + r * 0.85, y: cy - r * 0.2 };
  const bottom = { x: cx, y: cy + r };
  const left = { x: cx - r * 0.85, y: cy - r * 0.2 };
  const facet = (points: Array<{ x: number; y: number }>, fill: string) => {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  facet([left, top, { x: cx, y: cy - r * 0.2 }], ON_ACCENT);
  facet([top, right, { x: cx, y: cy - r * 0.2 }], shade(ON_ACCENT, -0.12));
  facet([left, { x: cx, y: cy - r * 0.2 }, bottom], shade(ON_ACCENT, -0.2));
  facet([{ x: cx, y: cy - r * 0.2 }, right, bottom], shade(ON_ACCENT, -0.32));
}

function drawMine(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  hit: boolean,
  grow: number
): void {
  const r = Math.max(2, size * 0.17 * Math.max(0.2, grow));
  const base = hit ? GOLD : shade(THEME.surface, 0.3);

  if (hit) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2);
    ctx.fillStyle = alpha(GOLD, 0.16);
    ctx.fill();
  }

  ctx.strokeStyle = hit ? shade(GOLD, -0.2) : shade(THEME.idle, 0.25);
  ctx.lineWidth = Math.max(1.5, size * 0.03);
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r * 0.9, cy + Math.sin(angle) * r * 0.9);
    ctx.lineTo(cx + Math.cos(angle) * r * 1.45, cy + Math.sin(angle) * r * 1.45);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = base;
  ctx.fill();
}

export default MinesCanvas;
