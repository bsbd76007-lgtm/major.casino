'use client';

import type { ReactNode } from 'react';

import type { GameSlug } from '@/components/icons';

interface PosterProps {
  name: string;
}

const KICKER = 'Major Originals';

const DISPLAY = { fontFamily: 'var(--mj-display), system-ui, sans-serif' } as const;
const BODY = { fontFamily: 'var(--mj-font), system-ui, sans-serif' } as const;

const MARK_LEFT = 'M0 478 216 0 438 491 360 641 218 340 156 478Z';
const MARK_RIGHT = 'M419 168 498 0 708 478 549 478Z';

// Rounded: Node and the browser disagree on the last digits of sin and cos,
// which breaks hydration of this server-rendered markup.
const n = (value: number) => value.toFixed(2);

function polar(cx: number, cy: number, r: number, deg: number): [string, string] {
  const a = (deg * Math.PI) / 180;
  return [n(cx + r * Math.cos(a)), n(cy + r * Math.sin(a))];
}

function nameSize(name: string): number {
  const n = name.length;
  if (n <= 5) return 72;
  if (n <= 8) return 54;
  if (n <= 12) return 34;
  if (n <= 16) return 26;
  return 21;
}

function Lockup({ name }: PosterProps) {
  return (
    <g>
      <text
        x="200"
        y="490"
        textAnchor="middle"
        fill="#ffffff"
        style={DISPLAY}
        fontWeight="700"
        fontSize={nameSize(name)}
        letterSpacing="-0.02em"
      >
        {name}
      </text>
      <text
        x="200"
        y="540"
        textAnchor="middle"
        fill="#ffffff"
        fillOpacity="0.78"
        style={BODY}
        fontWeight="600"
        fontSize="19"
        letterSpacing="0.02em"
      >
        {KICKER}
      </text>
    </g>
  );
}

function Rays({ cx, cy, fill, count = 14 }: { cx: number; cy: number; fill: string; count?: number }) {
  const step = 360 / count;
  const d = Array.from({ length: count }, (_, i) => {
    const [x0, y0] = polar(cx, cy, 800, i * step);
    const [x1, y1] = polar(cx, cy, 800, (i + 0.5) * step);
    return `M${cx} ${cy}L${x0} ${y0}L${x1} ${y1}Z`;
  }).join('');
  return <path d={d} fill={fill} />;
}

interface GroundProps {
  fill: string;
  plate: string;
  name: string;
  rays?: { cx: number; cy: number; fill: string; count?: number };
  backdrop?: ReactNode;
  children: ReactNode;
}

function Ground({ fill, plate, name, rays, backdrop, children }: GroundProps) {
  return (
    <svg
      viewBox="0 0 400 600"
      className="tile__poster"
      role="img"
      aria-label={name}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="400" height="600" fill={fill} />
      {rays && <Rays {...rays} />}
      {backdrop}
      <path d="M0 424 L400 396 V600 H0 Z" fill={plate} />
      {children}
      <Lockup name={name} />
    </svg>
  );
}

function Mark({ x, y, size, fill }: { x: number; y: number; size: number; fill: string }) {
  const scale = size / 708;
  return (
    <g transform={`translate(${n(x - size / 2)} ${n(y - (641 * scale) / 2)}) scale(${scale.toFixed(4)})`} fill={fill}>
      <path d={MARK_LEFT} />
      <path d={MARK_RIGHT} />
    </g>
  );
}

function Chip({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  const edge = r * 0.86;
  const dash = n((2 * Math.PI * edge) / 12);
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r + 5} fill="#000000" fillOpacity="0.28" cy="5" />
      <circle r={r} fill={fill} />
      <circle r={edge} fill="none" stroke="#ffffff" strokeWidth={n(r * 0.28)} strokeDasharray={`${dash} ${dash}`} />
      <circle r={n(r * 0.62)} fill="#ffffff" />
      <circle r={n(r * 0.5)} fill={fill} />
    </g>
  );
}

function ChipStack({ x, y, count, fill, alt }: { x: number; y: number; count: number; fill: string; alt: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="10" rx="58" ry="20" fill="#000000" fillOpacity="0.3" />
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={`translate(0 ${-i * 15})`}>
          <path d="M-46 -14 V0 A46 15 0 0 0 46 0 V-14 Z" fill={i % 2 ? alt : fill} />
          <rect x="-8" y="-1" width="16" height="15" fill="#ffffff" fillOpacity="0.7" />
        </g>
      ))}
      <ellipse cx="0" cy={-(count - 1) * 15 - 14} rx="46" ry="15" fill="#ffffff" fillOpacity="0.92" />
      <ellipse cx="0" cy={-(count - 1) * 15 - 14} rx="30" ry="9.5" fill={count % 2 ? fill : alt} />
    </g>
  );
}

function Coin({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} cy={n(r * 0.16)} fill="#a86a12" />
      <circle r={r} fill="#ffcf5c" />
      <circle r={n(r * 0.74)} fill="#eda51f" />
      <Mark x={0} y={0} size={r} fill="#ffe7a8" />
    </g>
  );
}

function Sparks({ points, fill = '#ffffff' }: { points: [number, number, number][]; fill?: string }) {
  return (
    <g fill={fill}>
      {points.map(([x, y, r], i) => (
        <path key={i} d={`M${x} ${y - r}L${x + r * 0.26} ${y - r * 0.26}L${x + r} ${y}L${x + r * 0.26} ${y + r * 0.26}L${x} ${y + r}L${x - r * 0.26} ${y + r * 0.26}L${x - r} ${y}L${x - r * 0.26} ${y - r * 0.26}Z`} />
      ))}
    </g>
  );
}

