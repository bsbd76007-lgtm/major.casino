// The backdrop shared by Coinflip, Dice and Limbo: Major City at dusk, dimmed so
// the game stays the brightest thing on screen, standing on a flat floor band.
// Until the picture loads the stage is one flat surface.

export const STAGE = {
  surface: '#0c0d1c',
  dim: 'rgba(9, 10, 24, .54)',
  floor: '#0d0e1a',
  floorEdge: 'rgba(240, 203, 133, .55)',
} as const;

const CITY = { src: '/art/major-city.svg', width: 1600, height: 640, ground: 560 } as const;

// Rasterised once: redrawing the SVG itself every frame is slow in Safari.
let city: HTMLCanvasElement | null = null;
let cityRequested = false;

function loadCity(): void {
  if (cityRequested) return;
  cityRequested = true;
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = CITY.width;
    canvas.height = CITY.height;
    canvas.getContext('2d')?.drawImage(image, 0, 0, CITY.width, CITY.height);
    city = canvas;
  };
  image.src = CITY.src;
}

export interface StageOptions {
  // Fraction of the height where a floor band starts; omit for none.
  floor?: number;
}

export function drawStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  { floor }: StageOptions = {}
): { floorY: number } {
  loadCity();
  const floorY = floor === undefined ? height : Math.round(height * floor);

  ctx.fillStyle = STAGE.surface;
  ctx.fillRect(0, 0, width, height);

  if (city) {
    // With a floor the skyline's street line sits on it; without one the whole
    // picture covers the canvas.
    const scale =
      floor === undefined
        ? Math.max(width / CITY.width, height / CITY.height)
        : Math.max(width / CITY.width, floorY / CITY.ground);
    const y = floor === undefined ? height - CITY.height * scale : floorY - CITY.ground * scale;
    ctx.drawImage(city, (width - CITY.width * scale) / 2, y, CITY.width * scale, CITY.height * scale);
    ctx.fillStyle = STAGE.dim;
    ctx.fillRect(0, 0, width, floorY);
  }

  if (floor !== undefined) {
    ctx.fillStyle = STAGE.floor;
    ctx.fillRect(0, floorY, width, height - floorY);
    ctx.fillStyle = STAGE.floorEdge;
    ctx.fillRect(0, floorY, width, 1);
  }
  return { floorY };
}
