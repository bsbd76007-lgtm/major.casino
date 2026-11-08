import type { GameIconProps } from '@/components/icons/types';

// Brand illustrations for the card tables: 48 viewBox, flat fills, the same
// family as the other game icons. A card here is a rounded white plate with
// a coloured corner index and one centre pip.

const RED = '#c8283c';
const INK = '#16171c';
const PAPER = '#fbfaf7';
const EDGE = '#0a0f14';
const BACK = '#1f57d6';
const BACK_LINE = '#5a86ec';

function Svg({ size = 40, title, children, ...rest }: GameIconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
      {...rest}
    >
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

const HEART = 'M0 2.6C-1.6-.6-5.4-.4-5.4 2.6c0 2.6 3 4.4 5.4 6.6 2.4-2.2 5.4-4 5.4-6.6 0-3-3.8-3.2-5.4 0Z';
const SPADE = 'M0-4.6C-2.6-1.8-5.4.2-5.4 2.8c0 2.2 2.6 3.2 4.4 1.4L-2 8h4l-1-3.8c1.8 1.8 4.4.8 4.4-1.4 0-2.6-2.8-4.6-5.4-7.4Z';
const DIAMOND = 'M0-5.4 4.4 0 0 5.4-4.4 0Z';

function Card({
  x,
  y,
  rotate = 0,
  index,
  pip,
  red,
}: {
  x: number;
  y: number;
  rotate?: number;
  index: string;
  pip: string;
  red: boolean;
}) {
  const ink = red ? RED : INK;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect x="-9" y="-13" width="18" height="26" rx="2.6" fill={PAPER} stroke={EDGE} strokeWidth="1.1" />
      <text
        x="-6.2"
        y="-6.4"
        fontSize="6.4"
        fontWeight="800"
        fill={ink}
        style={{ fontFamily: 'var(--mj-num), monospace' }}
      >
        {index}
      </text>
      <path d={pip} transform="translate(0 3) scale(.9)" fill={ink} />
    </g>
  );
}

function CardBack({ x, y, rotate = 0 }: { x: number; y: number; rotate?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect x="-9" y="-13" width="18" height="26" rx="2.6" fill={BACK} stroke={EDGE} strokeWidth="1.1" />
      <rect x="-6" y="-10" width="12" height="20" rx="1.4" fill="none" stroke={BACK_LINE} strokeWidth="1" />
      <path d="M-3 0 0-4 3 0 0 4Z" fill={BACK_LINE} />
    </g>
  );
}

export function BaccaratIcon(props: GameIconProps) {
  return (
    <Svg {...props}>
      <ellipse cx="24" cy="41" rx="15" ry="2.6" fill="#000" opacity=".25" />
      <Card x={17} y={24} rotate={-12} index="9" pip={DIAMOND} red />
      <Card x={31} y={24} rotate={10} index="K" pip={SPADE} red={false} />
    </Svg>
  );
}

export function DragonTigerIcon(props: GameIconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="9" width="19" height="30" rx="3" fill="#b3202f" />
      <rect x="25" y="9" width="19" height="30" rx="3" fill="#1f57d6" />
      <Card x={13.5} y={24} index="Q" pip={HEART} red />
      <Card x={34.5} y={24} index="7" pip={SPADE} red={false} />
    </Svg>
  );
}

export function AndarBaharIcon(props: GameIconProps) {
  return (
    <Svg {...props}>
      <CardBack x={14} y={26} rotate={-8} />
      <CardBack x={34} y={26} rotate={8} />
      <Card x={24} y={22} index="A" pip={SPADE} red={false} />
    </Svg>
  );
}

export function ThreeCardIcon(props: GameIconProps) {
  return (
    <Svg {...props}>
      <ellipse cx="24" cy="42" rx="16" ry="2.4" fill="#000" opacity=".25" />
      <Card x={14} y={26} rotate={-16} index="J" pip={HEART} red />
      <Card x={34} y={26} rotate={16} index="K" pip={HEART} red />
      <Card x={24} y={23} index="Q" pip={HEART} red />
    </Svg>
  );
}

export function CardFlipIcon(props: GameIconProps) {
  return (
    <Svg {...props}>
      <CardBack x={16} y={25} rotate={-10} />
      <g transform="translate(31 24) scale(.62 1)">
        <Card x={0} y={0} index="A" pip={HEART} red />
      </g>
      <path d="M38 12c3 2 4 5 3.6 8" fill="none" stroke="#e0b055" strokeWidth="2" strokeLinecap="round" />
      <path d="M42.6 18.6 41.6 21l-2.4-1" fill="none" stroke="#e0b055" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function BlackjackIcon(props: GameIconProps) {
  return (
    <Svg {...props}>
      <ellipse cx="24" cy="42" rx="15" ry="2.4" fill="#000" opacity=".25" />
      <Card x={18} y={25} rotate={-10} index="A" pip={SPADE} red={false} />
      <Card x={30} y={24} rotate={9} index="K" pip={HEART} red />
    </Svg>
  );
}

export function HighwayIcon(props: GameIconProps) {
  return (
    <Svg {...props}>
      <rect x="8" y="4" width="32" height="40" rx="3" fill="#20232c" />
      <path d="M18.6 6v36M29.4 6v36" stroke="#d9d9d9" strokeWidth="1.4" strokeDasharray="4 4" />
      <rect x="20.5" y="27" width="7" height="12" rx="2" fill="#e23b3b" />
      <rect x="22" y="30" width="4" height="4" rx="1" fill="#9fc6ff" />
      <path d="M13.5 8v9M11 14l2.5 4 2.5-4" stroke="#ffb020" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