export function CrashPoster({ name }: PosterProps) {
  return (
    <Ground
      fill="#0d2573"
      plate="#071547"
      name={name}
      rays={{ cx: 306, cy: 96, fill: '#13308a' }}
      backdrop={
        <>
          <path d="M0 440 V396 C 72 390 124 352 164 296 L 400 300 V440 Z" fill="#1f57d6" />
          <path d="M0 440 V396 C 72 390 124 352 164 296 L 170 330 C 128 386 76 420 0 428 Z" fill="#3b7cff" />
        </>
      }
    >
      <Sparks points={[[58, 74, 11], [132, 150, 7], [44, 232, 8], [354, 262, 9], [176, 44, 6]]} />
      <path d="M-12 400 C 66 394 122 352 164 298" fill="none" stroke="#ffffff" strokeOpacity="0.32" strokeWidth="48" strokeLinecap="round" />
      <path d="M-12 400 C 66 394 122 352 164 298" fill="none" stroke="#ffffff" strokeWidth="20" strokeLinecap="round" />
      <g transform="translate(262 160) rotate(-52) scale(1.62)">
        <path d="M-64 -17 L-142 0 L-64 17 Z" fill="#ff8a1f" />
        <path d="M-64 -12 L-118 0 L-64 12 Z" fill="#ffc53d" />
        <path d="M-64 -6 L-92 0 L-64 6 Z" fill="#fff4c7" />
        <path d="M-26 -21 L-66 -54 L-68 -20 Z" fill="#c21f33" />
        <path d="M-26 21 L-66 54 L-68 20 Z" fill="#e23b3b" />
        <path d="M-66 -23 H 22 Q 58 -19 72 0 Q 58 19 22 23 H -66 Q -74 0 -66 -23 Z" fill="#f4f6fb" />
        <path d="M-66 8 H 56 Q 40 20 22 23 H -66 Q -71 15 -66 8 Z" fill="#c8cfdf" />
        <path d="M24 -23 Q 58 -19 72 0 Q 58 19 24 23 Q 34 0 24 -23 Z" fill="#e23b3b" />
        <path d="M-66 -23 H-54 Q-60 0 -54 23 H-66 Q-74 0 -66 -23 Z" fill="#232a3f" />
        <circle cx="4" cy="-2" r="13" fill="#232a3f" />
        <circle cx="4" cy="-2" r="9" fill="#7fb4ff" />
        <circle cx="1" cy="-5" r="3" fill="#ffffff" />
        <g transform="translate(-44 -9) scale(0.028)" fill="#14161c">
          <path d={MARK_LEFT} />
          <path d={MARK_RIGHT} />
        </g>
      </g>
    </Ground>
  );
}

