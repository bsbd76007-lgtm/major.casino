// Beaver Dam art — all drawn here, flat fills only. Four fruits (one per
// beaver colour) in four tiers, the plank, the bonus log, and the beaver.
// Tiers grow the fruit, add pips, and give the top tier a gold-rimmed tile,
// so value reads at a glance without numbers on every tile.

import { decodeCell } from '@major/shared/beaver-dam';

export const COLOURS = [
  { fruit: '#e5484d', dark: '#a8262b', leaf: '#46a758', scarf: '#e5484d' }, // red apple
  { fruit: '#8fd14f', dark: '#4f8a1f', leaf: '#2f6b22', scarf: '#46a758' }, // green pear
  { fruit: '#6e56cf', dark: '#43308f', leaf: '#46a758', scarf: '#3e63dd' }, // blue plum
  { fruit: '#f5c842', dark: '#c4931a', leaf: '#46a758', scarf: '#f5c842' }, // yellow quince
] as const;

const GOLD = '#e0b055';
const WOOD = '#9a6338';
const WOOD_DARK = '#6b4224';
const WOOD_LIGHT = '#c08552';

const TIER_SCALE = [0.7, 0.8, 0.9, 1] as const;

function FruitShape({ colour }: { colour: number }) {
  const c = COLOURS[colour];
  switch (colour) {
    case 0: // apple
      return (
        <>
          <path d="M20 12c-3-2-9-2-11.5 2.5C6 19 8 27 12 30.5c2.5 2.2 5 2 8 .8 3 1.2 5.5 1.4 8-.8 4-3.5 6-11.5 3.5-16C29 10 23 10 20 12Z" fill={c.fruit} />
          <path d="M12.5 17c.8-2 2.6-3 4.4-3.2" stroke="#ffffff" strokeOpacity=".55" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M20 12.5c0-3 .8-5 2.4-6.4" stroke={WOOD_DARK} strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M21.6 8.2c3-2.2 6.4-1.8 8 .4-2.6 2.4-6 2.6-8-.4Z" fill={c.leaf} />
        </>
      );
    case 1: // pear
      return (
        <>
          <path d="M20 8.5c-2.6 0-3.8 2.4-4.2 5.4-.4 2.6-3.8 4.6-4.8 9-1.3 5.8 3 9.6 9 9.6s10.3-3.8 9-9.6c-1-4.4-4.4-6.4-4.8-9-.4-3-1.6-5.4-4.2-5.4Z" fill={c.fruit} />
          <path d="M15.4 21c.6-2.2 1.8-3.4 3-4" stroke="#ffffff" strokeOpacity=".5" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M20 8.8c.2-2 1-3.4 2.2-4.4" stroke={WOOD_DARK} strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M21.8 6c2.4-1.6 5-1.2 6.2.6-2 1.8-4.6 1.8-6.2-.6Z" fill={c.leaf} />
        </>
      );
    case 2: // plum
      return (
        <>
          <ellipse cx="20" cy="21" rx="10.5" ry="11" fill={c.fruit} />
          <path d="M20 10.5c-1.6 3.4-1.6 17 0 21" stroke={c.dark} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <ellipse cx="15" cy="16.5" rx="2.4" ry="3.4" fill="#ffffff" fillOpacity=".35" />
          <path d="M20 10.6c.4-2 1.4-3.4 2.6-4.2" stroke={WOOD_DARK} strokeWidth="2" strokeLinecap="round" fill="none" />
        </>
      );
    default: // quince
      return (
        <>
          <path d="M20 9c6.4 0 11 5 11 11.4S26.4 32 20 32 9 27 9 20.4 13.6 9 20 9Z" fill={c.fruit} />
          <path d="M20 9c-1.4-.2-2.4-1.2-2.6-2.6 1.6-.2 2.6.6 2.6 2.6Z" fill={c.dark} />
          <path d="M13.4 17.4c.8-2.4 2.6-4 4.6-4.4" stroke="#ffffff" strokeOpacity=".55" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M21 9.4c2.6-2.4 6-2.6 7.6-.8-2.4 2.4-5.4 2.8-7.6.8Z" fill={c.leaf} />
        </>
      );
  }
}

