'use client';

import { useState } from 'react';

// A tournament's picture is the photo uploaded to public/tournaments/<id>.jpg.
// There is no drawn stand-in: if the photo is missing, the frame stays empty
// (the container's own background) rather than showing generated art.
export function TournamentPicture({ id, className }: { id: string; className?: string }) {
  const [missing, setMissing] = useState(false);

  if (missing) return <span className={className} aria-hidden="true" />;
  return (
    <img
      className={className}
      src={`/tournaments/${id}.jpg`}
      alt=""
      loading="lazy"
      onError={() => setMissing(true)}
    />
  );
}

export default TournamentPicture;