export function MinesPoster({ name }: PosterProps) {
  const tiles: [number, number][] = [];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) tiles.push([28 + col * 90, 26 + row * 82]);
  }
  return (
    <Ground
      fill="#101a45"
      plate="#080e2b"
      name={name}
      backdrop={
        <g>
          {tiles.map(([x, y], i) => (
            <g key={i}>
              <rect x={x} y={y + 6} width="76" height="68" rx="12" fill="#0a1233" />
              <rect x={x} y={y} width="76" height="68" rx="12" fill="#22337a" />
              <rect x={x + 8} y={y + 8} width="60" height="10" rx="5" fill="#ffffff" fillOpacity="0.1" />
            </g>
          ))}
        </g>
      }
    >
      <ellipse cx="220" cy="388" rx="124" ry="20" fill="#000000" fillOpacity="0.35" />
      <g transform="translate(220 236) scale(1.4)">
        <path d="M-70 -84 H0 L-40 -24 Z" fill="#8ef7bd" />
        <path d="M0 -84 H70 L40 -24 Z" fill="#62e79c" />
        <path d="M0 -84 L-40 -24 H40 Z" fill="#c9ffe0" />
        <path d="M-70 -84 L-40 -24 H-120 Z" fill="#3bd884" />
        <path d="M70 -84 L40 -24 H120 Z" fill="#23bb6d" />
        <path d="M-120 -24 H-40 L0 104 Z" fill="#1fb765" />
        <path d="M-40 -24 H40 L0 104 Z" fill="#16a34a" />
        <path d="M40 -24 H120 L0 104 Z" fill="#0d7a37" />
        <path d="M-52 -74 H-26 L-44 -44 Z" fill="#ffffff" fillOpacity="0.85" />
      </g>
      <g transform="translate(92 126)">
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 45})`}>
            <path d="M-10 -56 L-6 -82 H6 L10 -56 Z" fill="#5b6275" />
            <rect x="-9" y="-92" width="18" height="12" rx="4" fill="#ffb020" />
          </g>
        ))}
        <circle r="64" fill="#2a2f40" />
        <path d="M-64 0 A64 64 0 0 0 64 0 A64 46 0 0 1 -64 0 Z" fill="#191c28" />
        <circle cx="-22" cy="-26" r="14" fill="#ffffff" fillOpacity="0.3" />
        <circle r="24" fill="#7f1626" />
        <circle r="15" fill="#ff3b4f" />
        <circle cx="-5" cy="-5" r="5" fill="#ffd6db" />
      </g>
    </Ground>
  );
}

export function RoulettePoster({ name }: PosterProps) {
  const R = 166;
  const seg = (i: number) => {
    const [x0, y0] = polar(0, 0, R, i * 15);
    const [x1, y1] = polar(0, 0, R, (i + 1) * 15);
    return `M0 0 L ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1} Z`;
  };
  const [ballX, ballY] = polar(0, 0, 134, -52);
  return (
    <Ground fill="#0a5237" plate="#052a1c" name={name} rays={{ cx: 200, cy: 204, fill: '#0d6443', count: 18 }}>
      <g transform="translate(200 204)">
        <circle cy="10" r="192" fill="#000000" fillOpacity="0.32" />
        <circle r="192" fill="#5e3312" />
        <circle r="182" fill="#e8b34a" />
        <circle r="174" fill="#3a1e0a" />
        {Array.from({ length: 24 }, (_, i) => (
          <path key={i} d={seg(i)} fill={i === 0 ? '#14a862' : i % 2 ? '#d81b3c' : '#14161f'} />
        ))}
        <circle r="110" fill="#e8b34a" />
        <circle r="102" fill="#6e3f17" />
        <path d="M-102 0 A102 102 0 0 0 102 0 A102 72 0 0 1 -102 0 Z" fill="#54300f" />
        <circle r="62" fill="#e8b34a" />
        <circle r="50" fill="#a56f25" />
        <g transform="rotate(24)" fill="#ffd977">
          <rect x="-86" y="-8" width="172" height="16" rx="8" />
          <rect x="-8" y="-86" width="16" height="172" rx="8" />
          <circle cx="-86" r="14" />
          <circle cx="86" r="14" />
          <circle cy="-86" r="14" />
          <circle cy="86" r="14" />
        </g>
        <circle r="30" fill="#ffe7a8" />
        <circle r="16" fill="#e8b34a" />
        <circle cx={ballX} cy={ballY} r="16" fill="#ffffff" />
      </g>
      <Chip x={332} y={382} r={46} fill="#d81b3c" />
      <Chip x={72} y={394} r={36} fill="#1f57d6" />
    </Ground>
  );
}

export function CoinflipPoster({ name }: PosterProps) {
  return (
    <Ground fill="#7c2d12" plate="#3f1508" name={name} rays={{ cx: 200, cy: 226, fill: '#92380f', count: 16 }}>
      <g transform="translate(316 92) rotate(24)">
        <ellipse cx="9" cy="0" rx="42" ry="72" fill="#9a5f10" />
        <ellipse rx="42" ry="72" fill="#ffcf5c" />
        <ellipse rx="30" ry="56" fill="#eda51f" />
      </g>
      <g transform="translate(56 110) rotate(-30)">
        <ellipse cx="-6" cy="0" rx="24" ry="44" fill="#9a5f10" />
        <ellipse rx="24" ry="44" fill="#ffcf5c" />
        <ellipse rx="16" ry="33" fill="#eda51f" />
      </g>
      <g transform="translate(196 246)">
        <circle cy="18" r="146" fill="#7a4a10" />
        <circle r="146" fill="#ffd977" />
        <circle r="134" fill="none" stroke="#c98a1a" strokeWidth="16" strokeDasharray="12 9.05" />
        <circle r="112" fill="#f0ab26" />
        <path d="M-112 0 A112 112 0 0 0 112 0 A112 84 0 0 1 -112 0 Z" fill="#dc9316" />
        <Mark x={0} y={2} size={134} fill="#fff1c7" />
      </g>
      <Sparks points={[[336, 208, 14], [42, 322, 11], [100, 52, 9]]} fill="#ffe7a8" />
    </Ground>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.27, 0.22], [0.73, 0.22], [0.27, 0.5], [0.73, 0.5], [0.27, 0.78], [0.73, 0.78]],
};

interface IsoDieProps {
  x: number;
  y: number;
  size: number;
  faces: [string, string, string];
  pip: string;
  values: [number, number, number];
}

function IsoDie({ x, y, size: s, faces, pip, values }: IsoDieProps) {
  const dx = s * 0.866;
  const dy = s * 0.5;
  const matrices = [
    [dx, dy, -dx, dy, 0, -s],
    [dx, dy, 0, s, -dx, -dy],
    [dx, -dy, 0, s, 0, 0],
  ].map((m) => `matrix(${m.map(n).join(' ')})`);
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M0 ${n(-s)}L${n(dx)} ${n(-dy)}V${n(dy)}L0 ${n(s)}L${n(-dx)} ${n(dy)}V${n(-dy)}Z`} fill={faces[1]} />
      {matrices.map((matrix, face) => (
        <g key={face} transform={matrix}>
          <rect x="0.015" y="0.015" width="0.97" height="0.97" rx="0.13" fill={faces[face]} />
          {PIPS[values[face]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="0.095" fill={pip} />
          ))}
        </g>
      ))}
    </g>
  );
}

export function DicePoster({ name }: PosterProps) {
  return (
    <Ground fill="#3f1d99" plate="#220e5c" name={name} rays={{ cx: 200, cy: 220, fill: '#4c25b3', count: 16 }}>
      <ellipse cx="172" cy="382" rx="146" ry="24" fill="#000000" fillOpacity="0.3" />
      <IsoDie x={158} y={232} size={122} faces={['#ffffff', '#dfe3f3', '#b9c0dd']} pip="#1e1b4b" values={[5, 3, 6]} />
      <IsoDie x={306} y={132} size={74} faces={['#ff6b86', '#f02e54', '#b3123a']} pip="#ffffff" values={[1, 2, 4]} />
      <Sparks points={[[60, 70, 13], [216, 46, 8], [352, 300, 11]]} fill="#ffd977" />
    </Ground>
  );
}

