// An SVG string rasterised once to a canvas, so a game loop never pays for
// parsing it again. `canvas` stays null until the picture has loaded.
export interface Sprite {
  canvas: HTMLCanvasElement | null;
}

export function makeSprite(svg: string, width: number, height: number): Sprite {
  const sprite: Sprite = { canvas: null };
  if (typeof Image === 'undefined') return sprite;
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(image, 0, 0, width, height);
    sprite.canvas = canvas;
  };
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return sprite;
}
