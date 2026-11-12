// Drawn art for the site, as SVG strings: flat fills, no gradients and no
// logos of real brands. A page shows these until a real photo is uploaded.

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`;

// --- Highway sprites: seen from above, nose up, 100 × 200 ---------------------

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

export function sportsCarSprite(colour: string): string {
  const dark = shade(colour, -0.32);
  const lit = shade(colour, 0.22);
  return svg(100, 200, `
    <rect x="4" y="34" width="14" height="36" rx="5" fill="#0b0c10"/><rect x="82" y="34" width="14" height="36" rx="5" fill="#0b0c10"/>
    <rect x="4" y="134" width="15" height="40" rx="5" fill="#0b0c10"/><rect x="81" y="134" width="15" height="40" rx="5" fill="#0b0c10"/>
    <path d="M50 6C30 6 20 16 16 36L11 92 13 164C14 184 28 194 50 194 72 194 86 184 87 164L89 92 84 36C80 16 70 6 50 6Z" fill="${colour}"/>
    <path d="M50 6C30 6 20 16 16 36L11 92 13 164C14 184 28 194 34 192L28 100 34 30C36 16 42 8 50 6Z" fill="${dark}"/>
    <path d="M50 6C60 7 70 12 76 26L66 58H34L24 26C30 12 40 7 50 6Z" fill="${lit}"/>
    <path d="M44 10H56L58 56H42Z" fill="${colour}"/>
    <path d="M32 62H68L74 92 70 112H30L26 92Z" fill="#101725"/>
    <path d="M34 66H66L70 88H30Z" fill="#7fb4e8"/>
    <path d="M36 68H50L44 86H31Z" fill="#b5d6f5"/>
    <rect x="31" y="112" width="38" height="30" rx="4" fill="${dark}"/>
    <path d="M32 142H68L72 160H28Z" fill="#101725"/>
    <path d="M28 164H72L68 186C60 191 40 191 32 186Z" fill="${colour}"/>
    <rect x="42" y="166" width="16" height="20" fill="${dark}"/>
    <rect x="21" y="12" width="17" height="9" rx="3" transform="rotate(-18 29 16)" fill="#fff4c2"/>
    <rect x="62" y="12" width="17" height="9" rx="3" transform="rotate(18 70 16)" fill="#fff4c2"/>
    <rect x="20" y="182" width="20" height="6" rx="2" fill="#ff3b3b"/><rect x="60" y="182" width="20" height="6" rx="2" fill="#ff3b3b"/>
    <rect x="3" y="74" width="11" height="6" rx="2" fill="${dark}"/><rect x="86" y="74" width="11" height="6" rx="2" fill="${dark}"/>`);
}

export function vanSprite(colour: string): string {
  const dark = shade(colour, -0.3);
  return svg(100, 200, `
    <rect x="8" y="28" width="11" height="32" rx="4" fill="#0b0c10"/><rect x="81" y="28" width="11" height="32" rx="4" fill="#0b0c10"/>
    <rect x="8" y="144" width="11" height="32" rx="4" fill="#0b0c10"/><rect x="81" y="144" width="11" height="32" rx="4" fill="#0b0c10"/>
    <rect x="14" y="6" width="72" height="188" rx="16" fill="${colour}"/>
    <rect x="22" y="12" width="56" height="28" rx="6" fill="${dark}"/>
    <path d="M24 44H76L72 66H28Z" fill="#7fb4e8"/>
    <rect x="24" y="74" width="52" height="108" rx="6" fill="${shade(colour, 0.14)}"/>
    <path d="M24 100H76M24 128H76M24 156H76" stroke="${dark}" stroke-width="3"/>
    <rect x="20" y="8" width="14" height="6" rx="2" fill="#fff4c2"/><rect x="66" y="8" width="14" height="6" rx="2" fill="#fff4c2"/>
    <rect x="20" y="187" width="14" height="5" fill="#ff3b3b"/><rect x="66" y="187" width="14" height="5" fill="#ff3b3b"/>`);
}

// Coming down the road, so the nose points at the bottom of the sprite.
export function rocketSprite(): string {
  return svg(100, 200, `
    <path d="M38 34 50 2 62 34Z" fill="#ffb020"/><path d="M43 34 50 14 57 34Z" fill="#fff1b8"/>
    <path d="M32 36H68V134H32Z" fill="#eef0f5"/><path d="M50 36H68V134H50Z" fill="#c4c8d4"/>
    <rect x="32" y="52" width="36" height="9" fill="#e23b3b"/>
    <circle cx="50" cy="94" r="12" fill="#6e7380"/><circle cx="50" cy="94" r="8" fill="#1f57d6"/>
    <path d="M32 44 12 18V58L32 72Z" fill="#c62828"/><path d="M68 44 88 18V58L68 72Z" fill="#a31f1f"/>
    <path d="M32 134 50 190 68 134Z" fill="#e23b3b"/><path d="M50 134V190L68 134Z" fill="#a31f1f"/>`);
}

export function palmTopSprite(): string {
  const leaf = (a: number, c: string) =>
    `<path d="M50 50Q72 34 96 50Q72 60 50 50Z" fill="${c}" transform="rotate(${a} 50 50)"/>`;
  return svg(100, 100, [0, 60, 120, 180, 240, 300].map((a) => leaf(a, '#1f6b46')).join('') +
    [30, 90, 150, 210, 270, 330].map((a) => leaf(a, '#2d8a5c')).join('') +
    '<circle cx="50" cy="50" r="7" fill="#5a3a1c"/>');
}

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

// --- Messenger, 640 × 360 ----------------------------------------------------

export function messengerArt(): string {
  const bubble = (x: number, y: number, w: number, c: string, lines: string) =>
    `<rect x="${x}" y="${y}" width="${w}" height="34" rx="12" fill="${c}"/>${lines}`;
  const bar = (x: number, y: number, w: number, c = 'rgba(255,255,255,.75)') => `<rect x="${x}" y="${y}" width="${w}" height="6" rx="3" fill="${c}"/>`;
  return svg(640, 360, `<rect width="640" height="360" fill="#0d1230"/>
    <circle cx="320" cy="180" r="170" fill="#141a42"/><circle cx="320" cy="180" r="124" fill="#1a2152"/>
    <rect x="232" y="26" width="176" height="308" rx="26" fill="#05071a"/><rect x="241" y="35" width="158" height="290" rx="19" fill="#10163a"/>
    <rect x="241" y="35" width="158" height="44" fill="#182050"/><circle cx="264" cy="57" r="11" fill="#1f57d6"/>${bar(282, 49, 60)}${bar(282, 60, 36, 'rgba(34,197,94,.9)')}
    ${bubble(252, 92, 104, '#222a5e', bar(264, 106, 78))}
    ${bubble(286, 134, 102, '#1f57d6', bar(298, 148, 76))}
    ${bubble(252, 176, 88, '#222a5e', bar(264, 190, 60))}
    ${bubble(300, 218, 88, '#1f57d6', bar(312, 232, 62))}
    <rect x="251" y="282" width="138" height="30" rx="15" fill="#182050"/>
    <rect x="442" y="150" width="104" height="84" rx="14" fill="#e0b055"/><rect x="442" y="192" width="104" height="42" rx="0" fill="#c99a3e"/>
    <path d="M464 150V122C464 88 524 88 524 122V150" fill="none" stroke="#e0b055" stroke-width="13"/>
    <circle cx="494" cy="184" r="12" fill="#2a1a03"/><rect x="489" y="186" width="10" height="24" rx="4" fill="#2a1a03"/>
    <g fill="#7fb4e8" opacity=".85"><rect x="80" y="86" width="96" height="10" rx="5"/><rect x="104" y="108" width="72" height="10" rx="5"/><rect x="72" y="130" width="104" height="10" rx="5"/><rect x="118" y="218" width="58" height="10" rx="5"/><rect x="88" y="240" width="88" height="10" rx="5"/></g>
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