const PLINKO_BUCKETS = ['#ff2d55', '#ff4d3f', '#ff7a2a', '#ffa41f', '#ffc933', '#fff07a', '#ffc933', '#ffa41f', '#ff7a2a', '#ff4d3f', '#ff2d55'];

export function PlinkoPoster({ name }: PosterProps) {
  const pegs: [number, number][] = [];
  for (let row = 0; row < 8; row++) {
    const count = row + 3;
    for (let i = 0; i < count; i++) {
      pegs.push([200 - (count - 1) * 20 + i * 40, 50 + row * 38]);
    }
  }
  return (
    <Ground fill="#4a1279" plate="#250640" name={name} rays={{ cx: 200, cy: 40, fill: '#571790', count: 20 }}>
      <g fill="#ffffff">
        {pegs.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="8" />
        ))}
      </g>
      <path d="M200 16 L 180 69 L 220 107 L 200 145 L 240 183 L 220 221 L 260 259" fill="none" stroke="#ffcf5c" strokeOpacity="0.55" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      {PLINKO_BUCKETS.map((fill, i) => (
        <g key={i}>
          <rect x={11 + i * 34.8} y="356" width="30" height="40" rx="6" fill="#120220" fillOpacity="0.5" />
          <rect x={11 + i * 34.8} y="350" width="30" height="40" rx="6" fill={fill} />
        </g>
      ))}
      <circle cx="260" cy="266" r="31" fill="#a86a12" />
      <circle cx="260" cy="259" r="31" fill="#ffcf5c" />
      <circle cx="260" cy="259" r="21" fill="#eda51f" />
      <circle cx="249" cy="248" r="7" fill="#fff1c7" />
    </Ground>
  );
}

export function LimboPoster({ name }: PosterProps) {
  const chevrons: [number, string][] = [
    [316, '#b3440a'],
    [224, '#dd6410'],
    [132, '#ff8f24'],
    [40, '#ffc76b'],
  ];
  return (
    <Ground fill="#8a2f06" plate="#471700" name={name} rays={{ cx: 200, cy: 40, fill: '#9b380a', count: 18 }}>
      {chevrons.map(([y, fill]) => (
        <path key={y} transform={`translate(200 ${y})`} d="M-160 88 L0 -44 L160 88 V150 L0 18 L-160 150 Z" fill={fill} />
      ))}
      <g transform="translate(200 344) rotate(-5)">
        <rect x="-136" y="-52" width="272" height="112" rx="20" fill="#471700" fillOpacity="0.5" />
        <rect x="-136" y="-60" width="272" height="112" rx="20" fill="#ffffff" />
        <text x="0" y="22" textAnchor="middle" style={DISPLAY} fontWeight="800" fontSize="76" fill="#c2410c">
          900&#215;
        </text>
      </g>
    </Ground>
  );
}

const KENO_HITS = new Set([3, 8, 12, 14, 21]);

function KenoBall({ x, y, r, fill, value }: { x: number; y: number; r: number; fill: string; value: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cy="7" r={r} fill="#04264d" fillOpacity="0.6" />
      <circle r={r} fill={fill} />
      <circle r={n(r * 0.62)} fill="#ffffff" />
      <text y={n(r * 0.26)} textAnchor="middle" style={DISPLAY} fontWeight="800" fontSize={n(r * 0.72)} fill="#0b2142">
        {value}
      </text>
    </g>
  );
}

export function KenoPoster({ name }: PosterProps) {
  const cells = Array.from({ length: 25 }, (_, i) => ({
    value: i + 1,
    x: 40 + (i % 5) * 66,
    y: 28 + Math.floor(i / 5) * 66,
  }));
  return (
    <Ground fill="#0b5cb5" plate="#052c5e" name={name}>
      {cells.map(({ value, x, y }) => {
        const hit = KENO_HITS.has(value);
        return (
          <g key={value}>
            <rect x={x} y={y} width="56" height="56" rx="12" fill={hit ? '#ffcf5c' : '#1a74d6'} />
            <text
              x={x + 28}
              y={y + 37}
              textAnchor="middle"
              style={DISPLAY}
              fontWeight="700"
              fontSize="24"
              fill={hit ? '#6b3a00' : '#ffffff'}
              fillOpacity={hit ? 1 : 0.55}
            >
              {value}
            </text>
          </g>
        );
      })}
      <KenoBall x={306} y={330} r={72} fill="#22c55e" value={8} />
      <KenoBall x={186} y={362} r={50} fill="#ef4444" value={21} />
    </Ground>
  );
}

