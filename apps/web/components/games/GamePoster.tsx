'use client';

import type { GameSlug } from '@/components/icons';

interface PosterProps {
  name: string;
}

const KICKER = 'MAJOR ORIGINALS';

const DISPLAY = { fontFamily: 'var(--mj-display), system-ui, sans-serif' } as const;
const BODY = { fontFamily: 'var(--mj-font), system-ui, sans-serif' } as const;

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
        y="474"
        textAnchor="middle"
        fill="#ffffff"
        style={DISPLAY}
        fontWeight="700"
        fontSize={nameSize(name)}
        letterSpacing="-0.02em"
      >
        {name.toUpperCase()}
      </text>
      <text
        x="200"
        y="524"
        textAnchor="middle"
        fill="#ffffff"
        fillOpacity="0.78"
        style={BODY}
        fontWeight="600"
        fontSize="19"
        letterSpacing="0.14em"
      >
        {KICKER}
      </text>
    </g>
  );
}

interface GroundProps {
  fill: string;
  band?: boolean;
  name: string;
  children: React.ReactNode;
}

function Ground({
  fill,
  band = true,
  name,
  children,
}: GroundProps) {
  return (
    <svg
      viewBox="0 0 400 600"
      className="tile__poster"
      role="img"
      aria-label={name}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="400" height="600" fill={fill} />
      {band && (
        <path
          d="M-40 250 L 250 -40 L 400 -40 L 60 340 Z"
          fill="#ffffff"
          fillOpacity="0.07"
        />
      )}
      {children}
      <Lockup name={name} />
    </svg>
  );
}

export function CrashPoster({ name }: PosterProps) {
  return (
    <Ground fill="#1f57d6" band={false} name={name}>
      <path d="M0 600 L 0 300 C 120 300 250 200 330 40 L 400 40 L 400 600 Z" fill="#2563eb" />
      <path
        d="M-10 372 C 120 366 246 250 316 66"
        fill="none"
        stroke="#ffffff"
        strokeWidth="26"
        strokeLinecap="round"
      />
      <path
        d="M-10 372 C 120 366 246 250 316 66"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.35"
        strokeWidth="54"
        strokeLinecap="round"
      />
      <g transform="translate(312 78) rotate(-58)">
        <path d="M-64 -14 L-118 0 L-64 14 Z" fill="#ffb020" />
        <path d="M-64 -8 L-94 0 L-64 8 Z" fill="#fff1b8" />
        <path d="M-30 -20 L-62 -46 L-64 -18 Z" fill="#e23b3b" />
        <path d="M-30 20 L-62 46 L-64 18 Z" fill="#e23b3b" />
        <path d="M-64 -22 H 22 Q 58 -18 70 0 Q 58 18 22 22 H -64 Q -72 0 -64 -22 Z" fill="#f2f3f7" />
        <path d="M22 -22 Q 58 -18 70 0 Q 58 18 22 22 Z" fill="#e23b3b" />
        <circle cx="6" cy="0" r="11" fill="#8a8f9c" />
        <circle cx="6" cy="0" r="7" fill="#1f57d6" />
        <g transform="translate(-50 -12) scale(0.034)" fill="#14161c">
          <path d="M0 478 216 0 438 491 360 641 218 340 156 478Z" />
          <path d="M419 168 498 0 708 478 549 478Z" />
        </g>
      </g>
    </Ground>
  );
}

export function MinesPoster({ name }: PosterProps) {
  return (
    <Ground fill="#2459cf" name={name}>
      <g transform="translate(214 232)">
        <path d="M-74 -34 L 74 -34 L 96 4 L 0 106 L -96 4 Z" fill="#22c55e" />
        <path d="M-74 -34 L 0 4 L 74 -34 L 96 4 L 0 106 L -96 4 Z" fill="#16a34a" />
        <path d="M-74 -34 L 74 -34 L 0 4 Z" fill="#4ade80" />
        <path d="M0 4 L 96 4 L 0 106 Z" fill="#15803d" />
        <path d="M-52 -24 L -12 -24 L -30 -4 Z" fill="#ffffff" fillOpacity="0.85" />
      </g>
      <g transform="translate(120 150)">
        <circle cx="0" cy="0" r="52" fill="#ef4444" />
        <circle cx="-16" cy="-18" r="12" fill="#ffffff" fillOpacity="0.35" />
        <path
          d="M18 -44 C 40 -66 58 -58 60 -34"
          fill="none"
          stroke="#1f2937"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <g fill="#fde047">
          <path d="M60 -34 L 72 -52 L 76 -30 L 94 -34 L 78 -18 L 92 -6 L 70 -10 L 66 8 L 58 -12 Z" />
        </g>
      </g>
    </Ground>
  );
}

