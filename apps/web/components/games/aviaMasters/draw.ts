import { roundedRect } from '@/lib/canvasShapes';
import type { PickupSpec } from './config';

// The racer: a low-wing aerobatic monoplane in a white, navy and gold
// livery, seen side-on with a slight three-quarter tilt so both wings read.
// Every fill is one flat colour; depth comes from tone steps, panel lines and
// a dark keyline, never a gradient. Coordinates are in fractions of the
// plane's length, nose pointing +x, so the art scales with the stage.
const LIVERY = {
  body: '#f4f6fa',
  bodyShade: '#d9dfe8',
  navy: '#1e3a8a',
  navyDeep: '#172554',
  navyLight: '#2b4fb3',
  gold: '#e0b055',
  goldDeep: '#a87b28',
  glass: 'rgba(59,110,180,.5)',
  frame: '#0b1220',
  line: 'rgba(15,23,42,.28)',
  metal: '#c3cad6',
  tyre: '#1f2430',
} as const;

export function drawPlane(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  bank: number,
  propellerPhase: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank);

  const L = scale * 4.6;
  const keyline = Math.max(1, scale * 0.09);
  const fine = Math.max(0.75, scale * 0.05);

  const shape = (points: Array<[number, number]>, fill: string, stroke = true) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * L, y * L) : ctx.lineTo(x * L, y * L)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = LIVERY.frame;
      ctx.lineWidth = keyline;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  };
  const seg = (x1: number, y1: number, x2: number, y2: number, colour: string, width: number) => {
    ctx.beginPath();
    ctx.moveTo(x1 * L, y1 * L);
    ctx.lineTo(x2 * L, y2 * L);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  // The far tailplane sits behind the fuselage, a tone darker.
  shape([[-0.39, -0.04], [-0.46, -0.04], [-0.52, -0.13], [-0.47, -0.135]], LIVERY.navyDeep);

  // Fin and rudder, with a gold cap and a white flash.
  shape([[-0.35, -0.06], [-0.44, -0.27], [-0.51, -0.28], [-0.53, -0.04]], LIVERY.navy);
  shape([[-0.432, -0.25], [-0.44, -0.27], [-0.51, -0.28], [-0.512, -0.255]], LIVERY.gold, false);
  shape([[-0.37, -0.07], [-0.40, -0.14], [-0.47, -0.17], [-0.45, -0.09]], LIVERY.body, false);
  seg(-0.475, -0.255, -0.49, -0.05, LIVERY.navyDeep, fine * 1.4);

  // Fuselage.
  const fuselage = () => {
    ctx.beginPath();
    ctx.moveTo(0.4 * L, -0.035 * L);
    ctx.bezierCurveTo(0.3 * L, -0.1 * L, 0.14 * L, -0.105 * L, 0.02 * L, -0.1 * L);
    ctx.lineTo(-0.3 * L, -0.07 * L);
    ctx.lineTo(-0.52 * L, -0.05 * L);
    ctx.lineTo(-0.53 * L, 0);
    ctx.bezierCurveTo(-0.3 * L, 0.035 * L, -0.05 * L, 0.085 * L, 0.15 * L, 0.082 * L);
    ctx.bezierCurveTo(0.3 * L, 0.078 * L, 0.38 * L, 0.06 * L, 0.4 * L, 0.04 * L);
    ctx.closePath();
  };
  fuselage();
  ctx.fillStyle = LIVERY.body;
  ctx.fill();

  ctx.save();
  fuselage();
  ctx.clip();
  // Navy belly, a gold cheat line over it and a shaded lower flank.
  ctx.fillStyle = LIVERY.bodyShade;
  ctx.fillRect(-0.6 * L, 0.0, 1.1 * L, 0.03 * L);
  ctx.fillStyle = LIVERY.navy;
  ctx.fillRect(-0.6 * L, 0.03 * L, 1.1 * L, 0.1 * L);
  ctx.fillStyle = LIVERY.gold;
  ctx.fillRect(-0.6 * L, 0.012 * L, 1.1 * L, 0.016 * L);
  // Polished cowling with its seam.
  ctx.fillStyle = LIVERY.metal;
  ctx.fillRect(0.27 * L, -0.12 * L, 0.2 * L, 0.24 * L);
  ctx.fillStyle = LIVERY.bodyShade;
  ctx.fillRect(0.27 * L, 0.02 * L, 0.2 * L, 0.1 * L);
  ctx.restore();

  // Panel lines and the cowling seam.
  seg(0.27, -0.085, 0.27, 0.068, LIVERY.line, fine);
  seg(-0.13, -0.085, -0.13, 0.058, LIVERY.line, fine);
  seg(-0.3, -0.07, -0.3, 0.03, LIVERY.line, fine);
  seg(0.12, 0.04, 0.24, 0.04, LIVERY.line, fine);
  // Exhaust stubs along the cowling.
  for (const x of [0.3, 0.33, 0.36]) {
    ctx.fillStyle = LIVERY.frame;
    ctx.beginPath();
    ctx.ellipse(x * L, 0.045 * L, 0.011 * L, 0.006 * L, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  fuselage();
  ctx.strokeStyle = LIVERY.frame;
  ctx.lineWidth = keyline;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Canopy: the pilot first, then tinted glass over them, a frame and a glint.
  ctx.fillStyle = LIVERY.gold;
  ctx.beginPath();
  ctx.arc(0.0, -0.118 * L, 0.028 * L, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = LIVERY.frame;
  ctx.fillRect(0.004 * L, -0.128 * L, 0.024 * L, 0.012 * L);
  ctx.beginPath();
  ctx.ellipse(0.02 * L, -0.098 * L, 0.115 * L, 0.06 * L, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = LIVERY.glass;
  ctx.fill();
  ctx.strokeStyle = LIVERY.frame;
  ctx.lineWidth = keyline;
  ctx.stroke();
  seg(0.065, -0.152, 0.065, -0.1, LIVERY.frame, fine * 1.4);
  ctx.beginPath();
  ctx.moveTo(-0.05 * L, -0.11 * L);
  ctx.lineTo(-0.02 * L, -0.142 * L);
  ctx.lineTo(0.0, -0.14 * L);
  ctx.lineTo(-0.032 * L, -0.106 * L);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,.6)';
  ctx.fill();
  seg(0.085, -0.135, 0.11, -0.112, 'rgba(255,255,255,.5)', fine * 1.6);

  // Tail letter.
  ctx.fillStyle = LIVERY.body;
  ctx.font = `800 ${Math.max(6, L * 0.075)}px 'Nunito', ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', -0.47 * L, -0.205 * L);

  // Near tailplane.
  shape([[-0.39, 0.0], [-0.47, 0.0], [-0.54, 0.13], [-0.49, 0.135]], LIVERY.navyLight);

  // Wheel spat on its strut, under the wing root.
  seg(0.215, 0.07, 0.21, 0.11, LIVERY.frame, keyline * 1.4);
  ctx.beginPath();
  ctx.ellipse(0.21 * L, 0.122 * L, 0.05 * L, 0.024 * L, 0, 0, Math.PI * 2);
  ctx.fillStyle = LIVERY.navy;
  ctx.fill();
  ctx.strokeStyle = LIVERY.frame;
  ctx.lineWidth = keyline;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0.21 * L, 0.138 * L, 0.016 * L, 0, Math.PI);
  ctx.fillStyle = LIVERY.tyre;
  ctx.fill();

  // Near wing: navy with a gold tip, aileron hinge and a white roundel.
  shape([[0.17, 0.035], [0.0, 0.045], [-0.11, 0.245], [-0.0, 0.255]], LIVERY.navyLight);
  shape([[0.012, 0.232], [-0.097, 0.222], [-0.11, 0.245], [0.0, 0.255]], LIVERY.gold, false);
  seg(-0.03, 0.17, -0.085, 0.165, LIVERY.navyDeep, fine * 1.4);
  ctx.beginPath();
  ctx.ellipse(0.025 * L, 0.14 * L, 0.028 * L, 0.02 * L, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = LIVERY.body;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0.025 * L, 0.14 * L, 0.013 * L, 0.009 * L, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = LIVERY.gold;
  ctx.fill();

  // Propeller: a faint disc for the blur, then two foreshortened blades.
  const hubX = 0.47 * L;
  const hubY = 0.003 * L;
  ctx.beginPath();
  ctx.ellipse(hubX, hubY, 0.014 * L, 0.22 * L, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(226,232,240,.16)';
  ctx.fill();
  const reach = Math.cos(propellerPhase) * 0.21 * L;
  for (const dir of [1, -1]) {
    const tipY = hubY + reach * dir;
    ctx.beginPath();
    ctx.moveTo(hubX, hubY);
    ctx.lineTo(hubX, tipY);
    ctx.strokeStyle = LIVERY.tyre;
    ctx.lineWidth = Math.max(1.5, scale * 0.22);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hubX, hubY + reach * dir * 0.82);
    ctx.lineTo(hubX, tipY);
    ctx.strokeStyle = LIVERY.gold;
    ctx.stroke();
  }

  // Spinner, two-tone so it reads as a cone.
  ctx.beginPath();
  ctx.moveTo(0.4 * L, -0.038 * L);
  ctx.quadraticCurveTo(0.47 * L, -0.03 * L, 0.505 * L, hubY);
  ctx.lineTo(0.4 * L, hubY);
  ctx.closePath();
  ctx.fillStyle = LIVERY.gold;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.4 * L, hubY);
  ctx.lineTo(0.505 * L, hubY);
  ctx.quadraticCurveTo(0.47 * L, 0.035 * L, 0.4 * L, 0.043 * L);
  ctx.closePath();
  ctx.fillStyle = LIVERY.goldDeep;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.4 * L, -0.038 * L);
  ctx.quadraticCurveTo(0.47 * L, -0.03 * L, 0.505 * L, hubY);
  ctx.quadraticCurveTo(0.47 * L, 0.035 * L, 0.4 * L, 0.043 * L);
  ctx.strokeStyle = LIVERY.frame;
  ctx.lineWidth = keyline;
  ctx.stroke();

  ctx.restore();
}

export function drawCarrier(
  ctx: CanvasRenderingContext2D,
  x: number,
  deckY: number,
  seaY: number,
  width: number,
  accent: string
) {
  const deckT = Math.max(3, (seaY - deckY) * 0.08);

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(x, deckY + deckT);
  ctx.lineTo(x + width, deckY + deckT);
  ctx.lineTo(x + width * 0.9, seaY + 4);
  ctx.lineTo(x + width * 0.08, seaY + 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.fillRect(x, deckY, width, deckT);

  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(1.5, width * 0.008);
  ctx.setLineDash([width * 0.05, width * 0.04]);
  ctx.beginPath();
  ctx.moveTo(x + width * 0.06, deckY + deckT / 2);
  ctx.lineTo(x + width * 0.94, deckY + deckT / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const islandH = Math.max(10, (seaY - deckY) * 0.5);
  ctx.fillStyle = '#475569';
  roundedRect(ctx, x + width * 0.7, deckY - islandH, width * 0.12, islandH, 2);
  ctx.fill();
}

export function drawIsland(
  ctx: CanvasRenderingContext2D,
  x: number,
  deckY: number,
  seaY: number,
  width: number,
  accent: string
) {
  const stripT = Math.max(3, (seaY - deckY) * 0.07);

  ctx.fillStyle = '#4b5d3a';
  ctx.beginPath();
  ctx.moveTo(x + width * 0.04, deckY + stripT);
  ctx.lineTo(x + width * 0.96, deckY + stripT);
  ctx.lineTo(x + width * 1.08, seaY + 4);
  ctx.lineTo(x - width * 0.08, seaY + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c9b27c';
  ctx.fillRect(x - width * 0.08, seaY - 3, width * 1.16, 7);

  ctx.fillStyle = '#3f4652';
  ctx.fillRect(x, deckY, width, stripT);
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(1.5, width * 0.008);
  ctx.setLineDash([width * 0.06, width * 0.05]);
  ctx.beginPath();
  ctx.moveTo(x + width * 0.06, deckY + stripT / 2);
  ctx.lineTo(x + width * 0.94, deckY + stripT / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const trunkH = Math.max(10, (seaY - deckY) * 0.45);
  const tx = x + width * 0.82;
  ctx.fillStyle = '#7c5a3a';
  ctx.fillRect(tx, deckY - trunkH, Math.max(2, width * 0.015), trunkH);
  ctx.fillStyle = '#3f8f4a';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(tx + dir * width * 0.05, deckY - trunkH, width * 0.06, trunkH * 0.12, dir * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawRig(
  ctx: CanvasRenderingContext2D,
  x: number,
  deckY: number,
  seaY: number,
  width: number,
  accent: string
) {
  const deckT = Math.max(3, (seaY - deckY) * 0.08);

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = Math.max(2, width * 0.03);
  for (const f of [0.12, 0.88]) {
    ctx.beginPath();
    ctx.moveTo(x + width * f, deckY + deckT);
    ctx.lineTo(x + width * f, seaY + 6);
    ctx.stroke();
  }
  ctx.lineWidth = Math.max(1, width * 0.012);
  ctx.beginPath();
  ctx.moveTo(x + width * 0.12, deckY + deckT);
  ctx.lineTo(x + width * 0.88, seaY);
  ctx.moveTo(x + width * 0.88, deckY + deckT);
  ctx.lineTo(x + width * 0.12, seaY);
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.fillRect(x, deckY, width, deckT);
  ctx.fillStyle = accent;
  ctx.font = `900 ${Math.max(8, deckT * 1.4)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', x + width / 2, deckY + deckT / 2);

  const derrickH = Math.max(12, (seaY - deckY) * 0.7);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = Math.max(1, width * 0.012);
  ctx.beginPath();
  ctx.moveTo(x + width * 0.74, deckY);
  ctx.lineTo(x + width * 0.82, deckY - derrickH);
  ctx.lineTo(x + width * 0.9, deckY);
  ctx.stroke();
}

export function drawSpotTag(
  ctx: CanvasRenderingContext2D,
  centreX: number,
  deckY: number,
  scale: number,
  text: string,
  colour: string
) {
  ctx.save();
  ctx.font = `900 ${scale * 1.7}px ui-sans-serif, system-ui, sans-serif`;
  const w = ctx.measureText(text).width + scale * 2;
  const h = scale * 2.6;
  const y = deckY - scale * 9;
  ctx.fillStyle = 'rgba(8,17,27,.82)';
  roundedRect(ctx, centreX - w / 2, y - h / 2, w, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, centreX, y + 0.5);
  ctx.restore();
}

export function drawFinishMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  deckY: number,
  scale: number,
  wave: number
) {
  const poleH = scale * 11;
  const flagW = scale * 6;
  const flagH = scale * 4;
  const cells = 4;

  ctx.save();
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(x - scale * 0.25, deckY - poleH, scale * 0.5, poleH);

  const top = deckY - poleH;
  for (let c = 0; c < cells; c += 1) {
    for (let r = 0; r < 3; r += 1) {
      const cx = x + (c * flagW) / cells;
      const ripple = Math.sin(wave * 5 + c * 0.9) * scale * 0.35 * (c / cells);
      ctx.fillStyle = (c + r) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(cx, top + (r * flagH) / 3 + ripple, flagW / cells + 0.5, flagH / 3 + 0.5);
    }
  }
  ctx.restore();
}

export function drawPickup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  spec: PickupSpec,
  age: number
) {
  const pop = age > 0 ? 1 + age * 3 : 1;
  const alpha = age > 0 ? Math.max(0, 1 - age * 3.5) : 1;
  if (alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(pop, pop);

  const fill = spec.hazard ? '#ef4444' : '#e0b055';
  const ring = spec.hazard ? '#7f1d1d' : '#14532d';

  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath();
  ctx.arc(2, 3, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ring;
  ctx.lineWidth = Math.max(1.5, radius * 0.14);
  ctx.stroke();

  ctx.fillStyle = '#0b0e14';
  ctx.font = `800 ${radius * 0.92}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.label, 0, radius * 0.06);

  ctx.restore();
}

export function drawBomb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  phase: number
) {
  const r = scale * 1.5;

  ctx.save();
  ctx.translate(x, y);

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = Math.max(1.4, scale * 0.34);
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + phase * 0.15;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * r * 0.85, Math.sin(angle) * r * 0.85);
    ctx.lineTo(Math.cos(angle) * r * 1.45, Math.sin(angle) * r * 1.45);
    ctx.stroke();
  }

  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,17,27,.9)';
  ctx.lineWidth = Math.max(1, scale * 0.2);
  ctx.stroke();

  const pulse = 0.55 + Math.sin(phase * 3.2) * 0.45;
  ctx.fillStyle = `rgba(239,68,68,${pulse})`;
  ctx.beginPath();
  ctx.arc(r * 0.28, -r * 0.34, r * 0.24, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