export function ChickenPoster({ name }: PosterProps) {
  return (
    <Ground
      fill="#1f1464"
      plate="#0f0836"
      name={name}
      rays={{ cx: 200, cy: 170, fill: '#2a1b7c', count: 16 }}
      backdrop={
        <>
          <rect y="304" width="400" height="130" fill="#2c2d3d" />
          <rect y="298" width="400" height="8" fill="#ffcf5c" />
          <g fill="#f3f4f8">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path key={i} d={`M${72 + i * 46} 322 L${100 + i * 46} 322 L${44 + i * 66} 430 L${4 + i * 66} 430 Z`} />
            ))}
          </g>
          <path d="M400 214 L0 326 V432 L400 300 Z" fill="#ffe9a8" fillOpacity="0.16" />
        </>
      }
    >
      <ellipse cx="196" cy="392" rx="112" ry="16" fill="#000000" fillOpacity="0.4" />
      <g transform="translate(196 232) scale(1.22)">
        <g stroke="#f97316" strokeWidth="9" strokeLinecap="round" fill="none">
          <path d="M-26 84 V124" />
          <path d="M26 84 V124" />
          <path d="M-46 128 L-26 122 L-8 128" />
          <path d="M8 128 L26 122 L46 128" />
        </g>
        <path d="M-74 22 L-124 -30 L-112 18 L-142 2 L-116 54 Z" fill="#dfe4f0" />
        <ellipse cy="28" rx="88" ry="78" fill="#ffffff" />
        <path d="M-88 28 A88 78 0 0 0 88 28 A88 56 0 0 1 -88 28 Z" fill="#dfe4f0" />
        <path d="M-58 8 C -66 56 -18 74 14 44 C -4 44 -24 22 -34 2 Z" fill="#c9d0e0" />
        <circle cx="8" cy="-52" r="54" fill="#ffffff" />
        <path d="M-32 -116 C -38 -142 -6 -146 -2 -128 C 4 -152 38 -146 30 -122 C 54 -134 66 -104 44 -92 L -22 -92 Z" fill="#ef233c" />
        <circle cx="-14" cy="-62" r="16" fill="#ffffff" stroke="#14161f" strokeWidth="3" />
        <circle cx="-11" cy="-60" r="9" fill="#14161f" />
        <circle cx="-8" cy="-64" r="3" fill="#ffffff" />
        <circle cx="30" cy="-62" r="16" fill="#ffffff" stroke="#14161f" strokeWidth="3" />
        <circle cx="33" cy="-60" r="9" fill="#14161f" />
        <circle cx="36" cy="-64" r="3" fill="#ffffff" />
        <path d="M-6 -42 H26 L10 -20 Z" fill="#ff9f1c" />
        <path d="M-6 -42 H26 L24 -36 H-4 Z" fill="#ffc34d" />
        <path d="M3 -22 C -3 -6 7 8 13 -2 C 19 6 23 -12 17 -22 Z" fill="#ef233c" />
      </g>
    </Ground>
  );
}

export function SlotsPoster({ name }: PosterProps) {
  const bulbs = Array.from({ length: 9 }, (_, i) => 76 + i * 31);
  return (
    <Ground fill="#7f0c25" plate="#3d0411" name={name} rays={{ cx: 200, cy: 190, fill: '#991230', count: 16 }}>
      <path d="M78 116 Q 200 -26 322 116 Z" fill="#b8791a" />
      <path d="M100 116 Q 200 2 300 116 Z" fill="#d81b3c" />
      <Mark x={200} y={80} size={66} fill="#ffe7a8" />
      <rect x="42" y="114" width="316" height="266" rx="26" fill="#a86a12" />
      <rect x="42" y="104" width="316" height="264" rx="26" fill="#f0b73f" />
      {bulbs.map((x, i) => (
        <circle key={x} cx={x} cy="126" r="8" fill={i % 2 ? '#fff7d6' : '#ff5a3c'} />
      ))}
      <rect x="66" y="148" width="268" height="180" rx="14" fill="#2a0710" />
      {[76, 166, 256].map((x) => (
        <g key={x}>
          <rect x={x} y="158" width="78" height="160" rx="8" fill="#fff8ec" />
          <rect x={x} y="158" width="78" height="26" rx="8" fill="#d9c8ad" />
          <rect x={x} y="292" width="78" height="26" rx="8" fill="#d9c8ad" />
        </g>
      ))}
      <g style={DISPLAY} fill="#e11d38" fontWeight="800" fontSize="84" textAnchor="middle">
        <text x="115" y="268">7</text>
        <text x="205" y="268">7</text>
        <text x="295" y="268">7</text>
      </g>
      <rect x="58" y="234" width="284" height="6" rx="3" fill="#ffcf5c" />
      <rect x="84" y="340" width="232" height="16" rx="8" fill="#a86a12" />
      <rect x="356" y="196" width="18" height="60" rx="6" fill="#a86a12" />
      <rect x="370" y="110" width="12" height="130" rx="6" fill="#e5e8f0" />
      <circle cx="376" cy="100" r="22" fill="#ef233c" />
      <circle cx="369" cy="93" r="7" fill="#ffffff" fillOpacity="0.7" />
      <Coin x={74} y={384} r={26} />
      <Coin x={126} y={398} r={18} />
      <Coin x={322} y={386} r={28} />
    </Ground>
  );
}

function Cloud({ x, y, scale, fill }: { x: number; y: number; scale: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill={fill}>
      <circle cx="-46" cy="4" r="26" />
      <circle cx="0" cy="-14" r="40" />
      <circle cx="48" cy="2" r="30" />
      <rect x="-76" y="4" width="156" height="30" rx="15" />
    </g>
  );
}

