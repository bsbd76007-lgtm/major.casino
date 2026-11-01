'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { sfx } from '@/lib/sound';

// Plays a dealt hand out one step at a time. `delays[i]` is the wait before
// step i is shown; when the last one is up, `onDone` fires once. The server
// has already settled the round — this only paces the reveal, and a player
// who prefers reduced motion gets it all at once.
export function useDeal(onDone: () => void) {
  const [shown, setShown] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const clear = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  useEffect(() => clear, [clear]);

  const play = useCallback(
    (delays: readonly number[]) => {
      clear();
      setShown(0);
      const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (still || delays.length === 0) {
        setShown(delays.length);
        doneRef.current();
        return;
      }
      let at = 0;
      delays.forEach((delay, i) => {
        at += delay;
        timers.current.push(
          setTimeout(() => {
            setShown(i + 1);
            sfx('reveal');
            if (i === delays.length - 1) doneRef.current();
          }, at)
        );
      });
    },
    [clear]
  );

  const reset = useCallback(() => {
    clear();
    setShown(0);
  }, [clear]);

  return { shown, play, reset };
}