export function FruitArt({ colour, tier }: { colour: number; tier: number }) {
  const s = TIER_SCALE[tier] ?? 1;
  const top = tier === 3;
  return (
    <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true">
      {top && <rect x="1.5" y="1.5" width="37" height="37" rx="7" fill="none" stroke={GOLD} strokeWidth="2.4" />}
      <g transform={`translate(20 19) scale(${s}) translate(-20 -20)`}>
        <FruitShape colour={colour} />
      </g>
      <g fill={top ? GOLD : '#ffffff'} fillOpacity={top ? 1 : 0.7}>
        {Array.from({ length: tier + 1 }, (_, i) => (
          <circle key={i} cx={20 + (i - tier / 2) * 4.4} cy="35.4" r="1.5" />
        ))}
      </g>
    </svg>
  );
}

export function PlankArt() {
  return (
    <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true">
      <g transform="rotate(-14 20 20)">
        <rect x="4" y="14" width="32" height="12" rx="2.4" fill={WOOD} />
        <rect x="4" y="14" width="32" height="3" rx="1.5" fill={WOOD_LIGHT} />
        <path d="M9 21.5c5-1.4 9 1.4 14 0s7-1 9 0" stroke={WOOD_DARK} strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <circle cx="8" cy="20" r="1.4" fill="#3a2a1e" />
        <circle cx="32" cy="20" r="1.4" fill="#3a2a1e" />
      </g>
    </svg>
  );
}

export function BonusArt() {
  return (
    <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true">
      <circle cx="20" cy="20" r="15.5" fill={GOLD} />
      <circle cx="20" cy="20" r="13" fill={WOOD_LIGHT} />
      <circle cx="20" cy="20" r="9.4" fill="none" stroke={WOOD} strokeWidth="1.6" />
      <circle cx="20" cy="20" r="5.6" fill="none" stroke={WOOD} strokeWidth="1.6" />
      <circle cx="20" cy="20" r="2.2" fill={WOOD_DARK} />
      <path d="M20 7v4M30 12l-3 2.6" stroke={WOOD_DARK} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** One grid cell's symbol. Blanks draw nothing: the tile itself is the water. */
export function CellArt({ code }: { code: string }) {
  const cell = decodeCell(code);
  if (cell.kind === 'fruit') return <FruitArt colour={cell.colour} tier={cell.tier} />;
  if (cell.kind === 'plank') return <PlankArt />;
  if (cell.kind === 'bonus') return <BonusArt />;
  return null;
}

/** The beaver, wearing its colour's scarf. */
export function BeaverArt({ colour }: { colour: number }) {
  const scarf = COLOURS[colour]?.scarf ?? GOLD;
  return (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <ellipse cx="35" cy="40" rx="9" ry="5" fill="#4a2f1d" transform="rotate(-24 35 40)" />
      <path d="M30 37.5l9-4M31.5 41l8.5-4" stroke="#6b4a32" strokeWidth="1" />
      <ellipse cx="24" cy="33" rx="12" ry="10" fill="#8a5a3b" />
      <ellipse cx="24" cy="35" rx="7" ry="6" fill="#c08a5c" />
      <circle cx="16" cy="11.5" r="3.2" fill="#6f4528" />
      <circle cx="32" cy="11.5" r="3.2" fill="#6f4528" />
      <circle cx="24" cy="19" r="10" fill="#9a6542" />
      <path d="M14.6 26.4c6 3.4 12.8 3.4 18.8 0l1.2 3.2c-6.8 3.8-14.4 3.8-21.2 0Z" fill={scarf} />
      <ellipse cx="24" cy="22.6" rx="5.6" ry="4" fill="#d9a77a" />
      <ellipse cx="24" cy="20.4" rx="2.4" ry="1.6" fill="#2b1a10" />
      <rect x="22" y="24.2" width="4" height="4.4" rx=".8" fill="#fff8e8" />
      <path d="M24 24.4v4" stroke="#d8c8a8" strokeWidth=".7" />
      <circle cx="19.4" cy="16.4" r="1.7" fill="#1a100a" />
      <circle cx="28.6" cy="16.4" r="1.7" fill="#1a100a" />
      <circle cx="19.9" cy="15.9" r=".55" fill="#ffffff" />
      <circle cx="29.1" cy="15.9" r=".55" fill="#ffffff" />
    </svg>
  );
}
