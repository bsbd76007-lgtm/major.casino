// The quiet backdrop shared by Coinflip, Dice and Limbo: one flat surface, a
// fine dot grid and a faint ring emblem behind the play area. Flat fills
// only, and low contrast on purpose — the game sits on it, not in it.

export const STAGE = {
  surface: '#111216',
  dot: 'rgba(255, 255, 255, .055)',
  ring: 'rgba(255, 255, 255, .045)',
  floor: '#16171c',
  floorEdge: 'rgba(255, 255, 255, .09)',
} as const;

const DOT_GAP = 18;

export interface StageOptions {
  // Fraction of the height where a floor band starts; omit for none.
  floor?: number;
  // Centre of the ring emblem, as fractions of the canvas.
  emblem?: { x: number; y: number };
}

export function drawStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  { floor, emblem = { x: 0.5, y: 0.45 } }: StageOptions = {}
): { floorY: number } {
  ctx.fillStyle = STAGE.surface;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = STAGE.dot;
  for (let y = DOT_GAP / 2; y < height; y += DOT_GAP) {
    for (let x = DOT_GAP / 2; x < width; x += DOT_GAP) ctx.fillRect(x, y, 1.5, 1.5);
  }

  const cx = width * emblem.x;
  const cy = height * emblem.y;
  const base = Math.min(width, height) * 0.22;
  ctx.strokeStyle = STAGE.ring;
  ctx.lineWidth = 1.5;
  for (const k of [1, 1.6, 2.3]) {
    ctx.beginPath();
    ctx.arc(cx, cy, base * k, 0, Math.PI * 2);
    ctx.stroke();
  }

  const floorY = floor === undefined ? height : Math.round(height * floor);
  if (floor !== undefined) {
    ctx.fillStyle = STAGE.floor;
    ctx.fillRect(0, floorY, width, height - floorY);
    ctx.fillStyle = STAGE.floorEdge;
    ctx.fillRect(0, floorY, width, 1);
  }
  return { floorY };
}