export function RoulettePoster({ name }: PosterProps) {
  const seg = (i: number) => {
    const a0 = (i * Math.PI) / 8;
    const a1 = ((i + 1) * Math.PI) / 8;
    const R = 132;
    // Rounded: Node and the browser disagree on the last digits of sin and cos,
    // which breaks hydration of this server-rendered path.
    const n = (value: number) => value.toFixed(2);
    return `M0 0 L ${n(R * Math.cos(a0))} ${n(R * Math.sin(a0))} A ${R} ${R} 0 0 1 ${n(R * Math.cos(a1))} ${n(R * Math.sin(a1))} Z`;
  };
  return (
    <Ground fill="#14904a" name={name}>
      <g transform="translate(150 176)">
        <circle cx="0" cy="0" r="146" fill="#0b1220" fillOpacity="0.25" />
        {Array.from({ length: 16 }, (_, i) => (
          <path key={i} d={seg(i)} fill={i % 2 ? '#e11d38' : '#111827'} />
        ))}
        <circle cx="0" cy="0" r="132" fill="none" stroke="#f5f7fa" strokeWidth="7" />
        <circle cx="0" cy="0" r="66" fill="#f5f7fa" />
        <circle cx="0" cy="0" r="52" fill="#0b3f2a" />
        <circle cx="94" cy="-88" r="17" fill="#ffffff" />
      </g>
      <g transform="translate(300 316)">
        <circle cx="0" cy="0" r="46" fill="#e11d38" />
        <circle cx="0" cy="0" r="32" fill="#f5f7fa" />
        <circle cx="0" cy="0" r="24" fill="#e11d38" />
        <g fill="#f5f7fa">
          <rect x="-3" y="-48" width="6" height="14" />
          <rect x="-3" y="34" width="6" height="14" />
          <rect x="-48" y="-3" width="14" height="6" />
          <rect x="34" y="-3" width="14" height="6" />
        </g>
      </g>
    </Ground>
  );
}

export function CoinflipPoster({ name }: PosterProps) {
  return (
    <Ground fill="#c08a3a" name={name}>
      <g transform="translate(268 142) rotate(18)">
        <ellipse cx="0" cy="0" rx="58" ry="74" fill="#b8862f" />
        <ellipse cx="0" cy="0" rx="44" ry="60" fill="#d99521" />
        <g fill="#7a4a10">
          <rect x="-22" y="-6" width="44" height="12" rx="6" />
        </g>
      </g>
      <g transform="translate(166 254)">
        <circle cx="0" cy="0" r="112" fill="#8a5a12" fillOpacity="0.35" />
        <circle cx="0" cy="0" r="106" fill="#ffd977" />
        <circle cx="0" cy="0" r="88" fill="#e0a92c" />
        <circle cx="0" cy="0" r="76" fill="#ffe7a8" />
        <text
          x="0"
          y="30"
          textAnchor="middle"
          style={DISPLAY}
          fontWeight="700"
          fontSize="92"
          fill="#7a4a10"
        >
          F
        </text>
      </g>
    </Ground>
  );
}

export function DicePoster({ name }: PosterProps) {
  const pips = (xs: number[][], fill: string) =>
    xs.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="11" fill={fill} />);
  return (
    <Ground fill="#6d3ed1" name={name}>
      <g transform="translate(146 214) rotate(-14)">
        <rect x="-84" y="-84" width="168" height="168" rx="26" fill="#f8fafc" />
        <g>{pips([[-44, -44], [44, -44], [-44, 0], [44, 0], [-44, 44], [44, 44]], '#1e1b4b')}</g>
      </g>
      <g transform="translate(276 300) rotate(16)">
        <rect x="-66" y="-66" width="132" height="132" rx="21" fill="#f43f5e" />
        <g>{pips([[-34, -34], [34, 34], [0, 0]], '#ffffff')}</g>
      </g>
    </Ground>
  );
}

