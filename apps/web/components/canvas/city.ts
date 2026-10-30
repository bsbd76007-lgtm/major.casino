// "Major City": the night skyline behind Coinflip, Dice and Limbo. A rich
// downtown — towers with lit windows, the MAJOR sign on the tallest one, a
// diamond billboard, banknotes drifting over the roofs and supercars on the
// boulevard. Flat fills only, like every other canvas here; depth comes from
// stacking darker layers behind lighter ones, never from a gradient.

import { FONT } from './three';

export interface CityOptions {
  // Seconds, for the drifting notes, the traffic and window flicker.
  time: number;
  // Fraction of the height where the street begins.
  street?: number;
  // Draw the boulevard with its cars; a scene that puts its own floor there
  // can turn it off.
  traffic?: boolean;
  // 0–1, how far the skyline recedes behind whatever the game draws on top.
  dim?: number;
}

export const CITY = {
  sky: '#0a0f24',
  star: '#c9d4ff',
  moon: '#f4e7c1',
  far: '#121936',
  mid: '#19214a',
  near: '#212b5c',
  windowLit: '#f5d27a',
  windowWarm: '#ffb86b',
  windowOff: '#252e5e',
  sign: '#f5c542',
  signEdge: '#8a6a12',
  neonPink: '#ff4fa3',
  diamond: '#7fe3ff',
  diamondDeep: '#2a9fc4',
  note: '#3fbf6f',
  noteDeep: '#1f7a43',
  asphalt: '#17191f',
  curb: '#2b2f3a',
  lane: '#d9d9d9',
  carRed: '#e63946',
  carGold: '#d4a017',
  carBlack: '#0d0d10',
  headlight: '#fff4c2',
} as const;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Tower {
  x: number;
  w: number;
  h: number;
}

function skyline(width: number, base: number, seed: number, minH: number, maxH: number, minW: number, maxW: number): Tower[] {
  const rand = rng(seed);
  const towers: Tower[] = [];
  let x = -rand() * maxW;
  while (x < width) {
    const w = minW + rand() * (maxW - minW);
    const h = minH + rand() * (maxH - minH);
    towers.push({ x, w, h: Math.min(h, base - 4) });
    x += w + rand() * 6;
  }
  return towers;
}

function drawWindows(
  ctx: CanvasRenderingContext2D,
  tower: Tower,
  base: number,
  time: number,
  seed: number
) {
  const cell = Math.max(5, Math.min(9, tower.w / 4));
  const cols = Math.max(1, Math.floor((tower.w - 4) / cell));
  const rows = Math.max(1, Math.floor((tower.h - 8) / (cell * 1.3)));
  const rand = rng(seed);
  const winW = cell * 0.55;
  const winH = cell * 0.7;
  const left = tower.x + (tower.w - cols * cell) / 2 + (cell - winW) / 2;
  const top = base - tower.h + 6;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const roll = rand();
      // A few windows switch on and off slowly, as people come and go.
      const flicker = roll > 0.93 ? Math.sin(time * 0.6 + roll * 40) > 0 : roll > 0.42;
      ctx.fillStyle = flicker ? (roll > 0.8 ? CITY.windowWarm : CITY.windowLit) : CITY.windowOff;
      ctx.globalAlpha = flicker ? 0.85 : 1;
      ctx.fillRect(left + c * cell, top + r * cell * 1.3, winW, winH);
    }
  }
  ctx.globalAlpha = 1;
}

function drawDiamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.fillStyle = CITY.diamond;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - r * 0.35);
  ctx.lineTo(cx - r * 0.5, cy - r * 0.8);
  ctx.lineTo(cx + r * 0.5, cy - r * 0.8);
  ctx.lineTo(cx + r, cy - r * 0.35);
  ctx.lineTo(cx, cy + r);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CITY.diamondDeep;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - r * 0.35);
  ctx.lineTo(cx + r, cy - r * 0.35);
  ctx.lineTo(cx, cy + r);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.7;
  ctx.fillRect(cx - r * 0.35, cy - r * 0.7, r * 0.18, r * 0.3);
  ctx.globalAlpha = 1;
}

