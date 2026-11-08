'use client';

import { useEffect, useState } from 'react';

import { TOURNAMENT_ART } from '@/lib/art/illustrations';

// A tournament's drawn picture, replaced by public/tournaments/<id>.jpg as soon
// as that photo exists. The photo is probed first, so a missing one never shows
// as a broken image, including in server-rendered HTML.
export function TournamentPicture({ id, className }: { id: string; className?: string }) {
  const src = `/tournaments/${id}.jpg`;
  const [hasPhoto, setHasPhoto] = useState(false);

  useEffect(() => {
    let active = true;
    const probe = new Image();
    probe.onload = () => {
      if (active) setHasPhoto(true);
    };
    probe.src = src;
    return () => {
      active = false;
    };
  }, [src]);

  if (hasPhoto) return <img className={className} src={src} alt="" />;
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: TOURNAMENT_ART[id] ?? '' }} />;
}

export default TournamentPicture;
