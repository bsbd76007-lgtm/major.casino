import { SLOTS_SYMBOLS, SLOTS_WEIGHTS, type SlotSymbol } from '@major/shared/constants';

import { roundedRect } from '@/lib/canvasShapes';

import { STRIP_LENGTH } from './choreography';

// Canvas reads the page's webfonts, so the high symbols set in the brand faces.
export const SLOT_FONT = {
  display: "'Nunito', ui-sans-serif, system-ui, sans-serif",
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

type Pt = [number, number];

function poly(ctx: CanvasRenderingContext2D, points: Pt[], fill: string) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function outline(ctx: CanvasRenderingContext2D, points: Pt[], stroke: string, width: number) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

// Light falls from the upper left. A facet's tone is picked from how squarely
// its outward direction faces that light — flat tones, never a gradient.
const LIGHT = -Math.PI * 0.75;

function facetTone(angle: number, tones: readonly string[], lift = 0): string {
  const facing = Math.cos(angle - LIGHT); // -1 … 1
  const index = Math.round(((facing + 1) / 2) * (tones.length - 1) + lift);
  return tones[Math.max(0, Math.min(tones.length - 1, index))];
}

function ring(cx: number, cy: number, rx: number, ry: number, n: number, phase: number): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as Pt;
  });
}

// A brilliant seen from above: girdle, a ring of star and kite facets, and a
// table, each facet toned by the light. `sides` sets the outline (3 trillion,
// 4 princess, 8 round, 10 oval).
function brilliant(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  sides: number,
  c: { body: string; light: string; dark: string; edge: string },
  line: number,
  phase = -Math.PI / 2
) {
  const tones = [c.edge, c.dark, c.body, c.light, c.light] as const;
  const outer = ring(cx, cy, rx, ry, sides, phase);
  const mid = ring(cx, cy, rx * 0.74, ry * 0.74, sides, phase + Math.PI / sides);
  const table = ring(cx, cy, rx * 0.46, ry * 0.46, sides, phase);

  poly(ctx, outer, c.dark);
  for (let i = 0; i < sides; i += 1) {
    const a = outer[i];
    const b = outer[(i + 1) % sides];
    const m = mid[i];
    const t0 = table[i];
    const t1 = table[(i + 1) % sides];
    const edgeAngle = phase + ((i + 0.5) / sides) * Math.PI * 2;
    // Girdle facets, the outer ring, split into two kites per side.
    poly(ctx, [a, m, t0], facetTone(edgeAngle - 0.35, tones, -0.4));
    poly(ctx, [m, b, t1], facetTone(edgeAngle + 0.35, tones, -0.4));
    poly(ctx, [a, b, m], facetTone(edgeAngle, tones, -0.8));
    // Star facet between the kites and the table.
    poly(ctx, [t0, m, t1], facetTone(edgeAngle, tones, 0.5));
  }
  poly(ctx, table, c.body);
  // A reflection across the table.
  const tr = table;
  poly(
    ctx,
    [tr[0], tr[Math.floor(sides / 4) % sides] ?? tr[0], [cx, cy]],
    c.light
  );
  outline(ctx, outer, c.edge, line);
  outline(ctx, table, c.edge, line * 0.45);
}