export function AviaPoster({ name }: PosterProps) {
  return (
    <Ground
      fill="#0a6fb5"
      plate="#04335a"
      name={name}
      backdrop={
        <>
          <rect y="96" width="400" height="120" fill="#1389cc" />
          <rect y="216" width="400" height="110" fill="#2ba5de" />
          <rect y="326" width="400" height="110" fill="#6fcbef" />
          <circle cx="324" cy="84" r="50" fill="#ffe08a" />
          <circle cx="324" cy="84" r="36" fill="#fff4cf" />
        </>
      }
    >
      <Cloud x={84} y={118} scale={0.9} fill="#ffffff" />
      <Cloud x={340} y={322} scale={1.1} fill="#e7f6fd" />
      <Cloud x={70} y={376} scale={1.4} fill="#ffffff" />
      <path d="M-10 392 C 60 372 104 340 140 292" fill="none" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" strokeDasharray="1 24" />
      <g transform="translate(222 212) rotate(-28) scale(1.6)">
        <path d="M-58 -2 L-92 -50 L-68 -50 L-36 -6 Z" fill="#c8162f" />
        <path d="M-68 4 L-98 18 L-84 22 L-52 12 Z" fill="#a50f25" />
        <path d="M-74 -12 H34 C 62 -12 88 -6 98 4 C 88 16 62 20 34 20 H-52 Z" fill="#f7f9fd" />
        <path d="M-58 10 H90 C 76 18 56 20 34 20 H-52 Z" fill="#cdd5e6" />
        <path d="M58 -11 C 74 -10 90 -5 98 4 H62 Z" fill="#e8203a" />
        <path d="M48 -9 H62 L68 2 H50 Z" fill="#17365e" />
        <g fill="#17365e">
          {[-36, -20, -4, 12, 28].map((x) => (
            <circle key={x} cx={x} cy="-1" r="4" />
          ))}
        </g>
        <path d="M-14 8 L-54 66 L-26 66 L28 10 Z" fill="#e8203a" />
        <path d="M-14 8 L-54 66 L-42 66 L0 10 Z" fill="#a50f25" />
        <rect x="-28" y="30" width="30" height="13" rx="6" fill="#232a3f" transform="rotate(-48 -13 36)" />
      </g>
    </Ground>
  );
}

// --- Card tables ------------------------------------------------------------

const SUIT_D: Record<'S' | 'H' | 'D' | 'C', string> = {
  S: 'M12 2C8.6 6 3 9.2 3 13.4c0 3.2 3.4 4.8 6.2 2.6L8 21h8l-1.2-5c2.8 2.2 6.2.6 6.2-2.6C21 9.2 15.4 6 12 2Z',
  H: 'M12 21C7.4 16.8 2.6 13.6 2.6 8.8 2.6 5.6 5 3.4 7.8 3.4c1.8 0 3.2 1 4.2 2.6 1-1.6 2.4-2.6 4.2-2.6 2.8 0 5.2 2.2 5.2 5.4 0 4.8-4.8 8-9.4 12.2Z',
  D: 'M12 2 20 12 12 22 4 12Z',
  C: 'M12 2.4a4.4 4.4 0 0 0-3.8 6.6A4.4 4.4 0 1 0 10.4 17L9 21.6h6L13.6 17a4.4 4.4 0 1 0 2.2-8A4.4 4.4 0 0 0 12 2.4Z',
};

const CARD_BACK_DIAMONDS: [number, number][] = [];
for (let row = -3; row <= 3; row++) {
  for (let col = -2; col <= 2; col++) {
    if (Math.abs(row) <= 1 && Math.abs(col) <= 1) continue;
    CARD_BACK_DIAMONDS.push([col * 20, row * 22]);
  }
}

function PosterCard({
  x,
  y,
  rotate = 0,
  scale = 1,
  rank,
  suit,
  back = false,
}: {
  x: number;
  y: number;
  rotate?: number;
  scale?: number;
  rank?: string;
  suit?: 'S' | 'H' | 'D' | 'C';
  back?: boolean;
}) {
  const ink = suit === 'H' || suit === 'D' ? '#d11f3a' : '#16171c';
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <rect x="-62" y="-88" width="124" height="176" rx="12" fill="#000000" transform="translate(7 9)" fillOpacity="0.32" />
      {back ? (
        <>
          <rect x="-62" y="-88" width="124" height="176" rx="12" fill="#f4f6fb" />
          <rect x="-54" y="-80" width="108" height="160" rx="7" fill="#1f57d6" />
          <g fill="#6d9bff">
            {CARD_BACK_DIAMONDS.map(([cx, cy]) => (
              <path key={`${cx}:${cy}`} d={`M${cx} ${cy - 7}L${cx + 6} ${cy}L${cx} ${cy + 7}L${cx - 6} ${cy}Z`} />
            ))}
          </g>
          <circle r="27" fill="#f4f6fb" />
          <Mark x={0} y={0} size={36} fill="#1f57d6" />
        </>
      ) : (
        <>
          <rect x="-62" y="-88" width="124" height="176" rx="12" fill="#fdfcf8" />
          <text x="-37" y="-52" textAnchor="middle" fill={ink} style={DISPLAY} fontWeight="800" fontSize="30">
            {rank}
          </text>
          <path d={SUIT_D[suit ?? 'S']} transform="translate(-47.6 -46) scale(0.8)" fill={ink} />
          <path d={SUIT_D[suit ?? 'S']} transform="translate(-36 -24) scale(3)" fill={ink} />
        </>
      )}
    </g>
  );
}

export function BaccaratPoster({ name }: PosterProps) {
  return (
    <Ground
      fill="#0b5a3f"
      plate="#04291c"
      name={name}
      backdrop={
        <g fill="none" stroke="#e8b34a" strokeWidth="4">
          <ellipse cx="200" cy="230" rx="240" ry="176" strokeOpacity="0.7" />
          <ellipse cx="200" cy="230" rx="192" ry="134" strokeOpacity="0.4" />
        </g>
      }
    >
      <PosterCard x={136} y={226} rotate={-13} scale={1.28} rank="9" suit="D" />
      <PosterCard x={254} y={214} rotate={10} scale={1.28} rank="K" suit="S" />
      <ChipStack x={74} y={388} count={4} fill="#d81b3c" alt="#a4122c" />
      <ChipStack x={336} y={392} count={6} fill="#1f57d6" alt="#143fa3" />
    </Ground>
  );
}