export function drawBanknote(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  angle: number
) {
  const h = w * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  // A note seen turning: its width foreshortens as it tumbles.
  ctx.scale(Math.max(0.15, Math.abs(Math.cos(angle * 1.7))), 1);
  ctx.fillStyle = CITY.note;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = CITY.noteDeep;
  ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
  ctx.fillStyle = CITY.note;
  ctx.beginPath();
  ctx.arc(0, 0, h * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CITY.noteDeep;
  ctx.font = `800 ${Math.round(h * 0.42)}px ${FONT.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', 0, h * 0.03);
  ctx.restore();
}

function drawSupercar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  body: string,
  dir: 1 | -1
) {
  const h = len * 0.26;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  // Low wedge body, a raked glasshouse, two wheels.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-len / 2, -h * 0.25);
  ctx.lineTo(-len * 0.42, -h * 0.75);
  ctx.lineTo(-len * 0.1, -h * 0.85);
  ctx.lineTo(len * 0.12, -h * 1.3);
  ctx.lineTo(len * 0.3, -h * 1.25);
  ctx.lineTo(len * 0.5, -h * 0.55);
  ctx.lineTo(len * 0.5, -h * 0.1);
  ctx.lineTo(-len / 2, -h * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#9fc6ff';
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(-len * 0.04, -h * 0.88);
  ctx.lineTo(len * 0.13, -h * 1.22);
  ctx.lineTo(len * 0.27, -h * 1.18);
  ctx.lineTo(len * 0.36, -h * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = CITY.carBlack;
  for (const wx of [-len * 0.3, len * 0.3]) {
    ctx.beginPath();
    ctx.arc(wx, -h * 0.1, h * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#8a8f9c';
  for (const wx of [-len * 0.3, len * 0.3]) {
    ctx.beginPath();
    ctx.arc(wx, -h * 0.1, h * 0.17, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = CITY.headlight;
  ctx.fillRect(len * 0.44, -h * 0.55, len * 0.06, h * 0.16);
  ctx.globalAlpha = 0.18;
  ctx.beginPath();
  ctx.moveTo(len * 0.5, -h * 0.5);
  ctx.lineTo(len * 1.1, -h * 0.9);
  ctx.lineTo(len * 1.1, 0);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ff2b2b';
  ctx.fillRect(-len * 0.5, -h * 0.5, len * 0.04, h * 0.14);
  ctx.restore();
}

// Paints the whole city from the sky down to the curb and returns the street
// line, so the caller can put its own floor or props on the boulevard.
export function drawCity(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  { time, street = 0.8, traffic = true, dim = 0 }: CityOptions
): { streetY: number } {
  const streetY = Math.round(height * street);

  ctx.fillStyle = CITY.sky;
  ctx.fillRect(0, 0, width, height);

  const stars = rng(7);
  for (let i = 0; i < 46; i += 1) {
    const sx = stars() * width;
    const sy = stars() * streetY * 0.55;
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * (0.5 + stars()) + i));
    ctx.globalAlpha = twinkle * 0.8;
    ctx.fillStyle = CITY.star;
    ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
  }
  ctx.globalAlpha = 1;

  const moonR = Math.min(width, height) * 0.06;
  const moonX = width * 0.86;
  const moonY = height * 0.15;
  ctx.fillStyle = CITY.moon;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CITY.sky;
  ctx.beginPath();
  ctx.arc(moonX + moonR * 0.45, moonY - moonR * 0.25, moonR * 0.85, 0, Math.PI * 2);
  ctx.fill();

  const scale = Math.max(0.6, Math.min(1.4, width / 640));

  for (const tower of skyline(width, streetY, 11, height * 0.22, height * 0.5, 26 * scale, 54 * scale)) {
    ctx.fillStyle = CITY.far;
    ctx.fillRect(tower.x, streetY - tower.h, tower.w, tower.h);
  }

  const mids = skyline(width, streetY, 23, height * 0.16, height * 0.38, 22 * scale, 46 * scale);
  mids.forEach((tower, i) => {
    ctx.fillStyle = CITY.mid;
    ctx.fillRect(tower.x, streetY - tower.h, tower.w, tower.h);
    drawWindows(ctx, tower, streetY, time, 100 + i);
  });

  // Banknotes drift across the sky above the roofs.
  const notes = rng(41);
  for (let i = 0; i < 9; i += 1) {
    const speed = 8 + notes() * 14;
    const span = width + 120;
    const nx = ((notes() * span + time * speed) % span) - 60;
    const ny = height * (0.12 + notes() * 0.35) + Math.sin(time * 0.9 + i) * 8;
    drawBanknote(ctx, nx, ny, (16 + notes() * 10) * scale, time * (0.4 + notes() * 0.5) + i);
  }

  // The near row carries the landmarks: the MAJOR tower and the diamond sign.
  const nears = skyline(width, streetY, 57, height * 0.1, height * 0.26, 30 * scale, 62 * scale);
  nears.forEach((tower, i) => {
    ctx.fillStyle = CITY.near;
    ctx.fillRect(tower.x, streetY - tower.h, tower.w, tower.h);
    drawWindows(ctx, tower, streetY, time, 300 + i);
  });

  const hqW = 70 * scale;
  const hqH = height * 0.58;
  const hqX = width * 0.2 - hqW / 2;
  ctx.fillStyle = CITY.near;
  ctx.fillRect(hqX, streetY - hqH, hqW, hqH);
  ctx.fillRect(hqX + hqW * 0.42, streetY - hqH - 18 * scale, hqW * 0.16, 18 * scale);
  ctx.fillStyle = '#ff3b3b';
  if (Math.sin(time * 3) > 0) ctx.fillRect(hqX + hqW * 0.47, streetY - hqH - 22 * scale, hqW * 0.06, 4);
  drawWindows(ctx, { x: hqX, w: hqW, h: hqH - 34 * scale }, streetY, time, 999);

  // The sign: a gold plate with the name lit across it.
  const signW = hqW * 1.5;
  const signH = 24 * scale;
  const signX = hqX + hqW / 2 - signW / 2;
  const signY = streetY - hqH + 6 * scale;
  ctx.fillStyle = CITY.signEdge;
  ctx.fillRect(signX - 2, signY - 2, signW + 4, signH + 4);
  ctx.fillStyle = '#1a1405';
  ctx.fillRect(signX, signY, signW, signH);
  const glow = 0.75 + 0.25 * Math.sin(time * 2.2);
  ctx.globalAlpha = glow;
  ctx.fillStyle = CITY.sign;
  ctx.font = `800 ${Math.round(signH * 0.62)}px ${FONT.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MAJOR', signX + signW / 2, signY + signH / 2 + 1);
  ctx.globalAlpha = 1;

  // Jeweller's billboard on a roof to the right.
  const boardW = 66 * scale;
  const boardH = 36 * scale;
  const boardX = width * 0.66;
  const boardY = streetY - height * 0.3 - boardH;
  ctx.fillStyle = CITY.near;
  ctx.fillRect(boardX + boardW * 0.2, boardY + boardH, 3, height * 0.3);
  ctx.fillRect(boardX + boardW * 0.8 - 3, boardY + boardH, 3, height * 0.3);
  ctx.fillStyle = CITY.neonPink;
  ctx.fillRect(boardX - 2, boardY - 2, boardW + 4, boardH + 4);
  ctx.fillStyle = '#1a0b1f';
  ctx.fillRect(boardX, boardY, boardW, boardH);
  drawDiamond(ctx, boardX + boardH * 0.55, boardY + boardH * 0.45, boardH * 0.32);
  ctx.fillStyle = '#ffd1e8';
  ctx.font = `700 ${Math.round(boardH * 0.24)}px ${FONT.body}`;
  ctx.textAlign = 'left';
  ctx.fillText('JEWELS', boardX + boardH * 1.05, boardY + boardH * 0.38);
  ctx.fillStyle = CITY.sign;
  ctx.fillText('24K', boardX + boardH * 1.05, boardY + boardH * 0.7);

  // Boulevard.
  ctx.fillStyle = CITY.curb;
  ctx.fillRect(0, streetY, width, 4);
  ctx.fillStyle = CITY.asphalt;
  ctx.fillRect(0, streetY + 4, width, height - streetY - 4);
  if (traffic) {
    const laneY = streetY + (height - streetY) * 0.55;
    ctx.fillStyle = CITY.lane;
    ctx.globalAlpha = 0.35;
    const dash = 26 * scale;
    for (let x = -((time * 40) % (dash * 2)); x < width; x += dash * 2) {
      ctx.fillRect(x, laneY, dash, 2);
    }
    ctx.globalAlpha = 1;
    const carLen = 74 * scale;
    const loop = width + carLen * 3;
    const carA = ((time * 70) % loop) - carLen * 1.5;
    const carB = width - (((time * 52 + loop * 0.5) % loop) - carLen * 1.5);
    drawSupercar(ctx, carB, streetY + (height - streetY) * 0.42, carLen * 0.9, CITY.carGold, -1);
    drawSupercar(ctx, carA, streetY + (height - streetY) * 0.85, carLen, CITY.carRed, 1);
  }

  if (dim > 0) {
    ctx.globalAlpha = dim;
    ctx.fillStyle = CITY.sky;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }

  return { streetY };
}

// Fractures in the asphalt where something heavy hit: jagged lines run out
// from the impact as `progress` goes 0 → 1.
export function drawCracks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  progress: number,
  colour: string,
  seed = 3
) {
  const rand = rng(seed);
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const arms = 9;
  for (let i = 0; i < arms; i += 1) {
    const base = (i / arms) * Math.PI * 2 + rand() * 0.4;
    const reach = size * (0.55 + rand() * 0.6) * progress;
    ctx.lineWidth = Math.max(1, size * 0.035 * (1 - i / (arms * 2)));
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    let px = cx;
    let py = cy;
    const segments = 4;
    for (let s = 1; s <= segments; s += 1) {
      const dist = (reach * s) / segments;
      const wobble = (rand() - 0.5) * 0.7;
      px = cx + Math.cos(base + wobble) * dist;
      // The road is seen at an angle, so cracks spread flatter than they run.
      py = cy + Math.sin(base + wobble) * dist * 0.38;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
    if (rand() > 0.4) {
      const branch = base + (rand() > 0.5 ? 0.6 : -0.6);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(branch) * reach * 0.3, py + Math.sin(branch) * reach * 0.3 * 0.38);
      ctx.stroke();
    }
  }
  ctx.restore();
}
