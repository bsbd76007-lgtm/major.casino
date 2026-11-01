import { SLOTS_SYMBOLS, SLOTS_WEIGHTS, type SlotSymbol } from '@major/shared';

import { STRIP_LENGTH } from './choreography';

// Canvas reads the page's webfonts, so the high symbols set in the brand faces.
export const SLOT_FONT = {
  display: "'Unbounded', 'Manrope', ui-sans-serif, system-ui, sans-serif",
  num: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;


// The machine's theme is a jeweller's vault. Symbol ids stay the engine's
// (settled rounds are stored by them); only the art and the names change.
export const SYMBOL_LABEL: Record<SlotSymbol, string> = {
  CHERRY: 'Emerald',
  LEMON: 'Topaz',
  ORANGE: 'Amethyst',
  PLUM: 'Sapphire',
  BELL: 'Ruby',
  BAR: 'Gold bar',
  SEVEN: 'Diamond',
  WILD: 'Crown',
};

// body = main facet, light = table and lit facets, dark = shaded facets.
export const SYMBOL_COLOURS: Record<SlotSymbol, { body: string; light: string; dark: string; edge: string }> = {
  CHERRY: { body: '#1fa463', light: '#5fd69a', dark: '#0f6b3d', edge: '#063d22' },
  LEMON: { body: '#f2b53a', light: '#ffd97a', dark: '#b8781a', edge: '#5c3a08' },
  ORANGE: { body: '#9b5de5', light: '#c9a2f5', dark: '#6331a8', edge: '#2f1457' },
  PLUM: { body: '#2f6fe0', light: '#7aa8f5', dark: '#1a449e', edge: '#0b2152' },
  BELL: { body: '#d9283f', light: '#f2737f', dark: '#951728', edge: '#4d0812' },
  BAR: { body: '#e0b055', light: '#f6dc9c', dark: '#a87b28', edge: '#4a3510' },
  SEVEN: { body: '#cfe8f5', light: '#ffffff', dark: '#8fb4c9', edge: '#2b4a5c' },
  WILD: { body: '#e0b055', light: '#f6dc9c', dark: '#a87b28', edge: '#3a2808' },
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

function poly(ctx: CanvasRenderingContext2D, points: Array<[number, number]>, fill: string) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function outline(ctx: CanvasRenderingContext2D, points: Array<[number, number]>, stroke: string, width: number) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = '#ffffff';
  poly(ctx, [[x, y - r], [x + r * 0.22, y - r * 0.22], [x + r, y], [x + r * 0.22, y + r * 0.22], [x, y + r], [x - r * 0.22, y + r * 0.22], [x - r, y], [x - r * 0.22, y - r * 0.22]], '#ffffff');
}

// Every symbol is cut from flat facets in three tones of one colour, outlined
// in its darkest shade — read as a gem by shape and shading, not by glow.
export function drawSymbol(
  ctx: CanvasRenderingContext2D,
  symbol: SlotSymbol,
  cx: number,
  cy: number,
  size: number,
  alpha = 1
) {
  const c = SYMBOL_COLOURS[symbol];
  const r = size * 0.36;
  const line = Math.max(1.5, size * 0.03);

  ctx.save();
  ctx.globalAlpha = alpha;

  switch (symbol) {
    case 'CHERRY': {
      // Emerald cut: an octagon with a stepped table.
      const w = r * 0.8;
      const h = r;
      const k = r * 0.3;
      const outer: Array<[number, number]> = [
        [cx - w + k, cy - h], [cx + w - k, cy - h], [cx + w, cy - h + k], [cx + w, cy + h - k],
        [cx + w - k, cy + h], [cx - w + k, cy + h], [cx - w, cy + h - k], [cx - w, cy - h + k],
      ];
      poly(ctx, outer, c.dark);
      const iw = w * 0.55;
      const ih = h * 0.62;
      poly(ctx, [[cx - w + k, cy - h], [cx + w - k, cy - h], [cx + iw, cy - ih], [cx - iw, cy - ih]], c.light);
      poly(ctx, [[cx + w, cy - h + k], [cx + w, cy + h - k], [cx + iw, cy + ih], [cx + iw, cy - ih]], c.body);
      poly(ctx, [[cx - iw, cy - ih], [cx + iw, cy - ih], [cx + iw, cy + ih], [cx - iw, cy + ih]], c.body);
      poly(ctx, [[cx - iw * 0.6, cy - ih * 0.7], [cx + iw * 0.6, cy - ih * 0.7], [cx + iw * 0.6, cy - ih * 0.3], [cx - iw * 0.6, cy - ih * 0.3]], c.light);
      outline(ctx, outer, c.edge, line);
      sparkle(ctx, cx - w * 0.45, cy - h * 0.55, r * 0.22);
      break;
    }
    case 'LEMON':
    case 'SEVEN': {
      // Round brilliant, seen from the side: crown over a pointed pavilion.
      const big = symbol === 'SEVEN' ? 1.18 : 1;
      const w = r * big;
      const top = cy - r * 0.62 * big;
      const girdle = cy - r * 0.18 * big;
      const tip = cy + r * 0.95 * big;
      const table = w * 0.5;
      poly(ctx, [[cx - table, top], [cx + table, top], [cx + w, girdle], [cx - w, girdle]], c.body);
      poly(ctx, [[cx - table, top], [cx, top], [cx - w * 0.3, girdle], [cx - w, girdle]], c.light);
      poly(ctx, [[cx, top], [cx + table, top], [cx + w, girdle], [cx + w * 0.3, girdle]], c.dark);
      poly(ctx, [[cx - w, girdle], [cx + w, girdle], [cx, tip]], c.body);
      poly(ctx, [[cx - w, girdle], [cx - w * 0.3, girdle], [cx, tip]], c.light);
      poly(ctx, [[cx + w * 0.3, girdle], [cx + w, girdle], [cx, tip]], c.dark);
      outline(ctx, [[cx - table, top], [cx + table, top], [cx + w, girdle], [cx, tip], [cx - w, girdle]], c.edge, line);
      sparkle(ctx, cx + w * 0.42, top + r * 0.05, r * (symbol === 'SEVEN' ? 0.3 : 0.2));
      if (symbol === 'SEVEN') sparkle(ctx, cx - w * 0.6, tip - r * 0.6, r * 0.16);
      break;
    }
    case 'ORANGE': {
      // Oval cut amethyst.
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.78, r, 0, 0, Math.PI * 2);
      ctx.fillStyle = c.dark;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.78, r, 0, Math.PI, Math.PI * 1.75);
      ctx.lineTo(cx, cy);
      ctx.closePath();
      ctx.fillStyle = c.light;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.46, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = c.body;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.78, r, 0, 0, Math.PI * 2);
      ctx.strokeStyle = c.edge;
      ctx.lineWidth = line;
      ctx.stroke();
      sparkle(ctx, cx - r * 0.3, cy - r * 0.45, r * 0.2);
      break;
    }
    case 'PLUM': {
      // Princess-cut sapphire: a square split into four facets round a table.
      const h = r * 0.9;
      const t = h * 0.42;
      poly(ctx, [[cx - h, cy - h], [cx + h, cy - h], [cx + t, cy - t], [cx - t, cy - t]], c.light);
      poly(ctx, [[cx + h, cy - h], [cx + h, cy + h], [cx + t, cy + t], [cx + t, cy - t]], c.body);
      poly(ctx, [[cx + h, cy + h], [cx - h, cy + h], [cx - t, cy + t], [cx + t, cy + t]], c.dark);
      poly(ctx, [[cx - h, cy + h], [cx - h, cy - h], [cx - t, cy - t], [cx - t, cy + t]], c.body);
      poly(ctx, [[cx - t, cy - t], [cx + t, cy - t], [cx + t, cy + t], [cx - t, cy + t]], c.light);
      outline(ctx, [[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]], c.edge, line);
      sparkle(ctx, cx - t * 0.4, cy - t * 0.4, r * 0.2);
      break;
    }
    case 'BELL': {
      // Trillion-cut ruby: a rounded triangle with an inner table.
      const pts: Array<[number, number]> = [[cx, cy - r], [cx + r * 0.95, cy + r * 0.7], [cx - r * 0.95, cy + r * 0.7]];
      const inner: Array<[number, number]> = [[cx, cy - r * 0.35], [cx + r * 0.42, cy + r * 0.38], [cx - r * 0.42, cy + r * 0.38]];
      poly(ctx, pts, c.dark);
      poly(ctx, [pts[0], pts[2], inner[2], inner[0]], c.light);
      poly(ctx, [pts[0], pts[1], inner[1], inner[0]], c.body);
      poly(ctx, inner, c.body);
      poly(ctx, [inner[0], [cx + r * 0.14, cy], [cx - r * 0.14, cy]], c.light);
      outline(ctx, pts, c.edge, line);
      sparkle(ctx, cx - r * 0.3, cy - r * 0.05, r * 0.18);
      break;
    }
    case 'BAR': {
      // A gold ingot: trapezoid top, front and end faces, stamped.
      const w = r * 1.05;
      const h = r * 0.5;
      const d = r * 0.42;
      const front: Array<[number, number]> = [[cx - w, cy], [cx + w, cy], [cx + w * 0.82, cy + h], [cx - w * 0.82, cy + h]];
      const top: Array<[number, number]> = [[cx - w * 0.78, cy - d], [cx + w * 0.78, cy - d], [cx + w, cy], [cx - w, cy]];
      poly(ctx, top, c.light);
      poly(ctx, front, c.body);
      poly(ctx, [[cx + w * 0.78, cy - d], [cx + w, cy], [cx + w * 0.82, cy + h], [cx + w * 0.7, cy + h * 0.2]], c.dark);
      outline(ctx, [[cx - w * 0.78, cy - d], [cx + w * 0.78, cy - d], [cx + w, cy], [cx + w * 0.82, cy + h], [cx - w * 0.82, cy + h], [cx - w, cy]], c.edge, line);
      ctx.fillStyle = c.dark;
      ctx.font = `800 ${Math.round(h * 0.62)}px ${SLOT_FONT.display}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('999.9', cx, cy + h * 0.52);
      sparkle(ctx, cx - w * 0.5, cy - d * 0.5, r * 0.16);
      break;
    }
    case 'WILD': {
      // A crown over a WILD plate.
      const w = r;
      const base = cy + r * 0.15;
      const crown: Array<[number, number]> = [
        [cx - w, base], [cx - w, cy - r * 0.55], [cx - w * 0.5, cy - r * 0.1], [cx, cy - r * 0.8],
        [cx + w * 0.5, cy - r * 0.1], [cx + w, cy - r * 0.55], [cx + w, base],
      ];
      poly(ctx, crown, c.body);
      poly(ctx, [[cx, cy - r * 0.8], [cx + w * 0.5, cy - r * 0.1], [cx + w, cy - r * 0.55], [cx + w, base], [cx, base]], c.dark);
      outline(ctx, crown, c.edge, line);
      for (const [jx, jy, col] of [[cx - w * 0.55, base - r * 0.2, '#d9283f'], [cx, base - r * 0.28, '#2f6fe0'], [cx + w * 0.55, base - r * 0.2, '#1fa463']] as const) {
        ctx.beginPath();
        ctx.arc(jx, jy, r * 0.11, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
      }
      const plateY = base + r * 0.1;
      roundRect(ctx, cx - w * 1.05, plateY, w * 2.1, r * 0.62, r * 0.12);
      ctx.fillStyle = c.edge;
      ctx.fill();
      ctx.fillStyle = c.light;
      ctx.font = `800 ${Math.round(r * 0.44)}px ${SLOT_FONT.display}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WILD', cx, plateY + r * 0.33);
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