export function DragonTigerPoster({ name }: PosterProps) {
  const scales: [number, number][] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 5; col++) {
      scales.push([col * 52 - (row % 2 ? 26 : 0), row * 50 + 20]);
    }
  }
  return (
    <Ground
      fill="#ee7a12"
      plate="#160b1f"
      name={name}
      backdrop={
        <>
          <path d="M340 -20 C 300 60 356 110 300 170 M404 150 C 352 200 386 280 322 310 M420 300 C 372 340 370 380 318 420" fill="none" stroke="#3a1a08" strokeWidth="30" strokeLinecap="round" />
          <path d="M254 -20 C 240 40 276 76 248 118" fill="none" stroke="#3a1a08" strokeWidth="22" strokeLinecap="round" />
          <path d="M0 0 H236 L188 150 H232 L156 310 H204 L120 440 H0 Z" fill="#b1122f" />
          <path d="M0 0 H236 L188 150 H232 L156 310 H204 L120 440 H0 Z" fill="none" stroke="#ffe7a8" strokeWidth="6" />
          <g fill="none" stroke="#7d0a20" strokeWidth="5">
            {scales.map(([x, y]) => x + 26 < 150 - y * 0.22 && (
              <path key={`${x}:${y}`} d={`M${x} ${y} a26 26 0 0 0 52 0`} />
            ))}
          </g>
        </>
      }
    >
      <g transform="translate(82 88)">
        <path d="M-60 6 C -24 -36 30 -36 66 -14 C 30 26 -22 34 -60 6 Z" fill="#ffcf3d" />
        <path d="M6 -24 C -3 -8 -3 10 6 22 C 15 8 15 -10 6 -24 Z" fill="#14161f" />
      </g>
      <g transform="translate(322 88)">
        <path d="M-58 -14 C -20 -36 36 -30 62 8 C 24 34 -28 28 -58 -14 Z" fill="#fff4cf" />
        <circle cy="-3" r="20" fill="#2b8a3e" />
        <circle cy="-3" r="10" fill="#14161f" />
      </g>
      <PosterCard x={118} y={282} rotate={-9} scale={1.12} rank="Q" suit="H" />
      <PosterCard x={286} y={282} rotate={9} scale={1.12} rank="7" suit="C" />
      <g transform="translate(200 154)">
        <circle cy="5" r="46" fill="#000000" fillOpacity="0.35" />
        <circle r="46" fill="#160b1f" />
        <circle r="40" fill="none" stroke="#ffcf5c" strokeWidth="4" />
        <text y="13" textAnchor="middle" fill="#ffffff" style={DISPLAY} fontWeight="800" fontSize="36">
          VS
        </text>
      </g>
    </Ground>
  );
}

export function AndarBaharPoster({ name }: PosterProps) {
  return (
    <Ground
      fill="#4a1d7d"
      plate="#230b42"
      name={name}
      backdrop={
        <g transform="translate(200 218)">
          {Array.from({ length: 16 }, (_, i) => (
            <path key={i} transform={`rotate(${i * 22.5})`} d="M0 -220 C 44 -170 44 -120 0 -80 C -44 -120 -44 -170 0 -220 Z" fill="#6a2eb0" />
          ))}
          <circle r="108" fill="none" stroke="#e8b34a" strokeWidth="6" />
        </g>
      }
    >
      <PosterCard x={92} y={268} rotate={-16} scale={1.05} back />
      <PosterCard x={308} y={268} rotate={16} scale={1.05} back />
      <PosterCard x={200} y={224} scale={1.42} rank="A" suit="S" />
    </Ground>
  );
}

export function ThreeCardPoster({ name }: PosterProps) {
  return (
    <Ground fill="#860f26" plate="#3d0411" name={name} rays={{ cx: 200, cy: 230, fill: '#9f1530', count: 16 }}>
      <g transform="rotate(-19 200 470)">
        <PosterCard x={200} y={236} scale={1.2} rank="J" suit="H" />
      </g>
      <PosterCard x={200} y={236} scale={1.2} rank="Q" suit="H" />
      <g transform="rotate(19 200 470)">
        <PosterCard x={200} y={236} scale={1.2} rank="K" suit="H" />
      </g>
      <Sparks points={[[56, 62, 12], [344, 62, 12], [200, 42, 9]]} fill="#ffcf5c" />
    </Ground>
  );
}

export function CardFlipPoster({ name }: PosterProps) {
  return (
    <Ground fill="#102f66" plate="#071838" name={name} rays={{ cx: 200, cy: 218, fill: '#163b7e', count: 16 }}>
      <g fill="none" stroke="#ffcf5c" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round">
        <path d="M66 110 C 130 38 270 38 334 110" />
        <path d="M312 72 L338 116 L286 122" />
        <path d="M334 340 C 270 412 130 412 66 340" />
        <path d="M88 378 L62 334 L114 328" />
      </g>
      <PosterCard x={132} y={226} rotate={-8} scale={1.22} back />
      <g transform="translate(288 222) scale(0.58 1)">
        <PosterCard x={0} y={0} scale={1.32} rank="A" suit="H" />
      </g>
    </Ground>
  );
}