export function PlinkoPoster({ name }: PosterProps) {
  const pegs: [number, number][] = [];
  for (let row = 0; row < 5; row++) {
    const count = row + 3;
    for (let i = 0; i < count; i++) {
      pegs.push([200 - (count - 1) * 36 + i * 72, 112 + row * 58]);
    }
  }
  return (
    <Ground fill="#a332b4" name={name}>
      <g fill="#ffffff" fillOpacity="0.9">
        {pegs.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="13" />
        ))}
      </g>
      <circle cx="236" cy="256" r="30" fill="#fbbf24" />
      <circle cx="236" cy="256" r="15" fill="#b45309" />
      <g transform="translate(74 78)">
        <rect x="0" y="0" width="164" height="56" rx="10" fill="#fbbf24" />
        <text
          x="82"
          y="39"
          textAnchor="middle"
          style={DISPLAY}
          fontWeight="700"
          fontSize="31"
          fill="#5b2a00"
        >
          10000&#215;
        </text>
      </g>
    </Ground>
  );
}

export function LimboPoster({ name }: PosterProps) {
  return (
    <Ground fill="#fcae42" name={name}>
      <g transform="translate(210 216) rotate(-12)">
        <rect x="-104" y="-104" width="208" height="208" rx="24" fill="#ffffff" />
        <rect x="-104" y="-104" width="208" height="208" rx="24" fill="#f59e0b" fillOpacity="0.12" />
        <text
          x="0"
          y="26"
          textAnchor="middle"
          style={DISPLAY}
          fontWeight="700"
          fontSize="70"
          fill="#c2410c"
        >
          900&#215;
        </text>
      </g>
    </Ground>
  );
}

export function KenoPoster({ name }: PosterProps) {
  return (
    <Ground fill="#2399ec" name={name} band={false}>
      <g stroke="#ffffff" strokeOpacity="0.28" strokeWidth="4">
        {[130, 226, 322].map((x) => (
          <line key={x} x1={x} y1="60" x2={x} y2="392" />
        ))}
        {[142, 226, 310].map((y) => (
          <line key={y} x1="34" y1={y} x2="400" y2={y} />
        ))}
      </g>
      <g style={DISPLAY} fontWeight="700" fill="#ffffff" fillOpacity="0.4" textAnchor="middle">
        <text x="82" y="120" fontSize="56">2</text>
        <text x="178" y="290" fontSize="56">10</text>
        <text x="274" y="372" fontSize="56">11</text>
      </g>
      <g transform="translate(300 176)">
        <rect x="-58" y="-58" width="116" height="116" rx="20" fill="#22c55e" />
        <rect x="-58" y="-58" width="116" height="116" rx="20" fill="#ffffff" fillOpacity="0.14" />
        <text
          x="0"
          y="22"
          textAnchor="middle"
          style={DISPLAY}
          fontWeight="700"
          fontSize="64"
          fill="#052e16"
        >
          3
        </text>
      </g>
    </Ground>
  );
}

export function ChickenPoster({ name }: PosterProps) {
  return (
    <Ground fill="#6f50ef" name={name} band={false}>
      <g fill="#ffffff" fillOpacity="0.16">
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={`M${112 + i * 62} 300 L ${140 + i * 54} 300 L ${168 + i * 86} 420 L ${124 + i * 86} 420 Z`}
          />
        ))}
      </g>
      <g transform="translate(200 218)">
        <path d="M-96 26 L -58 -12 L -44 34 Z" fill="#f1f5f9" />
        <ellipse cx="0" cy="26" rx="86" ry="76" fill="#ffffff" />
        <circle cx="6" cy="-56" r="52" fill="#ffffff" />
        <g fill="#ef4444">
          <circle cx="-14" cy="-104" r="15" />
          <circle cx="8" cy="-112" r="17" />
          <circle cx="30" cy="-104" r="15" />
        </g>
        <circle cx="20" cy="-64" r="8" fill="#111827" />
        <path d="M48 -54 L 78 -44 L 48 -34 Z" fill="#f97316" />
        <path d="M40 -30 C 52 -14 44 2 32 -2 Z" fill="#ef4444" />
        <g stroke="#f97316" strokeWidth="10" strokeLinecap="round">
          <path d="M-26 96 L -26 122" />
          <path d="M26 96 L 26 122" />
          <path d="M-42 124 L -26 122 L -10 124" fill="none" />
          <path d="M10 124 L 26 122 L 42 124" fill="none" />
        </g>
      </g>
    </Ground>
  );
}