// A four-point star: the glint that makes a cut stone read as one.
function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha = 1) {
  if (r <= 0.5 || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const k = r * 0.22;
  poly(ctx, [[x, y - r], [x + k, y - k], [x + r, y], [x + k, y + k], [x, y + r], [x - k, y + k], [x - r, y], [x - k, y - k]], '#ffffff');
  ctx.restore();
}

// A gold collet the low gems sit in, so each reads as set jewellery.
function bezel(ctx: CanvasRenderingContext2D, points: Pt[], line: number, metal: 'gold' | 'silver' = 'gold') {
  poly(ctx, points, metal === 'gold' ? '#a87b28' : '#aeb8c6');
  outline(ctx, points, metal === 'gold' ? '#3a2808' : '#2b3440', line);
}

function grow(points: Pt[], cx: number, cy: number, by: number): Pt[] {
  return points.map(([x, y]) => [cx + (x - cx) * by, cy + (y - cy) * by] as Pt);
}

function ingot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  d: number,
  c: { body: string; light: string; dark: string; edge: string },
  line: number,
  stamp: boolean
) {
  const top: Pt[] = [[cx - w * 0.78, cy - d], [cx + w * 0.78, cy - d], [cx + w, cy], [cx - w, cy]];
  const front: Pt[] = [[cx - w, cy], [cx + w, cy], [cx + w * 0.9, cy + h], [cx - w * 0.9, cy + h]];
  poly(ctx, front, c.body);
  poly(ctx, [[cx + w * 0.45, cy], [cx + w, cy], [cx + w * 0.9, cy + h], [cx + w * 0.4, cy + h]], c.dark);
  poly(ctx, top, c.light);
  poly(ctx, [[cx - w * 0.6, cy - d * 0.72], [cx - w * 0.1, cy - d * 0.72], [cx - w * 0.2, cy - d * 0.3], [cx - w * 0.7, cy - d * 0.3]], '#fff4d6');
  outline(ctx, [top[0], top[1], top[2], front[2], front[3], top[3]], c.edge, line);
  ctx.beginPath();
  ctx.moveTo(top[3][0], top[3][1]);
  ctx.lineTo(top[2][0], top[2][1]);
  ctx.strokeStyle = c.edge;
  ctx.lineWidth = line * 0.6;
  ctx.stroke();
  if (stamp) {
    roundedRect(ctx, cx - w * 0.42, cy + h * 0.22, w * 0.6, h * 0.56, h * 0.12);
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = line * 0.6;
    ctx.stroke();
    ctx.fillStyle = c.dark;
    ctx.font = `800 ${Math.max(6, Math.round(h * 0.42))}px ${SLOT_FONT.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('999.9', cx - w * 0.12, cy + h * 0.52);
  }
}

// Every symbol is cut from flat facets toned by one light, outlined in its
// darkest shade, with a glint. `glint` (0–1) brightens the sparkle — the
// reels pass it for winning cells so they twinkle.
export function drawSymbol(
  ctx: CanvasRenderingContext2D,
  symbol: SlotSymbol,
  cx: number,
  cy: number,
  size: number,
  alpha = 1,
  glint = 0
) {
  const c = SYMBOL_COLOURS[symbol];
  const r = size * 0.4;
  const line = Math.max(1.5, size * 0.028);
  const shine = 0.75 + glint * 0.25;

  ctx.save();
  ctx.globalAlpha = alpha;

  switch (symbol) {
    case 'CHERRY': {
      // Emerald cut: a step-cut octagon, three rings of facets to a table.
      const w = r * 0.78;
      const h = r;
      const steps = [1, 0.8, 0.6, 0.42];
      const oct = (k: number): Pt[] => {
        const ww = w * k;
        const hh = h * k;
        const cut = r * 0.3 * k;
        return [
          [cx - ww + cut, cy - hh], [cx + ww - cut, cy - hh], [cx + ww, cy - hh + cut], [cx + ww, cy + hh - cut],
          [cx + ww - cut, cy + hh], [cx - ww + cut, cy + hh], [cx - ww, cy + hh - cut], [cx - ww, cy - hh + cut],
        ];
      };
      bezel(ctx, grow(oct(1), cx, cy, 1.1), line);
      const tones = [c.edge, c.dark, c.body, c.light, '#d9ffe9'];
      for (let s = 0; s < steps.length - 1; s += 1) {
        const o = oct(steps[s]);
        const inn = oct(steps[s + 1]);
        for (let i = 0; i < 8; i += 1) {
          const j = (i + 1) % 8;
          const mx = (o[i][0] + o[j][0]) / 2 - cx;
          const my = (o[i][1] + o[j][1]) / 2 - cy;
          poly(ctx, [o[i], o[j], inn[j], inn[i]], facetTone(Math.atan2(my, mx), tones, s * 0.35 - 0.2));
        }
      }
      poly(ctx, oct(steps[3]), c.body);
      poly(ctx, [[cx - w * 0.3, cy - h * 0.34], [cx + w * 0.05, cy - h * 0.34], [cx - w * 0.12, cy + h * 0.1], [cx - w * 0.3, cy + h * 0.1]], c.light);
      outline(ctx, oct(1), c.edge, line);
      sparkle(ctx, cx - w * 0.5, cy - h * 0.62, r * 0.3 * shine);
      break;
    }
    case 'LEMON': {
      // Round brilliant topaz in a gold collet.
      bezel(ctx, ring(cx, cy, r * 1.04, r * 1.04, 16, 0), line, 'silver');
      brilliant(ctx, cx, cy, r * 0.92, r * 0.92, 8, c, line, -Math.PI / 8);
      sparkle(ctx, cx - r * 0.45, cy - r * 0.5, r * 0.32 * shine);
      break;
    }
    case 'ORANGE': {
      // Oval brilliant amethyst.
      bezel(ctx, ring(cx, cy, r * 0.86, r * 1.08, 20, 0), line);
      brilliant(ctx, cx, cy, r * 0.75, r * 0.96, 10, c, line);
      sparkle(ctx, cx - r * 0.32, cy - r * 0.55, r * 0.3 * shine);
      break;
    }
    case 'PLUM': {
      // Princess-cut sapphire: a square brilliant.
      const sq = ring(cx, cy, r * 1.14, r * 1.14, 4, -Math.PI / 4);
      bezel(ctx, sq, line);
      brilliant(ctx, cx, cy, r * 1.0, r * 1.0, 4, c, line, -Math.PI * 0.75);
      sparkle(ctx, cx - r * 0.42, cy - r * 0.42, r * 0.3 * shine);
      break;
    }
    case 'BELL': {
      // Trillion-cut ruby: a triangular brilliant.
      const tri = ring(cx, cy + r * 0.12, r * 1.18, r * 1.18, 3, -Math.PI / 2);
      bezel(ctx, tri, line);
      brilliant(ctx, cx, cy + r * 0.12, r * 1.02, r * 1.02, 3, c, line);
      sparkle(ctx, cx - r * 0.28, cy - r * 0.25, r * 0.3 * shine);
      break;
    }
    case 'BAR': {
      // A stack of three gold ingots.
      const w = r * 0.62;
      const h = r * 0.36;
      const d = r * 0.26;
      ingot(ctx, cx - w * 1.02, cy + r * 0.38, w, h, d, c, line, false);
      ingot(ctx, cx + w * 1.02, cy + r * 0.38, w, h, d, c, line, false);
      ingot(ctx, cx, cy - r * 0.2, w, h, d, c, line, true);
      sparkle(ctx, cx + w * 0.7, cy - r * 0.5, r * 0.3 * shine);
      sparkle(ctx, cx - w * 1.5, cy + r * 0.2, r * 0.18 * shine);
      break;
    }
    case 'SEVEN': {
      // The diamond, side-on: a faceted crown over a long pavilion.
      const w = r * 1.18;
      const top = cy - r * 0.72;
      const girdle = cy - r * 0.2;
      const tip = cy + r * 1.05;
      const table = w * 0.52;
      const tones = [c.edge, c.dark, c.body, c.light, '#ffffff'];
      const crownTop: number[] = [-table, -table * 0.34, table * 0.34, table];
      const crownBase: number[] = [-w, -w * 0.62, -w * 0.2, w * 0.2, w * 0.62, w];
      // Crown: table split in three, a band of triangles down to the girdle.
      poly(ctx, [[cx - table, top], [cx + table, top], [cx + w, girdle], [cx - w, girdle]], c.body);
      for (let i = 0; i < crownBase.length - 1; i += 1) {
        const tx = crownTop[Math.min(crownTop.length - 1, Math.round((i / (crownBase.length - 2)) * (crownTop.length - 1)))];
        const ang = Math.atan2(-1, (crownBase[i] + crownBase[i + 1]) / 2 / w);
        poly(ctx, [[cx + crownBase[i], girdle], [cx + crownBase[i + 1], girdle], [cx + tx, top]], facetTone(ang, tones, 0.3));
      }
      for (let i = 0; i < crownTop.length - 1; i += 1) {
        const ang = Math.atan2(-1, (crownTop[i] + crownTop[i + 1]) / 2 / table);
        poly(ctx, [[cx + crownTop[i], top], [cx + crownTop[i + 1], top], [cx + (crownTop[i] + crownTop[i + 1]) / 2 * 0.7, girdle - (girdle - top) * 0.45]], facetTone(ang, tones, 0.8));
      }
      // Pavilion: six facets converging on the culet.
      for (let i = 0; i < crownBase.length - 1; i += 1) {
        const ang = Math.atan2(1, (crownBase[i] + crownBase[i + 1]) / 2 / w);
        poly(ctx, [[cx + crownBase[i], girdle], [cx + crownBase[i + 1], girdle], [cx, tip]], facetTone(ang - 0.6, tones, 0.9));
      }
      poly(ctx, [[cx - w * 0.2, girdle], [cx - w * 0.02, girdle], [cx, tip]], '#ffffff');
      ctx.fillStyle = c.edge;
      ctx.fillRect(cx - w, girdle - line * 0.5, w * 2, line);
      outline(ctx, [[cx - table, top], [cx + table, top], [cx + w, girdle], [cx, tip], [cx - w, girdle]], c.edge, line);
      sparkle(ctx, cx - w * 0.55, top + r * 0.05, r * 0.36 * shine);
      sparkle(ctx, cx + w * 0.42, girdle + r * 0.35, r * 0.2 * shine);
      break;
    }
    case 'WILD': {
      // A jewelled crown over a Wild ribbon.
      const w = r * 1.02;
      const base = cy + r * 0.12;
      const band = r * 0.26;
      const peaks: Pt[] = [
        [cx - w, cy - r * 0.62], [cx - w * 0.5, cy - r * 0.2], [cx, cy - r * 0.9],
        [cx + w * 0.5, cy - r * 0.2], [cx + w, cy - r * 0.62],
      ];
      // Velvet cap behind the points.
      ctx.beginPath();
      ctx.ellipse(cx, base - band, w * 0.82, r * 0.62, 0, Math.PI, Math.PI * 2);
      ctx.fillStyle = '#8f1d2c';
      ctx.fill();
      const crown: Pt[] = [[cx - w * 0.92, base - band], peaks[0], peaks[1], peaks[2], peaks[3], peaks[4], [cx + w * 0.92, base - band]];
      poly(ctx, crown, c.body);
      poly(ctx, [peaks[2], peaks[3], peaks[4], [cx + w * 0.92, base - band], [cx, base - band]], c.dark);
      poly(ctx, [peaks[0], peaks[1], [cx - w * 0.55, base - band], [cx - w * 0.92, base - band]], c.light);
      outline(ctx, crown, c.edge, line);
      // Pearls on the points.
      for (const [px, py] of [peaks[0], peaks[2], peaks[4]]) {
        ctx.beginPath();
        ctx.arc(px, py, r * 0.1, 0, Math.PI * 2);
        ctx.fillStyle = '#f5f1e6';
        ctx.fill();
        ctx.strokeStyle = c.edge;
        ctx.lineWidth = line * 0.6;
        ctx.stroke();
      }
      // The band, set with three stones.
      roundedRect(ctx, cx - w * 0.95, base - band, w * 1.9, band, band * 0.3);
      ctx.fillStyle = c.light;
      ctx.fill();
      ctx.strokeStyle = c.edge;
      ctx.lineWidth = line;
      ctx.stroke();
      const stones: Array<[number, SlotSymbol]> = [[-0.55, 'BELL'], [0, 'PLUM'], [0.55, 'CHERRY']];
      for (const [k, gem] of stones) {
        brilliant(ctx, cx + w * k, base - band / 2, band * 0.4, band * 0.4, 4, SYMBOL_COLOURS[gem], line * 0.5, -Math.PI * 0.75);
      }
      // Ribbon plate.
      const plateY = base + r * 0.06;
      const plateH = r * 0.6;
      poly(ctx, [[cx - w * 1.18, plateY + plateH * 0.15], [cx - w * 1.02, plateY], [cx - w * 1.02, plateY + plateH], [cx - w * 1.18, plateY + plateH * 0.85], [cx - w * 1.08, plateY + plateH / 2]], '#0b2152');
      poly(ctx, [[cx + w * 1.18, plateY + plateH * 0.15], [cx + w * 1.02, plateY], [cx + w * 1.02, plateY + plateH], [cx + w * 1.18, plateY + plateH * 0.85], [cx + w * 1.08, plateY + plateH / 2]], '#0b2152');
      roundedRect(ctx, cx - w * 1.04, plateY, w * 2.08, plateH, r * 0.1);
      ctx.fillStyle = '#1a449e';
      ctx.fill();
      ctx.strokeStyle = c.light;
      ctx.lineWidth = line;
      ctx.stroke();
      ctx.fillStyle = c.light;
      ctx.font = `900 ${Math.round(r * 0.46)}px ${SLOT_FONT.display}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Wild', cx, plateY + plateH * 0.54);
      sparkle(ctx, cx - w * 0.55, cy - r * 0.55, r * 0.26 * shine);
      sparkle(ctx, cx + w * 0.3, cy - r * 0.75, r * 0.2 * shine);
      break;
    }
  }

  ctx.restore();
}

export function easeOutBack(t: number, c1 = 1.70158): number {
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

export const NEON = ['#e0b055', '#22d3ee', '#a855f7', '#e0b055', '#fb7185'];

