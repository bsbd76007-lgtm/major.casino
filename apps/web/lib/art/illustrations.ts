// Drawn art for the site, as SVG strings: flat fills, no gradients and no
// logos of real brands. A page shows these until a real photo is uploaded.

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`;

// --- RevShare, 640 × 360 -----------------------------------------------------

export function revshareArt(): string {
  const people: Array<[number, number]> = [[84, 76], [76, 284], [216, 40], [216, 320], [424, 40], [424, 320], [564, 76], [556, 284]];
  const lines = people.map(([x, y]) => `<path d="M320 180L${x} ${y}" stroke="#2f3a66" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round"/>`).join('');
  const person = (x: number, y: number, c: string) =>
    `<circle cx="${x}" cy="${y}" r="27" fill="${c}"/><circle cx="${x}" cy="${y - 7}" r="9" fill="#fff"/><path d="M${x - 15} ${y + 17}C${x - 15} ${y + 4} ${x + 15} ${y + 4} ${x + 15} ${y + 17}Z" fill="#fff"/>`;
  const colours = ['#1f57d6', '#22a06b', '#9b5de5', '#e0b055'];
  const coin = (x: number, y: number) =>
    `<circle cx="${x}" cy="${y + 3}" r="11" fill="#a87b28"/><circle cx="${x}" cy="${y}" r="11" fill="#f0cb85"/>`;
  return svg(640, 360, `<rect width="640" height="360" fill="#0f1433"/>
    <circle cx="320" cy="180" r="152" fill="#161c45"/><circle cx="320" cy="180" r="112" fill="#1d2455"/>
    ${lines}
    ${coin(200, 110)}${coin(444, 110)}${coin(200, 252)}${coin(444, 252)}
    ${people.map(([x, y], i) => person(x, y, colours[i % colours.length])).join('')}
    <circle cx="320" cy="186" r="74" fill="#a87b28"/><circle cx="320" cy="180" r="74" fill="#e0b055"/><circle cx="320" cy="180" r="60" fill="none" stroke="#a87b28" stroke-width="3"/>
    <text x="320" y="197" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-weight="800" font-size="46" fill="#2a1a03">50%</text>`);
}

// Three steps, 960 × 240: the link goes out, friends play, the share comes back.
export function revshareFlowArt(): string {
  const arrow = (x: number) =>
    `<path d="M${x} 120H${x + 92}" stroke="#2f3a66" stroke-width="4" stroke-dasharray="3 11" stroke-linecap="round"/><path d="M${x + 96} 108 ${x + 112} 120 ${x + 96} 132Z" fill="#3b7cff"/>`;
  const dot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="7" fill="#fff"/>`;
  return svg(960, 240, `<rect width="960" height="240" fill="#0f1433"/>
    <circle cx="160" cy="120" r="88" fill="#161c45"/><circle cx="480" cy="120" r="88" fill="#161c45"/><circle cx="800" cy="120" r="88" fill="#161c45"/>
    ${arrow(272)}${arrow(592)}
    <g fill="none" stroke="#7fb4e8" stroke-width="13" stroke-linecap="round"><path d="M148 132 172 108"/><path d="M158 94 170 82C182 70 208 96 196 108L184 120"/><path d="M136 120 124 132C112 144 138 170 150 158L162 146"/></g>
    <g transform="rotate(-10 480 120)"><rect x="432" y="72" width="96" height="96" rx="20" fill="#1f57d6"/>${dot(456, 96)}${dot(504, 96)}${dot(480, 120)}${dot(456, 144)}${dot(504, 144)}</g>
    <ellipse cx="800" cy="162" rx="46" ry="15" fill="#a87b28"/><rect x="754" y="122" width="92" height="40" fill="#a87b28"/><ellipse cx="800" cy="122" rx="46" ry="15" fill="#c99a3e"/>
    <rect x="754" y="88" width="92" height="34" fill="#c99a3e"/><ellipse cx="800" cy="88" rx="46" ry="15" fill="#f0cb85"/>
    `);
}

// --- VIP tier badges, 120 × 136 ---------------------------------------------

const TIER_COLOURS: Record<string, [string, string]> = {
  Unranked: ['#3b3e49', '#2a2c34'],
  Iron: ['#7c828e', '#5b606b'],
  Bronze: ['#b9743c', '#8f5629'],
  Silver: ['#c4cad4', '#969da9'],
  Gold: ['#e0b055', '#b8862f'],
  Platinum: ['#9fd8d0', '#6fb0a7'],
  Diamond: ['#7fc8f5', '#4c9bd0'],
  Elite: ['#a678ef', '#7d4fc9'],
  Legend: ['#ef5a5a', '#bb2f2f'],
};

export function tierBadge(tier: string, rank: number): string {
  const [main, dark] = TIER_COLOURS[tier] ?? TIER_COLOURS.Unranked;
  const chevrons = Array.from({ length: Math.min(rank, 4) }, (_, i) => {
    const y = 88 - i * 15;
    return `<path d="M36 ${y}L60 ${y - 11}L84 ${y}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" opacity=".92"/>`;
  }).join('');
  const crown = rank > 4
    ? `<path d="M38 46V24L49 35 60 18 71 35 82 24V46Z" fill="#fff"/>`
    : '';
  const stars = rank > 4
    ? Array.from({ length: rank - 4 }, (_, i) => `<circle cx="${60 + (i - (rank - 5) / 2) * 15}" cy="64" r="5" fill="#fff"/>`).join('') +
      `<path d="M36 94L60 82L84 94" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 136" width="120" height="136">
    <path d="M60 4 112 22V68C112 100 88 122 60 132 32 122 8 100 8 68V22Z" fill="${dark}"/>
    <path d="M60 4 112 22V68C112 100 88 122 60 132Z" fill="${dark}"/>
    <path d="M60 14 102 29V67C102 94 82 112 60 121 38 112 18 94 18 67V29Z" fill="${main}"/>
    <path d="M60 14V121C38 112 18 94 18 67V29Z" fill="#fff" opacity=".1"/>
    ${rank > 4 ? crown + stars : chevrons}</svg>`;
}