export function SlotsPoster({ name }: PosterProps) {
  return (
    <Ground fill="#b62138" name={name}>
      <rect x="72" y="112" width="256" height="216" rx="22" fill="#e0b055" />
      <rect x="92" y="134" width="216" height="172" rx="12" fill="#2a0710" />
      <rect x="102" y="144" width="62" height="152" rx="8" fill="#fff6f7" />
      <rect x="169" y="144" width="62" height="152" rx="8" fill="#fff6f7" />
      <rect x="236" y="144" width="62" height="152" rx="8" fill="#fff6f7" />
      <g fill="#e11d38" style={DISPLAY} fontWeight="700" fontSize="74" textAnchor="middle">
        <text x="133" y="248">7</text>
        <text x="200" y="240">7</text>
        <text x="267" y="248">7</text>
      </g>
      <rect x="102" y="216" width="196" height="4" rx="2" fill="#e11d38" fillOpacity="0.25" />
      <rect x="326" y="176" width="12" height="88" rx="6" fill="#b8791a" />
      <circle cx="332" cy="166" r="16" fill="#fff6f7" />
      <circle cx="332" cy="166" r="8" fill="#e11d38" />
      <circle cx="118" cy="360" r="21" fill="#ffd977" />
      <circle cx="118" cy="360" r="12" fill="#e0a92c" />
      <circle cx="168" cy="384" r="14" fill="#ffd977" />
      <circle cx="272" cy="366" r="17" fill="#ffd977" />
      <circle cx="272" cy="366" r="9" fill="#e0a92c" />
    </Ground>
  );
}

