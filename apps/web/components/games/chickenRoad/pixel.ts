import { PIXEL_SIZE } from './config';

export const PAL = {
  skyFar: '#9fd3e8',
  skyMid: '#7fbcd9',
  skyNear: '#63a3c7',

  grassNear: '#4f9445',
  grassMid: '#5ea54e',
  grassFar: '#7bbb62',
  grassHaze: '#9ccb7e',

  roadNear: '#3a3f52',
  roadMid: '#464c61',
  roadFar: '#565d74',
  roadHaze: '#6b7389',
  roadBand: '#414759',

  paint: '#eef3f7',
  paintDim: '#c3ccd6',
  edgeLine: '#e8b74a',

  kerbTop: '#c2c8d2',
  kerbFace: '#8d94a1',
  kerbDark: '#6d7482',

  coverRim: '#5b6474',
  coverFace: '#3d4453',
  coverDeep: '#2b313d',
  coverLive: '#c9992f',
  coverLiveRim: '#f0c14b',
  coverDone: '#3c5a49',

  comb: '#e0454b',

  shadow: 'rgba(10,14,22,.34)',
  shadowSoft: 'rgba(10,14,22,.18)',
  night: '#1b2130',
} as const;

export const CAR_PALETTES = [
  { roof: '#f2706f', shell: '#d93f47', side: '#a6272f', dark: '#7c1b22' },
  { roof: '#63b0f5', shell: '#2f7fd4', side: '#1f5ca3', dark: '#153f73' },
  { roof: '#ffd15c', shell: '#f0a91f', side: '#c07d0d', dark: '#8c5a08' },
  { roof: '#7fd9a8', shell: '#3aa873', side: '#247a52', dark: '#17573a' },
  { roof: '#f6f8fb', shell: '#cdd5e0', side: '#9ba5b5', dark: '#6f7684' },
  { roof: '#c39bf0', shell: '#8c5cd0', side: '#6a3fa8', dark: '#4a2a78' },
] as const;

export type CarPalette = (typeof CAR_PALETTES)[number];

export const snap = (n: number): number =>
  PIXEL_SIZE > 1 ? Math.round(n / PIXEL_SIZE) * PIXEL_SIZE : n;

export function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string
): void {
  const x0 = snap(x);
  const y0 = snap(y);
  const x1 = Math.max(x0 + PIXEL_SIZE, snap(x + w));
  const y1 = Math.max(y0 + PIXEL_SIZE, snap(y + h));
  ctx.fillStyle = fill;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
}

export function pxQuad(
  ctx: CanvasRenderingContext2D,
  pts: ReadonlyArray<{ x: number; y: number }>,
  fill: string
): void {
  ctx.beginPath();
  ctx.moveTo(snap(pts[0].x), snap(pts[0].y));
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(snap(pts[i].x), snap(pts[i].y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
