// Source of public/art/major-city.svg. The output is a static file so the home
// page and the game canvases share one cached image instead of bundling 70 KB.
// After a change, write majorCitySvg() to that path.
// Major City: the skyline behind Coinflip, Dice and Limbo and on the home page.
// Built as one SVG string so canvases and pages share a single picture. Flat
// fills only: the dusk is stepped bands, depth is darker layers in front.
// No text, because an SVG loaded as an image cannot see the page's webfonts.

const W = 1600;
const H = 640;
const GROUND = 560;

const MARK = [
  'M0 478 216 0 438 491 360 641 218 340 156 478Z',
  'M419 168 498 0 708 478 549 478Z',
];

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

const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}"${extra}/>`;

function windows(x: number, top: number, w: number, h: number, cell: number, lit: number, rand: () => number, colours: string[]) {
  let out = '';
  const cols = Math.floor((w - cell) / cell);
  const rows = Math.floor((h - cell * 1.5) / (cell * 1.5));
  const left = x + (w - cols * cell) / 2;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (rand() > lit) continue;
      out += rect(left + c * cell + cell * 0.2, top + cell + r * cell * 1.5, cell * 0.55, cell * 0.8, colours[Math.floor(rand() * colours.length)]);
    }
  }
  return out;
}

// One building with a roofline of its own: flat, stepped or with a mast.
function tower(x: number, w: number, h: number, fill: string, rand: () => number, cell: number, lit: number, colours: string[]) {
  const top = GROUND - h;
  let out = rect(x, top, w, h, fill);
  const roof = rand();
  if (roof > 0.72) out += rect(x + w * 0.2, top - h * 0.05, w * 0.6, h * 0.05, fill);
  else if (roof > 0.45) out += rect(x + w * 0.46, top - h * 0.1, Math.max(2, w * 0.06), h * 0.1, fill);
  if (colours.length) out += windows(x, top, w, h, cell, lit, rand, colours);
  return out;
}

function skyline(seed: number, minH: number, maxH: number, minW: number, maxW: number, fill: string, cell: number, lit: number, colours: string[]) {
  const rand = rng(seed);
  let out = '';
  let x = -20;
  while (x < W) {
    const w = minW + rand() * (maxW - minW);
    const h = minH + rand() * (maxH - minH);
    out += tower(x, w, h, fill, rand, cell, lit, colours);
    x += w + rand() * 8;
  }
  return out;
}

function palm(x: number, base: number, size: number, fill: string) {
  const crown = base - size;
  let out = `<path d="M${x - size * 0.03} ${base}Q${x - size * 0.06} ${base - size * 0.5} ${x} ${crown}Q${x + size * 0.02} ${base - size * 0.5} ${x + size * 0.04} ${base}Z" fill="${fill}"/>`;
  for (const [dx, dy] of [[-0.42, 0.12], [-0.3, -0.12], [-0.08, -0.2], [0.14, -0.2], [0.34, -0.1], [0.44, 0.14]]) {
    const ex = x + size * dx;
    const ey = crown + size * dy + size * 0.1;
    out += `<path d="M${x} ${crown}Q${(x + ex) / 2} ${ey - size * 0.2} ${ex} ${ey}Q${(x + ex) / 2} ${ey - size * 0.08} ${x} ${crown + size * 0.03}Z" fill="${fill}"/>`;
  }
  return out;
}

function lamp(x: number, base: number) {
  return (
    rect(x - 1.5, base - 58, 3, 58, '#07081c') +
    rect(x - 1.5, base - 58, 16, 3, '#07081c') +
    `<circle cx="${x + 15}" cy="${base - 54}" r="11" fill="#f5c542" opacity=".14"/>` +
    `<circle cx="${x + 15}" cy="${base - 54}" r="4" fill="#ffe7a8"/>`
  );
}

