'use client';

import { useCallback, useMemo, useRef, useState } from 'react';

import { useCanvasRenderer, type CanvasFrame } from '@/lib/useCanvasRenderer';

import { FONT } from './three';

export type KenoTileState = 'idle' | 'picked' | 'drawn' | 'hit';

export interface KenoCanvasProps {
  tileCount: number;
  columns?: number;
  picks: number[];
  drawn: number[];
  interactive: boolean;
  onToggle(tile: number): void;
  ariaLabel?: string;
  height?: number;
  className?: string;
}

// A flat board: square tiles in one plane, each state a single colour.
const SURFACE = '#111216';
const TILE = {
  idle: '#1c1d23',
  hover: '#26272f',
  picked: '#1f57d6',
  drawn: '#2b2c34',
  hit: '#22c55e',
} as const;
const LABEL = {
  idle: '#c9ccd6',
  picked: '#ffffff',
  drawn: '#6a6a76',
  hit: '#052e16',
} as const;
const PAD = 16;
const GAP_RATIO = 0.12;

function makeGrid(width: number, height: number, columns: number, rows: number) {
  const pitch = Math.min((width - PAD * 2) / columns, (height - PAD * 2) / rows);
  const gap = pitch * GAP_RATIO;
  const size = pitch - gap;
  const left = (width - pitch * columns + gap) / 2;
  const top = (height - pitch * rows + gap) / 2;
  return {
    size,
    cellOf: (tile: number) => ({
      x: left + (tile % columns) * pitch,
      y: top + Math.floor(tile / columns) * pitch,
    }),
    indexAt: ({ x, y }: { x: number; y: number }) => {
      const col = Math.floor((x - left) / pitch);
      const row = Math.floor((y - top) / pitch);
      if (col < 0 || col >= columns || row < 0 || row >= rows) return null;
      if (x - left - col * pitch > size || y - top - row * pitch > size) return null;
      return row * columns + col;
    },
  };
}

export function KenoCanvas({
  tileCount,
  columns = 8,
  picks,
  drawn,
  interactive,
  onToggle,
  ariaLabel = 'Keno board',
  height = 400,
  className,
}: KenoCanvasProps) {
  const rows = Math.max(1, Math.ceil(tileCount / columns));

  const [hovered, setHovered] = useState<number | null>(null);
  const gridRef = useRef<ReturnType<typeof makeGrid> | null>(null);

  const pickSet = useMemo(() => new Set(picks), [picks]);
  const drawnSet = useMemo(() => new Set(drawn), [drawn]);

  const stateOf = useCallback(
    (tile: number): KenoTileState => {
      const isDrawn = drawnSet.has(tile);
      const isPicked = pickSet.has(tile);
      if (isDrawn && isPicked) return 'hit';
      if (isDrawn) return 'drawn';
      if (isPicked) return 'picked';
      return 'idle';
    },
    [drawnSet, pickSet]
  );

  const draw = useMemo(
    () =>
      ({ ctx, width, height: h }: CanvasFrame) => {
        const grid = makeGrid(width, h, columns, rows);
        gridRef.current = grid;

        ctx.fillStyle = SURFACE;
        ctx.fillRect(0, 0, width, h);

        const label = Math.max(10, Math.min(16, grid.size * 0.34));
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let tile = 0; tile < tileCount; tile += 1) {
          const state = stateOf(tile);
          const { x, y } = grid.cellOf(tile);
          const isHovered = hovered === tile && interactive && state === 'idle';
          ctx.beginPath();
          ctx.roundRect(x, y, grid.size, grid.size, grid.size * 0.14);
          ctx.fillStyle = isHovered ? TILE.hover : TILE[state];
          ctx.fill();
          ctx.fillStyle = LABEL[state];
          ctx.font = `${state === 'idle' ? 600 : 700} ${label}px ${FONT.num}`;
          ctx.fillText(String(tile + 1), x + grid.size / 2, y + grid.size / 2 + 1);
        }

        if (picks.length === 0 && drawn.length === 0) {
          ctx.fillStyle = 'rgba(17, 18, 22, .78)';
          ctx.fillRect(0, h / 2 - 18, width, 36);
          ctx.fillStyle = '#9b9ba6';
          ctx.font = `600 13px ${FONT.body}`;
          ctx.fillText('Pick your numbers', width / 2, h / 2);
        }
      },
    [columns, rows, tileCount, stateOf, hovered, interactive, picks.length, drawn.length]
  );

  const canvasRef = useCanvasRenderer(draw);

  const tileAt = (event: React.PointerEvent<HTMLCanvasElement>): number | null => {
    const canvas = canvasRef.current;
    const grid = gridRef.current;
    if (!canvas || !grid) return null;
    const rect = canvas.getBoundingClientRect();
    const tile = grid.indexAt({ x: event.clientX - rect.left, y: event.clientY - rect.top });
    return tile !== null && tile < tileCount ? tile : null;
  };

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        display: 'block',
        width: '100%',
        height,
        borderRadius: 12,
        cursor: interactive && hovered !== null ? 'pointer' : 'default',
        touchAction: 'manipulation',
      }}
      role="img"
      aria-label={`${ariaLabel}, ${tileCount} tiles, ${picks.length} picked${
        drawn.length > 0 ? `, ${drawn.length} drawn` : ''
      }`}
      onPointerMove={(event) => setHovered(tileAt(event))}
      onPointerLeave={() => setHovered(null)}
      onPointerDown={(event) => {
        if (!interactive) return;
        const tile = tileAt(event);
        if (tile !== null) onToggle(tile);
      }}
    />
  );
}

export default KenoCanvas;
