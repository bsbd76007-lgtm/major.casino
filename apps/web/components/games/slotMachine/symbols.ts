import { SLOTS_SYMBOLS, SLOTS_WEIGHTS, type SlotSymbol } from '@major/shared';

import { STRIP_LENGTH } from './choreography';

// Canvas reads the page's webfonts, so the high symbols set in the brand faces.
export const SLOT_FONT = {
  display: "'Unbounded', 'Manrope', ui-sans-serif, system-ui, sans-serif",
  num: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;

const GOLD = '#e0b055';
const GOLD_SOFT = '#f0cb85';
const GOLD_DEEP = '#b8862f';
const INK = '#141419';

export const SYMBOL_COLOURS: Record<SlotSymbol, { body: string; edge: string; glow: string }> = {
  CHERRY: { body: '#e5484d', edge: '#7f1d1d', glow: '#d69199' },
  LEMON: { body: '#e0b055', edge: '#854d0e', glow: '#fde68a' },
  ORANGE: { body: '#fb923c', edge: '#7c2d12', glow: '#fed7aa' },
  PLUM: { body: '#a855f7', edge: '#4c1d95', glow: '#e9d5ff' },
  BELL: { body: '#fbbf24', edge: '#78350f', glow: '#fef3c7' },
  BAR: { body: '#1a1f2a', edge: GOLD, glow: GOLD_SOFT },
  SEVEN: { body: '#e5484d', edge: GOLD, glow: '#ff9b9e' },
  WILD: { body: GOLD, edge: GOLD_DEEP, glow: GOLD_SOFT },
};

export const WEIGHT_TOTAL = SLOTS_SYMBOLS.reduce((sum, s) => sum + SLOTS_WEIGHTS[s], 0);

export function decorativeSymbol(): SlotSymbol {
  let roll = Math.random() * WEIGHT_TOTAL;
  for (const symbol of SLOTS_SYMBOLS) {
    roll -= SLOTS_WEIGHTS[symbol];
    if (roll <= 0) return symbol;
  }
  return SLOTS_SYMBOLS[SLOTS_SYMBOLS.length - 1];
}

export function makeStrip(): SlotSymbol[] {
  return Array.from({ length: STRIP_LENGTH }, decorativeSymbol);
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawSymbol(
  ctx: CanvasRenderingContext2D,
  symbol: SlotSymbol,
  cx: number,
  cy: number,
  size: number,
  alpha = 1
) {
  const palette = SYMBOL_COLOURS[symbol];
  const r = size * 0.3;

  ctx.save();
  ctx.globalAlpha = alpha;

  switch (symbol) {
    case 'CHERRY': {
      ctx.strokeStyle = '#166534';
      ctx.lineWidth = Math.max(2, size * 0.05);
      ctx.beginPath();
      ctx.moveTo(cx + size * 0.02, cy - size * 0.34);
      ctx.quadraticCurveTo(cx - size * 0.22, cy - size * 0.1, cx - size * 0.17, cy + size * 0.08);
      ctx.moveTo(cx + size * 0.02, cy - size * 0.34);
      ctx.quadraticCurveTo(cx + size * 0.26, cy - size * 0.06, cx + size * 0.18, cy + size * 0.1);
      ctx.stroke();
      for (const [dx, dy, rr] of [
        [-0.17, 0.19, 0.15],
        [0.18, 0.21, 0.15],
      ] as const) {
        ctx.beginPath();
        ctx.arc(cx + size * dx, cy + size * dy, size * rr, 0, Math.PI * 2);
        ctx.fillStyle = palette.body;
        ctx.fill();
        ctx.strokeStyle = palette.edge;
        ctx.lineWidth = Math.max(1.5, size * 0.03);
        ctx.stroke();
      }
      break;
    }
    case 'LEMON':
    case 'ORANGE':
    case 'PLUM': {
      ctx.beginPath();
      if (symbol === 'LEMON') {
        ctx.ellipse(cx, cy, r * 1.15, r * 0.82, 0, 0, Math.PI * 2);
      } else {
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = palette.body;
      ctx.fill();
      ctx.strokeStyle = palette.edge;
      ctx.lineWidth = Math.max(2, size * 0.035);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.3, cy - r * 0.35, r * 0.28, r * 0.18, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      ctx.fill();
      if (symbol !== 'LEMON') {
        ctx.strokeStyle = '#166534';
        ctx.lineWidth = Math.max(2, size * 0.04);
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + size * 0.04, cy - r - size * 0.1);
        ctx.stroke();
      }
      break;
    }
    case 'BELL': {
      ctx.beginPath();
      ctx.moveTo(cx - r, cy + r * 0.62);
      ctx.quadraticCurveTo(cx - r * 0.92, cy - r * 0.5, cx, cy - r * 0.95);
      ctx.quadraticCurveTo(cx + r * 0.92, cy - r * 0.5, cx + r, cy + r * 0.62);
      ctx.closePath();
      ctx.fillStyle = palette.body;
      ctx.fill();
      ctx.strokeStyle = palette.edge;
      ctx.lineWidth = Math.max(2, size * 0.035);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.42, cy - r * 0.5);
      ctx.quadraticCurveTo(cx - r * 0.3, cy - r * 0.78, cx - r * 0.05, cy - r * 0.82);
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = Math.max(1.5, size * 0.03);
      ctx.lineCap = 'round';
      ctx.stroke();
      roundRect(ctx, cx - r * 1.08, cy + r * 0.56, r * 2.16, r * 0.2, r * 0.1);
      ctx.fillStyle = GOLD_DEEP;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.86, r * 0.17, 0, Math.PI * 2);
      ctx.fillStyle = palette.edge;
      ctx.fill();
      break;
    }
    case 'BAR': {
      const w = size * 0.66;
      const h = size * 0.2;
      for (let i = -1; i <= 1; i += 1) {
        const y = cy + i * h * 1.28 - h / 2;
        roundRect(ctx, cx - w / 2, y, w, h, h * 0.28);
        ctx.fillStyle = palette.body;
        ctx.fill();
        ctx.strokeStyle = palette.edge;
        ctx.lineWidth = Math.max(1.5, size * 0.028);
        ctx.stroke();
        ctx.fillStyle = GOLD;
        ctx.font = `800 ${h * 0.62}px ${SLOT_FONT.display}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('BAR', cx, y + h / 2 + h * 0.04);
      }
      break;
    }
    case 'SEVEN': {
      ctx.font = `900 ${size * 0.72}px ${SLOT_FONT.display}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const y = cy + size * 0.04;
      ctx.lineWidth = Math.max(4, size * 0.11);
      ctx.strokeStyle = '#3a0d10';
      ctx.strokeText('7', cx, y);
      ctx.lineWidth = Math.max(2, size * 0.05);
      ctx.strokeStyle = palette.edge;
      ctx.strokeText('7', cx, y);
      ctx.fillStyle = palette.body;
      ctx.fillText('7', cx, y);
      break;
    }
    case 'WILD': {
      const plateW = size * 0.86;
      const plateH = size * 0.5;
      roundRect(ctx, cx - plateW / 2, cy - plateH / 2, plateW, plateH, plateH * 0.22);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.strokeStyle = palette.body;
      ctx.lineWidth = Math.max(2, size * 0.04);
      ctx.stroke();
      roundRect(
        ctx,
        cx - plateW / 2 + size * 0.05,
        cy - plateH / 2 + size * 0.05,
        plateW - size * 0.1,
        plateH - size * 0.1,
        plateH * 0.16
      );
      ctx.strokeStyle = palette.edge;
      ctx.lineWidth = Math.max(1, size * 0.015);
      ctx.stroke();
      ctx.fillStyle = palette.body;
      ctx.font = `900 ${size * 0.2}px ${SLOT_FONT.display}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WILD', cx, cy + size * 0.01);
      const star = (sx: number, sy: number, sr: number) => {
        ctx.beginPath();
        for (let i = 0; i < 10; i += 1) {
          const radius = i % 2 === 0 ? sr : sr * 0.45;
          const angle = (Math.PI / 5) * i - Math.PI / 2;
          const x = sx + Math.cos(angle) * radius;
          const y = sy + Math.sin(angle) * radius;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = GOLD_SOFT;
        ctx.fill();
      };
      star(cx, cy - plateH / 2, size * 0.09);
      break;
    }
  }

  ctx.restore();
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

export const NEON = ['#e0b055', '#22d3ee', '#a855f7', '#e0b055', '#fb7185'];