function hq() {
  const cx = W / 2;
  const gold = '#e0b055';
  const body = '#0b0c2a';
  const rand = rng(77);
  const warm = ['#f5c542', '#ffb86b', '#ffe7a8'];
  let out = '';
  // Art-deco setbacks, widest at the street.
  for (const [w, top] of [[230, 300], [176, 214], [124, 136]] as const) {
    out += rect(cx - w / 2, top, w, GROUND - top, body);
    out += rect(cx - w / 2, top, w, 3, gold);
    out += rect(cx - w / 2, top, 2, GROUND - top, '#2b2c63');
    out += rect(cx + w / 2 - 2, top, 2, GROUND - top, '#2b2c63');
  }
  out += windows(cx - 115, 318, 62, 240, 11, 0.62, rand, warm);
  out += windows(cx + 53, 318, 62, 240, 11, 0.62, rand, warm);
  out += windows(cx - 88, 232, 34, 70, 11, 0.7, rand, warm);
  out += windows(cx + 54, 232, 34, 70, 11, 0.7, rand, warm);
  // Vertical gold ribs on the shaft.
  for (const dx of [-40, -20, 0, 20, 40]) out += rect(cx + dx - 1, 232, 2, GROUND - 232, '#a07a2c');
  // Crown and spire.
  out += `<path d="M${cx - 62} 136L${cx} 66L${cx + 62} 136Z" fill="${body}"/>`;
  out += `<path d="M${cx - 62} 136L${cx} 66L${cx + 62} 136" fill="none" stroke="${gold}" stroke-width="3"/>`;
  out += rect(cx - 2, 18, 4, 50, gold);
  out += `<circle cx="${cx}" cy="16" r="4" fill="#ff4d4d"/>`;
  // The Major mark, lit, on a plate on the shaft.
  out += rect(cx - 50, 148, 100, 62, '#0b0c2a');
  out += rect(cx - 50, 148, 100, 2, gold) + rect(cx - 50, 208, 100, 2, gold);
  const s = 0.062;
  out += `<g transform="translate(${cx - (708 * s) / 2} ${179 - (641 * s) / 2}) scale(${s})" fill="#f5c542">${MARK.map((d) => `<path d="${d}"/>`).join('')}</g>`;
  return out;
}

export function majorCitySvg(): string {
  const bands = ['#0a0d2b', '#0e1136', '#141642', '#1c1a4e', '#2a1f5a', '#3f2663', '#5c2e68', '#823a68'];
  const bandH = (GROUND - 120) / bands.length;
  let sky = bands.map((c, i) => rect(0, i * bandH, W, bandH + 1, c)).join('');
  sky += rect(0, bands.length * bandH, W, H, '#a84a62');

  const stars = rng(5);
  for (let i = 0; i < 90; i += 1) {
    const size = stars() > 0.85 ? 2.4 : 1.4;
    sky += rect(stars() * W, stars() * 230, size, size, '#d9defc', ` opacity="${(0.35 + stars() * 0.6).toFixed(2)}"`);
  }

  // A low sun sets behind the tower, sliced by the dusk bands.
  const sunY = 300;
  let sun = `<circle cx="${W / 2}" cy="${sunY}" r="248" fill="#f5c542" opacity=".06"/>`;
  sun += `<circle cx="${W / 2}" cy="${sunY}" r="206" fill="#f5c542" opacity=".1"/>`;
  sun += `<circle cx="${W / 2}" cy="${sunY}" r="164" fill="#f0b45a"/>`;
  for (let i = 0; i < 6; i += 1) {
    sun += rect(W / 2 - 170, sunY + 30 + i * 24, 340, 3 + i * 1.6, '#823a68');
  }

  const far = skyline(11, 110, 250, 42, 90, '#3a2a6e', 0, 0, []);
  const mid = skyline(23, 90, 230, 46, 96, '#231f58', 10, 0.3, ['#c08a4a', '#8f6fd0', '#d9a860']);
  const near = skyline(57, 50, 160, 56, 120, '#10113a', 11, 0.42, ['#f5c542', '#ffb86b', '#ffe7a8', '#7fb6ff']);

  let ground = rect(0, GROUND, W, H - GROUND, '#07081c');
  ground += rect(0, GROUND, W, 3, '#e0b055');
  // Lights of the boulevard run along the kerb and glint on the water below it.
  const glints = rng(9);
  for (let i = 0; i < 70; i += 1) {
    const w = 8 + glints() * 44;
    ground += rect(glints() * W, GROUND + 12 + glints() * 60, w, 2, ['#e0b055', '#ff8a5c', '#7fb6ff'][i % 3], ' opacity=".35"');
  }

  let front = '';
  for (const x of [60, 250, 470, 1130, 1350, 1540]) front += lamp(x, GROUND);
  for (const [x, size] of [[130, 120], [340, 92], [1250, 104], [1460, 130]] as const) front += palm(x, GROUND, size, '#05061a');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">${sky}${sun}${far}${mid}${hq()}${near}${ground}${front}</svg>`;
}
