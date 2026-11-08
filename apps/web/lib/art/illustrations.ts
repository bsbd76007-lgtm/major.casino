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

// --- Tournament prizes, 640 × 400 --------------------------------------------

function stage(bg: string, floor: string, spot: string) {
  return (
    `<rect width="640" height="400" fill="${bg}"/>` +
    `<circle cx="320" cy="190" r="170" fill="${spot}"/>` +
    `<circle cx="320" cy="190" r="118" fill="${spot}"/>` +
    `<rect y="312" width="640" height="88" fill="${floor}"/>` +
    `<ellipse cx="320" cy="340" rx="230" ry="22" fill="#000" opacity=".3"/>`
  );
}

const sparkle = (x: number, y: number, r: number, c = '#fff') =>
  `<path d="M${x} ${y - r}L${x + r * 0.22} ${y - r * 0.22}L${x + r} ${y}L${x + r * 0.22} ${y + r * 0.22}L${x} ${y + r}L${x - r * 0.22} ${y + r * 0.22}L${x - r} ${y}L${x - r * 0.22} ${y - r * 0.22}Z" fill="${c}"/>`;

export const TOURNAMENT_ART: Record<string, string> = {
  'weekly-race': svg(640, 400, stage('#0c3a2c', '#082b20', 'rgba(38,161,123,.22)') + `
    <g fill="#26A17B"><ellipse cx="130" cy="330" rx="62" ry="20" fill="#1a7d5f"/><rect x="68" y="282" width="124" height="48" fill="#1a7d5f"/><ellipse cx="130" cy="282" rx="62" ry="20"/><ellipse cx="510" cy="332" rx="62" ry="20" fill="#1a7d5f"/><rect x="448" y="254" width="124" height="78" fill="#1a7d5f"/><ellipse cx="510" cy="254" rx="62" ry="20"/></g>
    <g fill="#d9f5ea" font-family="ui-sans-serif,system-ui,sans-serif" font-weight="800" font-size="24" text-anchor="middle"><text x="130" y="291">₮</text><text x="510" y="263">₮</text></g>
    <rect x="266" y="302" width="108" height="30" fill="#7a5a14"/><rect x="284" y="278" width="72" height="26" fill="#b8862f"/><rect x="308" y="226" width="24" height="54" fill="#d9a441"/>
    <path d="M240 58H400V112C400 172 366 226 320 226S240 172 240 112Z" fill="#e0b055"/><path d="M320 58H400V112C400 172 366 226 320 226Z" fill="#c99a3e"/>
    <path d="M240 78H200C200 132 218 158 252 164M400 78H440C440 132 422 158 388 164" fill="none" stroke="#d3a54b" stroke-width="15"/>
    <rect x="232" y="48" width="176" height="16" fill="#f6dc9c"/>
    <circle cx="320" cy="134" r="38" fill="#26A17B"/><text x="320" y="151" fill="#fff" font-family="ui-sans-serif,system-ui,sans-serif" font-weight="800" font-size="46" text-anchor="middle">₮</text>
    ${sparkle(170, 90, 16, '#f6dc9c')}${sparkle(476, 70, 12)}${sparkle(528, 170, 9, '#f6dc9c')}`),

  car: svg(640, 400, stage('#2a0f14', '#1a090c', 'rgba(226,59,59,.18)') + `
    <path d="M58 300C56 268 76 252 126 240L206 208C248 188 372 182 432 214L502 246C556 252 590 268 586 306 584 322 572 326 556 326H82C68 326 60 318 58 300Z" fill="#d42a2a"/>
    <path d="M58 300C56 288 60 276 70 268H576C586 278 588 292 586 306 584 322 572 326 556 326H82C68 326 60 318 58 300Z" fill="#a31f1f"/>
    <path d="M220 218C256 202 346 198 396 216L454 246H182Z" fill="#101725"/>
    <path d="M232 222C262 210 306 206 312 206L314 240H198ZM330 206C358 206 380 210 394 220L432 240H332Z" fill="#7fb4e8"/>
    <path d="M232 222C248 216 268 212 284 210L256 240H198Z" fill="#b5d6f5"/>
    <path d="M90 268H560" stroke="#7a1616" stroke-width="3"/>
    <path d="M520 256 576 268 566 282 512 274Z" fill="#fff4c2"/>
    <path d="M66 262 118 254 118 272 62 280Z" fill="#ff3b3b"/>
    <rect x="280" y="284" width="110" height="10" rx="3" fill="#7a1616"/>
    <circle cx="170" cy="320" r="44" fill="#0b0c10"/><circle cx="170" cy="320" r="26" fill="#9aa0ad"/><circle cx="170" cy="320" r="8" fill="#0b0c10"/>
    <circle cx="474" cy="320" r="44" fill="#0b0c10"/><circle cx="474" cy="320" r="26" fill="#9aa0ad"/><circle cx="474" cy="320" r="8" fill="#0b0c10"/>
    <path d="M170 294V346M144 320H196M474 294V346M448 320H500" stroke="#0b0c10" stroke-width="4"/>
    ${sparkle(120, 90, 14, '#f6dc9c')}${sparkle(530, 110, 18)}${sparkle(470, 56, 8, '#f6dc9c')}`),

  iphone: svg(640, 400, stage('#141a3a', '#0d1129', 'rgba(127,180,232,.16)') + `
    <g transform="rotate(-9 250 190)"><rect x="176" y="44" width="150" height="300" rx="28" fill="#3b4258"/><rect x="184" y="52" width="134" height="284" rx="22" fill="#232838"/>
      <rect x="198" y="64" width="64" height="66" rx="16" fill="#3b4258"/><circle cx="217" cy="83" r="13" fill="#0b0c10"/><circle cx="243" cy="83" r="13" fill="#0b0c10"/><circle cx="217" cy="111" r="13" fill="#0b0c10"/><circle cx="217" cy="83" r="6" fill="#1f57d6"/><circle cx="243" cy="83" r="6" fill="#1f57d6"/><circle cx="217" cy="111" r="6" fill="#1f57d6"/></g>
    <g transform="rotate(6 390 196)"><rect x="312" y="40" width="156" height="314" rx="30" fill="#0b0c10"/><rect x="321" y="49" width="138" height="296" rx="23" fill="#1f57d6"/>
      <rect x="321" y="200" width="138" height="145" fill="#173f9e"/><circle cx="390" cy="160" r="52" fill="#7fb4e8"/><circle cx="390" cy="160" r="32" fill="#b5d6f5"/>
      <rect x="362" y="58" width="56" height="16" rx="8" fill="#0b0c10"/>
      <rect x="340" y="262" width="100" height="10" rx="5" fill="#fff" opacity=".85"/><rect x="356" y="282" width="68" height="8" rx="4" fill="#fff" opacity=".5"/></g>
    ${sparkle(120, 120, 16, '#b5d6f5')}${sparkle(540, 90, 13)}${sparkle(528, 250, 8, '#b5d6f5')}`),

  macbook: svg(640, 400, stage('#1b1b22', '#111116', 'rgba(255,255,255,.07)') + `
    <path d="M150 62C150 50 160 42 172 42H468C480 42 490 50 490 62V286H150Z" fill="#8f949f"/>
    <rect x="162" y="54" width="316" height="222" rx="6" fill="#0b0c10"/>
    <rect x="170" y="62" width="300" height="206" fill="#16213f"/>
    <circle cx="320" cy="290" r="0" fill="none"/>
    <path d="M170 268V190L250 140 330 186 400 130 470 180V268Z" fill="#24346a"/>
    <path d="M170 268V222L262 180 344 226 418 190 470 216V268Z" fill="#3b7cff"/>
    <circle cx="410" cy="102" r="20" fill="#f0cb85"/>
    <rect x="298" y="54" width="44" height="9" rx="4" fill="#0b0c10"/>
    <path d="M92 286H548L574 324C576 330 572 334 566 334H74C68 334 64 330 66 324Z" fill="#b6bac4"/>
    <path d="M66 324C64 330 68 334 74 334H566C572 334 576 330 574 324Z" fill="#8f949f"/>
    <rect x="270" y="286" width="100" height="10" rx="4" fill="#8f949f"/>
    ${sparkle(96, 110, 15)}${sparkle(556, 92, 12, '#f0cb85')}`),
};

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
    ${sparkle(862, 62, 11, '#f6dc9c')}${sparkle(738, 56, 8)}`);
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
    ${sparkle(578, 92, 12, '#f6dc9c')}${sparkle(62, 190, 10)}`);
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