export function BlackjackPoster({ name }: PosterProps) {
  return (
    <Ground
      fill="#0c1730"
      plate="#060c1c"
      name={name}
      backdrop={
        <>
          <circle cx="200" cy="560" r="360" fill="#e8b34a" />
          <circle cx="200" cy="560" r="350" fill="#0e6b4a" />
          <circle cx="200" cy="560" r="290" fill="none" stroke="#e8b34a" strokeWidth="4" strokeOpacity="0.55" />
        </>
      }
    >
      <PosterCard x={140} y={232} rotate={-13} scale={1.3} rank="A" suit="S" />
      <PosterCard x={250} y={222} rotate={9} scale={1.3} rank="K" suit="H" />
      <g transform="translate(320 90)">
        <circle cy="6" r="58" fill="#000000" fillOpacity="0.35" />
        <circle r="58" fill="#ffcf5c" />
        <circle r="48" fill="none" stroke="#a86a12" strokeWidth="4" strokeDasharray="8 7.08" />
        <text y="18" textAnchor="middle" fill="#4a2a00" style={DISPLAY} fontWeight="800" fontSize="50">
          21
        </text>
      </g>
      <ChipStack x={62} y={392} count={5} fill="#d81b3c" alt="#a4122c" />
    </Ground>
  );
}

function Palm({ x, y, flip = false }: { x: number; y: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`} fill="#120828">
      <path d="M-5 0 C -2 -60 6 -110 22 -152 L30 -148 C 18 -106 12 -60 8 0 Z" />
      <path d="M26 -150 C 0 -180 -40 -176 -62 -146 C -36 -160 -6 -160 26 -150 Z" />
      <path d="M26 -150 C 4 -148 -22 -128 -30 -96 C -12 -122 6 -138 26 -150 Z" />
      <path d="M26 -150 C 44 -186 84 -188 108 -158 C 80 -170 54 -168 26 -150 Z" />
      <path d="M26 -150 C 54 -146 80 -126 86 -94 C 70 -120 50 -138 26 -150 Z" />
      <path d="M26 -150 C 20 -180 28 -200 48 -212 C 42 -192 38 -172 26 -150 Z" />
    </g>
  );
}

export function HighwayPoster({ name }: PosterProps) {
  return (
    <Ground
      fill="#120a3a"
      plate="#0a0522"
      name={name}
      backdrop={
        <>
          <rect y="70" width="400" height="60" fill="#2a1460" />
          <rect y="130" width="400" height="50" fill="#54206f" />
          <rect y="180" width="400" height="50" fill="#a13a72" />
          <circle cx="200" cy="160" r="104" fill="#ffb347" />
          <g fill="#a13a72">
            <rect x="90" y="176" width="220" height="7" />
            <rect x="90" y="196" width="220" height="10" />
            <rect x="90" y="218" width="220" height="12" />
          </g>
          <rect y="228" width="400" height="210" fill="#1c1040" />
          <path d="M178 228 H222 L400 436 H0 Z" fill="#2d2850" />
          <path d="M178 228 H184 L24 436 H0 Z M222 228 H216 L376 436 H400 Z" fill="#ffcf5c" />
          <g fill="#f3f4f8">
            <path d="M198 240 H202 L203 262 H197 Z" />
            <path d="M196 282 H204 L206 322 H194 Z" />
            <path d="M193 362 H207 L211 436 H189 Z" />
          </g>
          <Palm x={54} y={286} />
          <Palm x={346} y={286} flip />
        </>
      }
    >
      <g transform="translate(200 346)">
        <ellipse cy="62" rx="142" ry="16" fill="#000000" fillOpacity="0.45" />
        <rect x="-128" y="20" width="46" height="48" rx="10" fill="#0a0a14" />
        <rect x="82" y="20" width="46" height="48" rx="10" fill="#0a0a14" />
        <path d="M-92 -22 L-62 -86 H62 L92 -22 Z" fill="#a4122c" />
        <path d="M-78 -24 L-54 -76 H54 L78 -24 Z" fill="#17244d" />
        <path d="M-78 -24 L-54 -76 H-16 L-54 -24 Z" fill="#2c4178" />
        <path d="M-136 -6 C -130 -24 -112 -28 -92 -28 H92 C 112 -28 130 -24 136 -6 L142 38 C 142 50 134 54 124 54 H-124 C -134 54 -142 50 -142 38 Z" fill="#e01e37" />
        <path d="M-142 24 H142 L142 38 C 142 50 134 54 124 54 H-124 C -134 54 -142 50 -142 38 Z" fill="#a4122c" />
        <rect x="-126" y="-12" width="76" height="20" rx="6" fill="#ffe9a8" />
        <rect x="50" y="-12" width="76" height="20" rx="6" fill="#ffe9a8" />
        <rect x="-118" y="-7" width="60" height="10" rx="3" fill="#ff3b4f" />
        <rect x="58" y="-7" width="60" height="10" rx="3" fill="#ff3b4f" />
        <rect x="-36" y="-8" width="72" height="26" rx="4" fill="#f4f6fb" />
        <Mark x={0} y={5} size={24} fill="#14161f" />
      </g>
    </Ground>
  );
}

export const GAME_POSTERS: Record<GameSlug, (props: PosterProps) => JSX.Element> = {
  crash: CrashPoster,
  mines: MinesPoster,
  roulette: RoulettePoster,
  coinflip: CoinflipPoster,
  dice: DicePoster,
  plinko: PlinkoPoster,
  limbo: LimboPoster,
  keno: KenoPoster,
  chicken: ChickenPoster,
  slots: SlotsPoster,
  'avia-masters': AviaPoster,
  baccarat: BaccaratPoster,
  'dragon-tiger': DragonTigerPoster,
  'andar-bahar': AndarBaharPoster,
  'three-card-poker': ThreeCardPoster,
  'card-flip': CardFlipPoster,
  blackjack: BlackjackPoster,
  highway: HighwayPoster,
};