export function AviaPoster({ name }: PosterProps) {
  return (
    <Ground
      fill="#1795c8"
      band={false}
      name={name}
    >
      <g fill="#ffffff" fillOpacity="0.22">
        <circle cx="72" cy="128" r="30" />
        <circle cx="110" cy="140" r="18" />
        <circle cx="42" cy="140" r="18" />
        <rect x="42" y="140" width="68" height="18" />
      </g>
      <g fill="#ffffff" fillOpacity="0.14">
        <circle cx="322" cy="318" r="34" />
        <circle cx="362" cy="330" r="22" />
        <circle cx="292" cy="336" r="16" />
        <rect x="292" y="330" width="70" height="22" />
      </g>
      <path
        d="M 26 396 C 118 388 200 322 268 196"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.62"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray="2 26"
      />
      <g transform="translate(268 196) rotate(-34)">
        <path d="M -62 0 L 34 -13 L 62 0 L 34 13 Z" fill="#f5f7fa" />
        <path d="M -14 -4 L -44 -54 L -20 -54 L 12 -6 Z" fill="#e8203a" />
        <path d="M -14 4 L -44 54 L -20 54 L 12 6 Z" fill="#c8162f" />
        <path d="M -62 0 L -78 -26 L -60 -26 L -46 -4 Z" fill="#e8203a" />
        <circle cx="34" cy="0" r="9" fill="#0b3f7d" fillOpacity="0.55" />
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

function PosterCard({
  x,
  y,
  rotate = 0,
  rank,
  suit,
  back = false,
}: {
  x: number;
  y: number;
  rotate?: number;
  rank?: string;
  suit?: 'S' | 'H' | 'D' | 'C';
  back?: boolean;
}) {
  const ink = suit === 'H' || suit === 'D' ? '#c8283c' : '#16171c';
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect x="-62" y="-88" width="124" height="176" rx="12" fill="#0a0f14" transform="translate(6 8)" fillOpacity="0.35" />
      {back ? (
        <>
          <rect x="-62" y="-88" width="124" height="176" rx="12" fill="#1f57d6" stroke="#0a0f14" strokeWidth="4" />
          <rect x="-46" y="-72" width="92" height="144" rx="6" fill="none" stroke="#5a86ec" strokeWidth="3" />
          <path d="M0 -26 22 0 0 26 -22 0Z" fill="#5a86ec" />
        </>
      ) : (
        <>
          <rect x="-62" y="-88" width="124" height="176" rx="12" fill="#fbfaf7" stroke="#0a0f14" strokeWidth="4" />
          <text x="-46" y="-52" fill={ink} style={DISPLAY} fontWeight="800" fontSize="34">
            {rank}
          </text>
          <path d={SUIT_D[suit ?? 'S']} transform="translate(-30 -10) scale(2.5)" fill={ink} />
        </>
      )}
    </g>
  );
}

export function BaccaratPoster({ name }: PosterProps) {
  return (
    <Ground fill="#0f5c45" name={name}>
      <PosterCard x={150} y={250} rotate={-14} rank="9" suit="D" />
      <PosterCard x={250} y={238} rotate={10} rank="K" suit="S" />
    </Ground>
  );
}

export function DragonTigerPoster({ name }: PosterProps) {
  return (
    <svg viewBox="0 0 400 600" className="tile__poster" role="img" aria-label={name} preserveAspectRatio="xMidYMid slice">
      <rect width="200" height="600" fill="#b3202f" />
      <rect x="200" width="200" height="600" fill="#1f57d6" />
      <PosterCard x={118} y={250} rotate={-8} rank="Q" suit="H" />
      <PosterCard x={282} y={250} rotate={8} rank="7" suit="C" />
      <text x="200" y="262" textAnchor="middle" fill="#ffffff" style={DISPLAY} fontWeight="800" fontSize="40">
        VS
      </text>
      <Lockup name={name} />
    </svg>
  );
}

export function AndarBaharPoster({ name }: PosterProps) {
  return (
    <Ground fill="#5b2a8c" name={name}>
      <PosterCard x={110} y={270} rotate={-12} back />
      <PosterCard x={290} y={270} rotate={12} back />
      <PosterCard x={200} y={232} rank="A" suit="S" />
    </Ground>
  );
}

export function ThreeCardPoster({ name }: PosterProps) {
  return (
    <Ground fill="#9c1b2b" name={name}>
      <PosterCard x={124} y={262} rotate={-18} rank="J" suit="H" />
      <PosterCard x={276} y={262} rotate={18} rank="K" suit="H" />
      <PosterCard x={200} y={236} rank="Q" suit="H" />
    </Ground>
  );
}

export function CardFlipPoster({ name }: PosterProps) {
  return (
    <Ground fill="#17407f" name={name}>
      <PosterCard x={150} y={250} rotate={-10} back />
      <g transform="translate(262 240) scale(0.62 1)">
        <PosterCard x={0} y={0} rank="A" suit="H" />
      </g>
      <path d="M300 120c34 18 50 50 46 86" fill="none" stroke="#e0b055" strokeWidth="10" strokeLinecap="round" />
      <path d="M362 188l-14 24-24-12" fill="none" stroke="#e0b055" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    </Ground>
  );
}

export function BlackjackPoster({ name }: PosterProps) {
  return (
    <Ground fill="#14532d" name={name}>
      <PosterCard x={150} y={246} rotate={-12} rank="A" suit="S" />
      <PosterCard x={250} y={236} rotate={10} rank="K" suit="H" />
    </Ground>
  );
}

export function HighwayPoster({ name }: PosterProps) {
  return (
    <svg viewBox="0 0 400 600" className="tile__poster" role="img" aria-label={name} preserveAspectRatio="xMidYMid slice">
      <rect width="400" height="600" fill="#20232c" />
      {[67, 133, 200, 267, 333].map((x) => (
        <path key={x} d={`M${x} 0V430`} stroke="#6a6a76" strokeWidth="4" strokeDasharray="26 26" />
      ))}
      <g transform="translate(200 330)">
        <rect x="-26" y="-48" width="52" height="96" rx="12" fill="#e23b3b" />
        <rect x="-18" y="-26" width="36" height="26" rx="5" fill="#9fc6ff" />
      </g>
      <g transform="translate(100 120)">
        <path d="M0 62 14 24V-20L0-44-14-20V24Z" fill="#f2f3f7" />
        <path d="M0-44-14-20H14Z" fill="#e23b3b" />
        <path d="M-10 26-5 56H5L10 26Z" fill="#ffb020" />
      </g>
      <Lockup name={name} />
    </svg>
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
