'use client';

import Image from 'next/image';
import { useState } from 'react';

import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'tournament-picture';
const CSS = `
.tpic-empty { display: grid; place-items: center; box-sizing: border-box; padding: 8px;
  background: var(--mj-panel-2); border: 1px solid var(--mj-line-2); color: var(--mj-muted);
  font-weight: 700; font-size: 15px; text-align: center; line-height: 1.25; }
`;

// A tournament's picture is the photo uploaded to public/tournaments/<id>.jpg.
// It goes through next/image, so a 64 × 40 thumbnail downloads a small WebP
// instead of the full 1280 × 800 upload. There is no drawn stand-in: when the
// photo is missing or fails to load, the frame shows a dark card with the
// prize's name (`label`), or stays a plain dark tile when there is no room.
export function TournamentPicture({
  id,
  className,
  width,
  height,
  sizes,
  label,
}: {
  id: string;
  className?: string;
  /** Intrinsic size to request; the CSS class decides the displayed size. */
  width: number;
  height: number;
  sizes?: string;
  /** Shown on the placeholder when the photo is missing. */
  label?: string;
}) {
  useInjectedStyles(STYLE_ID, CSS);
  const [missing, setMissing] = useState(false);

  if (missing) {
    return (
      <span className={`${className ?? ''} tpic-empty`} aria-hidden="true">
        {label}
      </span>
    );
  }
  return (
    <Image
      className={className}
      src={`/tournaments/${id}.jpg`}
      alt=""
      width={width}
      height={height}
      sizes={sizes}
      onError={() => setMissing(true)}
    />
  );
}

export default TournamentPicture;
