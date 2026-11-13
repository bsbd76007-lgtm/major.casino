'use client';

import Image from 'next/image';
import { useState } from 'react';

// A tournament's picture is the photo uploaded to public/tournaments/<id>.jpg.
// It goes through next/image, so a 64 × 40 thumbnail downloads a small WebP
// instead of the full 1280 × 800 upload. There is no drawn stand-in: if the
// photo is missing, the frame stays empty (the container's own background).
export function TournamentPicture({
  id,
  className,
  width,
  height,
  sizes,
}: {
  id: string;
  className?: string;
  /** Intrinsic size to request; the CSS class decides the displayed size. */
  width: number;
  height: number;
  sizes?: string;
}) {
  const [missing, setMissing] = useState(false);

  if (missing) return <span className={className} aria-hidden="true" />;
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
